import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CHUNK_SIZE, chunked, secureWithLegacy, type KeyValueStore } from './authStorage';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
}

const failing: KeyValueStore = {
  getItem: async () => {
    throw new Error('keychain locked');
  },
  setItem: async () => {
    throw new Error('keychain locked');
  },
  removeItem: async () => {
    throw new Error('keychain locked');
  },
};

describe('chunked', () => {
  it('round-trips a value longer than one chunk and never writes a piece over the limit', async () => {
    const backend = memoryStore();
    const store = chunked(backend);
    const value = 'x'.repeat(CHUNK_SIZE * 2 + 17);
    await store.setItem('sb-auth', value);
    assert.equal(await store.getItem('sb-auth'), value);
    for (const piece of backend.data.values()) assert.ok(piece.length <= CHUNK_SIZE);
  });

  it('drops stale pieces when a shorter value replaces a longer one', async () => {
    const backend = memoryStore();
    const store = chunked(backend);
    await store.setItem('k', 'y'.repeat(CHUNK_SIZE * 3));
    await store.setItem('k', 'short');
    assert.equal(await store.getItem('k'), 'short');
    assert.equal(backend.data.size, 2);
  });

  it('removes every piece', async () => {
    const backend = memoryStore();
    const store = chunked(backend);
    await store.setItem('k', 'z'.repeat(CHUNK_SIZE + 1));
    await store.removeItem('k');
    assert.equal(await store.getItem('k'), null);
    assert.equal(backend.data.size, 0);
  });

  it('treats a missing piece as signed out instead of returning half a session', async () => {
    const backend = memoryStore();
    const store = chunked(backend);
    await store.setItem('k', 'q'.repeat(CHUNK_SIZE * 2));
    backend.data.delete('k.1');
    assert.equal(await store.getItem('k'), null);
  });

  it('keeps an empty string as a value', async () => {
    const store = chunked(memoryStore());
    await store.setItem('k', '');
    assert.equal(await store.getItem('k'), '');
  });
});

describe('secureWithLegacy', () => {
  it('moves a session from the old store into the secure one on first read', async () => {
    const secure = memoryStore();
    const legacy = memoryStore();
    legacy.data.set('session', 'token');
    const store = secureWithLegacy(secure, legacy);
    assert.equal(await store.getItem('session'), 'token');
    assert.equal(secure.data.get('session'), 'token');
    assert.equal(legacy.data.has('session'), false);
  });

  it('writes only to the secure store and clears the old copy', async () => {
    const secure = memoryStore();
    const legacy = memoryStore();
    legacy.data.set('session', 'old');
    const store = secureWithLegacy(secure, legacy);
    await store.setItem('session', 'new');
    assert.equal(secure.data.get('session'), 'new');
    assert.equal(legacy.data.has('session'), false);
  });

  it('falls back to the old store when the secure one fails, so the user stays signed in', async () => {
    const legacy = memoryStore();
    const store = secureWithLegacy(failing, legacy);
    await store.setItem('session', 'token');
    assert.equal(await store.getItem('session'), 'token');
  });

  it('keeps the value readable when the move itself fails', async () => {
    const secure: KeyValueStore = { ...memoryStore(), setItem: failing.setItem };
    const legacy = memoryStore();
    legacy.data.set('session', 'token');
    const store = secureWithLegacy(secure, legacy);
    assert.equal(await store.getItem('session'), 'token');
    assert.equal(legacy.data.get('session'), 'token');
  });

  it('removes from both stores, even if one throws', async () => {
    const legacy = memoryStore();
    legacy.data.set('session', 'token');
    await secureWithLegacy(failing, legacy).removeItem('session');
    assert.equal(legacy.data.has('session'), false);
  });
});

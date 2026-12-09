/**
 * Where the signed-in session is kept on the phone.
 *
 * The session holds the refresh token, which is enough to act as the user, so it belongs in the iOS Keychain or
 * Android Keystore (`expo-secure-store`) and not in plain AsyncStorage. This module is pure: both stores are passed
 * in, so the rules are tested without React Native.
 *
 *  - Chunking: a session is a few kB, and some platforms limit one secure value to about 2 kB, so it is split.
 *  - Migration: a session left in the old store is moved to the secure one on first read, then deleted from the old one.
 *  - Fallback: if the secure store fails (an unsupported device or a locked Keychain), the old store is used for that
 *    call rather than signing the user out. Web has no secure store and uses the old store only.
 */

export interface KeyValueStore {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

/** Well under the ~2 kB single-value limit some platforms apply. */
export const CHUNK_SIZE = 1800;

const countKey = (key: string) => `${key}.n`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;

/** Splits one value over several keys, so a long session fits any backend. */
export function chunked(backend: KeyValueStore, size = CHUNK_SIZE): KeyValueStore {
  const clear = async (key: string) => {
    const count = Number(await backend.getItem(countKey(key)));
    if (Number.isInteger(count) && count > 0) {
      for (let index = 0; index < count; index += 1) await backend.removeItem(chunkKey(key, index));
    }
    await backend.removeItem(countKey(key));
  };

  return {
    async getItem(key) {
      const count = Number(await backend.getItem(countKey(key)));
      if (!Number.isInteger(count) || count < 1) return null;
      let value = '';
      for (let index = 0; index < count; index += 1) {
        const part = await backend.getItem(chunkKey(key, index));
        // A missing piece means a write was cut short. Treat it as signed out rather than hand back half a session.
        if (part === null) return null;
        value += part;
      }
      return value;
    },
    async setItem(key, value) {
      await clear(key);
      const parts = Math.max(1, Math.ceil(value.length / size));
      for (let index = 0; index < parts; index += 1) {
        await backend.setItem(chunkKey(key, index), value.slice(index * size, (index + 1) * size));
      }
      // Written last, so a reader never sees a count that points at pieces that are not there yet.
      await backend.setItem(countKey(key), String(parts));
    },
    removeItem: clear,
  };
}

/** The secure store first, with a one-time move from the old store and a fallback when the secure one fails. */
export function secureWithLegacy(secure: KeyValueStore, legacy: KeyValueStore): KeyValueStore {
  return {
    async getItem(key) {
      try {
        const value = await secure.getItem(key);
        if (value !== null) return value;
      } catch {
        return legacy.getItem(key);
      }
      const old = await legacy.getItem(key);
      if (old === null) return null;
      try {
        await secure.setItem(key, old);
        await legacy.removeItem(key);
      } catch {
        // Could not move it. It stays where it was and the next read tries again.
      }
      return old;
    },
    async setItem(key, value) {
      try {
        await secure.setItem(key, value);
      } catch {
        await legacy.setItem(key, value);
        return;
      }
      await legacy.removeItem(key);
    },
    async removeItem(key) {
      await Promise.allSettled([secure.removeItem(key), legacy.removeItem(key)]);
    },
  };
}

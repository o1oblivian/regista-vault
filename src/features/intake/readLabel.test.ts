import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readLabelText } from './readLabel';

const never = <T>() => new Promise<T>(() => undefined);

test('reads the text from one still', async () => {
  const seen: string[] = [];
  const text = await readLabelText(
    async () => ({ uri: 'file:///frame.jpg' }),
    async (uri) => {
      seen.push(uri);
      return '  Saucony\nS101835-1003\n';
    }
  );
  assert.equal(text, 'Saucony\nS101835-1003');
  assert.deepEqual(seen, ['file:///frame.jpg']);
});

test('gives an empty string when the camera returns no photo', async () => {
  let recognized = false;
  const recognize = async () => {
    recognized = true;
    return 'text';
  };
  assert.equal(await readLabelText(async () => null, recognize), '');
  assert.equal(await readLabelText(async () => ({}), recognize), '');
  assert.equal(recognized, false);
});

test('gives an empty string, not an error, when the photo or the reading fails', async () => {
  assert.equal(
    await readLabelText(async () => { throw new Error('camera busy'); }, async () => 'text'),
    ''
  );
  assert.equal(
    await readLabelText(async () => ({ uri: 'file:///a.jpg' }), async () => { throw new Error('no reader'); }),
    ''
  );
});

test('stops waiting for a camera that never answers', async () => {
  const started = Date.now();
  assert.equal(await readLabelText(() => never(), async () => 'text', 40), '');
  assert.ok(Date.now() - started < 1000);
});

test('stops waiting for a reader that never answers', async () => {
  assert.equal(await readLabelText(async () => ({ uri: 'file:///a.jpg' }), () => never(), 40), '');
});

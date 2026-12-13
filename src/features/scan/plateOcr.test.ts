import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parsePlateReaderMessage } from './plateOcr';

describe('parsePlateReaderMessage', () => {
  it('keeps a ready signal, the text, and a failure', () => {
    assert.deepEqual(parsePlateReaderMessage('{"type":"ready"}'), { type: 'ready' });
    assert.deepEqual(parsePlateReaderMessage('{"type":"text","text":"Model 14-dy0174TU"}'), {
      type: 'text',
      text: 'Model 14-dy0174TU',
    });
    assert.deepEqual(parsePlateReaderMessage('{"type":"error","message":"down"}'), { type: 'error', message: 'down' });
  });

  it('ignores anything that is not a reader message', () => {
    assert.equal(parsePlateReaderMessage(''), null);
    assert.equal(parsePlateReaderMessage('{'), null);
    assert.equal(parsePlateReaderMessage('{"type":"other"}'), null);
    assert.deepEqual(parsePlateReaderMessage('{"type":"text"}'), { type: 'text', text: '' });
  });
});

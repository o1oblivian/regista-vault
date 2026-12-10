import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  describeLabelRead,
  labelScanProblem,
  readLabelText,
  type LabelRead,
} from './readLabel';

const never = <T>() => new Promise<T>(() => undefined);
const SHOE = 'PROGRID OMNI 9\nS101835-1003\nSaucony\nPO84700637748';

const read = (overrides: Partial<LabelRead>): LabelRead => ({
  status: 'read',
  text: SHOE,
  photoMs: 800,
  ocrMs: 400,
  ...overrides,
});

describe('readLabelText', () => {
  it('reads the text from one still and times both stages', async () => {
    const seen: string[] = [];
    const result = await readLabelText(
      async () => ({ uri: 'file:///frame.jpg' }),
      async (uri) => {
        seen.push(uri);
        return '  Saucony\nS101835-1003\n';
      }
    );
    assert.equal(result.status, 'read');
    assert.equal(result.text, 'Saucony\nS101835-1003');
    assert.deepEqual(seen, ['file:///frame.jpg']);
    assert.ok(result.photoMs >= 0 && result.ocrMs >= 0);
  });

  it('says "empty" when the photo had no text in it, so it is not mistaken for a camera failure', async () => {
    const result = await readLabelText(async () => ({ uri: 'file:///a.jpg' }), async () => '  \n ');
    assert.equal(result.status, 'empty');
    assert.equal(result.text, '');
  });

  it('says "no-photo" when the camera answers without a photo, and never calls the reader', async () => {
    let recognized = false;
    const recognize = async () => {
      recognized = true;
      return 'text';
    };
    assert.equal((await readLabelText(async () => null, recognize)).status, 'no-photo');
    assert.equal((await readLabelText(async () => ({}), recognize)).status, 'no-photo');
    assert.equal(recognized, false);
  });

  it('says "photo-failed" when the camera throws, as it does when the preview is rebuilt mid-capture', async () => {
    const result = await readLabelText(
      async () => {
        throw new Error('Image capture failed: camera closed');
      },
      async () => 'text'
    );
    assert.equal(result.status, 'photo-failed');
    assert.match(result.detail ?? '', /camera closed/);
  });

  it('says "read-failed" when the text reader throws', async () => {
    const result = await readLabelText(
      async () => ({ uri: 'file:///a.jpg' }),
      async () => {
        throw new Error('no reader');
      }
    );
    assert.equal(result.status, 'read-failed');
    assert.equal(result.text, '');
  });

  it('stops waiting for a camera that never answers', async () => {
    const started = Date.now();
    const result = await readLabelText(() => never(), async () => 'text', { photoMs: 40 });
    assert.equal(result.status, 'photo-failed');
    assert.match(result.detail ?? '', /timed out/i);
    assert.ok(Date.now() - started < 1000);
  });

  it('stops waiting for a reader that never answers', async () => {
    const result = await readLabelText(async () => ({ uri: 'file:///a.jpg' }), () => never(), { ocrMs: 40 });
    assert.equal(result.status, 'read-failed');
    assert.match(result.detail ?? '', /timed out/i);
  });
});

describe('labelScanProblem', () => {
  it('says nothing when the label gave the form a model, serial or batch number', () => {
    assert.equal(labelScanProblem(read({})), undefined);
    assert.equal(labelScanProblem(read({ text: 'Model DHP486Z' })), undefined);
  });

  it('tells the person when the photo had no text in it', () => {
    const message = labelScanProblem(read({ status: 'empty', text: '' }));
    assert.match(message ?? '', /no text could be read/i);
    assert.match(message ?? '', /closer/i);
  });

  it('tells the person when text came back but held nothing the form can use', () => {
    const message = labelScanProblem(read({ text: 'the quick brown fox\nsale 50% off' }));
    assert.match(message ?? '', /no model, serial or batch number/i);
  });

  it('tells the person when the camera or the reader failed, and that the barcode was still used', () => {
    for (const status of ['no-photo', 'photo-failed'] as const) {
      assert.match(labelScanProblem(read({ status, text: '' })) ?? '', /could not photograph/i);
    }
    assert.match(labelScanProblem(read({ status: 'read-failed', text: '' })) ?? '', /text reader could not read/i);
    assert.match(labelScanProblem(read({ status: 'read-failed', text: '' })) ?? '', /barcode was still used/i);
  });
});

describe('describeLabelRead', () => {
  it('logs the status, timings and what was parsed', () => {
    const line = describeLabelRead(read({}));
    assert.match(line, /^\[scan\] label status=read /);
    assert.match(line, /photo=800ms/);
    assert.match(line, /ocr=400ms/);
    assert.match(line, /model=S101835-1003/);
    assert.match(line, /batch=PO84700637748/);
  });

  it('logs the reason for a failure', () => {
    const line = describeLabelRead(read({ status: 'photo-failed', text: '', detail: 'camera closed' }));
    assert.match(line, /status=photo-failed/);
    assert.match(line, /chars=0/);
    assert.match(line, /detail=camera closed/);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  describeLabelRead,
  LABEL_UNAVAILABLE_NOTE,
  labelScanProblem,
  readLabelText,
  readLabelWithRetry,
  scanFieldWarning,
  scanNotice,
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

describe('readLabelWithRetry', () => {
  const noWait = async () => undefined;

  /** A camera that hands out numbered photos and a reader that answers from a script, one answer per photo. */
  function scripted(answers: (string | Error)[]) {
    let shots = 0;
    let reads = 0;
    return {
      takeStill: async () => ({ uri: `file:///frame-${(shots += 1)}.jpg` }),
      recognize: async () => {
        const next = answers[Math.min(reads, answers.length - 1)] ?? '';
        reads += 1;
        if (next instanceof Error) throw next;
        return next;
      },
      count: () => ({ shots, reads }),
    };
  }

  it('reads once when the first photo already names the unit', async () => {
    const camera = scripted([SHOE]);
    const result = await readLabelWithRetry(camera.takeStill, camera.recognize, { wait: noWait });
    assert.equal(result.status, 'read');
    assert.deepEqual(camera.count(), { shots: 1, reads: 1 });
  });

  it('takes a second photo when the first was blurred to nothing, and uses it', async () => {
    const camera = scripted(['', SHOE]);
    const result = await readLabelWithRetry(camera.takeStill, camera.recognize, { wait: noWait });
    assert.equal(result.status, 'read');
    assert.equal(result.text, SHOE);
    assert.deepEqual(camera.count(), { shots: 2, reads: 2 });
  });

  it('retries when the first photo had words but nothing that names the unit', async () => {
    const camera = scripted(['SALE TODAY', SHOE]);
    const result = await readLabelWithRetry(camera.takeStill, camera.recognize, { wait: noWait });
    assert.equal(result.text, SHOE);
  });

  it('keeps the first read when the second is worse', async () => {
    const camera = scripted(['Saucony Originals', '']);
    const result = await readLabelWithRetry(camera.takeStill, camera.recognize, { wait: noWait });
    assert.equal(result.text, 'Saucony Originals');
  });

  it('does not retry a text reader that failed, and never more than the attempts it is given', async () => {
    const broken = scripted([new Error('reader missing')]);
    const failed = await readLabelWithRetry(broken.takeStill, broken.recognize, { wait: noWait });
    assert.equal(failed.status, 'read-failed');
    assert.deepEqual(broken.count(), { shots: 1, reads: 1 });

    const blank = scripted(['']);
    const empty = await readLabelWithRetry(blank.takeStill, blank.recognize, { attempts: 3, wait: noWait });
    assert.equal(empty.status, 'empty');
    assert.deepEqual(blank.count(), { shots: 3, reads: 3 });
  });

  it('starts no new photo once the scan has already waited too long', async () => {
    const camera = scripted(['']);
    const result = await readLabelWithRetry(camera.takeStill, camera.recognize, { budgetMs: -1, wait: noWait });
    assert.equal(result.status, 'empty');
    assert.deepEqual(camera.count(), { shots: 1, reads: 1 });
  });

  it('pauses between photos so the focus can settle', async () => {
    const waits: number[] = [];
    const camera = scripted(['', SHOE]);
    await readLabelWithRetry(camera.takeStill, camera.recognize, {
      settleMs: 123,
      wait: async (ms) => {
        waits.push(ms);
      },
    });
    assert.deepEqual(waits, [123]);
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

describe('scanFieldWarning', () => {
  const filled = {
    name: 'Saucony Progrid Omni 9',
    brand: 'Saucony',
    modelNumber: 'S101835-1003',
    serialNumber: 'PO84700637748',
    barcode: '195019541177',
  };

  it('says nothing once the name, brand, model and serial are filled', () => {
    assert.equal(scanFieldWarning(filled), undefined);
  });

  it('does not claim the label was unreadable, or that no serial was found, when those were resolved', () => {
    const message = scanFieldWarning({ ...filled, brand: '' });
    assert.equal(message, 'No brand was read from the label.');
    assert.doesNotMatch(message ?? '', /no text could be read/i);
    assert.doesNotMatch(message ?? '', /no model, serial or batch/i);
  });

  it('names only the serial when a barcode lookup already filled the name, brand and model', () => {
    const message = scanFieldWarning({
      name: 'Armani Beauty Stronger With You Absolutely Parfum',
      brand: 'Armani Beauty',
      modelNumber: '260662',
      barcode: '3614273336383',
    });
    assert.equal(message, 'No serial number was read from the label.');
    assert.doesNotMatch(message ?? '', /no text could be read/i);
    assert.doesNotMatch(message ?? '', /no model, serial or batch/i);
  });

  it('names only the fields that are still empty', () => {
    assert.equal(
      scanFieldWarning({ name: 'Progrid Omni 9', barcode: '195019541177' }),
      'No brand, model number or serial number was read from the label.'
    );
    assert.equal(
      scanFieldWarning({ ...filled, serialNumber: '' }),
      'No serial number was read from the label.'
    );
  });

  it('says the label could not be read only when nothing was resolved, barcode included', () => {
    assert.match(scanFieldWarning({}) ?? '', /no text could be read/i);
    assert.doesNotMatch(scanFieldWarning({ barcode: '195019541177' }) ?? '', /no text could be read/i);
  });
});

describe('scanNotice', () => {
  it('says the build has no text reader instead of claiming the label came back empty', () => {
    const message = scanNotice(
      { barcode: '195019541177', name: 'Saucony Progrid Omni 9' },
      { ocrAvailable: false }
    );
    assert.equal(message, LABEL_UNAVAILABLE_NOTE);
    assert.doesNotMatch(message, /no text could be read/i);
    assert.doesNotMatch(message, /no model, serial or batch/i);
  });

  it('uses the field warning once a label was actually read', () => {
    assert.equal(
      scanNotice(
        { name: 'Progrid Omni 9', modelNumber: 'S101835-1003', serialNumber: 'PO84700637748', barcode: '195019541177' },
        { labelText: 'PROGRID OMNI 9', ocrAvailable: false }
      ),
      'No brand was read from the label.'
    );
  });

  it('says nothing when the label and the lookup filled every field', () => {
    assert.equal(
      scanNotice(
        {
          name: 'Saucony Progrid Omni 9',
          brand: 'Saucony',
          modelNumber: 'S101835-1003',
          serialNumber: 'PO84700637748',
          barcode: '195019541177',
        },
        { labelText: 'PROGRID OMNI 9', ocrAvailable: false }
      ),
      undefined
    );
  });

  describe('what the catalog said about the code', () => {
    const labelled = { labelText: 'PROGRID OMNI 9', ocrAvailable: true } as const;

    it('says plainly that no catalog lists the code when nothing else named the item', () => {
      const message = scanNotice({ barcode: '195022042784' }, {
        ...labelled,
        lookup: { code: '195022042784', status: 'not-found' },
      });
      assert.equal(
        message,
        '195022042784 was read, but no product catalog lists it. No name, brand, model number or serial number was read from the label.'
      );
    });

    it('stays quiet about a catalog miss once the label named the item', () => {
      const message = scanNotice(
        { name: 'Progrid Omni 9', brand: 'Saucony', modelNumber: 'S101835-1003', serialNumber: 'PO84700637748', barcode: '195022042784' },
        { ...labelled, lookup: { code: '195022042784', status: 'not-found' } }
      );
      assert.equal(message, undefined);
    });

    it('tells the person to retry when the catalog was busy, instead of calling the code unknown', () => {
      const message = scanNotice({ barcode: '9321001160571' }, {
        ...labelled,
        lookup: { code: '9321001160571', status: 'busy' },
      });
      assert.match(message ?? '', /catalog is busy/);
      assert.match(message ?? '', /Scan it again/);
      assert.doesNotMatch(message ?? '', /no product catalog lists it/);
    });

    it('tells the person to check the connection when the catalog could not be reached', () => {
      const message = scanNotice({ barcode: '9321001160571' }, {
        ...labelled,
        lookup: { code: '9321001160571', status: 'unreachable' },
      });
      assert.match(message ?? '', /could not be reached/);
      assert.match(message ?? '', /Check the connection/);
    });

    it('keeps the busy notice even when the label named the item, since the catalog data is missing', () => {
      const message = scanNotice(
        { name: 'Infrared Heat Lamp', brand: 'HPM', modelNumber: 'L275HLES', serialNumber: 'B1', barcode: '9321001160571' },
        { ...labelled, lookup: { code: '9321001160571', status: 'busy' } }
      );
      assert.match(message ?? '', /catalog is busy/);
    });

    it('says nothing when the catalog found the code and the form is full', () => {
      assert.equal(
        scanNotice(
          { name: 'Armani Code', brand: 'Armani', modelNumber: 'AC-100', serialNumber: 'X1', barcode: '3614273336383' },
          { ...labelled, lookup: { code: '3614273336383', status: 'found' } }
        ),
        undefined
      );
    });

    it('puts the catalog result before the label advice', () => {
      const message = scanNotice({ barcode: '195022042784' }, {
        labelText: '',
        ocrAvailable: false,
        lookup: { code: '195022042784', status: 'not-found' },
      });
      const catalog = (message ?? '').indexOf('no product catalog lists it');
      const label = (message ?? '').indexOf(LABEL_UNAVAILABLE_NOTE);
      assert.ok(catalog >= 0 && label > catalog);
      assert.match(message ?? '', /Enter the name below\.$/);
    });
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

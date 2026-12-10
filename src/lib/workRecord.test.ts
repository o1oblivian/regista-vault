import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { attachmentsForWork, isWorkAttachment, workAttachmentTitle } from './workRecord';

const doc = (title: string, kind = 'other') => ({ kind, title });

describe('workAttachmentTitle', () => {
  it('names the work and the day, and numbers further files', () => {
    assert.equal(workAttachmentTitle('Repair', '2026-12-10'), 'Repair record · 10 Dec 2026');
    assert.equal(workAttachmentTitle('Repair', '2026-12-10', 1), 'Repair record · 10 Dec 2026 (2)');
    assert.equal(workAttachmentTitle('Calibration', '2026-01-05', 2), 'Calibration record · 5 Jan 2026 (3)');
  });
});

describe('isWorkAttachment', () => {
  it('recognises files attached to logged work, and nothing else', () => {
    assert.equal(isWorkAttachment(doc('Repair record · 10 Dec 2026')), true);
    assert.equal(isWorkAttachment(doc('Service record · 1 Jan 2026 (2)')), true);
    assert.equal(isWorkAttachment(doc('Owner manual')), false);
    assert.equal(isWorkAttachment(doc('Repair record · 10 Dec 2026', 'manual')), false);
    assert.equal(isWorkAttachment(doc('Receipt', 'receipt')), false);
  });
});

describe('attachmentsForWork', () => {
  const documents = [
    doc('Repair record · 10 Dec 2026'),
    doc('Repair record · 10 Dec 2026 (2)'),
    doc('Repair record · 11 Dec 2026'),
    doc('Service record · 10 Dec 2026'),
    doc('Manual'),
  ];

  it('finds the files for one piece of work by kind and day', () => {
    assert.deepEqual(
      attachmentsForWork(documents, 'Repair', '2026-12-10').map((d) => d.title),
      ['Repair record · 10 Dec 2026', 'Repair record · 10 Dec 2026 (2)']
    );
    assert.equal(attachmentsForWork(documents, 'Service', '2026-12-10').length, 1);
    assert.equal(attachmentsForWork(documents, 'Calibration', '2026-12-10').length, 0);
  });

  it('returns nothing for work that is not one of the logged kinds', () => {
    assert.deepEqual(attachmentsForWork(documents, 'Routine service', '2026-12-10'), []);
  });
});

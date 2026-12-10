import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeBackupMoment, describeBackupResult, describeBackupTime } from './backupCopy';

describe('backup result', () => {
  const clean = { items: 50, filesSaved: 10, filesMissing: 0, filesFailed: 0, fileError: null };

  it('says plainly what is saved when nothing is wrong', () => {
    const { title, message } = describeBackupResult(clean);
    assert.equal(title, 'Backed up');
    assert.equal(message, '50 items saved.\n10 receipt and warranty files saved.\nItem photos are not included. They stay on this phone.');
  });

  it('still reports files saved on an earlier run, rather than going quiet', () => {
    assert.match(describeBackupResult({ ...clean, filesSaved: 10 }).message, /10 receipt and warranty files saved/);
  });

  it('explains files that are gone from the phone and what to do', () => {
    const { title, message } = describeBackupResult({ ...clean, filesMissing: 66 });
    assert.equal(title, 'Backed up, with gaps');
    assert.match(message, /66 files are recorded but no longer on this phone, so they could not be saved/);
    assert.match(message, /attach the files again/);
  });

  it('uses singular words for one item and one file', () => {
    const { message } = describeBackupResult({ items: 1, filesSaved: 1, filesMissing: 1, filesFailed: 1, fileError: 'offline' });
    assert.match(message, /^1 item saved\.\n1 receipt or warranty file saved\./);
    assert.match(message, /1 file is recorded but no longer on this phone, so it could not be saved/);
    assert.match(message, /1 file could not be uploaded \(offline\)\. Back up again to retry\./);
  });
});

describe('backup time', () => {
  it('says today with a clock time', () => {
    const at = Date.parse('2026-12-07T14:25:00');
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    assert.equal(describeBackupTime(at, Date.parse('2026-12-07T16:00:00')), `Last backup: Today at ${time}`);
    assert.equal(describeBackupMoment(at, Date.parse('2026-12-07T16:00:00')), `Today at ${time}`);
  });

  it('says yesterday, then a date', () => {
    const at = Date.parse('2026-12-06T09:05:00');
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    assert.equal(describeBackupTime(at, Date.parse('2026-12-07T16:00:00')), `Last backup: Yesterday at ${time}`);
    assert.match(describeBackupTime(at, Date.parse('2026-12-09T16:00:00')), /^Last backup: 6 Dec 2026 at /);
  });
});

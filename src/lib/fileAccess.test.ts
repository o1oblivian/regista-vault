import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fileAccessRefused } from './fileAccess';

describe('file access refusal', () => {
  it('recognises the permission line the new file API appends under the rejection', () => {
    const error = new Error(
      "Call to function 'FileSystemFile.bytes' has been rejected.\n→ Caused by: Missing 'READ' permission for accessing the file."
    );
    assert.equal(fileAccessRefused(error), true);
    assert.equal(fileAccessRefused(new Error("Location 'file:///cache/DocumentPicker/receipt.pdf' isn't readable.")), true);
    assert.equal(fileAccessRefused(new Error('Disk full')), false);
  });
});

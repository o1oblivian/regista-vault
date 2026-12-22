import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { confirmExportPdf, setExportPdfPreview } from './previewExportPdf';

describe('export PDF preview', () => {
  it('continues as a share when the preview host is not mounted', async () => {
    setExportPdfPreview(null);
    assert.equal(await confirmExportPdf({ title: 'Records pack', html: '<p>Pack</p>', canShare: true }), 'share');
  });

  it('falls back to print when there is no file to share and no preview host', async () => {
    setExportPdfPreview(null);
    assert.equal(await confirmExportPdf({ title: 'Tax summary', html: '<p>Summary</p>', canShare: false }), 'print');
  });

  it('waits for the choice made in the preview', async () => {
    setExportPdfPreview(async () => 'cancel');
    assert.equal(await confirmExportPdf({ title: 'Records pack', html: '<p>Pack</p>', canShare: true }), 'cancel');
    setExportPdfPreview(null);
  });
});

/**
 * v8: a bin for documents as well as items.
 *
 * `deleted_at` is set when a single document is deleted from an item or the Vault and cleared when it is
 * restored. A null value means the document is live. The file stays on the device until the document is
 * deleted for good from the bin (or its 30 days run out), so a mistake is never final.
 */
export const MIGRATION_V8 = `
ALTER TABLE documents ADD COLUMN deleted_at INTEGER;
CREATE INDEX idx_documents_deleted ON documents (deleted_at);
`;

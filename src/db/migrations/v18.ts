/**
 * v18: the owner's extended warranty, kept apart from the basic end date.
 * The flag is 0 until they turn it on. The note is whatever they typed, and is cleared when the flag is off.
 */
export const MIGRATION_V18 = `
ALTER TABLE assets ADD COLUMN extended_warranty INTEGER NOT NULL DEFAULT 0;
ALTER TABLE assets ADD COLUMN extended_warranty_note TEXT;
`;

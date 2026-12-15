/**
 * An item name as it is kept: trimmed, and with a first letter that is a capital when it was typed in lowercase
 * ("breville barista express" becomes "Breville barista express"). A first word that already has a capital inside it
 * is a brand that is written that way on purpose ("iPhone 15", "eBike", "mSATA drive"), so it is left exactly as typed.
 * Only the first letter changes: the rest of the name is the owner's.
 */
export function capitalizeItemName(name: string): string {
  const trimmed = name.trim();
  const first = trimmed.charAt(0);
  if (first === '' || first === first.toUpperCase()) return trimmed;
  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  if (/[A-Z]/.test(firstWord)) return trimmed;
  return first.toUpperCase() + trimmed.slice(1);
}

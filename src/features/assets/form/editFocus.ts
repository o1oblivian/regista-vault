/** A field or section Edit item can open directly from an Item detail row. */
export const EDIT_FOCUS_TARGETS = [
  'name',
  'secondName',
  'category',
  'price',
  'location',
  'serialNumber',
  'warrantyProvider',
  'notes',
  'service',
  'tax',
] as const;

export type EditFocus = (typeof EDIT_FOCUS_TARGETS)[number];

const TEXT_TARGETS = new Set<EditFocus>([
  'name',
  'secondName',
  'price',
  'location',
  'serialNumber',
  'warrantyProvider',
  'notes',
  'service',
]);

/** Route param to a known target. Anything else leaves Edit item at the top. */
export function parseEditFocus(value: string | string[] | undefined): EditFocus | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  return (EDIT_FOCUS_TARGETS as readonly string[]).includes(raw) ? (raw as EditFocus) : undefined;
}

/** Which closed sections have to be open before their field can be measured or focused. */
export function editFocusOpens(
  focus: EditFocus | undefined
): { identity: boolean; warranty: boolean; service: boolean; tax: boolean } {
  return {
    identity: focus === 'serialNumber',
    warranty: focus === 'warrantyProvider',
    service: focus === 'notes' || focus === 'service',
    tax: focus === 'tax',
  };
}

/** Category chips scroll into view and have no text input to focus. */
export function focusesText(focus: EditFocus): boolean {
  return TEXT_TARGETS.has(focus);
}

/**
 * Proof lines that open Edit item.
 * "Note who provides the warranty." opens Warranty and lands on its Provider field.
 * "Record the serial number." opens Brand, model & serial and lands on the serial field.
 */
export function focusForProofPrompt(key: 'serial' | 'provider'): EditFocus {
  return key === 'serial' ? 'serialNumber' : 'warrantyProvider';
}

export function editItemParams(id: string, focus?: EditFocus): { id: string; focus?: EditFocus } {
  return focus ? { id, focus } : { id };
}

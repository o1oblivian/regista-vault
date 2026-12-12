import { WARRANTY_LEAD_DAYS } from './reminderPlan';
import { sanitizeOffsets } from './reminderSchedule';

/** Days the item sheet offers for a warranty reminder. The standard set is 14 and 3. */
export const WARRANTY_DAY_CHOICES = [14, 7, 3, 1] as const;

export function standardWarrantyLeads(): number[] {
  return [...WARRANTY_LEAD_DAYS];
}

export function isStandardWarrantyLeads(leads: readonly number[]): boolean {
  return leads.length === WARRANTY_LEAD_DAYS.length && leads.every((lead, index) => lead === WARRANTY_LEAD_DAYS[index]);
}

function readJson(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Per item, only a set of days that differs from 14 and 3. Anything else is left out. */
export function parseWarrantyReminderLeads(raw: string | null | undefined): Record<string, number[]> {
  const data = readJson(raw);
  const leads: Record<string, number[]> = {};
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return leads;
  for (const [assetId, value] of Object.entries(data)) {
    const offsets = sanitizeOffsets(value);
    if (offsets && !isStandardWarrantyLeads(offsets)) leads[assetId] = offsets;
  }
  return leads;
}

export function warrantyLeadsFor(saved: Readonly<Record<string, readonly number[]>> | undefined, assetId: string): number[] {
  return saved?.[assetId] ? [...saved[assetId]] : standardWarrantyLeads();
}

/** Turns one offered day on or off. The last remaining day stays on, and the result is largest-first. */
export function toggleWarrantyLead(current: readonly number[], day: number): number[] {
  const next = current.includes(day) ? current.filter((lead) => lead !== day) : [...current, day];
  return sanitizeOffsets(next) ?? [...current];
}

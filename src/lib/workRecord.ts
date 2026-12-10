import { formatShortDate } from './dates';

/** The kinds of work a one-tap log offers. "Calibration" and "Inspection" matter most to trades and studios. */
export const SERVICE_KINDS = ['Service', 'Calibration', 'Inspection', 'Repair'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

const MARK = ' record · ';

interface TitledDocument {
  kind: string;
  title: string;
}

/**
 * The title a file attached to a piece of work is saved under, for example "Repair record · 10 Dec 2026". A second file
 * for the same work gets " (2)", and so on. The title is what ties the file to the work in the service history.
 */
export function workAttachmentTitle(kind: ServiceKind, doneOn: string, index: number = 0): string {
  const base = `${kind}${MARK}${formatShortDate(doneOn)}`;
  return index > 0 ? `${base} (${index + 1})` : base;
}

/**
 * True for a receipt, certificate or report attached to logged work. These are filed with the item's documents but are not
 * its proof of purchase, warranty card, manual or policy, so the proof checklist ignores them.
 */
export function isWorkAttachment(document: TitledDocument): boolean {
  return document.kind === 'other' && SERVICE_KINDS.some((kind) => document.title.startsWith(`${kind}${MARK}`));
}

/** The files attached to one piece of work, in the order they were added. */
export function attachmentsForWork<T extends TitledDocument>(documents: readonly T[], kind: string, doneOn: string): T[] {
  if (!SERVICE_KINDS.some((known) => known === kind)) return [];
  const base = workAttachmentTitle(kind as ServiceKind, doneOn);
  return documents.filter(
    (document) => isWorkAttachment(document) && (document.title === base || document.title.startsWith(`${base} (`))
  );
}

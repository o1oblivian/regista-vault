import type { AddDraft } from './draft';

/** What the scan or search found, passed along as route params (so every value is a string). */
export type GuidedParams = AddDraft & {
  /** The barcode that was scanned. */
  barcode?: string;
  /** One line saying who gives the warranty, when the manufacturer's term is known. */
  warrantyNote?: string;
  /** Read from a QR code on the plate, and written onto the item when it is saved. */
  serialNumber?: string;
};

import { findLabelFacts, type LabelFact } from '@/features/capture/extract/labelFacts';
import { findBrand, findModel, findSerial } from '@/features/capture/extract/parseDocumentText';

import { findBatch, findStyle, isCodeLine, solePlateCode } from './codes';
import { linesOf, rejoinSplits } from './lines';
import { type NameLine, candidatesFrom, nameLike, pickName, wholeProductName } from './names';

/**
 * What a printed product label says, read from its text. This is the second half of a scan: the barcode or QR
 * names the product in a catalog, and the label names this particular box or unit (its style number, its batch,
 * its serial). Nothing here is guessed from a list of brands. A field is set only when the label says it with a
 * keyword or a recognisable shape, and a brand is set only after a product search agrees with it.
 */
export interface LabelReading {
  /** A brand the label states outright (`Brand: Makita`). A logo word is only a candidate. */
  brand?: string;
  /** Words and lines that might be the brand's logo, to be checked against a search. Best guess first. */
  brandCandidates: string[];
  /** The product's own name as printed, in readable case: `Progrid Omni 9`. */
  name?: string;
  /** The style, model or SKU number: `S101835-1003`. */
  modelNumber?: string;
  /** A real serial number or IMEI, labelled as such. */
  serialNumber?: string;
  /** A purchase-order, lot or batch number: `PO84700637748`. */
  batch?: string;
  /** The other details the label states (IMEI, size, colour, rating, date), named as the category fields are. */
  facts?: LabelFact[];
}

/** Reads a label's text. Missing fields are simply absent. */
export function parseLabelText(rawText: string): LabelReading {
  const text = rejoinSplits(rawText);
  const reading: LabelReading = { brandCandidates: [] };
  if (text === '') return reading;

  const serial = findSerial(text);
  const batch = findBatch(text);
  const style = findStyle(text, [serial ?? '', batch ?? '']);
  const brand = findBrand(text);
  if (serial) reading.serialNumber = serial;
  if (batch) reading.batch = batch;
  if (style) reading.modelNumber = style;
  if (brand) reading.brand = brand;
  const facts = findLabelFacts(text);
  if (facts.length > 0) reading.facts = facts;

  const all = linesOf(text);
  const candidates: NameLine[] = [];
  all.forEach((line, index) => {
    const named = nameLike(line);
    if (named) candidates.push({ index, text: named });
  });
  const numbers = [serial ?? '', batch ?? '', style ?? ''];
  const name = pickName(
    candidates,
    all,
    all.map((line) => isCodeLine(line, numbers)),
    Boolean(serial || batch || style || brand)
  );
  if (name) reading.name = wholeProductName(name, style);
  reading.brandCandidates = candidatesFrom(
    candidates.map((line) => line.text),
    name,
    text
  );
  return reading;
}

/** Which number a photo pin is filling. The other number in the same photo is left alone. */
export type PlateField = 'model' | 'serial';

/**
 * The number that belongs in one field after a photo taken for that field.
 *
 * A labelled model stays a model and a labelled serial stays a serial, even when the photo shows both.
 * A photo that is only one code goes into the field the pin was on, because that focus is what the number is.
 */
export function numberForPlate(rawText: string, field: PlateField): string | undefined {
  const text = rejoinSplits(rawText);
  if (text === '') return undefined;
  const reading = parseLabelText(text);
  const statedModel = findModel(text);
  const statedSerial = findSerial(text);
  const lone = solePlateCode(text);

  if (lone) {
    if (field === 'model') {
      if (!statedModel && statedSerial && samePlate(lone, statedSerial)) return undefined;
      return (statedModel ?? lone).toUpperCase();
    }
    if (!statedSerial && statedModel && samePlate(lone, statedModel)) return undefined;
    return (statedSerial ?? lone).toUpperCase();
  }

  if (field === 'model') return reading.modelNumber;
  return statedSerial;
}

function samePlate(left: string, right: string): boolean {
  return left.toUpperCase() === right.toUpperCase();
}

/** True when the label names this unit: a model, a serial or a batch, or a stated brand with a product name. */
export function labelHasIdentity(reading: LabelReading): boolean {
  return Boolean(reading.modelNumber || reading.serialNumber || reading.batch || (reading.brand && reading.name));
}

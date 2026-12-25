import { findLabelFacts } from '../extract/labelFacts';
import { findBrand, findModel, findSerial } from '../extract/parseDocumentText';
import { agreed, factFromSpec, flat, type ItemFacts } from './itemFacts';

/** A rating or a size that ended up beside "Model" is not a model number. */
const RATING_SHAPE = /^\d[\d.,]*(?:[-/]\d[\d.,]*)?(?:v|w|kw|hz|a|ma|kg|g|l|ml)$/i;

/** Reads every line with the one below it, where a plate often prints the value, and keeps an answer only when all agree. */
function everywhere(lines: readonly string[], find: (text: string) => string | undefined): string | undefined {
  return agreed(lines.map((line, index) => find(`${line}\n${lines[index + 1] ?? ''}`)));
}

/** What the text of a rating plate clearly states. Anything unlabelled, or printed two ways, is left out. */
export function plateFacts(text: string): ItemFacts {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
  const facts: ItemFacts = {};

  // Headings side by side with both values underneath: which value is which cannot be told from the text.
  const sharedHeading = lines.some((line) => /\bmodel\b/i.test(line) && /\bserial\b|\bs\/n\b/i.test(line) && !/\d/.test(line));
  if (!sharedHeading) {
    const named = lines.some((line) => /\bmod(?:el)?\b/i.test(line));
    const model = everywhere(named ? lines.filter((line) => !/\bpart\s*(?:no|num)/i.test(line)) : lines, findModel);
    // A phone's IMEI has its own field and is not its serial number.
    const serial = everywhere(lines.filter((line) => !/\bimei\b/i.test(line)), findSerial);
    if (!model || !serial || flat(model) !== flat(serial)) {
      if (model && !RATING_SHAPE.test(model)) facts.modelNumber = model;
      if (serial) facts.serialNumber = serial;
    }
  }

  const brand = agreed(lines.map(findBrand));
  if (brand) facts.brand = brand;

  for (const { key, value } of findLabelFacts(text)) {
    if (key === 'Power (W)') facts.power = value;
    if (key === 'Voltage') facts.voltage = value;
    if (key === 'Manufacture date') facts.manufactureDate = value;
  }

  const rows = lines.map((line) => {
    const row = /^([^:]{3,40}):\s*(.+)$/.exec(line);
    return row ? factFromSpec(row[1] ?? '', row[2] ?? '') : {};
  });
  const capacity = agreed(rows.map((row) => row.capacity));
  const energyRating = agreed(rows.map((row) => row.energyRating));
  if (capacity) facts.capacity = capacity;
  if (energyRating) facts.energyRating = energyRating;
  return facts;
}

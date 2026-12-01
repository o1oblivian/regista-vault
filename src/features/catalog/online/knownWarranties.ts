import type { OnlineProduct } from './upcItemDb';

/** A manufacturer's published warranty for a product line, with where it comes from. */
export interface KnownWarranty {
  months: number;
  /** One line for the person: who gives the warranty and for how long. */
  note: string;
}

interface Rule extends KnownWarranty {
  brand: RegExp;
  /** Matched against the title and model together. Leave out to cover the whole brand. */
  line?: RegExp;
}

/**
 * Warranty terms the manufacturer publishes for a product line. No free barcode database carries warranty
 * data, so this is a short, checked list that grows over time; anything not listed falls back to the usual
 * period for its category. Entries are the standard consumer term: a longer or shorter one on the warranty
 * card always wins, which is why the app still asks to see the card.
 */
const RULES: readonly Rule[] = [
  {
    brand: /anker/i,
    // The LiFePO4 home and portable power stations carry Anker's 5-year term; smaller lithium-ion ones do not.
    line: /\b(f3800|f2600|c2000|c1000|c800|c300|solix[\s-]*90)\b/i,
    months: 60,
    note: 'Anker: 5-year limited warranty on SOLIX LiFePO4 power stations.',
  },
  {
    brand: /ninja/i,
    line: /blend\s?boss|blast|blender|foodi|creami|airfryer|air fryer/i,
    months: 12,
    note: 'SharkNinja: 1-year limited warranty on Ninja appliances.',
  },
];

/** The manufacturer's published warranty for a looked-up product, or null when none is on the list. */
export function findKnownWarranty(product: Pick<OnlineProduct, 'title' | 'brand' | 'model'>): KnownWarranty | null {
  const text = `${product.title} ${product.model}`;
  const rule = RULES.find((candidate) => {
    const brandText = `${product.brand} ${product.title}`;
    return candidate.brand.test(brandText) && (!candidate.line || candidate.line.test(text));
  });
  return rule ? { months: rule.months, note: rule.note } : null;
}

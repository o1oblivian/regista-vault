/**
 * Turns whatever a scanner read into a product barcode number, or null when it is not one. Barcodes arrive
 * as plain digits; QR codes on packaging may instead carry a GS1 Digital Link ("https://id.example/01/<gtin>")
 * or a web address with the number in a parameter. Anything else (a website, a Wi-Fi code) is not a product.
 */

const DIGITS = /^\d{8}$|^\d{12,14}$/;

function fromUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }

  // GS1 Digital Link: the GTIN follows the "01" application identifier in the path.
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments.indexOf('01');
  if (at !== -1 && DIGITS.test(segments[at + 1] ?? '')) return segments[at + 1];

  for (const name of ['gtin', 'ean', 'upc', 'barcode']) {
    const value = url.searchParams.get(name);
    if (value && DIGITS.test(value)) return value;
  }
  return null;
}

/** The product number in a scanned value, without leading zero padding beyond what the barcode carries. */
export function productCodeFromScan(scanned: string): string | null {
  const text = scanned.trim();
  if (DIGITS.test(text)) return text;
  return fromUrl(text);
}

/**
 * Text handling shared by every label parser: trimming OCR output, joining codes split across lines and cutting it into clean lines.
 */

const MAX_LABEL_CHARS = 3000;

/** Text an OCR pass produced, cut to a size the parsers can handle. */
export function trimLabelText(text: string): string {
  return text.replace(/\r/g, '').trim().slice(0, MAX_LABEL_CHARS);
}

/**
 * A code printed across two lines (`S` then `101835-1003`, or `S101835-` then `1003`) is one code. Joining it stops
 * the leftover letter being stuck on the end of the product name.
 */
export function rejoinSplits(text: string): string {
  return trimLabelText(text)
    .replace(/-\s*\n\s*/g, '-')
    .replace(/(^|\s)([A-Za-z])\s*\n\s*(\d)/g, '$1$2$3')
    .replace(/\b([A-Za-z])\s+(\d{5,}(?:-\d+)?|\d+-\d{3,})\b/g, '$1$2');
}

export function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

export const hasDigit = (value: string): boolean => /\d/.test(value);

export function edgeTrim(token: string): string {
  return token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
}

export function upper(value: string): string {
  return value.toUpperCase();
}

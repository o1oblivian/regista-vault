export type CsvCell = string | number | null | undefined;

/** Excel and Sheets run a cell as a formula when it starts with one of these, so text is defused. */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

function escapeCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return '';
  // Numbers are written as-is so a negative amount stays numeric; only free text is defused.
  let text = typeof cell === 'number' ? String(cell) : FORMULA_TRIGGER.test(cell) ? `'${cell}` : cell;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * Parses RFC 4180 CSV: quoted cells, doubled quotes, commas and line breaks inside quotes, CRLF or LF rows,
 * and a leading byte-order mark. Fully blank lines are skipped. A leading apostrophe added by `toCsv` to defuse
 * a formula is removed again, so an exported file imports back to the same values.
 */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let cellWasQuoted = false;

  const endCell = () => {
    row.push(/^'[=+\-@\t\r]/.test(cell) ? cell.slice(1) : cell);
    cell = '';
    cellWasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      inQuotes = true;
      cellWasQuoted = true;
    } else if (char === ',') {
      endCell();
    } else if (char === '\r' && text[i + 1] === '\n') {
      endRow();
      i++;
    } else if (char === '\n' || char === '\r') {
      endRow();
    } else {
      cell += char;
    }
  }
  if (cell !== '' || cellWasQuoted || row.length > 0) endRow();
  return rows;
}

/**
 * RFC 4180 CSV with CRLF line endings and a UTF-8 byte-order mark so Excel opens accented text correctly.
 * Text beginning with `=`, `+`, `-` or `@` is prefixed with an apostrophe to block CSV formula injection.
 */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')}\r\n`;
}

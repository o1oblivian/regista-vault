import { DOSSIER_COLORS as C } from '@/core/theme/palettes';
import { kindLabel } from '@/features/registry/registry';
import { formatShortDate, toIsoDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

import { PACK_DISCLAIMER } from '../disclaimers';
import { RECORD_CLASS_LABELS, recordClassLabel, workUseOf } from '../recordClass';
import { summarisePack, type PackItem, type PackReceipt } from './packItems';
import { valueSummaryHtml } from './packValueSummary';

/** Schedule rows that fit under the cover block on the first page, and on every later schedule page. */
export const ROWS_FIRST_PAGE = 10;
export const ROWS_NEXT_PAGE = 14;

function esc(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Splits the schedule rows across pages: a shorter first page (it carries the cover), then full pages. */
export function chunkRows<T>(rows: readonly T[]): T[][] {
  if (rows.length === 0) return [[]];
  const pages: T[][] = [rows.slice(0, ROWS_FIRST_PAGE)];
  for (let index = ROWS_FIRST_PAGE; index < rows.length; index += ROWS_NEXT_PAGE) {
    pages.push(rows.slice(index, index + ROWS_NEXT_PAGE));
  }
  return pages;
}

interface ReceiptPage {
  item: PackItem['asset'];
  receipt: PackReceipt;
  /** 1-based position among the receipt pages. */
  number: number;
}

function receiptPages(items: readonly PackItem[]): ReceiptPage[] {
  const pages: Omit<ReceiptPage, 'number'>[] = [];
  for (const { asset, receipts } of items) {
    for (const receipt of receipts) if (receipt.dataUri) pages.push({ item: asset, receipt });
  }
  return pages.map((page, index) => ({ ...page, number: index + 1 }));
}

function receiptCell({ receipts }: PackItem): string {
  if (receipts.length === 0) return `<div class="strong">None</div><div class="sub clip">Not on file</div>`;
  const missing = receipts.filter((receipt) => receipt.missing).length;
  const onFile = receipts.length - missing;
  if (onFile === 0) return `<div class="strong">None</div><div class="sub clip">File missing</div>`;
  const notEmbedded = receipts.filter((receipt) => !receipt.missing && !receipt.dataUri).length;
  const notes = [notEmbedded > 0 ? `${notEmbedded} not embedded` : '', missing > 0 ? `${missing} file missing` : ''].filter(Boolean);
  return `<div class="strong">${onFile} on file</div><div class="sub clip">${notes.length === 0 ? 'Attached' : notes.join(' · ')}</div>`;
}

function scheduleRow(item: PackItem, number: number): string {
  const { asset } = item;
  const money = formatMoney(asset.purchasePrice, asset.currency, true);
  return `<tr>
    <td class="mono small">${number}</td>
    <td><div class="strong clip">${esc(asset.name)}</div><div class="sub clip">${esc(
      [asset.brand, asset.modelNumber].filter(Boolean).join(' · ')
    )} · ${esc(kindLabel(asset))}</div></td>
    <td class="mono small clip">${asset.serialNumber ? esc(asset.serialNumber) : '<span class="muted">Not recorded</span>'}</td>
    <td><div class="clip">${esc(formatShortDate(asset.purchaseDate))}</div><div class="sub clip">${esc(asset.store ?? '')}</div></td>
    <td class="num">${esc(money)}</td>
    <td><div class="cls">${esc(recordClassLabel(asset))}</div>${
      asset.recordClass === 'work' ? `<div class="sub">Work use ${workUseOf(asset)}%</div>` : ''
    }</td>
    <td>${receiptCell(item)}</td>
  </tr>`;
}

function tableHead(): string {
  return `<thead><tr>
    <th style="width:5%">No.</th><th style="width:24%">Item</th><th style="width:15%">Serial</th>
    <th style="width:13%">Purchased</th><th class="num" style="width:12%">Price paid</th>
    <th style="width:17%">Record class</th><th style="width:14%">Receipts</th>
  </tr></thead>`;
}

function footer(page: number, pages: number): string {
  return `<div class="footer"><div class="disclaimer">${esc(PACK_DISCLAIMER)}</div><div class="pageno mono">Page ${page} of ${pages}</div></div>`;
}

export interface PackHtmlContent {
  items: readonly PackItem[];
  generatedAt: Date;
  /** Who the owner is sending it to, typed by them. Printed on the cover when given. */
  preparedFor?: string;
}

/**
 * The records pack as self-contained HTML: a cover and schedule, then one full page per receipt image.
 * Every page is a fixed-size block with its own footer so the disclaimer prints on each page on both platforms
 * (a `position: fixed` footer only repeats on some print engines).
 */
export function buildPackHtml({ items, generatedAt, preparedFor }: PackHtmlContent): string {
  const summary = summarisePack(items);
  const schedulePages = chunkRows(items);
  const receipts = receiptPages(items);
  // The schedule pages, then one value summary page, then a page per receipt.
  const totalPages = schedulePages.length + 1 + receipts.length;
  const summaryPageNumber = schedulePages.length + 1;
  const summaryHtml = `<div class="page">
    <div class="masthead"><div class="brand"><i></i>REGISTA &middot; RECORDS PACK</div><div class="sub">Value summary</div></div>
    ${valueSummaryHtml(
      items.map(({ asset }) => asset),
      toIsoDate(generatedAt),
      items[0]?.asset.currency ?? 'AUD'
    )}
    ${footer(summaryPageNumber, totalPages)}
  </div>`;
  const generatedLabel = generatedAt.toLocaleString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const classCounts = (Object.keys(RECORD_CLASS_LABELS) as (keyof typeof RECORD_CLASS_LABELS)[])
    .map((key) => ({ label: RECORD_CLASS_LABELS[key], count: items.filter(({ asset }) => asset.recordClass === key).length }))
    .concat({ label: 'Unclassified', count: items.filter(({ asset }) => asset.recordClass === undefined).length })
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => `${esc(label)} ${count}`)
    .join(' &nbsp;·&nbsp; ');

  let numbering = 0;
  const scheduleHtml = schedulePages
    .map((rows, pageIndex) => {
      const body = rows.map((row) => scheduleRow(row, ++numbering)).join('');
      const cover =
        pageIndex === 0
          ? `<h1>Asset &amp; receipt records</h1>
    <div class="lede">${preparedFor ? `Prepared for ${esc(preparedFor)} &middot; ` : ''}Compiled ${esc(generatedLabel)}</div>
    <div class="summary">
      <div><div class="label">Items</div><div class="value">${summary.itemCount}</div></div>
      <div><div class="label">With a receipt</div><div class="value">${summary.withReceipt}</div></div>
      <div><div class="label">Recorded purchase price</div><div class="value">${esc(formatMoney(summary.total, items[0]?.asset.currency ?? 'AUD', true))}</div></div>
    </div>
    <div class="sub classes">Owner-chosen record classes: ${classCounts || 'none'}</div>`
          : '';
      return `<div class="page">
    <div class="masthead"><div class="brand"><i></i>REGISTA &middot; RECORDS PACK</div><div class="sub">Schedule${schedulePages.length > 1 ? ` &middot; part ${pageIndex + 1} of ${schedulePages.length}` : ''}</div></div>
    ${cover}
    <table>${tableHead()}<tbody>${body || '<tr><td colspan="7" class="muted">No items selected.</td></tr>'}</tbody></table>
    ${footer(pageIndex + 1, totalPages)}
  </div>`;
    })
    .join('');

  const receiptHtml = receipts
    .map(
      ({ item, receipt, number }, index) => `<div class="page">
    <div class="masthead"><div class="brand"><i></i>REGISTA &middot; RECORDS PACK</div><div class="sub">Receipt ${number} of ${receipts.length}</div></div>
    <div class="receipt-head">
      <div class="strong">${esc(item.name)}</div>
      <div class="sub">${esc(receipt.title)} &middot; filed ${esc(formatShortDate(receipt.filedOn))}${item.serialNumber ? ` &middot; Serial ${esc(item.serialNumber)}` : ''}</div>
    </div>
    <div class="receipt"><img src="${esc(receipt.dataUri)}" /></div>
    ${footer(summaryPageNumber + index + 1, totalPages)}
  </div>`
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: ${C.paper}; color: ${C.ink};
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 10.5px; line-height: 1.45; }
  .page { position: relative; width: 595px; height: 838px; padding: 40px 40px 0; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .mono { font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; }
  .small { font-size: 9px; }
  .muted { color: ${C.inkMuted}; }
  .strong { font-weight: 700; }
  .sub { color: ${C.inkMuted}; font-size: 8.5px; margin-top: 1px; }
  .cls { font-size: 9.5px; line-height: 1.25; font-weight: 600; }
  .clip { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .masthead { border-top: 3px solid ${C.ink}; padding-top: 10px; display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }
  .brand { font-size: 8.5px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
  .brand i { display: inline-block; width: 8px; height: 8px; background: ${C.accent}; margin-right: 8px; }
  h1 { font-family: Georgia, 'Times New Roman', Times, serif; font-size: 28px; line-height: 1.1; letter-spacing: -0.5px; margin: 14px 0 4px; font-weight: 400; }
  .lede { color: ${C.inkSoft}; font-size: 11px; margin-bottom: 14px; }
  .summary { display: flex; border-top: 1px solid ${C.rule}; border-bottom: 1px solid ${C.rule}; margin-bottom: 6px; }
  .summary > div { flex: 1; padding: 8px 8px 8px 0; }
  .label { font-size: 7.5px; letter-spacing: 1.6px; text-transform: uppercase; color: ${C.inkMuted}; margin-bottom: 3px; }
  .value { font-size: 15px; font-weight: 600; }
  .classes { margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { text-align: left; font-size: 7.5px; letter-spacing: 1.4px; text-transform: uppercase; color: ${C.inkMuted}; font-weight: 600; padding: 6px 6px 6px 0; border-bottom: 1px solid ${C.ink}; }
  td { height: 46px; padding: 4px 6px 4px 0; border-bottom: 1px solid ${C.rule}; vertical-align: top; overflow: hidden; }
  .num { text-align: right; font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; padding-right: 8px; }
  th.num { padding-right: 8px; }
  .receipt-head { margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid ${C.rule}; }
  .receipt { height: 600px; display: flex; align-items: center; justify-content: center; border: 1px solid ${C.rule}; background: ${C.panel}; }
  .receipt img { max-width: 100%; max-height: 598px; object-fit: contain; }
  h3 { font-size: 8.5px; letter-spacing: 2px; text-transform: uppercase; margin: 14px 0 4px; font-weight: 700; }
  table.value td { height: 22px; padding: 3px 6px 3px 0; }
  table.value tr.total td { font-weight: 700; border-top: 1px solid ${C.ink}; }
  .rights { margin-top: 14px; padding-top: 8px; border-top: 1px solid ${C.rule}; }
  .rights p { margin: 0 0 4px; color: ${C.inkSoft}; font-size: 8px; line-height: 1.5; }
  .footer { position: absolute; left: 40px; right: 40px; bottom: 22px; border-top: 1px solid ${C.ink}; padding-top: 6px; }
  .disclaimer { font-size: 7px; line-height: 1.4; color: ${C.inkSoft}; }
  .pageno { margin-top: 4px; font-size: 7.5px; color: ${C.inkMuted}; text-align: right; }
</style></head>
<body>${scheduleHtml}${summaryHtml}${receiptHtml}</body></html>`;
}

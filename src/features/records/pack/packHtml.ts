import { DOSSIER_COLORS as C } from '@/core/theme/palettes';
import { RECORD_CLASS_LABELS, isPackClass, recordClassLabel, shareHeading, workUseOf } from '@/domain/records/recordClass';
import { sourceUrlFromSpecs, storeBadgeHtml } from '@/domain/stores/badge';
import { resolveStoreName } from '@/features/assets/logic/retailers';
import { kindLabel } from '@/features/registry/registry';
import { formatShortDate, toIsoDate } from '@/lib/dates';
import { escapeHtml as esc } from '@/lib/htmlText';
import { formatMoney } from '@/lib/money';

import { PACK_DISCLAIMER } from '../disclaimers';
import { summarisePack, type PackItem, type PackReceipt } from './packItems';
import { valueSummaryPages } from './packValueSummary';

/** A4 landscape in CSS pixels at 72 PPI, matching the PDF page size. */
export const PACK_PAGE_WIDTH = 842;
export const PACK_PAGE_HEIGHT = 595;

/** Schedule rows that fit under the cover block on the first page, and on every later schedule page. */
export const ROWS_FIRST_PAGE = 5;
export const ROWS_NEXT_PAGE = 8;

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

function warrantyPages(items: readonly PackItem[]): ReceiptPage[] {
  const pages: Omit<ReceiptPage, 'number'>[] = [];
  for (const { asset, warranties } of items) {
    for (const warranty of warranties ?? []) if (warranty.dataUri) pages.push({ item: asset, receipt: warranty });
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
  const store = resolveStoreName(asset.store ?? '', sourceUrlFromSpecs(asset.specs));
  const storeLine = store !== '' ? `${storeBadgeHtml(store)}${esc(store)}` : '';
  return `<tr>
    <td class="mono small">${number}</td>
    <td><div class="strong clip">${esc(asset.name)}</div><div class="sub clip">${esc(
      [asset.brand, asset.modelNumber].filter(Boolean).join(' · ')
    )} · ${esc(kindLabel(asset))}</div></td>
    <td class="mono small clip">${asset.serialNumber ? esc(asset.serialNumber) : '<span class="muted">Not recorded</span>'}</td>
    <td><div class="clip">${esc(formatShortDate(asset.purchaseDate))}</div><div class="sub clip">${storeLine}</div></td>
    <td class="num">${esc(money)}</td>
    <td><div class="cls">${esc(recordClassLabel(asset))}</div>${
      isPackClass(asset.recordClass) ? `<div class="sub">${shareHeading(asset.recordClass)} ${workUseOf(asset)}%</div>` : ''
    }</td>
    <td>${receiptCell(item)}</td>
  </tr>`;
}

function tableHead(): string {
  return `<thead><tr>
    <th style="width:6%">No.</th><th style="width:22%">Item</th><th style="width:16%">Serial</th>
    <th style="width:14%">Purchased</th><th class="num" style="width:13%">Price paid</th>
    <th style="width:16%">Record class</th><th style="width:13%">Receipts</th>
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
  const warranties = warrantyPages(items);
  const summaryParts = valueSummaryPages(
    items.map(({ asset }) => asset),
    toIsoDate(generatedAt),
    items[0]?.asset.currency ?? 'AUD'
  );
  // The schedule pages, then two value summary pages, then a page per receipt and per warranty card.
  const totalPages = schedulePages.length + summaryParts.length + receipts.length + warranties.length;
  const summaryPageNumber = schedulePages.length + 1;
  const summaryHtml = summaryParts
    .map(
      (part, index) => `<div class="page">
    <div class="masthead"><div class="brand"><i></i>REGISTA &middot; RECORDS PACK</div><div class="sub">Value summary${index === 0 ? '' : ' · continued'}</div></div>
    ${part}
    ${footer(summaryPageNumber + index, totalPages)}
  </div>`
    )
    .join('');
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
    ${footer(summaryPageNumber + summaryParts.length + index, totalPages)}
  </div>`
    )
    .join('');

  const warrantyHtml = warranties
    .map(
      ({ item, receipt, number }, index) => `<div class="page">
    <div class="masthead"><div class="brand"><i></i>REGISTA &middot; RECORDS PACK</div><div class="sub">Warranty ${number} of ${warranties.length}</div></div>
    <div class="receipt-head">
      <div class="strong">${esc(item.name)}</div>
      <div class="sub">${esc(receipt.title)} &middot; filed ${esc(formatShortDate(receipt.filedOn))}${item.serialNumber ? ` &middot; Serial ${esc(item.serialNumber)}` : ''}</div>
    </div>
    <div class="receipt"><img src="${esc(receipt.dataUri)}" /></div>
    ${footer(summaryPageNumber + summaryParts.length + receipts.length + index, totalPages)}
  </div>`
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=${PACK_PAGE_WIDTH}, initial-scale=1.0, minimum-scale=0.4, maximum-scale=5.0, user-scalable=yes" />
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: ${C.paper}; color: ${C.ink};
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.45; }
  .page { position: relative; width: ${PACK_PAGE_WIDTH}px; height: ${PACK_PAGE_HEIGHT}px; padding: 28px 32px 0; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .mono { font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; }
  .small { font-size: 12px; }
  .muted { color: ${C.inkMuted}; }
  .strong { font-weight: 700; }
  .sub { color: ${C.inkMuted}; font-size: 12px; margin-top: 2px; }
  .store-badge { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: 3px; font-size: 6.5px; font-weight: 700; line-height: 1; margin-right: 4px; vertical-align: middle; }
  .store-icon { color: ${C.inkMuted}; }
  .cls { font-size: 13px; line-height: 1.3; font-weight: 600; }
  .clip { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .masthead { border-top: 3px solid ${C.ink}; padding-top: 10px; display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: 1.6px; text-transform: uppercase; }
  .brand i { display: inline-block; width: 8px; height: 8px; background: ${C.accent}; margin-right: 8px; }
  h1 { font-family: Georgia, 'Times New Roman', Times, serif; font-size: 28px; line-height: 1.1; letter-spacing: -0.5px; margin: 10px 0 4px; font-weight: 400; }
  .lede { color: ${C.inkSoft}; font-size: 14px; margin-bottom: 10px; }
  .summary { display: flex; border-top: 1px solid ${C.rule}; border-bottom: 1px solid ${C.rule}; margin-bottom: 6px; }
  .summary > div { flex: 1; padding: 8px 12px 8px 0; }
  .label { font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; color: ${C.inkMuted}; margin-bottom: 3px; }
  .value { font-size: 16px; font-weight: 600; }
  .classes { margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { text-align: left; font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; color: ${C.inkMuted}; font-weight: 600; padding: 8px 10px 8px 0; border-bottom: 1px solid ${C.ink}; }
  td { height: 48px; padding: 8px 12px 8px 0; border-bottom: 1px solid ${C.rule}; vertical-align: top; overflow: hidden; }
  .num { text-align: right; font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; padding-right: 10px; }
  th.num { padding-right: 10px; }
  .receipt-head { margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid ${C.rule}; }
  .receipt { height: 380px; display: flex; align-items: center; justify-content: center; border: 1px solid ${C.rule}; background: ${C.panel}; }
  .receipt img { max-width: 100%; max-height: 376px; object-fit: contain; }
  h3 { font-size: 12px; letter-spacing: 1.4px; text-transform: uppercase; margin: 12px 0 4px; font-weight: 700; }
  table.value td { height: 24px; padding: 4px 10px 4px 0; font-size: 13px; }
  table.value tr.total td { font-weight: 700; border-top: 1px solid ${C.ink}; }
  .rights { margin-top: 10px; padding-top: 8px; border-top: 1px solid ${C.rule}; }
  .rights p { margin: 0 0 3px; color: ${C.inkSoft}; font-size: 11px; line-height: 1.4; }
  .footer { position: absolute; left: 32px; right: 32px; bottom: 16px; border-top: 1px solid ${C.ink}; padding-top: 6px; }
  .disclaimer { font-size: 10px; line-height: 1.4; color: ${C.inkSoft}; }
  .pageno { margin-top: 4px; font-size: 11px; color: ${C.inkMuted}; text-align: right; }
</style></head>
<body>${scheduleHtml}${summaryHtml}${receiptHtml}${warrantyHtml}</body></html>`;
}

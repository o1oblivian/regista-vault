import { rightsNoteFor } from '@/features/claims/consumerRights';
import { rollUp, type RollupRow } from '@/features/claims/valuation';
import { CATEGORY_LABELS } from '@/features/assets/categories';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

/** Rows kept per table; the rest are added together so the page always fits. */
export const SUMMARY_ROWS = 8;

function esc(value: string | number): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The largest rows, with everything else added into one "All other" row. */
export function limitRows(rows: readonly RollupRow[], limit: number = SUMMARY_ROWS): RollupRow[] {
  if (rows.length <= limit) return [...rows];
  const kept = rows.slice(0, limit - 1);
  const rest = rows.slice(limit - 1);
  const other: RollupRow = { label: `All other (${rest.length})`, count: 0, purchase: 0, replacement: 0, acv: 0, estimated: 0 };
  for (const row of rest) {
    other.count += row.count;
    other.purchase += row.purchase;
    other.replacement += row.replacement;
    other.acv += row.acv;
    other.estimated += row.estimated;
  }
  return [...kept, other];
}

function table(title: string, rows: readonly RollupRow[], total: RollupRow, currency: string): string {
  const money = (amount: number) => esc(formatMoney(amount, currency, false));
  return `<h3>${esc(title)}</h3>
    <table class="value">
      <thead><tr><th style="width:36%">${esc(title.replace('By ', ''))}</th><th class="num" style="width:8%">Items</th><th class="num">Paid</th><th class="num">Replacement</th><th class="num">Cash value</th></tr></thead>
      <tbody>
        ${rows
          .map(
            (row) =>
              `<tr><td class="clip">${esc(row.label)}</td><td class="num">${row.count}</td><td class="num">${money(row.purchase)}</td><td class="num">${money(row.replacement)}${row.estimated > 0 ? '*' : ''}</td><td class="num">${money(row.acv)}${row.estimated > 0 ? '*' : ''}</td></tr>`
          )
          .join('')}
        <tr class="total"><td>Total</td><td class="num">${total.count}</td><td class="num">${money(total.purchase)}</td><td class="num">${money(total.replacement)}${total.estimated > 0 ? '*' : ''}</td><td class="num">${money(total.acv)}${total.estimated > 0 ? '*' : ''}</td></tr>
      </tbody>
    </table>`;
}

/**
 * The value summary page of the records pack: totals by category and by room for what was paid, what it would cost
 * to replace, and what it is worth today. A star marks any total that includes a figure Regista estimated because the
 * owner did not state it, and the page says how many items that covers.
 */
export function valueSummaryHtml(assets: readonly Asset[], today: string, home: string): string {
  const byCategory = rollUp(assets, (asset) => CATEGORY_LABELS[asset.category], home, today);
  const byRoom = rollUp(assets, (asset) => asset.location, home, today);
  const estimated = byCategory.total.estimated;
  const rights = rightsNoteFor(home);

  return `<h1>Value summary</h1>
    <div class="lede">Replacement cost is what the item would cost to replace today. Cash value is what it is worth now. Both are the owner's figures.</div>
    ${table('By category', limitRows(byCategory.rows), byCategory.total, home)}
    ${table('By room or location', limitRows(byRoom.rows), byRoom.total, home)}
    <div class="sub">${
      estimated > 0
        ? `* ${estimated} of ${byCategory.total.count} items have no stated figure. For those, replacement cost uses the price paid and cash value is an estimate (straight-line decline, not an appraisal).`
        : 'Every figure was stated by the owner.'
    }</div>
    ${
      rights
        ? `<div class="rights"><div class="label">${esc(rights.heading)}</div>${rights.body
            .map((paragraph) => `<p>${esc(paragraph)}</p>`)
            .join('')}<p class="muted">${esc(rights.source)}</p></div>`
        : ''
    }`;
}

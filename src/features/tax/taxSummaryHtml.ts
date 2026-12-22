import { DOSSIER_COLORS as C } from '@/core/theme/palettes';
import { taxTitle } from '@/domain/tax/taxRegions';
import { warrantyStanding } from '@/features/maintenance/logic/serviceLabel';
import { PACK_DISCLAIMER } from '@/features/records/disclaimers';
import { formatShortDate } from '@/lib/dates';
import { escapeHtml as esc } from '@/lib/htmlText';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { groupHeading, type ClaimSummary } from './claimSummary';

export interface TaxSummaryHtmlInput {
  /** Items in the chosen scope and year, for the schedule. */
  schedule: readonly Asset[];
  summary: ClaimSummary;
  generatedOn: string;
  /** Dates the file covers, when a tax year was chosen. */
  period?: string;
  scopeLabel: string;
}

function scheduleRow(asset: Asset, today: string, number: number): string {
  const paid = asset.originalPrice ?? asset.purchasePrice;
  const currency = asset.originalCurrency ?? asset.currency;
  return `<tr>
    <td class="mono small">${number}</td>
    <td><div class="strong">${esc(asset.name)}</div><div class="sub">${esc([asset.brand, asset.modelNumber].filter(Boolean).join(' · '))}</div></td>
    <td class="mono small">${asset.serialNumber ? esc(asset.serialNumber) : '<span class="muted">Not recorded</span>'}</td>
    <td><div>${esc(formatShortDate(asset.purchaseDate))}</div><div class="sub">${esc(asset.store ?? '')}</div></td>
    <td>${esc(warrantyStanding(asset.warrantyEndDate, today))}</td>
    <td class="num">${esc(formatMoney(paid, currency, true))}</td>
  </tr>`;
}

function gstSection(summary: ClaimSummary): string {
  if (summary.groups.length === 0) {
    return `<h2>Tax deductible / claimable</h2><p class="lede">No items in this view are marked claimable.</p>`;
  }
  const groups = summary.groups
    .map((group) => {
      const tax = taxTitle(group.region.name);
      const lines = group.lines
        .map((line) => {
          const taxCell =
            line.taxAmount === undefined ? '<span class="muted">Not recorded</span>' : esc(formatMoney(line.taxAmount, line.currency, true));
          return `<tr>
            <td>${esc(line.asset.name)}</td>
            <td class="num">${esc(formatMoney(line.paid, line.currency, true))}</td>
            <td class="num">${line.businessUse}%</td>
            <td class="num">${taxCell}</td>
            <td class="num">${line.claimableTax === undefined ? '—' : esc(formatMoney(line.claimableTax, line.currency, true))}</td>
          </tr>`;
        })
        .join('');
      return `<h3>${esc(groupHeading(group))}</h3>
        <p class="lede">${group.lines.length} ${group.lines.length === 1 ? 'item' : 'items'} · price paid ${esc(formatMoney(group.totalPaid, group.currency, true))} · ${esc(tax)} on receipts ${group.taxRecorded > 0 ? esc(formatMoney(group.taxRecorded, group.currency, true)) : 'not recorded'}</p>
        <table>
          <thead><tr><th>Item</th><th class="num">Price paid</th><th class="num">Share of use</th><th class="num">${esc(tax)}</th><th class="num">Claimable ${esc(tax)}</th></tr></thead>
          <tbody>${lines}</tbody>
        </table>`;
    })
    .join('');
  return `<h2>Tax deductible / claimable</h2>${groups}`;
}

/**
 * One PDF: an item schedule, then a separate tax section. The two lists are never mixed into one table.
 * Amounts stay in the currency they were paid in.
 */
export function buildTaxSummaryHtml({ schedule, summary, generatedOn, period, scopeLabel }: TaxSummaryHtmlInput): string {
  const rows = [...schedule].sort(
    (a, b) => a.purchaseDate.localeCompare(b.purchaseDate) || a.name.localeCompare(b.name)
  );
  const body = rows.map((asset, index) => scheduleRow(asset, generatedOn, index + 1)).join('');
  return `<!doctype html>
<html><head><meta charset="utf-8" />
<style>
  @page { margin: 16mm; }
  body { font-family: Helvetica, Arial, sans-serif; color: ${C.ink}; font-size: 11px; line-height: 1.4; }
  h1 { font-size: 22px; font-weight: 400; margin: 0 0 4px; }
  h2 { font-size: 13px; letter-spacing: 1px; text-transform: uppercase; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 4px; }
  .lede { color: ${C.inkSoft}; margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 8px; letter-spacing: 1px; text-transform: uppercase; color: ${C.inkMuted}; border-bottom: 1px solid ${C.ink}; padding: 4px 6px 4px 0; }
  td { padding: 5px 6px 5px 0; border-bottom: 1px solid ${C.rule}; vertical-align: top; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .strong { font-weight: 700; }
  .sub { color: ${C.inkMuted}; font-size: 9px; }
  .muted { color: ${C.inkMuted}; }
  .mono { font-family: 'Courier New', Courier, monospace; }
  .small { font-size: 9px; }
  .disclaimer { margin-top: 18px; font-size: 8px; color: ${C.inkSoft}; }
</style></head>
<body>
  <h1>Item schedule and tax summary</h1>
  <p class="lede">${esc(scopeLabel)}${period ? ` · Items bought ${esc(period)}` : ''} · Compiled ${esc(generatedOn)}</p>
  <h2>Item schedule</h2>
  <table>
    <thead><tr><th>No.</th><th>Item</th><th>Serial</th><th>Purchased</th><th>Warranty</th><th class="num">Price paid</th></tr></thead>
    <tbody>${body || '<tr><td colspan="6" class="muted">No items in this view.</td></tr>'}</tbody>
  </table>
  ${gstSection(summary)}
  <p class="disclaimer">${esc(PACK_DISCLAIMER)}</p>
</body></html>`;
}

import { BUYER_DOSSIER_COLORS, DOSSIER_COLORS, type DossierPalette } from '@/core/theme/palettes';
import { WORK_SPEC, workSpec } from '@/domain/assets/workRecord';
import { sourceUrlFromSpecs, storeBadgeHtml } from '@/domain/stores/badge';
import { resolveStoreName } from '@/features/assets/logic/retailers';
import type { RightsNote } from '@/features/claims/consumerRights';
import type { ClaimValues } from '@/features/claims/valuation';
import { scheduleFigures } from '@/features/records/pack/accountantSchedule';
import { recordPackAttestation, recordPackKicker, recordPackPurpose, type RecordPackAudience } from '@/features/records/recordPackCopy';
import { kindLabel } from '@/features/registry/registry';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { formatShortDate } from '@/lib/dates';
import { escapeHtml as esc } from '@/lib/htmlText';
import { formatMoney } from '@/lib/money';
import { qrCodeSvg } from '@/lib/qr';
import type { Asset, MaintenanceRecord } from '@/types/asset';

import { groupHash } from './format';
import type { Attachment } from './types';

function money(amount: number, currency: string): string {
  return `${formatMoney(amount, currency, true)} ${currency}`;
}

function field(label: string, value: string, mono = false): string {
  return `<div class="field"><div class="label">${esc(label)}</div><div class="value${mono ? ' mono' : ''}">${
    value === '' ? '<span class="muted">Not recorded</span>' : esc(value)
  }</div></div>`;
}

function storeField(store: string): string {
  if (store === '') return field('Purchased from', '');
  return `<div class="field"><div class="label">Purchased from</div><div class="value store">${storeBadgeHtml(store)}<span>${esc(store)}</span></div></div>`;
}

function ledgerSortKey(record: MaintenanceRecord): string {
  return record.completedDate ?? record.dueDate;
}

function ledgerStatus(record: MaintenanceRecord): { label: string; className: string } {
  if (record.completedDate) return { label: 'COMPLETED', className: 'ok' };
  if (record.isOverdue) return { label: 'OVERDUE', className: 'warn' };
  return { label: 'SCHEDULED', className: 'plain' };
}

function matrixRow(label: string, attachment: Attachment | undefined, extra?: string): string {
  if (!attachment) {
    return `<tr><td class="strong">${esc(label)}</td><td class="muted">No file attached</td><td class="muted">None</td><td><span class="chip warn">NOT ON FILE</span></td></tr>`;
  }
  const readable = attachment.fingerprint !== null;
  return `<tr>
    <td class="strong">${esc(label)}${extra ? `<div class="sub">${esc(extra)}</div>` : ''}</td>
    <td>${esc(attachment.title)}<div class="sub">Filed ${esc(formatShortDate(attachment.filedOn))}</div></td>
    <td class="mono small">${readable ? `${esc(groupHash((attachment.fingerprint ?? '').slice(0, 32), 8))}…` : 'Unavailable'}</td>
    <td><span class="chip ${readable ? 'ok' : 'warn'}">${readable ? 'FILE SAVED' : 'FILE UNREADABLE'}</span></td>
  </tr>`;
}

function sourceChip(source: ClaimValues['replacementSource'] | ClaimValues['acvSource']): string {
  if (source === 'owner') return '<span class="chip ok">OWNER-STATED</span>';
  return `<span class="chip warn">${source === 'estimate' ? 'ESTIMATE' : 'PURCHASE PRICE USED'}</span>`;
}

/** The value block: purchase, replacement, tax and actual cash value, each marked with where the figure came from. */
function workRows(asset: Asset): string {
  if (asset.recordClass !== 'work') return '';
  const figures = scheduleFigures(asset);
  const currency = asset.originalCurrency ?? asset.currency;
  const status = workSpec(asset.specs, WORK_SPEC.depreciation) || figures.classification;
  const tag = workSpec(asset.specs, WORK_SPEC.assetTag);
  const assigned = workSpec(asset.specs, WORK_SPEC.assigned);
  const invoice = workSpec(asset.specs, WORK_SPEC.invoice);
  const claim = asset.taxClaimable
    ? `<tr><td class="strong">GST / VAT claimable</td><td class="num">${esc(money(figures.gstCreditCents / 100, currency))}</td><td><span class="chip plain">FROM THE FIGURES ENTERED</span></td></tr>`
    : '';
  return `
        <tr><td class="strong">Ex-GST cost</td><td class="num">${esc(money(figures.exGstCents / 100, currency))}</td><td><span class="chip plain">FROM THE FIGURES ENTERED</span></td></tr>
        ${claim}
        <tr><td class="strong">Depreciation</td><td>${esc(status)}</td><td><span class="chip plain">${workSpec(asset.specs, WORK_SPEC.depreciation) ? 'OWNER-STATED' : 'THRESHOLD TEST'}</span></td></tr>
        ${tag ? `<tr><td class="strong">Asset tag</td><td class="mono">${esc(tag)}</td><td><span class="chip plain">AS RECORDED</span></td></tr>` : ''}
        ${assigned ? `<tr><td class="strong">Assigned to</td><td>${esc(assigned)}</td><td><span class="chip plain">AS RECORDED</span></td></tr>` : ''}
        ${invoice ? `<tr><td class="strong">Invoice number</td><td class="mono">${esc(invoice)}</td><td><span class="chip plain">AS RECORDED</span></td></tr>` : ''}
  `;
}

function valueSection(values: ClaimValues, asset: Asset): string {
  const row = (label: string, amount: number, chip: string, note = '') =>
    `<tr><td class="strong">${esc(label)}${note ? `<div class="sub">${esc(note)}</div>` : ''}</td><td class="num">${esc(money(amount, values.currency))}</td><td>${chip}</td></tr>`;
  const gst =
    asset.gstPaid === undefined
      ? '<span class="muted">Not recorded</span>'
      : esc(money(asset.gstPaid, asset.currency));
  return `<table>
      <thead><tr><th style="width:44%">Figure</th><th class="num" style="width:26%">Amount</th><th>Source</th></tr></thead>
      <tbody>
        ${row('Purchase price', values.purchase, '<span class="chip plain">AS RECORDED</span>')}
        ${row(
          'Replacement cost',
          values.replacement,
          sourceChip(values.replacementSource),
          values.replacementSource === 'purchase-price' ? 'No replacement cost was entered, so the purchase price is shown.' : ''
        )}
        <tr><td class="strong">GST / Tax</td><td class="num">${gst}</td><td><span class="chip plain">AS RECORDED</span></td></tr>
        ${workRows(asset)}
        ${row('Actual cash value (today)', values.acv, sourceChip(values.acvSource), values.acvNote)}
      </tbody>
    </table>`;
}

/** An insurer sees the figures. A buyer sees that the price was left off, and nothing that would reveal it. */
function financialSection(asset: Asset, values: ClaimValues, audience: RecordPackAudience): string {
  if (audience === 'buyer') {
    return `<p class="callout">Purchase price hidden for buyer pack</p>`;
  }
  return valueSection(values, asset);
}

function paletteFor(audience: RecordPackAudience): DossierPalette {
  return audience === 'buyer' ? BUYER_DOSSIER_COLORS : DOSSIER_COLORS;
}

function photoGallery(photos: readonly string[]): string {
  if (photos.length === 0) return '';
  return `<div class="gallery">${photos.map((source) => `<div class="thumb"><img src="${esc(source)}" /></div>`).join('')}</div>`;
}

function rightsSection(rights: RightsNote | null, number: string): string {
  if (!rights) return '';
  return `<section>
    <h2><span>${number}</span>${esc(rights.heading)}</h2>
    ${rights.body.map((paragraph) => `<p class="rights">${esc(paragraph)}</p>`).join('')}
    <p class="rights muted">${esc(rights.source)}</p>
  </section>`;
}

export interface DossierContent {
  asset: Asset;
  maintenance: readonly MaintenanceRecord[];
  attachments: readonly Attachment[];
  plateImage: string | null;
  /** More photos of the item (after the cover), as data URIs, shown as thumbnails under the plate. */
  extraPhotos: readonly string[];
  /** Purchase, replacement and actual cash value, each with where it came from. */
  values: ClaimValues;
  /** Consumer-rights reference note for the owner's country, or null. */
  rights: RightsNote | null;
  generatedAt: Date;
  dossierId: string;
  verificationHash: string;
  verifyUrl: string;
  /** Who the pack is written for. A buyer pack leaves the price, replacement cost and tax off the page. */
  audience?: RecordPackAudience;
  /** The business name from Settings, used on a Work item's insurer pack. */
  businessName?: string;
}

/** The printable dossier: self-contained HTML (ink on white, inline QR) that expo-print renders to a PDF. */
export function buildHtml(content: DossierContent): string {
  const { asset, maintenance, attachments, plateImage, extraPhotos, values, rights, generatedAt, dossierId, verificationHash, verifyUrl } =
    content;
  const audience = content.audience ?? 'insurer';
  const C = paletteFor(audience);
  const qrSvg = qrCodeSvg(verifyUrl, C.ink);
  const ledger = [...maintenance].sort((a, b) => ledgerSortKey(a).localeCompare(ledgerSortKey(b)));
  const totalSpend = ledger.reduce((sum, record) => sum + (record.completedDate ? (record.cost ?? 0) : 0), 0);
  const invoice = attachments.find((a) => a.kind === 'receipt');
  const warrantyCard = attachments.find((a) => a.kind === 'warranty');
  const otherAttachments = attachments.filter((a) => a !== invoice && a !== warrantyCard);
  const papers = attachments.filter((attachment) => (attachment.kind === 'receipt' || attachment.kind === 'warranty') && attachment.image);

  const generatedLabel = generatedAt.toLocaleString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  });

  const ledgerRows =
    ledger.length === 0
      ? `<tr><td colspan="5" class="muted">No maintenance has been recorded for this asset.</td></tr>`
      : ledger
          .map((record) => {
            const status = ledgerStatus(record);
            return `<tr>
              <td class="mono small">${esc(formatShortDate(ledgerSortKey(record)))}</td>
              <td>${esc(record.title)}${record.notes ? `<div class="sub">${esc(record.notes)}</div>` : ''}</td>
              <td class="mono small">${esc(formatShortDate(record.dueDate))}</td>
              <td><span class="chip ${status.className}">${status.label}</span></td>
              <td class="num">${record.cost === undefined ? '<span class="muted">-</span>' : esc(money(record.cost, asset.currency))}</td>
            </tr>`;
          })
          .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 40px 32px; background: ${C.paper}; color: ${C.ink};
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 10.5px; line-height: 1.45; }
  .mono { font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; }
  .small { font-size: 9px; }
  .muted { color: ${C.inkMuted}; }
  .strong { font-weight: 700; }
  .sub { color: ${C.inkMuted}; font-size: 9px; margin-top: 2px; }
  .masthead { border-top: 3px solid ${C.bar}; padding-top: 10px; display: flex; justify-content: space-between; align-items: flex-start; }
  .brand { font-size: 8.5px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
  .brand i { display: inline-block; width: 8px; height: 8px; background: ${C.accent}; margin-right: 8px; }
  .meta { text-align: right; font-size: 8.5px; color: ${C.inkSoft}; line-height: 1.6; }
  h1 { font-family: Georgia, 'Times New Roman', Times, serif; font-size: 30px; line-height: 1.1; letter-spacing: -0.6px; margin: 26px 0 4px; font-weight: 400; }
  .lede { color: ${C.inkSoft}; font-size: 12px; margin-bottom: 8px; }
  section { margin-top: 22px; page-break-inside: avoid; }
  h2 { font-size: 8.5px; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 8px; padding-bottom: 6px; border-bottom: 1px solid ${C.ruleStrong}; font-weight: 700; }
  h2 span { color: ${C.accent}; margin-right: 8px; }
  .grid { display: flex; flex-wrap: wrap; border-top: 1px solid ${C.rule}; }
  .field { width: 50%; padding: 8px 12px 8px 0; border-bottom: 1px solid ${C.rule}; }
  .label { font-size: 7.5px; letter-spacing: 1.6px; text-transform: uppercase; color: ${C.inkMuted}; margin-bottom: 3px; }
  .value { font-size: 12px; font-weight: 600; }
  .value.store { display: flex; align-items: center; gap: 5px; }
  .store-badge { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; flex: none; border-radius: 4px; font-size: 7px; font-weight: 700; line-height: 1; letter-spacing: 0; }
  .store-icon { color: #6B7280; }
  .value.mono { font-size: 11.5px; letter-spacing: 0.5px; }
  .value.big { font-size: 15px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 7.5px; letter-spacing: 1.6px; text-transform: uppercase; color: ${C.inkMuted}; font-weight: 600; padding: 6px 8px 6px 0; border-bottom: 1px solid ${C.ruleStrong}; }
  td { padding: 8px 8px 8px 0; border-bottom: 1px solid ${C.rule}; vertical-align: top; }
  tr { page-break-inside: avoid; }
  .num { text-align: right; font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; padding-right: 0; }
  th.num { text-align: right; padding-right: 0; }
  .chip { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 7px; font-weight: 700; letter-spacing: 0.8px; white-space: nowrap; }
  .chip.ok { background: ${C.verifiedFill}; color: ${C.verified}; }
  .chip.warn { background: ${C.warningFill}; color: ${C.warning}; }
  .chip.plain { background: ${C.panel}; color: ${C.inkSoft}; }
  .total { text-align: right; margin-top: 8px; font-size: 10px; }
  .plate { display: flex; gap: 16px; }
  .photo { flex: 1; height: 190px; border: 1px solid ${C.rule}; border-radius: 8px; overflow: hidden; background: ${C.panel}; }
  .photo img { width: 100%; height: 100%; object-fit: cover; }
  .engraving { width: 190px; border: 1px solid ${C.frame}; border-radius: 8px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; }
  .engraving .serial { font-family: 'Courier New', Courier, monospace; font-size: 15px; letter-spacing: 2px; font-weight: 700; word-break: break-all; }
  .gallery { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .thumb { width: 31.5%; height: 110px; border: 1px solid ${C.rule}; border-radius: 6px; overflow: hidden; background: ${C.panel}; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; }
  .rights { margin: 0 0 6px; color: ${C.inkSoft}; font-size: 9.5px; line-height: 1.55; }
  .attest { margin-top: 26px; padding-top: 12px; border-top: 3px solid ${C.bar}; page-break-inside: avoid; }
  .callout { margin: 0; padding: 10px 12px; font-size: 13px; line-height: 1.5; color: ${C.accent}; background: ${C.panel}; }
  .attest p { margin: 0 0 8px; color: ${C.inkSoft}; font-size: 9px; line-height: 1.55; }
  .seal { display: flex; gap: 14px; align-items: flex-start; }
  .qr { width: 96px; height: 96px; flex: none; border: 1px solid ${C.rule}; border-radius: 6px; padding: 4px; background: ${C.paper}; }
  .qr svg { display: block; width: 100%; height: 100%; }
  .seal-text { flex: 1; min-width: 0; }
  .seal-note { margin: 8px 0 0; font-size: 8.5px; color: ${C.inkMuted}; }
  .hash { font-family: 'Courier New', Courier, monospace; font-size: 8.5px; letter-spacing: 0.6px; word-break: break-all; padding: 8px 10px; background: ${C.panel}; border-radius: 6px; color: ${C.ink}; }
  .paper { page-break-before: always; break-before: page; padding-top: 8px; }
  .paper img { display: block; max-width: 100%; max-height: 680px; margin: 12px auto 0; object-fit: contain; }
</style></head>
<body>
  <div class="masthead">
    <div class="brand"><i></i>${esc(recordPackKicker())}</div>
    <div class="meta">
      <div>Generated ${esc(generatedLabel)}</div>
      <div class="mono">Dossier ${esc(dossierId)}</div>
      <div class="mono">Hash ${esc(verificationHash.slice(0, 16))}…</div>
    </div>
  </div>

  <h1>${esc(asset.name)}</h1>
  <div class="lede">${esc(
    recordPackPurpose(audience, {
      commercial: asset.recordClass === 'work',
      businessName: content.businessName,
    })
  )}</div>
  <div class="lede">${esc(asset.brand)} &middot; Ref. ${esc(asset.modelNumber)}</div>

  <section>
    <h2><span>01</span>Primary asset details</h2>
    <div class="grid">
      ${field('Brand', asset.brand)}
      ${field('Model name', asset.name)}
      ${asset.secondName ? field('Second name', asset.secondName) : ''}
      ${field('Reference number', asset.modelNumber, true)}
      ${field('Serial number', asset.serialNumber ?? '', true)}
      ${field('Type', kindLabel(asset))}
      ${field('Purchase date', formatShortDate(asset.purchaseDate))}
      ${audience === 'buyer' ? '' : field('Acquisition value', money(asset.purchasePrice, asset.currency))}
      ${field('Warranty ends', formatShortDate(asset.warrantyEndDate))}
      ${storeField(resolveStoreName(asset.store ?? '', sourceUrlFromSpecs(asset.specs)))}
      ${field('Warranty provider', asset.warrantyProvider ?? '')}
      ${field('Storage location', asset.location)}
    </div>
  </section>

  <section>
    <h2><span>02</span>Financial basis</h2>
    ${financialSection(asset, values, audience)}
  </section>

  <section>
    <h2><span>03</span>Provenance &amp; verification matrix</h2>
    <table>
      <thead><tr><th style="width:24%">Record</th><th style="width:28%">Vault attachment</th><th style="width:20%">SHA-256 fingerprint</th><th>Status</th></tr></thead>
      <tbody>
        ${matrixRow('Purchase invoice', invoice)}
        ${matrixRow('Certificate / warranty card', warrantyCard)}
        ${otherAttachments.map((a) => matrixRow(DOCUMENT_KIND_LABELS[a.kind], a)).join('')}
      </tbody>
    </table>
  </section>

  <section>
    <h2><span>04</span>Service, calibration &amp; maintenance ledger</h2>
    <table>
      <thead><tr><th style="width:15%">Date</th><th>Task</th><th style="width:15%">Due</th><th style="width:15%">Status</th><th class="num" style="width:18%">Cost</th></tr></thead>
      <tbody>${ledgerRows}</tbody>
    </table>
    <div class="total">Recorded service spend <strong class="mono">${esc(money(totalSpend, asset.currency))}</strong></div>
  </section>

  <section>
    <h2><span>05</span>Visual plate</h2>
    <div class="plate">
      <div class="photo">${plateImage ? `<img src="${esc(plateImage)}" />` : ''}</div>
      <div class="engraving">
        <div>
          <div class="label">Serial engraving</div>
          <div class="serial">${asset.serialNumber ? esc(asset.serialNumber) : '<span class="muted">NOT RECORDED</span>'}</div>
        </div>
        <div>
          <div class="label">Reference</div>
          <div class="value mono">${esc(asset.modelNumber)}</div>
        </div>
      </div>
    </div>
    ${photoGallery(extraPhotos)}
  </section>

  ${rightsSection(rights, '06')}

  <div class="attest">
    <h2 style="border-bottom:none;padding-bottom:0"><span>&#9670;</span>Attestation</h2>
    <p>This dossier was compiled by Regista from the owner's local database on the device named above, at the time shown in the header. The dates and values it lists are the ones recorded in that database (SQLite), including each record's creation timestamp. Each attached file carries a SHA-256 fingerprint of its stored bytes, and the verification hash below is a SHA-256 digest of every field in this dossier, so any later change to the records or files produces a different hash.</p>
    <p>${esc(recordPackAttestation(audience))}</p>
    <div class="seal">
      <div class="qr">${qrSvg}</div>
      <div class="seal-text">
        <div class="label">Dossier verification hash (SHA-256)</div>
        <div class="hash">${esc(groupHash(verificationHash, 16))}</div>
        <p class="seal-note">Scan the code with the Regista app on the device that issued this dossier to confirm the record and hash match. Reference <span class="mono">${esc(dossierId)}</span>.</p>
      </div>
    </div>
  </div>
  ${papers
    .map(
      (paper) => `<div class="paper">
    <div class="label">${paper.kind === 'warranty' ? 'Warranty card' : 'Receipt'}</div>
    <div class="strong">${esc(paper.title)}</div>
    <img src="${esc(paper.image)}" />
  </div>`
    )
    .join('')}
</body></html>`;
}

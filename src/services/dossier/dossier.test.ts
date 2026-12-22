import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AUSTRALIAN_CONSUMER_LAW_NOTE } from '@/features/claims/consumerRights';
import { claimValuesOf } from '@/features/claims/valuation';
import { recordPackAttestation, recordPackKicker, recordPackPurpose } from '@/features/records/recordPackCopy';
import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { makeAsset } from '@/test/factories';

import { BUYER_DOSSIER_COLORS, DOSSIER_COLORS } from '@/core/theme/palettes';

import { buildVerifyUrl, groupHash, imageMimeType, isoFromTimestamp, toHex } from './format';
import { buildHtml, type DossierContent } from './html';

const HASH = 'A'.repeat(32) + 'B'.repeat(32);

function content(overrides: Partial<DossierContent> = {}): DossierContent {
  const asset = overrides.asset ?? makeAsset({ name: 'Submariner', serialNumber: 'SN-123' });
  return {
    asset,
    maintenance: [],
    attachments: [],
    plateImage: null,
    extraPhotos: [],
    values: claimValuesOf(asset, '2026-06-01'),
    rights: null,
    generatedAt: new Date('2026-06-01T10:00:00Z'),
    dossierId: 'GOS-AAAAAAAAAA',
    verificationHash: HASH,
    verifyUrl: buildVerifyUrl('GOS-AAAAAAAAAA', HASH),
    ...overrides,
  };
}

describe('dossier format helpers', () => {
  it('builds a verify deep link that survives encoding', () => {
    const url = buildVerifyUrl('GOS-1', 'ABC');
    assert.equal(url, 'regista://verify?d=GOS-1&h=ABC');
    assert.equal(new URL(url).searchParams.get('h'), 'ABC');
  });

  it('groups a hash for printing without losing characters', () => {
    assert.equal(groupHash('ABCDEFGH', 3), 'ABC DEF GH');
    assert.equal(groupHash(HASH, 16).replaceAll(' ', ''), HASH);
  });

  it('hex-encodes bytes in upper case with leading zeros', () => {
    assert.equal(toHex(new Uint8Array([0, 15, 255]).buffer), '000FFF');
  });

  it('picks an image MIME type from the extension, defaulting to JPEG', () => {
    assert.equal(imageMimeType('file:///a/b.PNG'), 'image/png');
    assert.equal(imageMimeType('file:///a/b.heic?x=1'), 'image/heic');
    assert.equal(imageMimeType('file:///a/photo'), 'image/jpeg');
  });

  it('turns an epoch timestamp into a UTC calendar date', () => {
    assert.equal(isoFromTimestamp(Date.UTC(2026, 5, 1, 23, 59)), '2026-06-01');
  });
});

describe('buildHtml', () => {
  it('prints the verification hash, dossier reference and an inline QR code', () => {
    const html = buildHtml(content());
    assert.ok(html.includes('GOS-AAAAAAAAAA'));
    assert.ok(html.includes(groupHash(HASH, 16)));
    assert.ok(html.includes('<svg'));
  });

  it('escapes owner-supplied text so a name cannot inject markup', () => {
    const html = buildHtml(content({ asset: makeAsset({ name: '<script>alert(1)</script> & "co"' }) }));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;co&quot;'));
  });

  it('flags a missing invoice and warranty card rather than hiding them', () => {
    const html = buildHtml(content());
    assert.equal(html.match(/NOT ON FILE/g)?.length, 2);
  });

  it('marks an unreadable attachment instead of claiming it verified', () => {
    const html = buildHtml(
      content({
        attachments: [
          { kind: 'receipt', title: 'Receipt', fileUri: 'file://r.jpg', filedOn: '2026-01-01', fingerprint: null },
        ],
      })
    );
    assert.ok(html.includes('FILE UNREADABLE'));
    assert.ok(!html.includes('FILE SAVED'));
    assert.ok(!html.includes('VERIFIED'));
  });

  it('prints the receipt and warranty card images after the dossier', () => {
    const html = buildHtml(
      content({
        attachments: [
          { kind: 'receipt', title: 'Till receipt', fileUri: 'file://r.jpg', filedOn: '2026-01-01', fingerprint: 'abc', image: 'data:image/jpeg;base64,RECEIPT' },
          { kind: 'warranty', title: 'Warranty card', fileUri: 'file://w.jpg', filedOn: '2026-01-02', fingerprint: 'def', image: 'data:image/jpeg;base64,WARRANTY' },
        ],
      })
    );
    assert.ok(html.includes('data:image/jpeg;base64,RECEIPT'));
    assert.ok(html.includes('data:image/jpeg;base64,WARRANTY'));
    assert.ok(html.includes('Till receipt'));
    assert.ok(html.includes('Warranty card'));
  });

  it('marks a readable file as saved, and writes the cover for an insurer or a buyer', () => {
    const insurer = buildHtml(
      content({
        attachments: [
          { kind: 'receipt', title: 'Receipt', fileUri: 'file://r.jpg', filedOn: '2026-01-01', fingerprint: 'abc' },
        ],
      })
    );
    assert.ok(insurer.includes('FILE SAVED'));
    assert.ok(insurer.includes(recordPackKicker()));
    assert.ok(insurer.includes(recordPackPurpose('insurer')));
    assert.ok(insurer.includes(recordPackAttestation('insurer')));
    assert.ok(!insurer.includes('FORENSIC'));
    assert.ok(!insurer.includes('VERIFIED'));

    const buyer = buildHtml(content({ audience: 'buyer' }));
    assert.ok(buyer.includes(recordPackPurpose('buyer')));
    assert.ok(buyer.includes(recordPackAttestation('buyer')));
  });

  it('says plainly when no serial number is recorded', () => {
    const html = buildHtml(content({ asset: makeAsset({ serialNumber: undefined }) }));
    assert.ok(html.includes('NOT RECORDED'));
  });

  it('marks owner-stated values as theirs and estimates as estimates', () => {
    const stated = makeAsset({ replacementValue: 2000, actualCashValue: 1200 });
    const statedHtml = buildHtml(content({ asset: stated, values: claimValuesOf(stated, '2026-06-01') }));
    assert.ok(statedHtml.includes('Financial basis'));
    assert.equal(statedHtml.match(/OWNER-STATED/g)?.length, 2);
    assert.ok(!statedHtml.includes('ESTIMATE'));

    const blank = makeAsset({ purchasePrice: 500 });
    const blankHtml = buildHtml(content({ asset: blank, values: claimValuesOf(blank, '2026-06-01') }));
    assert.ok(blankHtml.includes('PURCHASE PRICE USED'));
    assert.ok(blankHtml.includes('ESTIMATE'));
    assert.ok(blankHtml.includes('Not an appraisal'));
  });

  it('prints the extra photos and the consumer rights note only when given', () => {
    const plain = buildHtml(content());
    assert.ok(!plain.includes('class="gallery"'));
    assert.ok(!plain.includes(AUSTRALIAN_CONSUMER_LAW_NOTE.heading));

    const full = buildHtml(content({ extraPhotos: ['data:image/jpeg;base64,AAAA'], rights: AUSTRALIAN_CONSUMER_LAW_NOTE }));
    assert.equal(full.match(/class="thumb"/g)?.length, 1);
    assert.ok(full.includes(AUSTRALIAN_CONSUMER_LAW_NOTE.heading));
    assert.ok(full.includes('not legal advice'));
  });

  it('prints the price for an insurer and leaves it off a buyer pack', () => {
    const asset = makeAsset({
      name: 'LG OLED',
      purchasePrice: 1299,
      gstPaid: 118.09,
      currency: 'AUD',
      store: 'Harvey Norman',
      purchaseDate: '2026-03-12',
      warrantyEndDate: '2028-03-12',
      replacementValue: 1400,
    });
    const values = claimValuesOf(asset, '2026-06-01');
    const shared = {
      asset,
      values,
      maintenance: [
        {
          id: 'svc',
          assetId: asset.id,
          title: 'Panel check',
          dueDate: '2026-06-01',
          completedDate: '2026-06-01',
          isOverdue: false,
          cost: 80,
        },
      ],
      extraPhotos: ['data:image/jpeg;base64,AAAA'],
    };
    const price = formatMoney(1299, 'AUD', true);
    const replacement = formatMoney(1400, 'AUD', true);
    const gst = formatMoney(118.09, 'AUD', true);

    const insurer = buildHtml(content(shared));
    assert.ok(insurer.includes('Financial basis'));
    assert.ok(insurer.includes('Purchase price'));
    assert.ok(insurer.includes('Replacement cost'));
    assert.ok(insurer.includes('GST / Tax'));
    assert.ok(insurer.includes(price));
    assert.ok(insurer.includes(replacement));
    assert.ok(insurer.includes(gst));

    const buyer = buildHtml(content({ ...shared, audience: 'buyer' }));
    assert.ok(buyer.includes('Purchase price hidden for buyer pack'));
    assert.ok(!buyer.includes('Replacement cost'));
    assert.ok(!buyer.includes('GST / Tax'));
    assert.ok(!buyer.includes('Acquisition value'));
    assert.ok(!buyer.includes(price));
    assert.ok(!buyer.includes(replacement));
    assert.ok(!buyer.includes(gst));
    assert.ok(buyer.includes('Harvey Norman'));
    assert.ok(buyer.includes('Purchased from'));
    assert.ok(buyer.includes(formatShortDate('2026-03-12')));
    assert.ok(buyer.includes(formatShortDate('2028-03-12')));
    assert.ok(buyer.includes('Panel check'));
    assert.ok(buyer.includes('class="thumb"'));
  });

  it('keeps the insurer pack in ink and seal red, and prints the buyer pack in blush and charcoal', () => {
    const insurer = buildHtml(content());
    assert.ok(insurer.includes(DOSSIER_COLORS.ink));
    assert.ok(insurer.includes(DOSSIER_COLORS.accent));
    assert.ok(insurer.includes(`border-top: 3px solid ${DOSSIER_COLORS.bar}`));
    assert.ok(!insurer.includes(BUYER_DOSSIER_COLORS.panel));
    assert.ok(!insurer.includes(BUYER_DOSSIER_COLORS.accent));

    const buyer = buildHtml(content({ audience: 'buyer' }));
    assert.ok(buyer.includes(BUYER_DOSSIER_COLORS.panel));
    assert.ok(buyer.includes(BUYER_DOSSIER_COLORS.verifiedFill));
    assert.ok(buyer.includes(BUYER_DOSSIER_COLORS.accent));
    assert.ok(buyer.includes(BUYER_DOSSIER_COLORS.ink));
    assert.ok(buyer.includes(`border-top: 3px solid ${BUYER_DOSSIER_COLORS.bar}`));
    assert.ok(buyer.includes(`border-bottom: 1px solid ${BUYER_DOSSIER_COLORS.ruleStrong}`));
    assert.ok(buyer.includes('Purchase price hidden for buyer pack'));
    assert.ok(!buyer.includes(DOSSIER_COLORS.accent));
    assert.ok(!buyer.includes(DOSSIER_COLORS.ink));
  });
});

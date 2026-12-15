import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SUBSCRIPTION_TIERS, formatTierAmount } from '@/domain/subscription/tiers';

import { TIER_PRODUCT } from './entitlements';
import {
  auditPricing,
  billingNote,
  parsePeriod,
  offeringCurrency,
  periodShort,
  planPriceLabel,
  priceContextLine,
  priceDisplay,
  storePricesFrom,
  type PricedPackage,
} from './storePricing';

function pack(tier: keyof typeof TIER_PRODUCT, price: number, currency: string, period: string | null, priceString?: string): PricedPackage {
  return {
    identifier: `pkg_${tier}`,
    product: {
      identifier: `${TIER_PRODUCT[tier]}:monthly`,
      price,
      currencyCode: currency,
      priceString: priceString ?? `${currency} ${price.toFixed(2)}`,
      subscriptionPeriod: period,
    },
  };
}

const offering = (packages: PricedPackage[]) => ({
  current: { identifier: 'default', availablePackages: packages },
  all: {},
});

describe('parsePeriod', () => {
  it('reads ISO durations and refuses to guess', () => {
    assert.deepEqual(parsePeriod('P1M'), { unit: 'month', count: 1 });
    assert.deepEqual(parsePeriod('P1Y'), { unit: 'year', count: 1 });
    assert.deepEqual(parsePeriod('P7D'), { unit: 'week', count: 1 });
    assert.equal(parsePeriod('P10D'), null);
    assert.equal(parsePeriod(null), null);
    assert.equal(parsePeriod('monthly'), null);
  });

  it('labels intervals', () => {
    assert.equal(periodShort({ unit: 'month', count: 1 }), 'mo');
    assert.equal(periodShort({ unit: 'month', count: 3 }), '3 mo');
    assert.equal(periodShort(null), '');
  });
});

describe('storePricesFrom and priceDisplay', () => {
  const prices = storePricesFrom(offering([pack('RESIDENTIAL_SINGLE', 7.49, 'AUD', 'P1M', 'A$7.49')]));
  const solo = SUBSCRIPTION_TIERS.find((t) => t.id === 'RESIDENTIAL_SINGLE')!;
  const duo = SUBSCRIPTION_TIERS.find((t) => t.id === 'RESIDENTIAL_DUO')!;

  it('keeps only plans the store supplies', () => {
    assert.deepEqual(Object.keys(prices), ['RESIDENTIAL_SINGLE']);
  });

  it("shows the store's own price string and interval", () => {
    const shown = priceDisplay(solo, prices.RESIDENTIAL_SINGLE, formatTierAmount);
    assert.equal(shown.amount, 'A$7.49');
    assert.equal(shown.interval, 'AUD / mo');
    assert.equal(shown.source, 'store');
    assert.match(shown.spoken, /A\$7\.49 AUD, billed monthly/);
    assert.equal(planPriceLabel(solo, prices.RESIDENTIAL_SINGLE, formatTierAmount, 'USD'), 'A$7.49 AUD / mo');
  });

  it('falls back to the built-in figure, labelled, when the store has no price', () => {
    const shown = priceDisplay(duo, prices.RESIDENTIAL_DUO, formatTierAmount);
    assert.equal(shown.source, 'fallback');
    assert.equal(shown.amount, '$6.99');
    assert.equal(shown.interval, 'USD / mo');
    assert.match(shown.spoken, /final price shown by the store/);
  });

  it('labels a missing store price USD, because the built-in figures are US dollars, whatever Settings uses', () => {
    const shown = priceDisplay(duo, undefined, formatTierAmount, 'AUD');
    assert.equal(shown.amount, '$6.99');
    assert.equal(shown.interval, 'USD / mo');
    assert.equal(planPriceLabel(duo, undefined, formatTierAmount, 'AUD'), '$6.99 USD / mo');
    assert.match(shown.spoken, /USD per month/);
    assert.doesNotMatch(shown.spoken, /AUD/);
  });

  it('names the currency, and says the store shows the final price when it has not answered', () => {
    assert.equal(priceContextLine('AUD', true), 'Prices shown in AUD via store');
    assert.equal(priceContextLine('aud', false), 'Prices shown in USD · the store shows your final price');
    assert.equal(offeringCurrency(prices), 'AUD');
    assert.equal(offeringCurrency({}), null);
  });

  it('claims no interval when the store did not report one', () => {
    const none = storePricesFrom(offering([pack('RESIDENTIAL_SINGLE', 7.49, 'AUD', null, 'A$7.49')]));
    assert.equal(priceDisplay(solo, none.RESIDENTIAL_SINGLE, formatTierAmount).interval, 'AUD');
  });
});

describe('auditPricing', () => {
  it('flags missing products, wrong intervals and USD drift, and nothing else', () => {
    const prices = storePricesFrom(
      offering([
        pack('RESIDENTIAL_SINGLE', 4.99, 'USD', 'P1M'),
        pack('RESIDENTIAL_DUO', 7.99, 'USD', 'P1M'),
        pack('INDUSTRIAL_SOLO', 99.99, 'USD', 'P1Y'),
      ])
    );
    const drift = auditPricing(SUBSCRIPTION_TIERS, prices);
    assert.deepEqual(
      drift.map((d) => `${d.kind}:${d.tierId}`).sort(),
      ['amount:INDUSTRIAL_SOLO', 'amount:RESIDENTIAL_DUO', 'interval:INDUSTRIAL_SOLO', 'missing:INDUSTRIAL_FLEET'].sort()
    );
  });

  it('does not compare amounts across currencies', () => {
    const prices = storePricesFrom(offering([pack('RESIDENTIAL_SINGLE', 7.49, 'AUD', 'P1M')]));
    assert.equal(auditPricing(SUBSCRIPTION_TIERS, prices).filter((d) => d.kind === 'amount').length, 0);
  });
});

describe('billingNote', () => {
  it('names the interval the store reports', () => {
    const monthly = storePricesFrom(offering([pack('RESIDENTIAL_SINGLE', 4.99, 'USD', 'P1M')]));
    assert.match(billingNote(monthly, 'Google Play'), /^Billed monthly through your Google Play account/);
  });

  it('does not promise monthly when plans disagree or nothing is known', () => {
    const mixed = storePricesFrom(offering([pack('RESIDENTIAL_SINGLE', 4.99, 'USD', 'P1M'), pack('RESIDENTIAL_DUO', 60, 'USD', 'P1Y')]));
    assert.match(billingNote(mixed, 'App Store'), /^Billing terms are shown by the store/);
    assert.match(billingNote({}, 'App Store'), /^Billing terms are shown by the store/);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeOfferings, packageForTier } from './offeringLookup';

const soloPackage = {
  identifier: '$rc_monthly',
  product: { identifier: 'regista_vault_monthly:monthly-solo' },
};

const defaultOffering = {
  identifier: 'default',
  availablePackages: [soloPackage],
};

describe('packageForTier', () => {
  it('selects $rc_monthly from the current default offering for Residential Solo', () => {
    const offerings = { current: defaultOffering, all: { default: defaultOffering } };
    assert.equal(packageForTier(offerings, 'RESIDENTIAL_SINGLE')?.product.identifier, soloPackage.product.identifier);
  });

  it('accepts a package whose product id starts with regista_vault_monthly', () => {
    const offerings = {
      current: {
        identifier: 'default',
        availablePackages: [{ identifier: 'custom', product: { identifier: 'regista_vault_monthly:monthly-solo' } }],
      },
      all: {},
    };
    assert.equal(packageForTier(offerings, 'RESIDENTIAL_SINGLE')?.identifier, 'custom');
  });

  it('uses the default offering when RevenueCat has no current offering', () => {
    const offerings = { current: null, all: { default: defaultOffering } };
    assert.equal(packageForTier(offerings, 'RESIDENTIAL_SINGLE')?.identifier, '$rc_monthly');
  });

  it('does not take a weekly package or a package outside the current offering', () => {
    const offerings = {
      current: {
        identifier: 'default',
        availablePackages: [{ identifier: '$rc_weekly', product: { identifier: 'regista_residential_solo_weekly' } }],
      },
      all: {
        default: {
          identifier: 'default',
          availablePackages: [{ identifier: '$rc_weekly', product: { identifier: 'regista_residential_solo_weekly' } }],
        },
        other: defaultOffering,
      },
    };
    assert.equal(packageForTier(offerings, 'RESIDENTIAL_SINGLE'), undefined);
  });

  it('leaves the other plans on their own product ids', () => {
    const offerings = {
      current: {
        identifier: 'default',
        availablePackages: [
          soloPackage,
          { identifier: 'duo', product: { identifier: 'regista_vault_residential_duo' } },
          { identifier: 'solo-trade', product: { identifier: 'regista_vault_industrial_solo:monthly' } },
          { identifier: 'fleet', product: { identifier: 'regista_vault_industrial_fleet' } },
        ],
      },
      all: {},
    };
    assert.equal(packageForTier(offerings, 'RESIDENTIAL_DUO')?.product.identifier, 'regista_vault_residential_duo');
    assert.equal(packageForTier(offerings, 'INDUSTRIAL_SOLO')?.identifier, 'solo-trade');
    assert.equal(packageForTier(offerings, 'INDUSTRIAL_FLEET')?.identifier, 'fleet');
  });
});

describe('describeOfferings', () => {
  it('names the Solo package and lists the package identifiers that were returned', () => {
    const line = describeOfferings(
      {
        current: {
          identifier: 'default',
          availablePackages: [{ identifier: '$rc_weekly', product: { identifier: 'regista_residential_solo_weekly' } }],
        },
        all: { default: defaultOffering },
      },
      'RESIDENTIAL_SINGLE',
    );
    assert.match(line, /regista_vault_monthly/);
    assert.match(line, /residential_solo/);
    assert.match(line, /\$rc_weekly=regista_residential_solo_weekly/);
  });
});

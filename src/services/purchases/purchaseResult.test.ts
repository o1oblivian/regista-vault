import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { customerInfoFromPurchase, isPurchaseCancelled } from './purchaseResult';

describe('purchase cancellation', () => {
  it('treats a dismissed store sheet as a cancellation', () => {
    assert.equal(isPurchaseCancelled({ userCancelled: true }), true);
    assert.equal(isPurchaseCancelled({ code: '1' }), true);
    assert.equal(isPurchaseCancelled({ code: 1 }), true);
    assert.equal(isPurchaseCancelled({ code: 'PURCHASE_CANCELLED_ERROR' }), true);
  });

  it('leaves a real billing failure as a failure', () => {
    assert.equal(isPurchaseCancelled(new Error('The product is not available')), false);
    assert.equal(isPurchaseCancelled({ code: '2', userCancelled: false }), false);
    assert.equal(isPurchaseCancelled(null), false);
  });
});

describe('customerInfoFromPurchase', () => {
  const info = { entitlements: { active: { residential_solo: {} } } };

  it('reads the customer info from purchasePackage and purchaseStoreProduct', () => {
    const purchase = { customerInfo: info, productIdentifier: 'regista_vault_monthly' };
    assert.equal(customerInfoFromPurchase(purchase), info);
  });

  it('reads the customer info restorePurchases returns directly', () => {
    assert.equal(customerInfoFromPurchase(info), info);
  });
});

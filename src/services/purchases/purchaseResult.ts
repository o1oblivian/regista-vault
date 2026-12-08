/**
 * Store purchase helpers that do not touch the native SDK, so the cancel and result rules can be tested on their own.
 * `purchasePackage` and `purchaseStoreProduct` both resolve to `{ customerInfo }`. `restorePurchases` resolves to
 * the customer info itself.
 */

export function isPurchaseCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { userCancelled?: boolean; code?: unknown };
  if (record.userCancelled === true) return true;
  const code = String(record.code ?? '');
  return code === '1' || code === 'PURCHASE_CANCELLED_ERROR';
}

/** The customer info from a purchase callback, or the object itself when it is already customer info (a restore). */
export function customerInfoFromPurchase<T>(result: T | { customerInfo: T }): T {
  if (result && typeof result === 'object' && 'customerInfo' in result && result.customerInfo) {
    return result.customerInfo;
  }
  return result as T;
}

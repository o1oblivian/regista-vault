type PaywallErrorLike = { message?: unknown } | null | undefined;

/** One clean line for a failed purchase or restore started from a hosted paywall. */
export function paywallErrorMessage(error: PaywallErrorLike): string {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  return message || 'The purchase could not be completed. Nothing has been charged.';
}

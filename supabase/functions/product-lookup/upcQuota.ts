// UPCitemdb's published daily limits: https://devs.upcitemdb.com/#plans

export type UpcRequestKind = 'lookup' | 'search';

export interface UpcQuota {
  /** Requests of this kind allowed in 24 hours. */
  kindLimit: number;
  /** Lookups and searches together, or null when the plan counts them separately. */
  totalLimit: number | null;
}

const PLANS = {
  free: { lookup: 100, search: 40, total: 100 },
  dev: { lookup: 20_000, search: 2_000, total: null },
  pro: { lookup: 150_000, search: 20_000, total: null },
} as const;

/** The free plan needs no key. With a key it is DEV, the smaller paid plan, unless PRO is named. */
export function upcQuota(kind: UpcRequestKind, hasKey: boolean, paidPlan?: string): UpcQuota {
  const plan = !hasKey ? PLANS.free : paidPlan?.trim().toLowerCase() === 'pro' ? PLANS.pro : PLANS.dev;
  return { kindLimit: plan[kind], totalLimit: plan.total };
}

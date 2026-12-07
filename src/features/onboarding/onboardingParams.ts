import { parseCommercialTrade, parseCrewSize, type CrewSize } from '@/features/account/businessProfile';

/** Residential is stored as `personal` and Commercial as `business`, the same ids the ledger uses. */
export type OnboardingAccount = 'personal' | 'business';

export interface OnboardingAnswers {
  account: OnboardingAccount | null;
  /** A trade id, or the words typed for Other. */
  trade: string | null;
  crew: CrewSize | null;
}

type RawParam = string | string[] | undefined;

const first = (value: RawParam): string | undefined => (Array.isArray(value) ? value[0] : value);

export function parseOnboardingAccount(value: unknown): OnboardingAccount | null {
  return value === 'personal' || value === 'business' ? value : null;
}

/** The answers carried from step to step in the route. Anything that is not a known value is dropped. */
export function readOnboardingAnswers(raw: Record<string, RawParam>): OnboardingAnswers {
  return {
    account: parseOnboardingAccount(first(raw.account)),
    trade: parseCommercialTrade(first(raw.trade)),
    crew: parseCrewSize(first(raw.crew)),
  };
}

/**
 * The earlier step to send the person back to when the plan or finish step is opened without its answers (a deep
 * link, or a restored screen). Null means the step has what it needs.
 */
export function missingStepForPlan(answers: OnboardingAnswers): '/account-type' | '/trade' | null {
  if (!answers.account) return '/account-type';
  if (answers.account === 'business' && (!answers.trade || !answers.crew)) return '/trade';
  return null;
}

/** The route params that carry the answers on to the next step. Empty answers are left out. */
export function answersToParams(answers: OnboardingAnswers): Record<string, string> {
  const params: Record<string, string> = {};
  if (answers.account) params.account = answers.account;
  // A Residential account carries no trade or crew, even if an earlier pick is still in the route.
  if (answers.account === 'business' && answers.trade) params.trade = answers.trade;
  if (answers.account === 'business' && answers.crew) params.crew = answers.crew;
  return params;
}

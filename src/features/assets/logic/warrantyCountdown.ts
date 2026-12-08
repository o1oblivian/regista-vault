import type { ToneName } from '@/core/theme';

export interface WarrantyCountdown {
  label: string;
  tone: ToneName;
}

export const EXPIRING_SOON_DAYS = 90;

/** Compact remaining time: "2y 4m", "5mo" or "45d". */
export function formatRemaining(days: number): string {
  if (days >= 365) {
    const years = Math.floor(days / 365);
    const months = Math.floor((days % 365) / 30);
    return months > 0 ? `${years}y ${months}m` : `${years}y`;
  }
  if (days >= 60) return `${Math.floor(days / 30)}mo`;
  return `${days}d`;
}

/** Badge text and tone for a warranty ending in `daysRemaining` days (negative once it has lapsed). */
export function describeWarranty(daysRemaining: number): WarrantyCountdown {
  if (daysRemaining < 0) return { label: 'Warranty expired', tone: 'danger' };
  const label = `${formatRemaining(daysRemaining)} warranty`;
  return { label, tone: daysRemaining <= EXPIRING_SOON_DAYS ? 'warning' : 'success' };
}

import { ALERT_WINDOW_DAYS } from '@/features/assets/logic/dueStatus';
import { EXPIRING_SOON_DAYS, formatRemaining } from '@/features/assets/logic/warrantyCountdown';
import { daysBetweenIso, isValidIsoDate } from '@/lib/dates';
import type { Asset } from '@/types/asset';

/** Where an item's warranty stands. `unknown` means no usable end date was recorded. */
export type WarrantyState = 'covered' | 'ending' | 'expired' | 'unknown';
/** Where its service schedule stands. `none` means no schedule was set. */
export type ServiceState = 'overdue' | 'soon' | 'ok' | 'none';

export interface CoverageStatus {
  warranty: WarrantyState;
  /** Days until the warranty ends; negative once it has. Absent when `warranty` is `unknown`. */
  warrantyDays?: number;
  warrantyLabel: string;
  service: ServiceState;
  /** Days until the next service; negative when overdue. Absent when no schedule is set. */
  serviceDays?: number;
  serviceLabel: string;
  /** True when something needs the owner's action: an overdue or imminent service, or a warranty about to end. */
  needsAction: boolean;
}

function warrantyOf(asset: Pick<Asset, 'warrantyEndDate'>, today: string): Pick<CoverageStatus, 'warranty' | 'warrantyDays' | 'warrantyLabel'> {
  if (!isValidIsoDate(asset.warrantyEndDate)) return { warranty: 'unknown', warrantyLabel: 'No warranty date' };
  const days = daysBetweenIso(today, asset.warrantyEndDate);
  if (days < 0) return { warranty: 'expired', warrantyDays: days, warrantyLabel: `Expired ${formatRemaining(-days)} ago` };
  if (days <= EXPIRING_SOON_DAYS) {
    return { warranty: 'ending', warrantyDays: days, warrantyLabel: days === 0 ? 'Ends today' : `Ends in ${formatRemaining(days)}` };
  }
  return { warranty: 'covered', warrantyDays: days, warrantyLabel: `Covered ${formatRemaining(days)} more` };
}

function serviceOf(
  asset: Pick<Asset, 'nextServiceDate'>,
  today: string
): Pick<CoverageStatus, 'service' | 'serviceDays' | 'serviceLabel'> {
  if (!asset.nextServiceDate || !isValidIsoDate(asset.nextServiceDate)) return { service: 'none', serviceLabel: 'No service schedule' };
  const days = daysBetweenIso(today, asset.nextServiceDate);
  if (days < 0) return { service: 'overdue', serviceDays: days, serviceLabel: `Service overdue by ${-days}d` };
  if (days <= ALERT_WINDOW_DAYS) {
    return { service: 'soon', serviceDays: days, serviceLabel: days === 0 ? 'Service due today' : `Service due in ${days}d` };
  }
  return { service: 'ok', serviceDays: days, serviceLabel: `Next service in ${formatRemaining(days)}` };
}

/** Warranty and service standing for one item, as of `today` (passed in so the answer is reproducible). */
export function coverageOf(asset: Pick<Asset, 'warrantyEndDate' | 'nextServiceDate'>, today: string): CoverageStatus {
  const warranty = warrantyOf(asset, today);
  const service = serviceOf(asset, today);
  return {
    ...warranty,
    ...service,
    needsAction: warranty.warranty === 'ending' || service.service === 'overdue' || service.service === 'soon',
  };
}

export interface CoverageRow {
  asset: Asset;
  status: CoverageStatus;
}

export interface CoverageSummary {
  covered: number;
  ending: number;
  expired: number;
  unknown: number;
  serviceOverdue: number;
  serviceSoon: number;
}

export function summarizeCoverage(rows: readonly CoverageRow[]): CoverageSummary {
  const summary: CoverageSummary = { covered: 0, ending: 0, expired: 0, unknown: 0, serviceOverdue: 0, serviceSoon: 0 };
  for (const { status } of rows) {
    summary[status.warranty] += 1;
    if (status.service === 'overdue') summary.serviceOverdue += 1;
    if (status.service === 'soon') summary.serviceSoon += 1;
  }
  return summary;
}

/** Lower is more urgent: overdue service, then service soon, then warranty ending, then expired, then the rest. */
function urgency(status: CoverageStatus): number {
  if (status.service === 'overdue') return (status.serviceDays ?? 0) - 10_000;
  if (status.service === 'soon') return (status.serviceDays ?? 0) - 5_000;
  if (status.warranty === 'ending') return (status.warrantyDays ?? 0) - 2_000;
  if (status.warranty === 'expired') return 1_000 - Math.max(status.warrantyDays ?? 0, -365);
  if (status.warranty === 'unknown') return 50_000;
  return 10_000 + (status.warrantyDays ?? 0);
}

export function rankCoverage(assets: readonly Asset[], today: string): CoverageRow[] {
  return assets
    .map((asset) => ({ asset, status: coverageOf(asset, today) }))
    .sort((a, b) => urgency(a.status) - urgency(b.status) || a.asset.name.localeCompare(b.asset.name));
}

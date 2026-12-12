import type { AssetCategory } from '@/types/asset';

export type CategoryFilterId = 'all' | AssetCategory;

/** One category's share of the portfolio. */
export interface CategorySlice {
  category: AssetCategory;
  /** How many items sit in this category. */
  count: number;
  /** Sum of purchase prices in whole currency units. */
  value: number;
  /** Whole-number share; every slice together adds up to 100. */
  percent: number;
}

/** The collection's running cost total as of one purchase date. */
export interface GrowthPoint {
  /** ISO `YYYY-MM-DD`. */
  date: string;
  /** Cumulative purchase price up to and including this date, in whole currency units. */
  total: number;
}

/** Share of assets whose ownership is fully evidenced. */
export interface ProofCoverage {
  verified: number;
  total: number;
  /** 0 to 100, rounded. */
  percent: number;
}

/** The running warranty that ends soonest. */
export interface WarrantyExpiry {
  assetName: string;
  /** ISO `YYYY-MM-DD`. */
  date: string;
  daysRemaining: number;
}

export interface PortfolioStats {
  /** Value by category, largest first. */
  breakdown: CategorySlice[];
  assetCount: number;
  /** Sum of purchase prices, in whole currency units. */
  totalValue: number;
  /** Assets with a service overdue or due within the alert window. */
  alertCount: number;
  /** Cumulative spend by purchase date, oldest first. */
  growth: GrowthPoint[];
  proofCoverage: ProofCoverage;
  nextExpiry: WarrantyExpiry | null;
}

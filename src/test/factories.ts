import type { Asset, MaintenanceItem } from '@/types/asset';

let counter = 0;

/** A valid asset with sensible defaults; override only what the test cares about. */
export function makeAsset(overrides: Partial<Asset> = {}): Asset {
  counter += 1;
  return {
    id: `asset-${counter}`,
    name: `Asset ${counter}`,
    brand: 'Brand',
    modelNumber: `M-${counter}`,
    category: 'tech',
    purchasePrice: 100,
    currency: 'AUD',
    purchaseDate: '2026-01-01',
    warrantyEndDate: '2028-01-01',
    photoUrl: '',
    location: 'Office',
    status: 'unverified',
    specs: {},
    ...overrides,
  };
}

export function makeMaintenanceItem(overrides: Partial<MaintenanceItem> = {}): MaintenanceItem {
  counter += 1;
  return {
    id: `maint-${counter}`,
    assetId: 'asset-1',
    title: 'Service',
    dueDate: '2026-01-01',
    isOverdue: false,
    assetName: 'Asset 1',
    assetPhotoUrl: '',
    assetLocation: 'Home',
    assetRecordClass: '',
    ...overrides,
  };
}

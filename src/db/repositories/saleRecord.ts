import type { SQLiteDatabase } from 'expo-sqlite';

import { nextListingCheckAt } from '@/domain/assets/saleCheck';
import { toCents } from '@/lib/money';
import type { ListingPlatform } from '@/types/asset';

import { dbRun } from '../query';
import { assertVaultEditable } from './vaultAccess';

export interface ListingRecord {
  platform: ListingPlatform;
  /** Asking price in the home currency. Zero is a free or swap listing. */
  price: number;
  /** Epoch milliseconds the listing was handed off. */
  at: number;
}

/** Records a shared or opened listing and sets the first sold check-in three days later. A sold item is left as it is. */
export async function markListed(db: SQLiteDatabase, assetId: string, listing: ListingRecord): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  const checkAt = nextListingCheckAt(listing.at, listing.at);
  await dbRun(
    db,
    `UPDATE assets
        SET listed_at = ?, listed_platform = ?, listed_price_cents = ?, listing_status = 'listed',
            listing_check_at = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL AND listing_status <> 'sold'`,
    [listing.at, listing.platform, toCents(listing.price), checkAt, listing.at, assetId],
  );
}

/** Moves the sold question to the next interval. The listing, price and status stay put. */
export async function snoozeListingCheck(db: SQLiteDatabase, assetId: string, listedAt: number, now: number): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  await dbRun(
    db,
    `UPDATE assets SET listing_check_at = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL AND listing_status = 'listed'`,
    [nextListingCheckAt(listedAt, now), now, assetId],
  );
}

export interface SaleRecord {
  price: number;
  at: number;
  platform?: ListingPlatform;
}

/** Records the sale. The item stays in the portfolio until the owner moves it to the bin. */
export async function markSold(db: SQLiteDatabase, assetId: string, sale: SaleRecord): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  await dbRun(
    db,
    `UPDATE assets
        SET listing_status = 'sold', sold_at = ?, sold_price_cents = ?, sold_platform = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL`,
    [sale.at, toCents(sale.price), sale.platform ?? '', sale.at, assetId],
  );
}

/**
 * The places a personal item can be filed, in the order the category menu lists them. Earlier taxonomies
 * (tools, audiovisual, luxury, office, fleet) were folded into these by migrations v11 and v12, and
 * `normalizeCategory` maps them for older backups and imports. `electronics` was one of those and is a category
 * again (migration v28): phones, tablets, TVs and other devices that carry an IMEI or a serial number, next to
 * `tech` for computing. `accessories` holds belts, wallets, cases, chargers and the like.
 */
export const PERSONAL_CATEGORY_IDS = [
  'footwear',
  'bags',
  'accessories',
  'watches',
  'jewellery',
  'tech',
  'electronics',
  'cameras',
  'audio',
  'machinery',
  'cars',
  'garden',
  'safety',
  'appliances',
  'mobility',
  'fitness',
  'gaming',
  'outdoor',
  'instruments',
  'eyewear',
  'furniture',
  'fragrance',
  'apparel',
  'collectibles',
  'wine',
] as const;
export type PersonalCategory = (typeof PERSONAL_CATEGORY_IDS)[number];

/**
 * Places a business item can be filed (migration v13, plus later ids). Ids are distinct from every personal and
 * legacy id. The menus sort these A–Z; this array is only the set.
 */
export const BUSINESS_CATEGORY_IDS = [
  'vehicles',
  'plant',
  'trades',
  'it',
  'fitout',
  'security',
  'grounds',
  'studio',
  'warehouse',
  'hospitality',
  'retail',
  'facility',
  'clinical',
  'telecom',
  'testing',
] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORY_IDS)[number];

/** Every id an item can carry: the personal deck first, then the business deck. */
export const ASSET_CATEGORIES = [...PERSONAL_CATEGORY_IDS, ...BUSINESS_CATEGORY_IDS] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

/**
 * How the owner chooses to file a record: work or business, personal, or collectible or luxury. This is a
 * filing label the owner picks, not a tax classification, and the app never assigns it.
 */
export const RECORD_CLASSES = ['work', 'personal', 'school', 'collectible'] as const;
export type RecordClass = (typeof RECORD_CLASSES)[number];

/** How well ownership is evidenced. Derived from the serial number and receipt, never typed in. */
export type AssetStatus = 'verified' | 'partial' | 'unverified';

/** Where a prepared listing was handed off. */
export type ListingPlatform = 'facebook' | 'ebay' | 'gumtree';

/** `listed` is still for sale. `sold` has left the owned totals and kept its record. */
export type ListingStatus = 'listed' | 'sold';

export interface Asset {
  id: string;
  name: string;
  /** Another name this product goes by, such as a shop title or a short name. Absent until entered. */
  secondName?: string;
  brand: string;
  modelNumber: string;
  category: AssetCategory;
  /** Registry type id such as "fridge", when the item was registered by type. Older items have none. */
  itemType?: string;
  /** The main item this accessory belongs to. Absent when it is standalone or is itself a main item. */
  parentAssetId?: string;
  /** The owner's own filing label. Absent until they choose one. */
  recordClass?: RecordClass;
  /** Share of use (1 to 100) the owner recorded for a work item. Treated as 100 when absent. */
  workUsePct?: number;
  /**
   * The tax amount (GST, VAT, sales tax) printed on the receipt, exactly as the owner entered it, in
   * `originalCurrency`. Never calculated or checked.
   */
  gstPaid?: number;
  /**
   * The owner says they intend to claim this as a business or work expense. Absent until they turn it on. It is a
   * mark for their accountant, not a ruling: Regista never decides what is claimable.
   */
  taxClaimable?: boolean;
  /**
   * The currency code of the country whose tax applies, when the owner chose one for this item. Absent means it
   * follows the currency the item was bought in. See `features/tax/taxRegions`.
   */
  taxRegion?: string;
  /**
   * How the price relates to the tax on the receipt, as the owner said.
   * Absent until they choose. Regista does not work the amount out.
   */
  priceTax?: 'included' | 'extra' | 'hidden';
  serialNumber?: string;
  /**
   * The price shown to the owner: what was paid, converted to their home currency at the current rate.
   * Whole currency units (for example 1799 or 1799.5). Equals `originalPrice` when no conversion is needed.
   */
  purchasePrice: number;
  /** The currency `purchasePrice` is in: the owner's home currency. */
  currency: string;
  /** What was actually paid, in `originalCurrency`. This is what is stored, and what an edit shows. */
  originalPrice?: number;
  originalCurrency?: string;
  /**
   * What the owner says it would cost to replace the item today, in `originalCurrency` (not converted). Absent until
   * entered; a claim export then shows a marked estimate instead of treating the purchase price as replacement cost.
   */
  replacementValue?: number;
  /** What the owner says the item is worth today (actual cash value), in `originalCurrency`. Absent until entered. */
  actualCashValue?: number;
  purchaseDate: string; // ISO YYYY-MM-DD
  warrantyEndDate: string; // ISO YYYY-MM-DD
  warrantyProvider?: string;
  /** The owner says this item has cover beyond the basic warranty. Absent until they turn it on. */
  extendedWarranty?: boolean;
  /** What they typed about that cover: the provider and the date, as printed. */
  extendedWarrantyNote?: string;
  /** The shop or seller it was bought from, for example "JB Hi-Fi". */
  store?: string;
  /** High-res asset image, a `file://` URI inside the app's document directory. */
  photoUrl: string;
  /** Captured receipt or invoice image. */
  receiptUrl?: string;
  location: string; // e.g. "Main Kitchen", "Office Rack", "Safe"
  status: AssetStatus;
  specs: Record<string, string>;
  maintenanceIntervalDays?: number;
  nextServiceDate?: string; // ISO
  /** `HH:mm`, local. Absent means 9:00 AM. */
  nextServiceTime?: string;
  serviceNotes?: string;
  /** When the listing was last shared or opened, epoch milliseconds. */
  listedAt?: number;
  listedPlatform?: ListingPlatform;
  /** The asking price, in the home currency. */
  listedPrice?: number;
  listingStatus?: ListingStatus;
  /** When the next "Has it sold?" check-in is due, epoch milliseconds. */
  listingCheckAt?: number;
  /** When the sale was recorded, epoch milliseconds. */
  soldAt?: number;
  /** What it sold for, in the home currency. */
  soldPrice?: number;
  soldPlatform?: ListingPlatform;
}

/** An item in the bin: everything it was, plus when it was moved there (epoch milliseconds). */
export interface BinnedAsset extends Asset {
  deletedAt: number;
}

/** What the caller supplies when creating an asset. The id and proof status are assigned by the repository. */
export type NewAssetInput = Omit<Asset, 'id' | 'status'> & {
  /** Captured warranty card. Stored in the Vault; with a receipt it makes the asset fully verified. */
  warrantyCardUrl?: string;
};

export interface MaintenanceRecord {
  id: string;
  assetId: string;
  title: string;
  dueDate: string;
  /** `HH:mm`, local, for a pending service. Absent means 9:00 AM. */
  dueTime?: string;
  completedDate?: string;
  /** Derived on read: pending and past its due date. Never stored, so it cannot go stale. */
  isOverdue: boolean;
  cost?: number;
  notes?: string;
  /** Who did the work. Set when the visit is logged. */
  provider?: string;
  /** A photo or scan of the receipt for this visit. A path on this phone. */
  receiptUrl?: string;
  /** Days until the same task is due again. Absent when this task does not repeat. */
  intervalDays?: number;
}

/** A maintenance record joined with the asset it belongs to, for list screens. */
export interface MaintenanceItem extends MaintenanceRecord {
  assetName: string;
  assetPhotoUrl: string;
  /** The place stored on the item, before a home or work label is applied. */
  assetLocation: string;
  /** How the item is filed, so a workplace place can use its longer label. */
  assetRecordClass: string;
  /** Set when the item is in the Vault, so this stays hidden while the Vault is locked. */
  isVaultItem?: true;
}

export const DOCUMENT_KINDS = ['receipt', 'warranty', 'manual', 'insurance', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export interface VaultDocument {
  id: string;
  /** Set when its item is in the Vault, so this stays hidden while the Vault is locked. */
  isVaultItem?: true;
  assetId?: string;
  assetName?: string;
  kind: DocumentKind;
  title: string;
  fileUri: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: number;
}

/** A document waiting in the bin. */
export interface BinnedDocument extends VaultDocument {
  deletedAt: number;
}

export type NewDocumentInput = Omit<VaultDocument, 'id' | 'assetName' | 'createdAt'>;

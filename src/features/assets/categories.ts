import type { SymbolViewProps } from 'expo-symbols';

import {
  BUSINESS_CATEGORY_IDS,
  PERSONAL_CATEGORY_IDS,
  type AssetCategory,
  type AssetStatus,
  type BusinessCategory,
  type PersonalCategory,
} from '@/types/asset';

/** Full names, for forms, lists, the category menu and documents. */
export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  footwear: 'Footwear & Sneakers',
  bags: 'Bags, Luggage & Leather',
  accessories: 'Accessories',
  watches: 'Watches & Horology',
  jewellery: 'Jewellery & Valuables',
  tech: 'Tech & Computing',
  electronics: 'Electronics & Devices',
  cameras: 'Cameras & Optics',
  audio: 'Audio & Hi-Fi',
  machinery: 'Machinery & Workshop Tools',
  appliances: 'Kitchen & Home Appliances',
  mobility: 'Bikes & Personal Mobility',
  fitness: 'Fitness & Gym Equipment',
  gaming: 'Gaming & VR',
  outdoor: 'Outdoor & Sports',
  instruments: 'Musical Instruments',
  eyewear: 'Eyewear & Optical',
  furniture: 'Furniture & Workspace',
  fragrance: 'Fragrance & Beauty',
  apparel: 'Luxury Apparel',
  collectibles: 'Art & Collectibles',
  wine: 'Wine & Spirits',

  it: 'IT & Enterprise Computing',
  plant: 'Machinery & Workshop Plant',
  trades: 'Trades & Field Equipment',
  vehicles: 'Fleet & Commercial Vehicles',
  fitout: 'Office & Boardroom Fit-out',
  hospitality: 'Commercial Kitchen & Hospitality',
  retail: 'Retail & Point of Sale (POS)',
  studio: 'Studio, Audio & Production',
  warehouse: 'Warehouse & Logistics',
  security: 'Security & Facility Access',
  facility: 'Cleaning & Facility Care',
  clinical: 'Medical & Clinic Equipment',
  telecom: 'Telecom & Two-Way Comms',
  testing: 'Instruments & Precision Testing',
};

/** Short names that fit on a chip. */
export const CATEGORY_SHORT_LABELS: Record<AssetCategory, string> = {
  footwear: 'Footwear',
  bags: 'Bags',
  accessories: 'Accessories',
  watches: 'Watches',
  jewellery: 'Jewellery',
  tech: 'Tech',
  electronics: 'Electronics',
  cameras: 'Cameras',
  audio: 'Audio',
  machinery: 'Machinery',
  appliances: 'Appliances',
  mobility: 'Bikes',
  fitness: 'Fitness',
  gaming: 'Gaming',
  outdoor: 'Outdoor',
  instruments: 'Instruments',
  eyewear: 'Eyewear',
  furniture: 'Furniture',
  fragrance: 'Fragrance',
  apparel: 'Luxury Apparel',
  collectibles: 'Art & Collectibles',
  wine: 'Wine & Spirits',

  it: 'IT',
  plant: 'Plant',
  trades: 'Trades',
  vehicles: 'Fleet',
  fitout: 'Fit-out',
  hospitality: 'Hospitality',
  retail: 'Retail & POS',
  studio: 'Studio',
  warehouse: 'Warehouse',
  security: 'Security',
  facility: 'Facility',
  clinical: 'Medical',
  telecom: 'Telecom',
  testing: 'Testing',
};

/** What each category covers, shown as a hint when choosing one. */
export const CATEGORY_EXAMPLES: Record<AssetCategory, string> = {
  footwear: 'Sneakers, boots, dress shoes',
  bags: 'Handbags, luggage, leather goods',
  accessories: 'Belts, wallets, hats, scarves, cases, chargers, cables',
  watches: 'Watches and horology',
  jewellery: 'Rings, necklaces, gold and other valuables',
  tech: 'Laptops, desktops, monitors, storage, networking',
  electronics: 'Phones, tablets, TVs, smartwatches, drones, e-readers',
  cameras: 'Cameras, lenses, binoculars, telescopes',
  audio: 'Headphones, speakers, amplifiers, turntables',
  machinery: 'Drills, saws, mowers and workshop tools',
  appliances: 'Espresso machines, fridges, washers, vacuums',
  mobility: 'Bikes, e-bikes, scooters, skateboards',
  fitness: 'Treadmills, weights, rowers, benches',
  gaming: 'Consoles, VR headsets, controllers, gaming PCs',
  outdoor: 'Tents, golf clubs, surfboards, camping gear',
  instruments: 'Guitars, keyboards, drums, amplifiers',
  eyewear: 'Prescription glasses and sunglasses',
  furniture: 'Sofas, desks, ergonomic chairs, fit-outs',
  fragrance: 'Perfume, eau de parfum, cologne',
  apparel: 'Designer clothing and luxury fashion',
  collectibles: 'Art, prints and other collectibles',
  wine: 'Wine, champagne and spirits',

  it: 'Laptops, servers, switches, firewalls, UPS',
  plant: 'Generators, compressors, CNC, welders, pumps',
  trades: 'Power tools, ladders, access and field gear',
  vehicles: 'Vans, utes, trailers, EV chargers',
  fitout: 'Desks, chairs, printers, meeting-room AV',
  hospitality: 'Coolrooms, ovens, espresso, dishwashing',
  retail: 'POS terminals, scanners, cash drawers, label printers',
  studio: 'Cameras, microphones, mixers, lighting, editing',
  warehouse: 'Forklifts, pallet jacks, racking, handheld scanners',
  security: 'Alarms, CCTV, access control, extinguishers, safes',
  facility: 'HVAC, hot water, floor scrubbers, commercial vacuums',
  clinical: 'Clinical, dental and laboratory equipment, AEDs',
  telecom: 'Two-way radios, phone systems, repeaters',
  testing: 'Calibrated meters, gauges, analysers, test gear',
};

/** One symbol per category, as an SF Symbol on iOS and a Material Symbol on Android. */
export const CATEGORY_ICONS: Record<AssetCategory, SymbolViewProps['name']> = {
  footwear: { ios: 'figure.walk', android: 'steps' },
  bags: { ios: 'briefcase', android: 'work' },
  accessories: { ios: 'tag', android: 'sell' },
  watches: { ios: 'applewatch', android: 'watch' },
  jewellery: { ios: 'diamond', android: 'diamond' },
  tech: { ios: 'laptopcomputer', android: 'laptop_mac' },
  electronics: { ios: 'iphone', android: 'smartphone' },
  cameras: { ios: 'camera', android: 'photo_camera' },
  audio: { ios: 'headphones', android: 'headphones' },
  machinery: { ios: 'hammer', android: 'hardware' },
  appliances: { ios: 'cup.and.saucer', android: 'coffee' },
  mobility: { ios: 'bicycle', android: 'pedal_bike' },
  fitness: { ios: 'dumbbell', android: 'fitness_center' },
  gaming: { ios: 'gamecontroller', android: 'sports_esports' },
  outdoor: { ios: 'tent', android: 'camping' },
  instruments: { ios: 'music.note', android: 'music_note' },
  eyewear: { ios: 'eyeglasses', android: 'eyeglasses' },
  furniture: { ios: 'chair.lounge', android: 'chair' },
  fragrance: { ios: 'drop.fill', android: 'water_drop' },
  apparel: { ios: 'tshirt', android: 'checkroom' },
  collectibles: { ios: 'paintpalette', android: 'palette' },
  wine: { ios: 'wineglass', android: 'wine_bar' },

  it: { ios: 'server.rack', android: 'dns' },
  plant: { ios: 'gearshape.2', android: 'settings' },
  trades: { ios: 'wrench.and.screwdriver', android: 'build' },
  vehicles: { ios: 'truck.box', android: 'local_shipping' },
  fitout: { ios: 'building.2', android: 'apartment' },
  hospitality: { ios: 'fork.knife', android: 'restaurant' },
  retail: { ios: 'receipt', android: 'receipt_long' },
  studio: { ios: 'video', android: 'videocam' },
  warehouse: { ios: 'shippingbox', android: 'inventory_2' },
  security: { ios: 'checkmark.shield', android: 'verified_user' },
  facility: { ios: 'sparkles', android: 'cleaning_services' },
  clinical: { ios: 'stethoscope', android: 'stethoscope' },
  telecom: { ios: 'antenna.radiowaves.left.and.right', android: 'cell_tower' },
  testing: { ios: 'gauge', android: 'speed' },
};

export interface CategoryEntry<Id extends AssetCategory = AssetCategory> {
  id: Id;
  label: string;
  icon: SymbolViewProps['name'];
}

function entries<Id extends AssetCategory>(ids: readonly Id[]): readonly CategoryEntry<Id>[] {
  return ids.map((id) => ({ id, label: CATEGORY_LABELS[id], icon: CATEGORY_ICONS[id] }));
}

/** The personal deck: luxury, lifestyle and household. */
export const PERSONAL_CATEGORIES: readonly CategoryEntry<PersonalCategory>[] = entries(PERSONAL_CATEGORY_IDS);

/** The business deck: equipment and operational gear. */
export const BUSINESS_CATEGORIES: readonly CategoryEntry<BusinessCategory>[] = entries(BUSINESS_CATEGORY_IDS);

/** Which deck of the category menu is showing. */
export type CategoryDeck = 'personal' | 'business';

export function categoriesInDeck(deck: CategoryDeck): readonly CategoryEntry[] {
  return deck === 'business' ? BUSINESS_CATEGORIES : PERSONAL_CATEGORIES;
}

/** The deck a category belongs to. */
export function deckOf(category: AssetCategory): CategoryDeck {
  return (BUSINESS_CATEGORY_IDS as readonly string[]).includes(category) ? 'business' : 'personal';
}

export const STATUS_CAPSULE_LABELS: Record<AssetStatus, string> = {
  verified: 'Verified',
  partial: 'Partial proof',
  unverified: 'Unverified',
};

/**
 * The proof word on a collection row. Unverified is left off: the home card already names the one record
 * to strengthen, and a list of thin items should not repeat it on every line. Verified can be left off
 * where every row is verified.
 */
export function listProofLabel(status: AssetStatus, hideVerified = false): string {
  if (status === 'unverified') return '';
  if (hideVerified && status === 'verified') return '';
  return STATUS_CAPSULE_LABELS[status];
}

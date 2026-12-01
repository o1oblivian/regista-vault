import type { NewAssetInput } from '@/types/asset';

/** A past service, completed `daysAgo` days before today. */
export interface SeedService {
  title: string;
  daysAgo: number;
  cost?: number;
  notes?: string;
}

export interface SeedAsset extends Omit<NewAssetInput, 'receiptUrl' | 'nextServiceDate'> {
  id: string;
  /** The pending service, due in `dueInDays` days from today (negative once overdue). */
  nextService?: { title: string; dueInDays: number };
  history: readonly SeedService[];
}

const PHOTO_QUERY = '?auto=format&fit=crop&w=800&q=80';
const unsplash = (photoId: string) => `https://images.unsplash.com/photo-${photoId}${PHOTO_QUERY}`;

/**
 * Showcase collection loaded on first launch. Purchase and warranty dates are fixed; service
 * dates are relative to today so the Maintenance tab always shows one overdue, three upcoming
 * and several completed services. Warranty terms are illustrative, not manufacturer data.
 */
export const SEED_ASSETS: readonly SeedAsset[] = [
  {
    id: 'seed-rolex-submariner',
    name: 'Rolex Submariner Date',
    brand: 'Rolex',
    modelNumber: '126610LN',
    category: 'watches',
    serialNumber: '849X201',
    recordClass: 'collectible',
    store: 'Hardy Brothers',
    purchasePrice: 14500,
    currency: 'AUD',
    purchaseDate: '2024-06-18',
    warrantyEndDate: '2029-06-18',
    warrantyProvider: 'Rolex international warranty (5 years)',
    photoUrl: unsplash('1670404160620-a3a86428560e'),
    location: 'Safe',
    specs: { Calibre: '3235', 'Water resistance': '300 m', Bezel: 'Cerachrom' },
    maintenanceIntervalDays: 365,
    serviceNotes: 'Full set: box, papers and hang tags.',
    nextService: { title: 'Service check', dueInDays: 180 },
    history: [{ title: 'Pressure test and inspection', daysAgo: 185, cost: 210 }],
  },
  {
    id: 'seed-leica-m11',
    name: 'Leica M11 Rangefinder Camera',
    brand: 'Leica',
    modelNumber: 'M11',
    category: 'cameras',
    serialNumber: '5130471',
    recordClass: 'work',
    workUsePct: 85,
    store: 'Leica Store Sydney',
    gstPaid: 817.73,
    purchasePrice: 8995,
    currency: 'AUD',
    purchaseDate: '2025-11-02',
    warrantyEndDate: '2027-11-02',
    warrantyProvider: 'Leica Camera AG (2 years)',
    photoUrl: unsplash('1638031816744-8df1c149e595'),
    location: 'Studio shelf',
    specs: { Sensor: '60 MP BSI CMOS', Processor: 'Maestro III', Finish: 'Silver Chrome' },
    maintenanceIntervalDays: 180,
    nextService: { title: 'Sensor cleaning', dueInDays: 14 },
    history: [{ title: 'Firmware update and sensor inspection', daysAgo: 166, notes: 'Sensor clear, no dust.' }],
  },
  {
    id: 'seed-lg-g3-oled',
    name: 'LG C3 65" OLED evo 4K',
    brand: 'LG',
    modelNumber: 'OLED65C3PSA',
    category: 'tech',
    serialNumber: '308KCDM3B642',
    recordClass: 'work',
    workUsePct: 70,
    store: 'The Good Guys',
    gstPaid: 299.91,
    purchasePrice: 3299,
    currency: 'AUD',
    purchaseDate: '2026-03-14',
    warrantyEndDate: '2028-03-14',
    warrantyProvider: 'LG Electronics (24 months)',
    photoUrl: unsplash('1593359677879-a4bb92f829d1'),
    location: 'Living room',
    specs: { Display: 'OLED evo', Processor: 'α9 AI Processor 4K Gen6', 'Refresh rate': '120 Hz' },
    history: [{ title: 'Picture calibration check', daysAgo: 95, notes: 'Cinema mode verified.' }],
  },
  {
    id: 'seed-breville-barista',
    name: 'Breville Barista Touch Impress',
    brand: 'Breville',
    modelNumber: 'BES881',
    category: 'appliances',
    serialNumber: 'BTI-4X0231',
    recordClass: 'work',
    workUsePct: 50,
    store: 'Harvey Norman',
    gstPaid: 172.64,
    purchasePrice: 1899,
    currency: 'AUD',
    purchaseDate: '2025-08-20',
    warrantyEndDate: '2027-08-20',
    warrantyProvider: 'Breville Australia (2 years)',
    photoUrl: unsplash('1584347959218-f8868a287e82'),
    location: 'Kitchen',
    specs: { Heating: 'ThermoJet', Tamping: 'Impress Puck System', Portafilter: '54 mm' },
    maintenanceIntervalDays: 90,
    nextService: { title: 'Group head descaling', dueInDays: -12 },
    history: [{ title: 'Group head descaling', daysAgo: 102 }],
  },
  {
    id: 'seed-hermes-birkin',
    name: 'Hermès Birkin 25 Togo',
    brand: 'Hermès',
    modelNumber: 'Birkin 25',
    category: 'bags',
    serialNumber: 'Blind stamp Z',
    recordClass: 'collectible',
    store: 'Hermès Sydney',
    purchasePrice: 24000,
    currency: 'AUD',
    purchaseDate: '2023-04-09',
    warrantyEndDate: '2028-04-09',
    warrantyProvider: 'Hermès craftsmanship cover',
    photoUrl: unsplash('1537440437066-c585a62baf1f'),
    location: 'Safe',
    specs: { Leather: 'Togo calfskin', Hardware: 'Palladium', Colour: 'Noir' },
    serviceNotes: 'Provenance on record with the boutique.',
    history: [],
  },
  {
    id: 'seed-honda-eu2200i',
    name: 'Honda EU2200i Inverter Generator',
    brand: 'Honda',
    modelNumber: 'EU2200i',
    category: 'machinery',
    serialNumber: 'EAMT-1148263',
    recordClass: 'work',
    workUsePct: 100,
    store: 'Bunnings Warehouse',
    gstPaid: 109.09,
    purchasePrice: 1200,
    currency: 'AUD',
    purchaseDate: '2025-01-11',
    warrantyEndDate: '2028-01-11',
    warrantyProvider: 'Honda Power Equipment (3 years)',
    photoUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    location: 'Garage',
    specs: { Engine: 'GXR120 Commercial', Output: '2200 W', Noise: '48-57 dBA' },
    maintenanceIntervalDays: 180,
    nextService: { title: 'Oil change', dueInDays: 5 },
    history: [{ title: 'Oil change', daysAgo: 175, cost: 28 }],
  },
];

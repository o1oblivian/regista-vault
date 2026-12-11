import type { AssetCategory, DocumentKind, RecordClass } from '@/types/asset';

/**
 * A large, clearly fake collection for looking at every screen and the accountant pack: at least one item in
 * every category, filed as Work, Personal or Luxury (and a few left Unfiled), with receipts, warranty cards,
 * manuals and insurance schedules. Developer builds only. Every id starts with `demo-` so it can be removed.
 *
 * Deliberate gaps are included so the "missing" states are visible: work items without a receipt, without a
 * GST amount, with part-work use, and items with no filing label at all.
 */
export interface DemoItem {
  id: string;
  category: AssetCategory;
  name: string;
  brand: string;
  model: string;
  /** A realistic serial number or style code. Left out, one is generated. */
  serial?: string;
  price: number;
  /** ISO purchase date. */
  bought: string;
  warrantyMonths: number;
  store: string;
  location: string;
  /** Left out means unfiled. */
  recordClass?: RecordClass;
  /** Share of use recorded for a work item. Defaults to 100. */
  workUse?: number;
  /** Whether a GST amount was typed in from the receipt (one eleventh of the price, as printed on a receipt). */
  gst?: boolean;
  /** Which documents are on file: r receipt, w warranty card, m manual, i insurance schedule. */
  docs: string;
  /** Service interval and the next service, in days from today (negative is overdue). */
  service?: { title: string; every: number; dueIn: number; lastAgo: number; cost: number };
  /** The category's own details, such as an IMEI or a size. */
  specs?: Readonly<Record<string, string>>;
}

export const DEMO_DOC_KINDS: Record<string, { kind: DocumentKind; label: string }> = {
  r: { kind: 'receipt', label: 'tax invoice' },
  w: { kind: 'warranty', label: 'warranty card' },
  m: { kind: 'manual', label: 'user manual' },
  i: { kind: 'insurance', label: 'insurance schedule' },
};

const svc = (title: string, every: number, dueIn: number, lastAgo: number, cost: number) => ({
  title,
  every,
  dueIn,
  lastAgo,
  cost,
});

export const DEMO_ITEMS: readonly DemoItem[] = [
  // Personal deck
  { id: 'demo-footwear-1', category: 'footwear', name: 'Nike Air Jordan 1 Low OG Travis Scott "Reverse Mocha"', brand: 'Nike x Travis Scott', model: 'DM7866-162', serial: 'DM7866-162 / US10 / 0425', price: 1850, bought: '2025-12-06', warrantyMonths: 12, store: 'GOAT', location: 'Hallway', recordClass: 'personal', docs: 'r' },
  { id: 'demo-footwear-2', category: 'footwear', name: 'Salomon XT-6 GTX trail shoes', brand: 'Salomon', model: 'L41472800', serial: 'L41472800 / UK9 / 2412', price: 350, bought: '2026-06-05', warrantyMonths: 24, store: 'Salomon Store Sydney', location: 'Hallway', recordClass: 'personal', docs: 'r' },
  { id: 'demo-bags-1', category: 'bags', name: 'Rimowa Original Cabin cabin suitcase, Silver', brand: 'Rimowa', model: 'Original Cabin 92552004', serial: 'RW-92552004-884107', price: 1150, bought: '2025-09-12', warrantyMonths: 60, store: 'Rimowa Sydney', location: 'Wardrobe', recordClass: 'work', workUse: 60, gst: true, docs: 'rw' },
  { id: 'demo-watches-1', category: 'watches', name: 'Omega Speedmaster Professional Moonwatch', brand: 'Omega', model: '310.30.42.50.01.001', serial: '88112043', price: 9500, bought: '2025-10-03', warrantyMonths: 60, store: 'Hardy Brothers', location: 'Safe', recordClass: 'personal', docs: 'rwi', service: svc('Movement service and pressure test', 1825, 700, 30, 0) },
  { id: 'demo-jewellery-1', category: 'jewellery', name: 'Cartier Love bracelet, 18k yellow gold', brand: 'Cartier', model: 'CRB6035617', serial: 'CRB6035617-17-A3F2', price: 10400, bought: '2024-02-14', warrantyMonths: 24, store: 'Cartier Sydney', location: 'Safe', recordClass: 'collectible', docs: 'ri' },
  { id: 'demo-electronics-1', category: 'electronics', name: 'Apple iPhone 16 Pro Max 256GB, Natural Titanium', brand: 'Apple', model: 'A3295', serial: 'F2LXK1V9QH', price: 2199, bought: '2025-09-20', warrantyMonths: 12, store: 'Apple Store Sydney', location: 'Pocket', recordClass: 'work', workUse: 70, gst: true, docs: 'rw', specs: { IMEI: '490154203237518', Storage: '256 GB', Colour: 'Natural Titanium' } },
  { id: 'demo-accessories-1', category: 'accessories', name: 'Anker 737 power bank, 24,000 mAh 140W', brand: 'Anker', model: 'A1289', serial: 'AK737-0814452', price: 249, bought: '2026-03-02', warrantyMonths: 24, store: 'Amazon AU', location: 'Bag', recordClass: 'personal', docs: 'r', specs: { Colour: 'Black', 'Compatible with': 'USB-C laptops and phones' } },
  { id: 'demo-tech-1', category: 'tech', name: 'Apple MacBook Pro 16" M3 Max', brand: 'Apple', model: 'MUW73X/A', serial: 'C02ZK3M3MD6T', price: 6999, bought: '2025-08-12', warrantyMonths: 36, store: 'Apple Store Sydney', location: 'Home office', recordClass: 'work', workUse: 100, gst: true, docs: 'rwm' },
  { id: 'demo-cameras-1', category: 'cameras', name: 'Sony A7R V body with FE 24-70mm f/2.8 GM II', brand: 'Sony', model: 'ILCE-7RM5 + SEL2470GM2', serial: '3012456 / 1840112', price: 9898, bought: '2025-11-28', warrantyMonths: 24, store: 'Digidirect', location: 'Studio shelf', recordClass: 'work', workUse: 100, gst: true, docs: 'rw', service: svc('Sensor clean and firmware', 180, 20, 160, 120) },
  { id: 'demo-audio-1', category: 'audio', name: 'Sennheiser HD 800 S headphones', brand: 'Sennheiser', model: 'HD 800 S', serial: 'HD800S-0432119', price: 2199, bought: '2026-01-24', warrantyMonths: 24, store: 'Addicted to Audio', location: 'Lounge', recordClass: 'personal', docs: 'rwm' },
  { id: 'demo-audio-2', category: 'audio', name: 'Shure SM7B microphone with RodeCaster Pro II', brand: 'Shure / Rode', model: 'SM7B + RODECASTER Pro II', serial: 'SM7B-A4471 / RCP2-23004118', price: 1648, bought: '2026-02-11', warrantyMonths: 24, store: 'Store DJ', location: 'Studio', recordClass: 'work', workUse: 100, gst: true, docs: 'rw' },
  { id: 'demo-machinery-1', category: 'machinery', name: 'Festool TS 55 REQ plunge-cut saw', brand: 'Festool', model: 'TS 55 REQ-F-Plus', serial: 'FT-TS55-2540871', price: 1099, bought: '2025-10-30', warrantyMonths: 36, store: 'Total Tools', location: 'Workshop', recordClass: 'work', workUse: 100, gst: true, docs: 'rw', service: svc('Blade, guide rail and brush service', 365, 60, 300, 140) },
  { id: 'demo-appliances-2', category: 'appliances', name: 'Dyson V15 Detect vacuum', brand: 'Dyson', model: 'V15 Detect', price: 1099, bought: '2025-12-02', warrantyMonths: 24, store: 'Dyson', location: 'Laundry', docs: 'r' },
  { id: 'demo-mobility-1', category: 'mobility', name: 'Specialized Turbo Vado 4.0 e-bike', brand: 'Specialized', model: 'Turbo Vado 4.0', serial: 'WSBC604783912A', price: 4800, bought: '2026-04-11', warrantyMonths: 24, store: 'Bicycle Superstore', location: 'Garage', recordClass: 'work', workUse: 40, gst: true, docs: 'rwi', service: svc('Drivetrain and brake service', 180, 45, 135, 220) },
  { id: 'demo-fitness-1', category: 'fitness', name: 'Concept2 RowErg indoor rower', brand: 'Concept2', model: 'RowErg PM5', serial: 'C2-4571208', price: 1490, bought: '2025-08-30', warrantyMonths: 60, store: 'Concept2 Australia', location: 'Spare room', recordClass: 'personal', docs: 'rw' },
  { id: 'demo-gaming-1', category: 'gaming', name: 'PlayStation 5 Pro', brand: 'Sony', model: 'CFI-7000', price: 1199, bought: '2025-11-07', warrantyMonths: 12, store: 'JB Hi-Fi', location: 'Living room', recordClass: 'personal', docs: 'rw' },
  { id: 'demo-gaming-2', category: 'gaming', name: 'Custom liquid-cooled RTX 4090 workstation', brand: 'Scorptec', model: 'Custom 4090 / 7950X3D', serial: 'SCP-WS-4090-0098', price: 9800, bought: '2025-07-26', warrantyMonths: 36, store: 'Scorptec', location: 'Home office', recordClass: 'work', workUse: 75, gst: true, docs: 'rwm' },
  { id: 'demo-outdoor-1', category: 'outdoor', name: 'MSR Hubba Hubba 2P tent', brand: 'MSR', model: 'Hubba Hubba NX 2', price: 699, bought: '2026-05-02', warrantyMonths: 12, store: 'Paddy Pallin', location: 'Garage', recordClass: 'personal', docs: 'r' },
  { id: 'demo-instruments-1', category: 'instruments', name: 'Taylor 814ce acoustic guitar', brand: 'Taylor', model: '814ce', price: 4200, bought: '2025-10-18', warrantyMonths: 24, store: 'Music Junction', location: 'Lounge', recordClass: 'personal', docs: 'rwi' },
  { id: 'demo-eyewear-1', category: 'eyewear', name: 'Persol 649 sunglasses', brand: 'Persol', model: 'PO0649', price: 420, bought: '2026-01-05', warrantyMonths: 24, store: 'Sunglass Hut', location: 'Car', recordClass: 'personal', docs: 'r' },
  { id: 'demo-furniture-1', category: 'furniture', name: 'Herman Miller Embody ergonomic chair', brand: 'Herman Miller', model: 'Embody Graphite', serial: 'HM-EMB-2208841', price: 2395, bought: '2025-09-04', warrantyMonths: 144, store: 'Living Edge', location: 'Home office', recordClass: 'work', workUse: 100, gst: true, docs: 'rw' },
  { id: 'demo-furniture-2', category: 'furniture', name: 'Eames lounge chair and ottoman', brand: 'Herman Miller', model: 'Eames Lounge', price: 9800, bought: '2024-11-22', warrantyMonths: 144, store: 'Living Edge', location: 'Lounge', recordClass: 'collectible', docs: 'ri' },
  { id: 'demo-fragrance-1', category: 'fragrance', name: "Byredo Mojave Ghost eau de parfum, 100 ml", brand: 'Byredo', model: 'Mojave Ghost', serial: 'BYR-MG-100-4412', price: 320, bought: '2026-03-18', warrantyMonths: 0, store: 'Mecca', location: 'Dressing table', recordClass: 'personal', docs: 'r' },
  { id: 'demo-apparel-1', category: 'apparel', name: 'Loro Piana cashmere overcoat', brand: 'Loro Piana', model: 'FAI1234', serial: 'LP-FAI1234-50', price: 6800, bought: '2025-06-02', warrantyMonths: 12, store: 'Loro Piana Sydney', location: 'Wardrobe', recordClass: 'personal', docs: 'r' },
  { id: 'demo-collectibles-1', category: 'collectibles', name: 'Signed exhibition print, edition of 25', brand: 'Local studio', model: 'Edition 7/25', price: 1400, bought: '2024-08-19', warrantyMonths: 0, store: 'Gallery', location: 'Study', recordClass: 'collectible', docs: 'ri' },
  { id: 'demo-wine-1', category: 'wine', name: 'Penfolds Grange 2018', brand: 'Penfolds', model: 'Grange 2018', serial: 'PF-GR-2018-1104', price: 950, bought: '2025-04-12', warrantyMonths: 0, store: 'Vintage Cellars', location: 'Cellar', recordClass: 'collectible', docs: 'r' },

  // Business deck
  { id: 'demo-it-1', category: 'it', name: 'Dell PowerEdge R660 server', brand: 'Dell', model: 'PowerEdge R660', price: 6890, bought: '2025-08-12', warrantyMonths: 36, store: 'Dell Technologies', location: 'Server room', recordClass: 'work', gst: true, docs: 'rw' },
  { id: 'demo-it-2', category: 'it', name: 'Dell UltraSharp 32" 4K monitor', brand: 'Dell', model: 'U3224KB', price: 1580, bought: '2026-08-09', warrantyMonths: 36, store: 'Dell Technologies', location: 'Office', recordClass: 'work', docs: 'r' },
  { id: 'demo-plant-1', category: 'plant', name: 'Kubota KX040-4 mini excavator', brand: 'Kubota', model: 'KX040-4', price: 62500, bought: '2025-07-15', warrantyMonths: 24, store: 'Kubota Australia', location: 'Yard', recordClass: 'work', gst: true, docs: 'rwi', service: svc('500-hour service', 180, 25, 155, 780) },
  { id: 'demo-trades-1', category: 'trades', name: 'Makita 18V LXT 6-piece kit', brand: 'Makita', model: 'DLX6120PT', price: 1890, bought: '2026-02-26', warrantyMonths: 36, store: 'Bunnings Trade', location: 'Ute', recordClass: 'work', gst: true, docs: 'rw' },
  { id: 'demo-trades-2', category: 'trades', name: 'Hilti TE 70-ATC demolition hammer', brand: 'Hilti', model: 'TE 70-ATC', price: 2450, bought: '2026-09-02', warrantyMonths: 24, store: 'Hilti Store', location: 'Ute', recordClass: 'work', docs: '' },
  { id: 'demo-vehicles-1', category: 'vehicles', name: 'Toyota HiLux SR5 double cab', brand: 'Toyota', model: 'HiLux SR5', price: 68900, bought: '2025-10-08', warrantyMonths: 60, store: 'Toyota Dealership', location: 'Driveway', recordClass: 'work', workUse: 80, gst: true, docs: 'rwi', service: svc('15,000 km service', 180, 12, 168, 420) },
  { id: 'demo-fitout-1', category: 'fitout', name: 'Reception desk, custom joinery', brand: 'Local joiner', model: 'Custom', price: 7400, bought: '2025-09-19', warrantyMonths: 12, store: 'Precision Joinery', location: 'Reception', recordClass: 'work', gst: true, docs: 'r' },
  { id: 'demo-hospitality-1', category: 'hospitality', name: 'La Marzocco Linea PB 2-group', brand: 'La Marzocco', model: 'Linea PB', price: 14900, bought: '2025-08-04', warrantyMonths: 24, store: 'Coffee Machine Warehouse', location: 'Cafe bar', recordClass: 'work', gst: true, docs: 'rwm', service: svc('Group head and boiler service', 90, -14, 100, 360) },
  { id: 'demo-retail-1', category: 'retail', name: 'Zebra DS2278 barcode scanner', brand: 'Zebra', model: 'DS2278', price: 540, bought: '2026-03-10', warrantyMonths: 36, store: 'Scan Supplies', location: 'Counter', recordClass: 'work', gst: true, docs: 'rw' },
  { id: 'demo-studio-1', category: 'studio', name: 'Aputure LS 600d Pro light', brand: 'Aputure', model: 'LS 600d Pro', price: 2890, bought: '2025-12-15', warrantyMonths: 24, store: 'Procam', location: 'Studio', recordClass: 'work', gst: true, docs: 'rw' },
  { id: 'demo-warehouse-1', category: 'warehouse', name: 'Crown PE 4500 electric pallet jack', brand: 'Crown', model: 'PE 4500', price: 4350, bought: '2025-10-21', warrantyMonths: 24, store: 'Crown Equipment', location: 'Warehouse', recordClass: 'work', gst: true, docs: 'rw', service: svc('Annual safety inspection', 365, 90, 275, 190) },
  { id: 'demo-security-1', category: 'security', name: 'Hikvision 8-channel NVR camera kit', brand: 'Hikvision', model: 'DS-7608NI', price: 1650, bought: '2026-04-28', warrantyMonths: 36, store: 'Security Warehouse', location: 'Comms cupboard', recordClass: 'work', gst: true, docs: 'rw' },
  { id: 'demo-facility-1', category: 'facility', name: 'Karcher BR 40/10 scrubber dryer', brand: 'Karcher', model: 'BR 40/10 C', price: 3980, bought: '2026-05-20', warrantyMonths: 12, store: 'Karcher Centre', location: 'Store room', recordClass: 'work', gst: true, docs: 'r' },
  { id: 'demo-clinical-1', category: 'clinical', name: 'Welch Allyn Spot Vital Signs monitor', brand: 'Welch Allyn', model: 'Spot 4400', price: 2890, bought: '2025-11-13', warrantyMonths: 24, store: 'Med Supplies Co', location: 'Consulting room', recordClass: 'work', gst: true, docs: 'rwm', service: svc('Calibration check', 365, 150, 215, 180) },
  { id: 'demo-telecom-1', category: 'telecom', name: 'Yealink MP58 desk phones (4)', brand: 'Yealink', model: 'MP58', price: 780, bought: '2026-06-24', warrantyMonths: 12, store: 'Telecom Direct', location: 'Office', recordClass: 'work', gst: true, docs: 'r' },
  { id: 'demo-testing-1', category: 'testing', name: 'Fluke 1587 FC insulation multimeter', brand: 'Fluke', model: '1587 FC', price: 1950, bought: '2025-12-09', warrantyMonths: 36, store: 'Fluke Direct', location: 'Ute', recordClass: 'work', gst: true, docs: 'rw', service: svc('Annual calibration', 365, 40, 325, 210) },
];

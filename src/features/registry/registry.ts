import { CATEGORY_LABELS } from '@/domain/assets/categories';
import type { Asset, AssetCategory } from '@/types/asset';

/** Who owns it: the household, or a business. Each has its own groups, so the two never mix in one list. */
export type Segment = 'home' | 'business';

export const SEGMENT_LABELS: Record<Segment, string> = { home: 'Home', business: 'Business' };

export interface RegistryGroup {
  id: string;
  segment: Segment;
  label: string;
  blurb: string;
  /** Where this kind of thing usually lives; prefilled and editable. */
  defaultLocation: string;
}

export interface RegistryType {
  id: string;
  group: string;
  /** What people call it: "Fridge", "Espresso machine". */
  label: string;
  /** The broad bucket it belongs to for charts and filters. */
  category: AssetCategory;
  /** Typical manufacturer warranty, a starting point the owner adjusts. */
  warrantyMonths: number;
  /** Typical recurring service or compliance check, if there is one. */
  service?: { everyDays: number; task: string };
  /** Facts worth recording for this kind of item, added as empty spec rows. */
  specs: readonly string[];
  /** Other words people search by. */
  keywords?: string;
}

const GROUPS: readonly RegistryGroup[] = [
  { id: 'home-kitchen', segment: 'home', label: 'Kitchen', blurb: 'Fridges, ovens, coffee machines and small appliances', defaultLocation: 'Kitchen' },
  { id: 'home-laundry', segment: 'home', label: 'Laundry & cleaning', blurb: 'Washers, dryers and vacuums', defaultLocation: 'Home' },
  { id: 'home-computing', segment: 'home', label: 'Computers & phones', blurb: 'Laptops, phones, tablets and networking', defaultLocation: 'Home' },
  { id: 'home-entertainment', segment: 'home', label: 'Entertainment', blurb: 'TVs, audio, cameras and consoles', defaultLocation: 'Living room' },
  { id: 'home-climate', segment: 'home', label: 'Climate & water', blurb: 'Air conditioning, heaters, hot water and solar', defaultLocation: 'Home' },
  { id: 'home-living', segment: 'home', label: 'Furniture & living', blurb: 'Sofas, beds, tables and desks', defaultLocation: 'Living room' },
  { id: 'home-outdoor', segment: 'home', label: 'Garage & outdoor', blurb: 'Tools, mowers, cars, bikes and barbecues', defaultLocation: 'Garage' },
  { id: 'home-style', segment: 'home', label: 'Footwear & eyewear', blurb: 'Sneakers, boots, luggage and glasses', defaultLocation: 'Home' },
  { id: 'home-accessories', segment: 'home', label: 'Accessories', blurb: 'Belts, wallets, hats, cases, chargers and cables', defaultLocation: 'Home' },
  { id: 'home-active', segment: 'home', label: 'Fitness, sport & music', blurb: 'Gym gear, camping, scooters and instruments', defaultLocation: 'Garage' },
  { id: 'home-valuables', segment: 'home', label: 'Watches & valuables', blurb: 'Watches, bags, jewellery and art', defaultLocation: 'Safe' },

  { id: 'biz-it', segment: 'business', label: 'IT & networking', blurb: 'Computers, servers, network gear and point of sale', defaultLocation: 'Office' },
  { id: 'biz-office', segment: 'business', label: 'Office & furniture', blurb: 'Desks, chairs, printers and meeting-room AV', defaultLocation: 'Office' },
  { id: 'biz-kitchen', segment: 'business', label: 'Commercial kitchen', blurb: 'Coolrooms, ovens, espresso and dishwashing', defaultLocation: 'Shop' },
  { id: 'biz-machinery', segment: 'business', label: 'Machinery & plant', blurb: 'Generators, compressors, pumps and production equipment', defaultLocation: 'Workshop' },
  { id: 'biz-tools', segment: 'business', label: 'Workshop & tools', blurb: 'Power tools, ladders and calibrated instruments', defaultLocation: 'Workshop' },
  { id: 'biz-vehicles', segment: 'business', label: 'Vehicles & transport', blurb: 'Vans, trailers, forklifts and EV chargers', defaultLocation: 'Vehicle' },
  { id: 'biz-safety', segment: 'business', label: 'Safety & compliance', blurb: 'Extinguishers, defibrillators, alarms and cameras', defaultLocation: 'Office' },
  { id: 'biz-facilities', segment: 'business', label: 'Facilities & energy', blurb: 'HVAC, hot water, solar and lifts', defaultLocation: 'Warehouse' },
  { id: 'biz-medical', segment: 'business', label: 'Medical & lab', blurb: 'Clinical, dental and laboratory equipment', defaultLocation: 'Office' },
  { id: 'biz-retail', segment: 'business', label: 'Retail & point of sale', blurb: 'Scanners, cash drawers and label printers', defaultLocation: 'Shop' },
  { id: 'biz-studio', segment: 'business', label: 'Studio & production', blurb: 'Cameras, microphones, mixers and lighting', defaultLocation: 'Office' },
  { id: 'biz-warehouse', segment: 'business', label: 'Warehouse & logistics', blurb: 'Racking and handling equipment', defaultLocation: 'Warehouse' },
  { id: 'biz-comms', segment: 'business', label: 'Telecom & comms', blurb: 'Two-way radios and phone systems', defaultLocation: 'Office' },
];

/** Business items carry these on top of their own, so every piece of equipment can be tracked to a tag and a budget. */
const BUSINESS_SPECS = ['Asset tag', 'Cost centre'] as const;

type TypeInput = Omit<RegistryType, 'group' | 'specs'> & { specs?: readonly string[] };

function typesFor(group: string, inputs: readonly TypeInput[]): RegistryType[] {
  const isBusiness = group.startsWith('biz-');
  return inputs.map((input) => ({
    ...input,
    group,
    specs: [...(input.specs ?? []), ...(isBusiness ? BUSINESS_SPECS : [])],
  }));
}

const TYPES: readonly RegistryType[] = [
  ...typesFor('home-kitchen', [
    { id: 'fridge', label: 'Fridge', category: 'appliances', warrantyMonths: 24, service: { everyDays: 365, task: 'Clean the coils and check the door seals' }, specs: ['Capacity (L)', 'Energy rating'], keywords: 'refrigerator' },
    { id: 'freezer', label: 'Freezer', category: 'appliances', warrantyMonths: 24, service: { everyDays: 365, task: 'Defrost and check the door seals' }, specs: ['Capacity (L)'] },
    { id: 'dishwasher', label: 'Dishwasher', category: 'appliances', warrantyMonths: 24, service: { everyDays: 365, task: 'Clean the filter and spray arms' }, specs: ['Place settings'] },
    { id: 'oven', label: 'Oven & cooktop', category: 'appliances', warrantyMonths: 24, service: { everyDays: 365, task: 'Deep clean and check the seals' }, specs: ['Fuel type'], keywords: 'stove range' },
    { id: 'microwave', label: 'Microwave', category: 'appliances', warrantyMonths: 12, specs: ['Power (W)'] },
    { id: 'coffee', label: 'Coffee machine', category: 'appliances', warrantyMonths: 12, service: { everyDays: 90, task: 'Descale' }, specs: ['Type'], keywords: 'espresso' },
    { id: 'blender', label: 'Blender', category: 'appliances', warrantyMonths: 24, specs: ['Power (W)'], keywords: 'smoothie' },
    { id: 'kettle-toaster', label: 'Kettle & toaster', category: 'appliances', warrantyMonths: 12 },
    { id: 'air-fryer', label: 'Air fryer', category: 'appliances', warrantyMonths: 12, specs: ['Capacity (L)'] },
  ]),
  ...typesFor('home-laundry', [
    { id: 'washer', label: 'Washing machine', category: 'appliances', warrantyMonths: 24, service: { everyDays: 180, task: 'Clean the drum and filter' }, specs: ['Capacity (kg)'] },
    { id: 'dryer', label: 'Dryer', category: 'appliances', warrantyMonths: 24, service: { everyDays: 180, task: 'Clean the lint filter and vent' }, specs: ['Capacity (kg)'] },
    { id: 'robot-vacuum', label: 'Robot vacuum', category: 'appliances', warrantyMonths: 12, service: { everyDays: 90, task: 'Replace filters and brushes' } },
    { id: 'vacuum', label: 'Vacuum cleaner', category: 'appliances', warrantyMonths: 24, service: { everyDays: 180, task: 'Replace the filter' } },
  ]),
  ...typesFor('home-computing', [
    { id: 'laptop', label: 'Laptop', category: 'tech', warrantyMonths: 12, specs: ['Processor', 'Memory', 'Storage'], keywords: 'notebook macbook' },
    { id: 'desktop', label: 'Desktop computer', category: 'tech', warrantyMonths: 12, specs: ['Processor', 'Memory', 'Storage'], keywords: 'pc imac' },
    { id: 'phone', label: 'Phone', category: 'electronics', warrantyMonths: 12, specs: ['Storage', 'IMEI'], keywords: 'mobile iphone android smartphone galaxy pixel z fold z flip 5g handset' },
    { id: 'tablet', label: 'Tablet', category: 'electronics', warrantyMonths: 12, specs: ['Storage'], keywords: 'ipad' },
    { id: 'monitor', label: 'Monitor', category: 'tech', warrantyMonths: 36, specs: ['Size', 'Resolution'], keywords: 'screen display' },
    { id: 'printer', label: 'Printer', category: 'tech', warrantyMonths: 12 },
    { id: 'router', label: 'Wi-Fi router', category: 'tech', warrantyMonths: 24, keywords: 'modem network' },
    { id: 'smartwatch', label: 'Smartwatch', category: 'electronics', warrantyMonths: 12 },
  ]),
  ...typesFor('home-entertainment', [
    { id: 'tv', label: 'TV', category: 'appliances', warrantyMonths: 24, specs: ['Screen size', 'Panel type'], keywords: 'television oled qled bravia' },
    { id: 'audio', label: 'Soundbar & speakers', category: 'audio', warrantyMonths: 12, keywords: 'hifi sonos' },
    { id: 'console', label: 'Games console', category: 'gaming', warrantyMonths: 12, keywords: 'playstation xbox nintendo' },
    { id: 'camera', label: 'Camera', category: 'cameras', warrantyMonths: 12, specs: ['Shutter count'], keywords: 'dslr mirrorless gopro' },
    { id: 'headphones', label: 'Headphones', category: 'audio', warrantyMonths: 12, keywords: 'earbuds airpods' },
    { id: 'projector', label: 'Projector', category: 'electronics', warrantyMonths: 24, specs: ['Lamp hours'] },
  ]),
  ...typesFor('home-climate', [
    { id: 'aircon', label: 'Air conditioner', category: 'appliances', warrantyMonths: 60, service: { everyDays: 180, task: 'Clean the filters' }, specs: ['Capacity (kW)'], keywords: 'split system heat pump' },
    { id: 'heater', label: 'Heater', category: 'appliances', warrantyMonths: 24 },
    { id: 'fan', label: 'Fan', category: 'appliances', warrantyMonths: 12 },
    { id: 'hot-water', label: 'Hot water system', category: 'appliances', warrantyMonths: 60, service: { everyDays: 365, task: 'Check the relief valve and anode' }, specs: ['Capacity (L)', 'Energy source'] },
    { id: 'dehumidifier', label: 'Dehumidifier', category: 'appliances', warrantyMonths: 12 },
    { id: 'solar', label: 'Solar & battery', category: 'garden', warrantyMonths: 120, service: { everyDays: 365, task: 'Inspect and clean the panels' }, specs: ['System size (kW)', 'Inverter'] },
  ]),
  ...typesFor('home-living', [
    { id: 'sofa', label: 'Sofa', category: 'furniture', warrantyMonths: 12 },
    { id: 'bed', label: 'Bed & mattress', category: 'furniture', warrantyMonths: 120, specs: ['Size'] },
    { id: 'dining-table', label: 'Dining table', category: 'furniture', warrantyMonths: 12 },
    { id: 'desk', label: 'Desk', category: 'furniture', warrantyMonths: 12 },
    { id: 'chair', label: 'Chair', category: 'furniture', warrantyMonths: 12 },
  ]),
  ...typesFor('home-outdoor', [
    { id: 'power-tool', label: 'Power tool', category: 'machinery', warrantyMonths: 24, specs: ['Voltage'], keywords: 'drill saw' },
    { id: 'mower', label: 'Lawn mower', category: 'garden', warrantyMonths: 24, service: { everyDays: 365, task: 'Service the blades and engine' }, keywords: 'lawnmower' },
    { id: 'bbq', label: 'Barbecue', category: 'appliances', warrantyMonths: 24, keywords: 'grill' },
    { id: 'pressure-washer', label: 'Pressure washer', category: 'garden', warrantyMonths: 24, keywords: 'gurney' },
    { id: 'first-aid', label: 'First aid kit', category: 'safety', warrantyMonths: 12, keywords: 'aed defibrillator ppe bandage' },
    { id: 'extinguisher', label: 'Fire extinguisher', category: 'safety', warrantyMonths: 12, service: { everyDays: 180, task: 'Inspection' }, keywords: 'fire blanket' },
    { id: 'car', label: 'Car or vehicle', category: 'cars', warrantyMonths: 36, service: { everyDays: 180, task: 'Scheduled service' }, specs: ['Registration', 'VIN', 'Odometer'], keywords: 'ute van truck trailer motorcycle motorbike sedan suv car' },
    { id: 'bike', label: 'Bike or e-bike', category: 'mobility', warrantyMonths: 24, service: { everyDays: 180, task: 'Service and brake check' }, specs: ['Frame number'], keywords: 'bicycle scooter' },
  ]),
  ...typesFor('home-style', [
    { id: 'sneakers', label: 'Sneakers', category: 'footwear', warrantyMonths: 0, specs: ['Size', 'Colourway'], keywords: 'shoes trainers jordan' },
    { id: 'boots', label: 'Boots & dress shoes', category: 'footwear', warrantyMonths: 0, specs: ['Size'], keywords: 'shoes leather' },
    { id: 'luggage', label: 'Luggage & travel bag', category: 'bags', warrantyMonths: 24, keywords: 'suitcase carry-on rimowa' },
    { id: 'sunglasses', label: 'Sunglasses', category: 'eyewear', warrantyMonths: 12, keywords: 'ray-ban oakley' },
    { id: 'glasses', label: 'Prescription glasses', category: 'eyewear', warrantyMonths: 12, keywords: 'frames optical' },
  ]),
  ...typesFor('home-accessories', [
    { id: 'belt', label: 'Belt', category: 'accessories', warrantyMonths: 12, specs: ['Size', 'Material', 'Colour'], keywords: 'leather buckle' },
    { id: 'wallet', label: 'Wallet & cardholder', category: 'accessories', warrantyMonths: 12, specs: ['Material', 'Colour'], keywords: 'purse card holder' },
    { id: 'hat-scarf', label: 'Hat, scarf & gloves', category: 'accessories', warrantyMonths: 0, specs: ['Size', 'Material', 'Colour'], keywords: 'cap beanie glove' },
    { id: 'charger', label: 'Charger, cable & power bank', category: 'accessories', warrantyMonths: 12, specs: ['Compatible with', 'Power (W)'], keywords: 'cable adapter powerbank' },
    { id: 'case', label: 'Case, cover & sleeve', category: 'accessories', warrantyMonths: 0, specs: ['Compatible with', 'Colour'], keywords: 'phone case laptop sleeve protector' },
  ]),
  ...typesFor('home-active', [
    { id: 'treadmill', label: 'Treadmill & cardio machine', category: 'fitness', warrantyMonths: 24, service: { everyDays: 180, task: 'Lubricate the belt and check the motor' }, keywords: 'rower exercise bike elliptical' },
    { id: 'weights', label: 'Weights & home gym', category: 'fitness', warrantyMonths: 12, keywords: 'dumbbell barbell rack bench' },
    { id: 'escooter', label: 'E-scooter', category: 'mobility', warrantyMonths: 12, service: { everyDays: 180, task: 'Check brakes, tyres and battery' }, specs: ['Serial number'], keywords: 'scooter one-wheel skateboard' },
    { id: 'camping', label: 'Tent & camping gear', category: 'outdoor', warrantyMonths: 12, keywords: 'swag sleeping bag stove' },
    { id: 'sports-gear', label: 'Golf, surf & sports gear', category: 'outdoor', warrantyMonths: 12, keywords: 'golf clubs surfboard racquet ski' },
    { id: 'guitar', label: 'Guitar or bass', category: 'instruments', warrantyMonths: 12, specs: ['Serial number'], keywords: 'fender gibson amp' },
    { id: 'keys', label: 'Piano or keyboard', category: 'instruments', warrantyMonths: 24, specs: ['Serial number'], keywords: 'synth yamaha' },
  ]),
  ...typesFor('home-valuables', [
    { id: 'watch', label: 'Watch', category: 'watches', warrantyMonths: 24, service: { everyDays: 1825, task: 'Full service' }, specs: ['Reference', 'Movement'] },
    { id: 'handbag', label: 'Handbag', category: 'bags', warrantyMonths: 12, specs: ['Material', 'Colour'], keywords: 'bag purse' },
    { id: 'jewellery', label: 'Jewellery', category: 'jewellery', warrantyMonths: 12, specs: ['Metal', 'Stone'], keywords: 'ring necklace' },
    { id: 'art', label: 'Art & prints', category: 'collectibles', warrantyMonths: 0, specs: ['Artist', 'Edition'], keywords: 'painting print sculpture lithograph artwork' },
    { id: 'perfume', label: 'Perfume or cologne', category: 'fragrance', warrantyMonths: 0, specs: ['Size'], keywords: 'fragrance eau de parfum cologne scent' },
    { id: 'apparel', label: 'Coat or tailored clothing', category: 'apparel', warrantyMonths: 0, specs: ['Size'], keywords: 'jacket suit dress' },
    { id: 'collectible', label: 'Other collectible', category: 'collectibles', warrantyMonths: 0, specs: ['Edition', 'Certificate number'], keywords: 'collectable memorabilia figurine trading card limited edition' },
    { id: 'wine', label: 'Wine or spirits', category: 'wine', warrantyMonths: 0, specs: ['Vintage', 'Producer'], keywords: 'bottle cellar whisky' },
  ]),

  ...typesFor('biz-it', [
    { id: 'biz-laptop', label: 'Laptop', category: 'it', warrantyMonths: 36, specs: ['Processor', 'Memory', 'Assigned to'], keywords: 'notebook' },
    { id: 'biz-workstation', label: 'Workstation', category: 'it', warrantyMonths: 36, specs: ['Processor', 'Memory', 'Assigned to'], keywords: 'desktop pc' },
    { id: 'biz-server', label: 'Server', category: 'it', warrantyMonths: 36, service: { everyDays: 365, task: 'Firmware update and health check' }, specs: ['Rack position', 'Operating system'] },
    { id: 'biz-network', label: 'Switch, router or firewall', category: 'it', warrantyMonths: 60, service: { everyDays: 365, task: 'Firmware update' }, specs: ['Ports', 'Firmware'], keywords: 'network' },
    { id: 'biz-pos', label: 'Point-of-sale terminal', category: 'retail', warrantyMonths: 24, service: { everyDays: 365, task: 'Check and update' }, keywords: 'eftpos register' },
    { id: 'biz-phone', label: 'Phone or tablet', category: 'it', warrantyMonths: 12, specs: ['IMEI', 'Assigned to'], keywords: 'mobile ipad' },
    { id: 'biz-monitor', label: 'Monitor', category: 'it', warrantyMonths: 36, keywords: 'screen display' },
    { id: 'biz-ups', label: 'UPS battery backup', category: 'it', warrantyMonths: 24, service: { everyDays: 180, task: 'Battery test' }, specs: ['Capacity (VA)'] },
  ]),
  ...typesFor('biz-office', [
    { id: 'biz-printer', label: 'Printer or copier', category: 'fitout', warrantyMonths: 12, service: { everyDays: 90, task: 'Service and clean' }, specs: ['Meter reading'], keywords: 'photocopier' },
    { id: 'biz-desk', label: 'Desk', category: 'fitout', warrantyMonths: 60, keywords: 'workstation sit stand' },
    { id: 'biz-chair', label: 'Office chair', category: 'fitout', warrantyMonths: 60 },
    { id: 'biz-av', label: 'Meeting-room AV', category: 'fitout', warrantyMonths: 24, keywords: 'screen conference' },
    { id: 'biz-safe', label: 'Safe', category: 'security', warrantyMonths: 24 },
  ]),
  ...typesFor('biz-kitchen', [
    { id: 'biz-coolroom', label: 'Coolroom or commercial fridge', category: 'hospitality', warrantyMonths: 24, service: { everyDays: 180, task: 'Temperature check and condenser clean' }, specs: ['Capacity (L)', 'Refrigerant'], keywords: 'cold room' },
    { id: 'biz-freezer', label: 'Commercial freezer', category: 'hospitality', warrantyMonths: 24, service: { everyDays: 180, task: 'Temperature check and condenser clean' }, specs: ['Capacity (L)', 'Refrigerant'] },
    { id: 'biz-oven', label: 'Combi or deck oven', category: 'hospitality', warrantyMonths: 12, service: { everyDays: 180, task: 'Descale and service' }, specs: ['Fuel type'] },
    { id: 'biz-espresso', label: 'Espresso machine', category: 'hospitality', warrantyMonths: 12, service: { everyDays: 90, task: 'Backflush and service' }, specs: ['Groups'], keywords: 'coffee' },
    { id: 'biz-dishwasher', label: 'Commercial dishwasher', category: 'hospitality', warrantyMonths: 12, service: { everyDays: 90, task: 'Descale and clean' } },
    { id: 'biz-ice', label: 'Ice machine', category: 'hospitality', warrantyMonths: 12, service: { everyDays: 180, task: 'Sanitise and service' } },
    { id: 'biz-fryer', label: 'Fryer', category: 'hospitality', warrantyMonths: 12, service: { everyDays: 90, task: 'Filter and thermostat check' } },
  ]),
  ...typesFor('biz-machinery', [
    { id: 'biz-generator', label: 'Generator', category: 'plant', warrantyMonths: 24, service: { everyDays: 180, task: 'Oil, filter and load test' }, specs: ['Output (kVA)', 'Fuel type'] },
    { id: 'biz-compressor', label: 'Air compressor', category: 'plant', warrantyMonths: 24, service: { everyDays: 180, task: 'Drain, filter and safety valve check' }, specs: ['Pressure (kPa)'] },
    { id: 'biz-cnc', label: 'CNC or lathe', category: 'plant', warrantyMonths: 12, service: { everyDays: 180, task: 'Lubrication and calibration' }, specs: ['Hours'] },
    { id: 'biz-welder', label: 'Welder', category: 'plant', warrantyMonths: 12, service: { everyDays: 365, task: 'Service and test' } },
    { id: 'biz-pump', label: 'Pump', category: 'plant', warrantyMonths: 12, service: { everyDays: 180, task: 'Seals and bearings check' } },
    { id: 'biz-grounds', label: 'Mower or generator', category: 'grounds', warrantyMonths: 24, service: { everyDays: 365, task: 'Service and safety check' }, keywords: 'lawnmower solar pressure washer' },
  ]),
  ...typesFor('biz-tools', [
    { id: 'biz-power-tool', label: 'Power tool', category: 'trades', warrantyMonths: 24, service: { everyDays: 365, task: 'Test and tag' }, keywords: 'drill saw grinder' },
    { id: 'biz-test-gear', label: 'Test & measuring equipment', category: 'testing', warrantyMonths: 12, service: { everyDays: 365, task: 'Calibration' }, specs: ['Calibration certificate'] },
    { id: 'biz-ladder', label: 'Ladders & access equipment', category: 'trades', warrantyMonths: 12, service: { everyDays: 365, task: 'Safety inspection' }, keywords: 'scaffold' },
  ]),
  ...typesFor('biz-vehicles', [
    { id: 'biz-van', label: 'Van or ute', category: 'vehicles', warrantyMonths: 36, service: { everyDays: 180, task: 'Scheduled service' }, specs: ['Registration', 'VIN', 'Odometer'], keywords: 'car ute van truck trailer motorcycle motorbike sedan suv vehicle' },
    { id: 'biz-trailer', label: 'Trailer', category: 'vehicles', warrantyMonths: 12, service: { everyDays: 365, task: 'Safety check' }, specs: ['Registration'] },
    { id: 'biz-forklift', label: 'Forklift', category: 'warehouse', warrantyMonths: 12, service: { everyDays: 180, task: 'Safety inspection' }, specs: ['Capacity (kg)', 'Hours'] },
    { id: 'biz-ev-charger', label: 'EV charger', category: 'vehicles', warrantyMonths: 36, service: { everyDays: 365, task: 'Inspection' }, specs: ['Output (kW)'] },
    { id: 'biz-pallet-jack', label: 'Pallet jack', category: 'warehouse', warrantyMonths: 12, service: { everyDays: 365, task: 'Inspection' } },
  ]),
  ...typesFor('biz-safety', [
    { id: 'biz-extinguisher', label: 'Fire extinguisher', category: 'security', warrantyMonths: 12, service: { everyDays: 180, task: 'Six-monthly inspection' }, specs: ['Type', 'Size'] },
    { id: 'biz-aed', label: 'Defibrillator (AED)', category: 'clinical', warrantyMonths: 60, service: { everyDays: 365, task: 'Pad and battery check' }, specs: ['Pad expiry', 'Battery expiry'] },
    { id: 'biz-alarm', label: 'Alarm or CCTV', category: 'security', warrantyMonths: 24, service: { everyDays: 365, task: 'System check' }, keywords: 'camera security' },
    { id: 'biz-fire-panel', label: 'Fire panel & sprinklers', category: 'security', warrantyMonths: 24, service: { everyDays: 180, task: 'Compliance inspection' } },
  ]),
  ...typesFor('biz-facilities', [
    { id: 'biz-hvac', label: 'HVAC unit', category: 'facility', warrantyMonths: 60, service: { everyDays: 180, task: 'Filter and coil service' }, specs: ['Capacity (kW)', 'Refrigerant'], keywords: 'air conditioning' },
    { id: 'biz-hot-water', label: 'Commercial hot water', category: 'facility', warrantyMonths: 60, service: { everyDays: 365, task: 'Valve and anode check' }, specs: ['Capacity (L)'] },
    { id: 'biz-solar', label: 'Solar & battery', category: 'facility', warrantyMonths: 120, service: { everyDays: 365, task: 'Inspection' }, specs: ['System size (kW)'] },
    { id: 'biz-lift', label: 'Lift or hoist', category: 'facility', warrantyMonths: 12, service: { everyDays: 90, task: 'Compliance service' }, specs: ['Load rating'] },
  ]),
  ...typesFor('biz-medical', [
    { id: 'biz-clinical', label: 'Clinical equipment', category: 'clinical', warrantyMonths: 24, service: { everyDays: 365, task: 'Calibration and safety test' }, specs: ['Calibration due'] },
    { id: 'biz-dental', label: 'Dental chair or unit', category: 'clinical', warrantyMonths: 24, service: { everyDays: 180, task: 'Service' } },
    { id: 'biz-lab', label: 'Laboratory instrument', category: 'testing', warrantyMonths: 12, service: { everyDays: 365, task: 'Calibration' }, specs: ['Calibration due'] },
    { id: 'biz-autoclave', label: 'Autoclave', category: 'clinical', warrantyMonths: 12, service: { everyDays: 90, task: 'Validation and service' } },
  ]),
  ...typesFor('biz-retail', [
    { id: 'biz-scanner', label: 'Barcode scanner', category: 'retail', warrantyMonths: 24, keywords: 'handheld reader' },
    { id: 'biz-cash-drawer', label: 'Cash drawer', category: 'retail', warrantyMonths: 24, keywords: 'till register' },
    { id: 'biz-label-printer', label: 'Label or receipt printer', category: 'retail', warrantyMonths: 12, keywords: 'thermal zebra' },
  ]),
  ...typesFor('biz-studio', [
    { id: 'biz-camera', label: 'Camera & video gear', category: 'studio', warrantyMonths: 12, specs: ['Shutter count'], keywords: 'cinema broadcast gimbal' },
    { id: 'biz-audio-gear', label: 'Microphones, mixers & PA', category: 'studio', warrantyMonths: 12, keywords: 'audio desk speaker amplifier' },
    { id: 'biz-lighting', label: 'Studio lighting', category: 'studio', warrantyMonths: 12, keywords: 'strobe led panel' },
  ]),
  ...typesFor('biz-warehouse', [
    { id: 'biz-racking', label: 'Racking & shelving', category: 'warehouse', warrantyMonths: 60, service: { everyDays: 365, task: 'Safety inspection' } },
  ]),
  ...typesFor('biz-comms', [
    { id: 'biz-radio', label: 'Two-way radio', category: 'telecom', warrantyMonths: 12, keywords: 'walkie talkie uhf' },
    { id: 'biz-phone-system', label: 'Phone system', category: 'telecom', warrantyMonths: 24, keywords: 'pabx voip handset' },
  ]),
  ...typesFor('biz-safety', [
    { id: 'biz-access', label: 'Access control', category: 'security', warrantyMonths: 24, service: { everyDays: 365, task: 'System check' }, keywords: 'door reader intercom' },
  ]),
  ...typesFor('biz-facilities', [
    { id: 'biz-scrubber', label: 'Floor scrubber or commercial vacuum', category: 'facility', warrantyMonths: 12, service: { everyDays: 180, task: 'Service and filter change' }, keywords: 'cleaning machine' },
  ]),
];

export const REGISTRY_GROUPS: readonly RegistryGroup[] = GROUPS;
export const REGISTRY_TYPES: readonly RegistryType[] = TYPES;

export function groupsIn(segment: Segment): RegistryGroup[] {
  return GROUPS.filter((group) => group.segment === segment);
}

export function typesIn(groupId: string): RegistryType[] {
  return TYPES.filter((type) => type.group === groupId);
}

export function findGroup(id: string | undefined): RegistryGroup | undefined {
  return GROUPS.find((group) => group.id === id);
}

export function findType(id: string | undefined): RegistryType | undefined {
  return TYPES.find((type) => type.id === id);
}


/** "Fridge" for a registered item, and the broad category ("Appliances") for one that predates the registry. */
export function kindLabel(asset: Pick<Asset, 'itemType' | 'category'>): string {
  return findType(asset.itemType)?.label ?? CATEGORY_LABELS[asset.category];
}

/** A short, honest summary of what the registry prefills: "Warranty 2 yr · service every 6 mo". */
export function describeType(type: RegistryType): string {
  const warranty =
    type.warrantyMonths === 0
      ? 'No warranty'
      : type.warrantyMonths % 12 === 0
        ? `Warranty ${type.warrantyMonths / 12} yr`
        : `Warranty ${type.warrantyMonths} mo`;
  if (!type.service) return warranty;
  const days = type.service.everyDays;
  const every =
    days % 365 === 0 ? (days === 365 ? 'yearly' : `every ${days / 365} yr`) : days % 30 === 0 ? `every ${days / 30} mo` : `every ${days} days`;
  return `${warranty} · service ${every}`;
}

/**
 * The type a product name mentions, by its label or keyword as a whole word. "Smoothie blender" is a blender.
 * The longest word wins, so "headphones" is not also a phone. Nothing is returned when the name mentions none.
 */
export function typeFromWords(text: string): RegistryType | undefined {
  const tokens = new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 4));
  let best: RegistryType | undefined;
  let bestLen = 0;
  for (const type of TYPES) {
    const words = `${type.label} ${type.keywords ?? ''}`.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 4);
    for (const word of words) {
      if (!tokens.has(word) || word.length < bestLen) continue;
      if (word.length === bestLen && best) continue;
      best = type;
      bestLen = word.length;
    }
  }
  return best;
}

/** Types matching a query by name, group or alternative words, in one segment or in both. Empty query matches nothing. */
export function searchTypes(query: string, segment?: Segment): RegistryType[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  return TYPES.filter((type) => {
    const group = findGroup(type.group);
    if (!group || (segment !== undefined && group.segment !== segment)) return false;
    const haystack = `${type.label} ${group.label} ${type.keywords ?? ''}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

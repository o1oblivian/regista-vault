/**
 * The words in a product name that point at a category, and the plain name shown for each category.
 */

import type { AssetCategory, PersonalCategory } from '@/types/asset';

/**
 * Words that point to a category. The first category with a match wins, so the specific ones come before the
 * broad ones: "Nintendo Switch" is gaming before "switch" can make it network gear.
 */
export const CATEGORY_KEYWORDS: Readonly<Record<PersonalCategory, readonly string[]>> = {
  // Before bags and tech, so a perfume is never filed as a bag or a gadget.
  fragrance: [
    'eau de parfum',
    'eau de toilette',
    'eau de cologne',
    'e d p',
    'e d t',
    'parfum',
    'perfume',
    'fragrance',
    'cologne',
    'extrait',
    'edp',
    'edt',
  ],
  footwear: ['sneaker', 'sneakers', 'shoe', 'shoes', 'boot', 'boots', 'loafer', 'loafers', 'trainer', 'trainers', 'sandal', 'sandals', 'heel', 'heels', 'jordan', 'jordans'],
  bags: ['bag', 'handbag', 'tote', 'purse', 'clutch', 'backpack', 'satchel', 'wallet', 'briefcase', 'luggage', 'suitcase'],
  // After bags and before watches, electronics and tech, so a phone case, a watch strap and a laptop sleeve are
  // accessories rather than the thing they hold.
  accessories: [
    'belt', 'scarf', 'scarves', 'hat', 'beanie', 'glove', 'gloves', 'tie', 'cufflink', 'cufflinks', 'keyring',
    'keychain', 'lanyard', 'strap', 'case', 'cover', 'sleeve', 'charger', 'cable', 'adapter', 'power bank',
    'powerbank', 'stylus',
  ],
  watches: ['watch', 'chronograph', 'chronometer', 'timepiece', 'diver', 'gmt', 'wristwatch'],
  jewellery: ['jewellery', 'jewelry', 'necklace', 'bracelet', 'earring', 'earrings', 'pendant', 'ring', 'diamond'],
  cameras: ['camera', 'mirrorless', 'dslr', 'lens', 'gopro', 'drone', 'binoculars', 'telescope', 'tripod'],
  gaming: ['console', 'playstation', 'xbox', 'nintendo', 'vr', 'oculus', 'quest', 'controller', 'gaming'],
  audio: ['headphones', 'earbuds', 'airpods', 'speaker', 'soundbar', 'amplifier', 'turntable', 'hifi', 'subwoofer', 'receiver', 'microphone'],
  eyewear: ['glasses', 'sunglasses', 'eyeglasses', 'spectacles', 'goggles'],
  instruments: ['guitar', 'piano', 'ukulele', 'violin', 'drum', 'drums', 'saxophone', 'trumpet', 'flute', 'cello', 'synthesizer', 'synth'],
  mobility: ['bike', 'bicycle', 'ebike', 'scooter', 'skateboard', 'unicycle', 'hoverboard'],
  fitness: ['treadmill', 'dumbbell', 'dumbbells', 'kettlebell', 'barbell', 'rower', 'rowing', 'bench', 'peloton', 'elliptical', 'weights'],
  outdoor: ['tent', 'camping', 'kayak', 'surfboard', 'snowboard', 'ski', 'skis', 'golf', 'fishing', 'paddleboard', 'hiking', 'canoe', 'racquet', 'racket'],
  // Devices that carry an IMEI or a serial number and are not computers. Before tech, so a phone is not tech.
  electronics: [
    'phone', 'iphone', 'smartphone', 'handset', 'mobile phone', 'cell phone', '5g phone', '5g handset', 'foldable phone',
    'tablet', 'ipad', 'smartwatch', 'apple tv', 'fire tv', 'projector', 'kindle', 'ereader', 'e reader', 'fitbit',
  ],
  tech: [
    'laptop', 'macbook', 'notebook', 'desktop', 'imac', 'workstation', 'monitor', 'router', 'switch', 'printer',
    'scanner', 'modem', 'nas', 'firewall', 'ups', 'copier',
  ],
  appliances: [
    'coffee', 'espresso', 'fridge', 'refrigerator', 'freezer', 'washer', 'washing', 'dryer', 'dishwasher',
    'vacuum', 'oven', 'cooktop', 'blender', 'mixer', 'kettle', 'toaster', 'microwave', 'purifier',
    'humidifier', 'airfryer', 'fryer', 'cooker', 'grinder', 'juicer', 'appliance',
    'tv', 'television', 'televisions', 'oled', 'qled', 'bravia',
    'blastboss', 'blendboss', 'foodi', 'nutribullet', 'thermomix',
  ],
  machinery: [
    'drill', 'saw', 'driver', 'sander', 'chainsaw', 'compressor', 'wrench', 'impact',
    'hammer', 'welder', 'trimmer', 'blower', 'jigsaw', 'planer', 'multitool', 'inverter', 'impact driver',
  ],
  cars: [
    'car', 'cars', 'vehicle', 'ute', 'van', 'truck', 'trailer', 'motorcycle', 'motorbike', 'forklift',
    'sedan', 'suv', 'pickup',
  ],
  garden: ['mower', 'lawnmower', 'generator', 'solar', 'pressure washer', 'leaf blower', 'hedge trimmer', 'whipper snipper', 'brush cutter'],
  safety: ['extinguisher', 'aed', 'defibrillator', 'ppe', 'first aid', 'test and tag', 'pat tester', 'fire blanket'],
  furniture: [
    'sofa', 'couch', 'lounge', 'armchair', 'recliner', 'ottoman', 'sectional', 'sideboard', 'bookshelf',
    'wardrobe', 'dresser', 'desk', 'table', 'chair', 'stool', 'bed', 'mattress', 'bedframe', 'cabinet',
  ],
  // Last, so "wine fridge" is an appliance, "dress shoes" are footwear and "dress watch" is a watch.
  apparel: ['jacket', 'coat', 'overcoat', 'blazer', 'suit', 'dress', 'jumper', 'sweater', 'hoodie', 'jeans', 'trousers', 'knitwear', 'cashmere'],
  collectibles: ['painting', 'sculpture', 'artwork', 'lithograph', 'figurine', 'memorabilia', 'collectible', 'collectable', 'trading card'],
  wine: ['wine', 'champagne', 'prosecco', 'whisky', 'whiskey', 'bourbon', 'cognac', 'brandy', 'vodka', 'gin', 'rum', 'tequila', 'liqueur'],
};

export const CATEGORY_NAMES: Readonly<Record<AssetCategory, string>> = {
  footwear: 'footwear',
  bags: 'bags and leather goods',
  accessories: 'accessories',
  watches: 'watches',
  jewellery: 'jewellery and valuables',
  tech: 'tech and computing',
  electronics: 'electronics and devices',
  cameras: 'cameras and optics',
  audio: 'audio and hi-fi',
  machinery: 'machinery and tools',
  cars: 'cars and vehicles',
  garden: 'garden, lawn and property',
  safety: 'safety and compliance',
  appliances: 'kitchen and home appliances',
  mobility: 'bikes and personal mobility',
  fitness: 'fitness equipment',
  gaming: 'gaming and VR',
  outdoor: 'outdoor and sports gear',
  instruments: 'musical instruments',
  eyewear: 'eyewear',
  furniture: 'furniture and workspace',
  fragrance: 'fragrance',
  apparel: 'luxury apparel',
  collectibles: 'art and collectibles',
  wine: 'wine and spirits',
  it: 'IT and enterprise computing',
  plant: 'machinery and workshop plant',
  trades: 'trades and field equipment',
  vehicles: 'cars and fleet vehicles',
  fitout: 'office and boardroom fit-out',
  hospitality: 'commercial kitchen and hospitality',
  retail: 'retail and point-of-sale gear',
  studio: 'studio, audio and production gear',
  warehouse: 'warehouse and logistics equipment',
  security: 'safety and compliance',
  grounds: 'garden, lawn and grounds',
  facility: 'cleaning and facility care',
  clinical: 'medical and clinic equipment',
  telecom: 'telecom and two-way comms',
  testing: 'instruments and precision testing',
};

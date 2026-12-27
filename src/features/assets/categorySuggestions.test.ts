import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUSINESS_CATEGORY_IDS, PERSONAL_CATEGORY_IDS, type AssetCategory } from '@/types/asset';

import { autoSelectedCategory, confidentCategory, suggestCategories, type CategorySuggestion } from './categorySuggestions';

/** Names as they come off a listing or get typed in, and the category each one belongs in. */
const CLEAR: readonly (readonly [string, AssetCategory])[] = [
  ['Sony WH-1000XM5 Wireless Headphones', 'audio'],
  ['iPhone 16 Pro Max 256GB', 'electronics'],
  ['Apple MacBook Pro 14', 'tech'],
  ['Samsung Galaxy S24 Ultra', 'electronics'],
  ['Samsung Galaxy Z Fold8 Ultra 256GB Cream', 'electronics'],
  ['Galaxy Z Flip7', 'electronics'],
  ['Home Energy Storage System', 'garden'],
  ['LG mobile', 'electronics'],
  ['Anker 737 Power Bank', 'accessories'],
  ['Nike Air Max 90', 'footwear'],
  ['Ray-Ban Wayfarer', 'eyewear'],
  ['Rolex Submariner', 'watches'],
  ['Breville Barista Express', 'appliances'],
  ['Dyson V15 Detect', 'appliances'],
  ['DeWalt DCD791 Drill', 'machinery'],
  ['Canon EOS R6', 'cameras'],
  ['Sony A7 IV', 'cameras'],
  ['Nintendo Switch OLED', 'gaming'],
  ['PlayStation 5', 'gaming'],
  ['Xbox Series X', 'gaming'],
  ['Steam Deck OLED', 'gaming'],
  ['Meta Quest 3', 'gaming'],
  ['Louis Vuitton Neverfull', 'bags'],
  ['Hermes Birkin 25', 'bags'],
  ['Fender Stratocaster', 'instruments'],
  ['Yamaha P-125 Piano', 'instruments'],
  ['Specialized Turbo Vado', 'mobility'],
  ['Peloton Bike+', 'fitness'],
  ['Weber Spirit Grill', 'outdoor'],
  ['Herman Miller Aeron', 'furniture'],
  ['Ikea Poang Armchair', 'furniture'],
  ['Chanel No 5 Eau de Parfum', 'fragrance'],
  ['Moncler Jacket', 'apparel'],
  ['Penfolds Grange 2018', 'wine'],
  ['Macallan 18 whisky', 'wine'],
  ['Bose QuietComfort Ultra', 'audio'],
  ['Apple AirPods Pro 2', 'audio'],
  ['Samsung Galaxy Buds', 'audio'],
  ['Sonos Arc Soundbar', 'audio'],
  ['LG C3 65 OLED TV', 'appliances'],
  ['tv', 'appliances'],
  ['Samsung television', 'appliances'],
  ['Sony Bravia', 'appliances'],
  ['LG QLED', 'appliances'],
  ['Garmin Fenix 7', 'electronics'],
  ['Fitbit Charge 6', 'electronics'],
  ['Oura Ring Gen 3', 'electronics'],
  ['Kindle Paperwhite', 'electronics'],
  ['iPad Air', 'electronics'],
  ['Google Pixel 9 Pro', 'electronics'],
  ['Galaxy 26 ultra', 'electronics'],
  ['Philips Hue Bridge', 'electronics'],
  ['Ring Video Doorbell', 'electronics'],
  ['Samsung 990 Pro SSD 2TB', 'tech'],
  ['Logitech MX Master 3S Mouse', 'tech'],
  ['Dell XPS 15', 'tech'],
  ['Lenovo ThinkPad X1', 'tech'],
  ['Brother HL-L2350DW Printer', 'tech'],
  ['Wacom Intuos Tablet', 'tech'],
  ['Cartier Love Bracelet', 'jewellery'],
  ['Tiffany Diamond Ring', 'jewellery'],
  ['Gucci Leather Belt', 'accessories'],
  ['Samsung Charger 45W', 'accessories'],
  ['Apple iPhone 15 Case', 'accessories'],
  ['Montblanc Meisterstuck Pen', 'accessories'],
  ['Patagonia Nano Puff', 'apparel'],
  ['KitchenAid Stand Mixer', 'appliances'],
  ['Stihl MS 170 Chainsaw', 'machinery'],
  ['GoPro Hero 12', 'cameras'],
  ['Lego Millennium Falcon', 'collectibles'],
  ['Tag Heuer Carrera', 'watches'],
  ['Apple Watch Series 9', 'electronics'],
];

/** Titles as shops write them: sizes, colours, packaging words and punctuation around the name. */
const LISTINGS: readonly (readonly [string, AssetCategory])[] = [
  ['Sony WH-1000XM5 Wireless Noise Canceling Headphones, Black', 'audio'],
  ['Apple iPhone 15 Pro Max 256GB Natural Titanium (Unlocked)', 'electronics'],
  ['Samsung 55" Class QLED 4K Smart TV QN55Q60C', 'appliances'],
  ['Dyson V8 Absolute Cordless Vacuum Cleaner', 'appliances'],
  ['Instant Pot Duo 7-in-1 Electric Pressure Cooker, 6 Quart', 'appliances'],
  ['Bosch 12V Max Cordless Drill/Driver Kit', 'machinery'],
  ['Fujifilm Instax Mini 12 Instant Camera', 'cameras'],
  ["Nike Men's Air Force 1 '07 Sneakers", 'footwear'],
  ['Ray-Ban RB2140 Original Wayfarer Sunglasses', 'eyewear'],
  ['Casio G-Shock GA-2100-1A Analog-Digital Watch', 'watches'],
  ['Logitech MX Keys S Wireless Keyboard', 'tech'],
  ['TP-Link Archer AX55 WiFi 6 Router', 'tech'],
  ['Spigen Tough Armor Case for iPhone 15 Pro', 'accessories'],
  ['UGREEN USB C Hub 5 in 1', 'tech'],
  ['Bose SoundLink Flex Bluetooth Portable Speaker', 'audio'],
  ['Weber Original Kettle Premium Charcoal Grill 22"', 'outdoor'],
  ['Herschel Little America Backpack', 'bags'],
  ['Razer DeathAdder V3 Gaming Mouse', 'gaming'],
  ['Canon PIXMA TR4720 All-in-One Printer', 'tech'],
  ['Samsung Galaxy Watch6 Classic', 'electronics'],
  ['Garmin Forerunner 265 Running Smartwatch', 'electronics'],
  ['Funko Pop! Vinyl: Marvel - Spider-Man', 'collectibles'],
  ['Penfolds Bin 389 Cabernet Shiraz 2020 750ml', 'wine'],
  ['Chanel Coco Mademoiselle Eau de Parfum 100ml', 'fragrance'],
  ['Specialized Rockhopper Sport 29 Mountain Bike', 'mobility'],
  ['Makita XFD131 18V Brushless Drill', 'machinery'],
  ['Herman Miller Embody Gaming Chair', 'furniture'],
  ['Samsung EVO Select 128GB microSD Memory Card', 'tech'],
  ['Manfrotto Compact Action Tripod', 'cameras'],
  ['Dell UltraSharp 27 Monitor U2723QE', 'tech'],
  ['Hunter Original Tall Rain Boots', 'footwear'],
  ['Toyota Hilux ute', 'cars'],
  ['Ford Transit van', 'cars'],
  ['Honda motorcycle', 'cars'],
  ['Honda lawn mower', 'garden'],
  ['Fire extinguisher', 'safety'],
];

describe('category suggestions from a shop title', () => {
  for (const [name, expected] of LISTINGS) {
    it(`files "${name}" under ${expected}`, () => {
      const [first] = suggestCategories({ name }, PERSONAL_CATEGORY_IDS);
      assert.equal(first?.category, expected);
      assert.equal(first?.best, true, 'should be clear enough to fill in');
    });
  }
});

describe('category suggestions from a name', () => {
  for (const [name, expected] of CLEAR) {
    it(`files "${name}" under ${expected}`, () => {
      const [first] = suggestCategories({ name });
      assert.equal(first?.category, expected);
      assert.equal(first?.best, true, 'should be clear enough to fill in');
    });
  }

  it('does not fill in a guess when two categories are equally likely', () => {
    const [first, second] = suggestCategories({ name: 'Yeti Tumbler' });
    assert.equal(first.best, false);
    assert.deepEqual(new Set([first.category, second.category]), new Set(['outdoor', 'accessories']));
    assert.equal(confidentCategory({ name: 'Yeti Tumbler' }), null);
  });

  it('offers nothing for a name that says nothing', () => {
    assert.deepEqual(suggestCategories({ name: 'Thing 42' }), []);
    assert.deepEqual(suggestCategories({ name: '' }), []);
    assert.deepEqual(suggestCategories({}), []);
  });

  it('reads the thing a name is about, not a model it mentions', () => {
    assert.equal(suggestCategories({ name: 'Apple iPhone 15 Case' })[0].category, 'accessories');
    assert.equal(suggestCategories({ name: 'Samsung Charger 45W' })[0].category, 'accessories');
    assert.equal(suggestCategories({ name: 'Apple TV 4K' })[0].category, 'electronics');
    assert.equal(suggestCategories({ name: 'Fire TV Stick' })[0].category, 'electronics');
    assert.equal(suggestCategories({ name: 'Nintendo Switch OLED' })[0].category, 'gaming');
    assert.equal(suggestCategories({ name: 'tv unit' })[0].category, 'furniture');
  });

  it('does not file an accessory under the device it is made for', () => {
    const cases: readonly (readonly [string, AssetCategory])[] = [
      ['Spigen Case for Samsung Galaxy S24', 'accessories'],
      ['Apple iPhone 15 Case Silicone MagSafe', 'accessories'],
      ['Anker USB C Cable for iPhone', 'accessories'],
      ['Headphone Stand Compatible with Sony WH-1000XM5', 'accessories'],
    ];
    for (const [name, expected] of cases) {
      const [first] = suggestCategories({ name });
      assert.equal(first?.category, expected, name);
      assert.equal(first?.best, true, name);
    }
  });

  it('reads the rest of a name when the part before "for" says nothing', () => {
    assert.equal(suggestCategories({ name: 'Gift for Sony Headphones' })[0].category, 'audio');
  });

  it('takes the thing from the name, not from the brand or model added after it', () => {
    const [first] = suggestCategories({ name: 'Apple 20W USB-C Power Adapter', brand: 'Apple', modelNumber: 'MHJA3' });
    assert.equal(first.category, 'accessories');
    assert.equal(first.best, true);
  });

  it('ignores case, punctuation and plurals', () => {
    assert.equal(suggestCategories({ name: 'SONY WH-1000XM5 HEADPHONES!!' })[0].category, 'audio');
    assert.equal(suggestCategories({ name: 'noise cancelling headphone' })[0].category, 'audio');
  });

  it('takes the brand and model fields as part of the name', () => {
    const [first] = suggestCategories({ name: 'Barista Express', brand: 'Breville' });
    assert.equal(first.category, 'appliances');
    assert.equal(first.best, true);
  });

  it('says why in plain words', () => {
    assert.equal(suggestCategories({ name: 'Studio Headphones' })[0].reason, '“headphones” in the name');
    assert.match(suggestCategories({ name: 'Rolex Submariner' })[0].reason, /Submariner is a Watches model/);
  });

  it('shows at most the requested number, best first, none below the floor', () => {
    const list = suggestCategories({ name: 'Nintendo Switch OLED' }, undefined, 2);
    assert.ok(list.length <= 2);
    for (let index = 1; index < list.length; index += 1) assert.ok(list[index - 1].score >= list[index].score);
    assert.ok(list.every((entry) => entry.score >= 3));
  });
});

describe('other signals', () => {
  it('trusts a chosen item type over a vague name', () => {
    const [first] = suggestCategories({ name: 'My old one', itemType: 'laptop' });
    assert.equal(first.category, 'tech');
    assert.equal(first.best, true);
    assert.match(first.reason, /Chosen type: /);
  });

  it('trusts what the owner filed the same product under before', () => {
    const [first] = suggestCategories({ name: 'Thing', remembered: 'fitness' });
    assert.equal(first.category, 'fitness');
    assert.equal(first.best, true);
    assert.equal(first.reason, 'You filed this product before');
  });

  it('reads a listing, counting its nouns and models but not its brand wording', () => {
    const [first] = suggestCategories({ listing: 'Wireless Noise Cancelling Headphones' });
    assert.equal(first.category, 'audio');
    assert.match(first.reason, /The listing says “headphones”/);
    assert.deepEqual(suggestCategories({ listing: 'Crucial gift for him' }), []);
  });

  it('lets a listing back up a plain name', () => {
    const [first] = suggestCategories({ name: 'Wh 1000', listing: 'Sony headphones' });
    assert.equal(first.category, 'audio');
  });

  it('counts only a maker or a model line from a printed label, at half strength', () => {
    assert.deepEqual(suggestCategories({ label: 'Keep dry. Headphones. Made in China. Rated 5V 2A' }), []);
    const [first] = suggestCategories({ label: 'DELL Inspiron 15 3520 Service Tag 4KQ2P33' });
    assert.equal(first.category, 'tech');
    assert.equal(first.best, true);
  });

  it('uses the way the owner filed a brand before to settle a tie, without overruling a clear name', () => {
    const tied = suggestCategories({ name: 'Yeti Tumbler', brand: 'Yeti', brandHistory: { outdoor: 4 } });
    assert.equal(tied[0].category, 'outdoor');
    assert.equal(tied[0].best, true);
    assert.match(tied[0].reason, /You filed 4 other Yeti items under Outdoor/i);
    const clear = suggestCategories({ name: 'Sony WH-1000XM5 Headphones', brand: 'Sony', brandHistory: { cameras: 5 } });
    assert.equal(clear[0].category, 'audio');
  });

  it('gives a little to a brand the owner has filed once, and says "item" for one', () => {
    const [first] = suggestCategories({ name: 'Yeti Tumbler', brand: 'Yeti', brandHistory: { outdoor: 1 } });
    assert.equal(first.category, 'outdoor');
    assert.match(first.reason, /You filed 1 other Yeti item under/);
  });
});

describe('only the categories allowed', () => {
  it('suggests only categories on the list', () => {
    const list = suggestCategories({ name: 'Sony WH-1000XM5 Headphones' }, ['bags', 'watches']);
    assert.deepEqual(list, []);
  });

  it('carries a household category over to its business counterpart on a Commercial plan', () => {
    const business: AssetCategory[] = [...BUSINESS_CATEGORY_IDS];
    const cases: readonly (readonly [string, AssetCategory])[] = [
      ['Dell XPS 15', 'it'],
      ['Samsung Galaxy S24 Ultra', 'telecom'],
      ['Shure SM58 Microphone', 'studio'],
      ['Canon EOS R6', 'studio'],
      ['Breville Barista Express', 'hospitality'],
      ['Toyota Hilux ute', 'vehicles'],
      ['Toyota forklift', 'vehicles'],
    ];
    for (const [name, expected] of cases) {
      const [first] = suggestCategories({ name }, business);
      assert.equal(first?.category, expected, name);
      assert.ok(business.includes(first.category));
    }
  });

  it('never returns a business category on a Personal plan', () => {
    const personal: AssetCategory[] = [...PERSONAL_CATEGORY_IDS];
    for (const [name] of CLEAR) {
      for (const entry of suggestCategories({ name }, personal)) assert.ok(personal.includes(entry.category), `${name}: ${entry.category}`);
    }
  });

  it('files an item type under the allowed stand-in too', () => {
    const [first] = suggestCategories({ itemType: 'laptop' }, [...BUSINESS_CATEGORY_IDS]);
    assert.equal(first.category, 'it');
  });
});

describe('confidentCategory', () => {
  it('returns the clear leader, or null', () => {
    assert.equal(confidentCategory({ name: 'Rolex Submariner' })?.category, 'watches');
    assert.equal(confidentCategory({ name: 'Thing 42' }), null);
    assert.equal(confidentCategory({ name: 'Samsung Galaxy S24 Case' }), null);
  });
});

describe('power and storage hardware is not a phone', () => {
  for (const name of ['Home Battery Storage 13.5kWh', 'Hybrid Inverter 10kW', 'Energy Storage System 5kW', 'Portable Power Unit 1200W']) {
    it(`does not suggest Phones & Devices for "${name}"`, () => {
      const [first] = suggestCategories({ name });
      assert.notEqual(first?.category, 'electronics');
    });
  }

  it('still files home energy storage under garden', () => {
    const [first] = suggestCategories({ name: 'Home Battery Storage 13.5kWh' });
    assert.equal(first?.category, 'garden');
  });
});

describe('Step 2 suggestion and selection alignment', () => {
  const ranked: readonly CategorySuggestion[] = [
    { category: 'outdoor', reason: 'Top ranked', score: 4, best: false },
    { category: 'furniture', reason: 'Second', score: 3, best: false },
  ];

  it('auto-selects the top-ranked suggestion when there is no manual choice', () => {
    const suggestions = suggestCategories({ name: 'Wireless Headphones' });
    assert.ok(suggestions.length > 0);
    assert.equal(suggestions[0]?.category, 'audio');
    assert.equal(autoSelectedCategory('', suggestions, false), suggestions[0]?.category);
    assert.equal(autoSelectedCategory('', ranked, false), 'outdoor');
  });

  it('keeps a manual choice even when suggestions point elsewhere', () => {
    assert.equal(autoSelectedCategory('bags', ranked, true), 'bags');
    assert.equal(autoSelectedCategory('', ranked, true), '');
  });

  it('keeps the current choice when there is no suggestion to align with', () => {
    assert.equal(autoSelectedCategory('bags', [], false), 'bags');
    assert.equal(autoSelectedCategory('', [], false), '');
  });
});

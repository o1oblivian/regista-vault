import { CATEGORY_KEYWORDS } from '@/features/catalog/logic/categoryKeywords';
import type { AssetCategory } from '@/types/asset';

/**
 * What words say about the kind of item. Three kinds of cue, from weakest to strongest evidence:
 *
 * - `nouns`: what the thing is ("headphones", "jacket"). The last word of a name is usually the thing itself, so a
 *   noun there counts for more.
 * - `brands`: makers whose products are, near enough, all one kind. Brands that cross kinds (Sony, Samsung, Apple,
 *   Canon, Panasonic) are left out on purpose; their model lines are listed instead.
 * - `lines`: model lines and phrases that give the kind away on their own ("submariner", "air max", "galaxy buds").
 *
 * This is a classifier's vocabulary, not a catalog of products. Lists are comma separated and written in plain
 * lowercase; punctuation in a name is ignored when matching, so "wh-1000xm5" is "wh 1000xm5". A word that is also
 * a thing in another kind ("iphone" is the phone, but "iphone case" is not) belongs in `nouns`, never in `lines`,
 * so that a noun later in the name can outrank it.
 */
export interface Cues {
  nouns?: string;
  brands?: string;
  lines?: string;
}

/** Nouns that often mean something else, so they count for less than a clear product word. */
export const WEAK_NOUNS = new Set([
  'ring', 'switch', 'bench', 'table', 'chair', 'bed', 'impact', 'blower', 'mixer', 'driver', 'receiver', 'controller',
  'quest', 'gin', 'rum', 'coat', 'dress', 'suit', 'heel', 'heels', 'coffee', 'weights', 'tie', 'diver',
  'gmt', 'diamond', 'ups', 'nas', 'vr', 'ski', 'skis', 'drum', 'drums', 'lounge', 'wrench',
  'hammer', 'saw', 'mount', 'stand', 'press', 'gauge', 'safe', 'till', 'pos', 'scale', 'scales', 'rack', 'slide',
  'derby', 'mule', 'wedge', 'pen', 'flask', 'charm', 'pearl', 'vest', 'shelf', 'rug', 'paddle', 'cooler', 'grill',
  'repeater', 'sweeper', 'server', 'comic', 'stamp', 'coin', 'vinyl', 'shades', 'handset',
]);

/** Extra product words, on top of the keyword lists the spec estimator already uses. */
const EXTRA: Partial<Record<AssetCategory, Cues>> = {
  footwear: {
    nouns: 'slipper, slide, clog, oxford, derby, brogue, stiletto, espadrille, cleat, mule, wedge, running shoe',
    brands:
      'nike, adidas, puma, new balance, asics, reebok, converse, birkenstock, crocs, dr martens, timberland, ugg, ' +
      'clarks, skechers, jimmy choo, manolo blahnik, christian louboutin, louboutin, salomon, hoka, brooks, saucony, ' +
      'merrell, allbirds, veja, golden goose, common projects, on running',
    lines:
      'air max, air force, air jordan, jordan 1, yeezy, stan smith, chuck taylor, old skool, speedcross, gel kayano, ' +
      'ultraboost, cloudmonster, pegasus, suede classic, speedgoat',
  },
  bags: {
    nouns: 'rucksack, duffel, duffle, messenger, crossbody, pouch, weekender, holdall, trolley case, carry on, tote bag',
    brands: 'louis vuitton, samsonite, rimowa, tumi, herschel, longchamp, kate spade, coach, fjallraven, eastpak, mulberry, goyard',
    lines:
      'birkin, hermes kelly, neverfull, keepall, alma bb, capucines, lady dior, boy bag, classic flap, ' +
      'jumbo flap, le pliage, kanken, onthego',
  },
  accessories: {
    nouns:
      'pen, fountain pen, ballpoint, lighter, umbrella, tumbler, flask, card holder, cardholder, money clip, bow tie, ' +
      'pocket square, headband, mittens, earmuffs, phone case, screen protector, wireless charger, usb c cable, ' +
      'lightning cable, extension lead, power board, surge protector, laptop stand, phone stand, headphone stand, tablet stand, ' +
      'phone mount, car mount, phone holder, car charger, power adapter, travel adapter, screen guard, tempered glass',
    brands: 'zippo',
    lines: 'meisterstuck, magsafe charger',
  },
  watches: {
    brands:
      'rolex, omega, patek philippe, audemars piguet, tag heuer, breitling, iwc, panerai, tudor, longines, tissot, seiko, ' +
      'citizen, hublot, jaeger lecoultre, vacheron constantin, grand seiko, nomos, oris, bell ross, ' +
      'richard mille, a lange sohne, swatch, timex',
    lines:
      'submariner, daytona, datejust, day date, gmt master, sea dweller, yacht master, oyster perpetual, speedmaster, ' +
      'seamaster, royal oak, aquanaut, navitimer, santos de cartier, tank must, reverso, luminor, ' +
      'moonswatch, black bay, pelagos, g shock, gshock, chronograph, automatic watch',
  },
  jewellery: {
    nouns: 'bangle, brooch, anklet, charm, choker, signet, solitaire, pearl, sapphire, emerald, gemstone, gold chain, engagement ring, wedding band',
    brands: 'tiffany, bulgari, bvlgari, van cleef, pandora, swarovski, graff, harry winston, mikimoto, david yurman',
    lines: 'love bracelet, juste un clou, trinity ring, alhambra, tennis bracelet',
  },
  tech: {
    nouns:
      'ssd, hard drive, hdd, keyboard, mouse, webcam, docking station, usb hub, gpu, graphics card, motherboard, cpu, ' +
      'chromebook, mini pc, access point, mesh wifi, wifi extender, kvm, trackpad, capture card, external drive, raspberry pi, ' +
      'usb drive, pen drive, flash drive, usb c hub, memory card, microsd, micro sd, sd card',
    brands:
      'dell, lenovo, asus, acer, msi, logitech, ubiquiti, unifi, netgear, tp link, synology, qnap, western digital, seagate, ' +
      'kingston, corsair, nzxt, nvidia, geforce, epson, wacom',
    lines:
      'thinkpad, thinkcentre, ideapad, xps, inspiron, latitude, alienware, zenbook, vivobook, hp pavilion, hp envy, ' +
      'hp spectre, hp elitebook, hp omen, hp laserjet, surface laptop, surface book, magic keyboard, magic mouse, ' +
      'magic trackpad, mac mini, mac studio, mac pro, rtx, radeon, ryzen, intel core, ecotank, laserjet, pixma, ' +
      'dream machine, intuos, cintiq',
  },
  electronics: {
    nouns:
      'smart ring, smart watch, e reader, streaming stick, doorbell, thermostat, smart lock, smart plug, smart bulb, dash cam, vr headset, ' +
      'handset, mobile, mobile phone, cell phone, 5g phone, 5g smartphone, 5g handset, foldable phone, foldable smartphone',
    brands: 'oneplus, xiaomi, oppo, realme, huawei, nokia, motorola, fairphone, nothing phone, fitbit',
    lines:
      'galaxy tab, galaxy note, apple watch, galaxy watch, pixel watch, garmin fenix, garmin forerunner, garmin venu, ' +
      'garmin instinct, vivoactive, oura, whoop, airtag, kindle, kobo, boox, apple tv, chromecast, fire tv, roku, ' +
      'hue bridge, ring doorbell, apple vision pro, surface pro, redmi, poco x, poco f, moto g, razr, honor magic',
  },
  cameras: {
    nouns: 'camcorder, gimbal, speedlight, teleconverter, action cam, instant camera, polaroid, film camera, camera bag',
    brands: 'nikon, fujifilm, leica, hasselblad, gopro, dji, insta360, sigma, tamron, godox, manfrotto',
    lines:
      'canon eos, eos r, powershot, sony a7, sony a6, sony a9, sony zv, sony fx, sony alpha, lumix, instax, x100v, gfx, ' +
      'mavic, osmo, avata',
  },
  audio: {
    nouns: 'earphones, headset, dac, preamp, record player, cd player, boombox, walkman, in ear monitors, iem',
    brands:
      'bose, sennheiser, sonos, bang olufsen, beats by dre, jbl, marshall, harman kardon, klipsch, audio technica, ' +
      'ultimate ears, bowers wilkins, denon, marantz, rega, technics, shure',
    lines:
      'wh 1000xm, wf 1000xm, quietcomfort, soundlink, homepod, echo dot, echo show, galaxy buds, pixel buds, ' +
      'beats studio, powerbeats, megaboom, jbl flip, jbl charge',
  },
  gaming: {
    nouns: 'game console, gaming headset, gaming chair, gaming mouse, gaming laptop, joystick, arcade stick',
    brands: 'nintendo, playstation, xbox, razer',
    lines:
      'switch oled, switch lite, ps5, ps4, dualsense, joy con, meta quest, valve index, psvr, steam deck, legion go, rog ally, ' +
      'game boy, gameboy, razer blade',
  },
  appliances: {
    nouns:
      'cookware, heater, fan heater, air conditioner, aircon, dehumidifier, hair dryer, hairdryer, straightener, robot vacuum, ' +
      'rice cooker, slow cooker, pressure cooker, sous vide, bread maker, ice cream maker, food processor, stand mixer, ' +
      'coffee machine, espresso machine, water filter, soda maker, wine fridge, air purifier',
    brands:
      'breville, dyson, kitchenaid, vitamix, nespresso, delonghi, de longhi, smeg, miele, ninja, instant pot, kenwood, magimix, ' +
      'cuisinart, bissell, roomba, irobot, roborock, ecovacs, electrolux, whirlpool, maytag, haier, fisher paykel, sodastream, ' +
      'keurig, krups, tefal, le creuset, staub, blendtec, ghd, shark',
    lines: 'barista express, barista pro, bambino, oracle touch, airwrap, supersonic, thermomix, airfryer, sony bravia',
  },
  mobility: {
    nouns: 'mountain bike, road bike, gravel bike, e bike, e scooter, longboard, electric scooter, balance bike, folding bike',
    brands: 'trek, specialized, cannondale, brompton, santa cruz, bianchi, pinarello, cervelo, segway, ninebot, onewheel',
    lines: 'turbo vado, turbo levo, stumpjumper, c line',
  },
  fitness: {
    nouns: 'spin bike, exercise bike, squat rack, power rack, pull up bar, yoga mat, resistance band, massage gun, foam roller, cross trainer, smith machine, weight bench',
    brands: 'peloton, technogym, concept2, life fitness, nordictrack, bowflex, rogue fitness, theragun, hyperice',
    lines: 'peloton bike, peloton tread, peloton row, concept2 rower, concept2 bikeerg',
  },
  outdoor: {
    nouns:
      'sleeping bag, bbq, barbecue, grill, smoker, cooler, esky, hammock, camp stove, lantern, wetsuit, paddle, golf club, ' +
      'golf clubs, fishing rod, life jacket, fire pit, pizza oven',
    brands: 'big agnes, msr, black diamond, coleman, weber, traeger, yeti',
  },
  instruments: {
    nouns:
      'digital piano, stage piano, drum kit, cajon, mandolin, banjo, harmonica, accordion, clarinet, oboe, bassoon, trombone, ' +
      'harp, pedalboard, effects pedal, guitar pedal, guitar amp, bass guitar, electric guitar, acoustic guitar',
    brands: 'gibson, ibanez, roland, korg, moog, steinway, kawai, zildjian, sabian, ludwig drums, selmer, taylor guitars',
    lines: 'stratocaster, telecaster, les paul, clavinova, privia, hammond, yamaha p, yamaha psr, pacifica, fender amp',
  },
  eyewear: {
    nouns: 'sunnies, shades, eyeglass, prescription glasses, reading glasses',
    brands: 'ray ban, oakley, persol, warby parker, maui jim, oliver peoples, costa del mar, gentle monster',
    lines: 'wayfarer, aviator, clubmaster, holbrook, frogskins',
  },
  furniture: {
    nouns: 'shelf, bookcase, tv unit, coffee table, dining table, nightstand, bedside, standing desk, office chair, gaming chair, bar stool, daybed, chaise, rug',
    brands: 'ikea, herman miller, steelcase, knoll, vitra, muuto, boconcept, king living, fritz hansen, cassina, tempur, sealy',
    lines: 'aeron, embody, mirra, poang, billy, kallax, malm, eames lounge, barcelona chair, egg chair',
  },
  fragrance: {
    brands: 'jo malone, byredo, diptyque, le labo, creed, parfums de marly',
    lines: 'sauvage, bleu de chanel, chanel no 5, no 5, aventus, santal 33, black opium, la vie est belle',
  },
  apparel: {
    nouns: 'puffer, parka, windbreaker, fleece, gilet, anorak, cardigan, t shirt, tshirt, shirt, skirt, trench, poncho, vest',
    brands: 'moncler, canada goose, stone island, patagonia, arcteryx, lululemon',
    lines: 'nano puff, down jacket, puffer jacket',
  },
  collectibles: {
    nouns: 'coin, stamp, comic, first edition, vinyl, action figure, diecast, trading card, booster box',
    brands: 'lego, funko, pokemon, topps, panini, bearbrick, kaws, banksy',
  },
  wine: {
    nouns: 'cabernet, shiraz, pinot, chardonnay, merlot, sauvignon, riesling, malbec, rioja, bordeaux, burgundy, barolo, single malt',
    brands:
      'penfolds, dom perignon, moet, veuve clicquot, krug, macallan, glenfiddich, lagavulin, johnnie walker, jack daniels, ' +
      'hennessy, remy martin, grey goose, jameson, laphroaig, balvenie, yamazaki, hibiki, petrus, opus one, screaming eagle',
  },
  machinery: {
    nouns:
      'nail gun, nailer, angle grinder, drill press, lathe, bandsaw, table saw, mitre saw, miter saw, ladder, toolbox, tool kit, ' +
      'socket set, torque wrench, circular saw, power tool',
    brands: 'dewalt, makita, milwaukee, ryobi, festool, hilti, stihl, husqvarna, metabo, ridgid, kobalt, craftsman, snap on',
    lines: 'bosch professional',
  },
  garden: {
    nouns:
      'lawn mower, ride on, ride-on, pressure washer, leaf blower, hedge trimmer, whipper snipper, brush cutter, line trimmer, ' +
      'solar panel, solar battery, home battery, battery storage, energy storage, energy storage system, battery system',
    brands: 'toro, john deere, victa, masport, rover',
    lines: 'honda eu',
  },
  safety: {
    nouns: 'first aid kit, fire blanket, hard hat, hi vis, hi-vis, safety glasses, ear muffs, earmuffs, harness, respirator',
  },
  cars: {
    nouns: 'sedan, hatchback, wagon, suv, pickup, dual cab, motorbike, motorcycle, campervan, caravan',
    lines: 'hilux, isuzu d max, ford ranger, ford transit, sprinter, camry, corolla, civic',
  },

  // The business deck. A household cue lands here through `STAND_IN`; these are what only a business item says.
  it: {
    nouns: 'server, server rack, rack mount, patch panel, firewall, hypervisor, blade server, network switch, managed switch',
    brands: 'cisco, juniper, aruba, fortinet, palo alto, dell emc, hpe, supermicro, vmware, nutanix, netapp, meraki',
    lines: 'poweredge, proliant, catalyst, fortigate',
  },
  plant: {
    nouns: 'cnc, milling machine, press brake, hydraulic press, conveyor, industrial compressor, plasma cutter',
  },
  trades: {
    nouns: 'rcd tester, pipe wrench, cable puller, scaffold, jackhammer, tile cutter, laser level, rotary laser',
  },
  vehicles: {
    nouns: 'fleet vehicle, work truck, work van, dual cab, ute, car, motorcycle, motorbike, trailer',
    lines: 'hilux, isuzu d max, ford ranger, ford transit, sprinter',
  },
  fitout: {
    nouns: 'boardroom table, conference table, partition, whiteboard, reception desk, meeting pod, acoustic panel',
  },
  hospitality: {
    nouns:
      'combi oven, commercial fridge, salamander grill, bain marie, glass washer, ice machine, soft serve, pizza oven, ' +
      'commercial dishwasher, commercial kitchen, coffee grinder, espresso machine',
    brands: 'la marzocco, hobart, moffat, unox',
  },
  retail: {
    nouns:
      'point of sale, cash register, barcode scanner, label printer, eftpos, receipt printer, shelving, mannequin, ' +
      'display case, payment terminal, card reader',
    brands: 'square terminal, lightspeed',
  },
  studio: {
    nouns:
      'mixing console, audio interface, studio monitor, condenser mic, softbox, light stand, teleprompter, green screen, ' +
      'led panel, video light',
    brands: 'blackmagic, aputure, rode, focusrite, universal audio, neumann, godox',
    lines: 'atem',
  },
  warehouse: {
    nouns: 'pallet jack, pallet truck, reach truck, order picker, pallet racking, scissor lift, platform trolley',
  },
  security: {
    nouns: 'cctv, access control, alarm panel, intercom, nvr, dvr, turnstile, door controller, security camera, first aid, fire extinguisher, fire blanket, test and tag, pat tester',
    brands: 'hikvision, dahua, axis communications, genetec, paxton',
  },
  facility: {
    nouns: 'floor scrubber, sweeper, pressure cleaner, floor polisher, steam cleaner, commercial vacuum, backpack vacuum, hepa filter',
    brands: 'karcher, nilfisk, tennant',
  },
  clinical: {
    nouns:
      'ultrasound, ecg, ekg, autoclave, dental chair, otoscope, sphygmomanometer, pulse oximeter, ' +
      'nebuliser, patient monitor, infusion pump, x ray, examination couch, treatment couch',
  },
  telecom: {
    nouns: 'two way radio, walkie talkie, pbx, ip phone, desk phone, satellite phone, vhf, uhf, repeater, handheld radio',
    brands: 'motorola solutions, hytera, icom',
  },
  testing: {
    nouns:
      'multimeter, oscilloscope, spectrum analyser, calibrator, data logger, thermal imager, thermal camera, torque tester, ' +
      'anemometer, lux meter, sound level meter, leak detector, insulation tester',
    brands: 'fluke, megger, flir, keysight, tektronix',
  },
};

/** Model patterns for names that are a family plus a number, which a word list cannot hold. */
export const LINE_PATTERNS: readonly { category: AssetCategory; pattern: RegExp; label: string }[] = [
  { category: 'electronics', pattern: /\bgalaxy (?:(?:s|z|a|m|f|note)\s*)?\d{1,2}\b/, label: 'Galaxy' },
  { category: 'electronics', pattern: /\b(?:galaxy\s+)?z\s*(?:fold|flip)\s*\d{0,2}\b/, label: 'Galaxy Z' },
  { category: 'electronics', pattern: /\bpixel (?:\d{1,2}|fold|tablet)\b/, label: 'Pixel' },
  { category: 'cameras', pattern: /\bhero ?\d{1,2}\b/, label: 'Hero' },
  { category: 'gaming', pattern: /\bps ?[2-5]\b/, label: 'PlayStation' },
];

const split = (text: string | undefined): string[] =>
  (text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

/** Every cue list for a category, with the spec estimator's own keywords joined to the nouns. */
export function cuesFor(category: AssetCategory): { nouns: string[]; brands: string[]; lines: string[] } {
  const extra = EXTRA[category];
  const base = (CATEGORY_KEYWORDS as Partial<Record<AssetCategory, readonly string[]>>)[category] ?? [];
  return {
    nouns: [...new Set([...base, ...split(extra?.nouns)])],
    brands: split(extra?.brands),
    lines: split(extra?.lines),
  };
}

const BASE = 'https://images.unsplash.com/photo-';
const SIZE = '?auto=format&fit=crop&w=800&q=80';

const photo = (id: string): string => `${BASE}${id}${SIZE}`;

/**
 * Representative studio photography, one per product archetype. Each id was taken from its own
 * Unsplash page (title matched to image) and confirmed to load. They show the kind of product,
 * not the exact model, so a card never claims a photo it does not have.
 */
export const MODEL_IMAGES = {
  diverBlue: photo('1762708052123-7332966eaecb'),
  diverBlack: photo('1772638904164-eed7c6b1e57e'),
  dressDark: photo('1774095906774-3ac476493d4c'),
  rolexSport: photo('1670404160620-a3a86428560e'),
  filmCamera: photo('1638031816744-8df1c149e595'),
  mirrorless: photo('1722842179413-10c375bee922'),
  laptopDark: photo('1559163479-98365644374a'),
  laptopLight: photo('1582327267907-7634b769b06b'),
  phone: photo('1632582593898-949a5f8d76df'),
  headphones: photo('1599669454699-248893623440'),
  television: photo('1593359677879-a4bb92f829d1'),
  console: photo('1752262526779-bd65a9b83c25'),
  espresso: photo('1584347959218-f8868a287e82'),
  standMixer: photo('1564940735784-b15466e8dc09'),
  robotVacuum: photo('1653990480360-31a12ce9723e'),
  fridgeKitchen: photo('1541604193435-22287d32c2c2'),
  washer: photo('1631241470625-8c3cb167ef06'),
  handbagBlack: photo('1590739225287-bd31519780c3'),
  handbagBlackStructured: photo('1537440437066-c585a62baf1f'),
  toteLeather: photo('1758818005874-f555e0932ef3'),
  drillWorkbench: photo('1770763233593-74dfd0da7bf0'),
  drillBlue: photo('1592054286113-649ba108e968'),
  sofaTan: photo('1540574163026-643ea20ade25'),
  sofaGreen: photo('1555041469-a586c61ea9bc'),
  sofaGrey: photo('1493663284031-b7e3aefcae8e'),
  armchair: photo('1586023492125-27b2c045efd7'),
  speakerBookshelf: photo('1545454675-3531b543be5d'),
  speakerPortable: photo('1608043152269-423dbba4e7e1'),
  speakerSmart: photo('1558089687-f282ffcbc126'),
} as const;

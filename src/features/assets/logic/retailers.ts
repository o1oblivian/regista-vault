/**
 * Offline-first shop directory for the purchase field and store badges. Official names are what gets saved;
 * aliases cover common short forms and domains cover links or typed web addresses. Shops that only offer a form or
 * phone number are still listed, and support email is only stored when a shop itself publishes one.
 */
import { sourceDomain } from '@/domain/stores/badge';

export {
  cachedFaviconFor,
  clearFaviconCacheForTests,
  faviconUrlForDomain,
  faviconUrlForSource,
  rememberCachedFavicon,
  sourceDomain,
} from '@/domain/stores/badge';

export interface Retailer {
  name: string;
  email?: string;
  /** Compact forms of the name and aliases: "jb hi-fi" and "jbhifi" both become "jbhifi". */
  aliases: readonly string[];
  /** Lower-case host names, without `www.`, that identify the shop in a URL or typed domain. */
  domains?: readonly string[];
}

/** Spec row that holds the shop's support address on the item. */
export const SUPPORT_EMAIL_SPEC = 'Support email';

function compact(text: string): string {
  return text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
}

function domainKey(domain: string): string {
  return domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/:].*$/, '').replace(/\.$/, '');
}

function shop(
  name: string,
  aliases: readonly string[],
  options: { email?: string; domains?: readonly string[] } = {}
): Retailer {
  const keys = new Set(
    [compact(name), ...aliases.map(compact), ...(options.domains ?? []).map(domainKey)].filter((key) => key.length >= 2)
  );
  return {
    name,
    ...(options.email ? { email: options.email } : {}),
    aliases: [...keys],
    ...(options.domains && options.domains.length > 0 ? { domains: options.domains.map(domainKey) } : {}),
  };
}

export const RETAILERS: readonly Retailer[] = [
  // Australia & New Zealand
  shop('Harvey Norman', ['harvey norman', 'harvey'], { domains: ['harveynorman.com.au', 'harveynorman.co.nz'] }),
  shop('JB Hi-Fi', ['jb hi-fi', 'jb hifi', 'jb hi fi', 'jbhifi', 'jb'], { domains: ['jbhifi.com.au', 'jbhifi.co.nz'] }),
  shop('The Good Guys', ['the good guys', 'good guys', 'goodguys', 'thegoodguys', 'tgg'], { domains: ['thegoodguys.com.au'] }),
  shop('Bunnings', ['bunnings warehouse'], { email: 'customersupport@bunnings.com.au', domains: ['bunnings.com.au'] }),
  shop('Officeworks', ['office works', 'officework'], { email: 'support@officeworks.com.au', domains: ['officeworks.com.au'] }),
  shop('Amazon AU', ['amazon au', 'amazon.com.au', 'amazon com au'], { domains: ['amazon.com.au'] }),
  shop('Amazon', ['amazon.com', 'amazoncom'], {
    domains: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.ca', 'amazon.in', 'amazon.com.mx', 'amazon.com.br', 'amazon.sg', 'amazon.ae', 'amazon.sa', 'amazon.co.jp', 'amazon.com.tr'],
  }),
  shop('Apple', ['apple store'], { domains: ['apple.com', 'apple.com.au'] }),
  shop('Samsung', ['samsung store'], { domains: ['samsung.com', 'samsung.com.au'] }),
  shop('Kmart', ['k-mart', 'kmart australia'], { domains: ['kmart.com.au'] }),
  shop('Big W', ['bigw', 'big w'], { domains: ['bigw.com.au'] }),
  shop('Walmart', ['wal mart', 'wal-mart'], { domains: ['walmart.com', 'walmart.ca'] }),
  shop('Target', ['target australia', 'target us'], { domains: ['target.com', 'target.com.au'] }),
  shop('Best Buy', ['bestbuy', 'best buy'], { domains: ['bestbuy.com', 'bestbuy.ca'] }),
  shop('Costco', ['costco wholesale'], { domains: ['costco.com', 'costco.com.au', 'costco.co.uk'] }),
  shop('Myer', ['myer', 'myer australia'], { domains: ['myer.com.au'] }),
  shop('David Jones', ['david jones', 'davidjones', 'dj'], { domains: ['davidjones.com.au'] }),
  shop('Bing Lee', ['bing lee', 'binglee', 'bing'], { domains: ['binglee.com.au'] }),
  shop('Appliances Online', ['appliances online', 'appliancesonline'], { domains: ['appliancesonline.com.au'] }),
  shop('Catch', ['catch', 'catch of the day', 'catchoftheday'], { domains: ['catch.com.au'] }),
  shop('eBay', ['ebay', 'ebay australia', 'ebay.com.au'], { domains: ['ebay.com', 'ebay.com.au', 'ebay.co.uk'] }),
  shop('IKEA', ['ikea'], { domains: ['ikea.com', 'ikea.com.au'] }),
  shop('Kogan', ['kogan'], { domains: ['kogan.com'] }),
  shop('Noel Leeming', ['noel leeming', 'noelleeming'], { domains: ['noelleeming.co.nz'] }),
  shop('The Warehouse', ['the warehouse', 'warehouse nz'], { domains: ['thewarehouse.co.nz'] }),
  shop('Mighty Ape', ['mighty ape', 'mightyape'], { domains: ['mightyape.co.nz'] }),
  shop('PB Tech', ['pb tech', 'pbtech'], { domains: ['pbtech.co.nz'] }),

  // United States & Canada
  shop('The Home Depot', ['home depot', 'thehomedepot'], { domains: ['homedepot.com', 'homedepot.ca'] }),
  shop("Lowe's", ['lowes'], { domains: ['lowes.com', 'lowes.ca'] }),
  shop('B&H Photo Video', ['b&h', 'b h photo', 'bh photo'], { domains: ['bhphotovideo.com'] }),
  shop('Newegg', ['newegg.com'], { domains: ['newegg.com'] }),
  shop('Staples', ['staples'], { domains: ['staples.com', 'staples.ca'] }),
  shop('Canadian Tire', ['canadian tire', 'canadiantire'], { domains: ['canadiantire.ca'] }),
  shop('Indigo', ['chapters indigo', 'indigo'], { domains: ['indigo.ca'] }),

  // United Kingdom & Europe
  shop('Currys', ['currys pc world', 'pc world'], { domains: ['currys.co.uk'] }),
  shop('Argos', ['argos'], { domains: ['argos.co.uk'] }),
  shop('John Lewis', ['john lewis', 'johnlewis'], { domains: ['johnlewis.com'] }),
  shop('Tesco', ['tesco'], { domains: ['tesco.com'] }),
  shop('ASDA', ['asda'], { domains: ['asda.com'] }),
  shop('AO.com', ['ao', 'ao com', 'ao.com'], { domains: ['ao.com'] }),
  shop('Marks & Spencer', ['marks and spencer', 'm&s', 'ms'], { domains: ['marksandspencer.com'] }),
  shop('MediaMarkt', ['media markt', 'mediamarkt'], { domains: ['mediamarkt.de', 'mediamarkt.nl', 'mediamarkt.es'] }),
  shop('Saturn', ['saturn'], { domains: ['saturn.de'] }),
  shop('Fnac', ['fnac'], { domains: ['fnac.com'] }),
  shop('Darty', ['darty'], { domains: ['darty.com'] }),
  shop('Boulanger', ['boulanger'], { domains: ['boulanger.com'] }),
  shop('El Corte Inglés', ['el corte ingles', 'elcorteingles'], { domains: ['elcorteingles.es'] }),
  shop('Carrefour', ['carrefour'], { domains: ['carrefour.fr', 'carrefour.eu'] }),
  shop('Otto', ['otto'], { domains: ['otto.de'] }),
  shop('Zalando', ['zalando'], { domains: ['zalando.com', 'zalando.de', 'zalando.co.uk'] }),
  shop('Decathlon', ['decathlon'], { domains: ['decathlon.com', 'decathlon.co.uk', 'decathlon.com.au'] }),
  shop('Lidl', ['lidl'], { domains: ['lidl.com', 'lidl.co.uk'] }),
  shop('Aldi', ['aldi'], { domains: ['aldi.com.au', 'aldi.us', 'aldi.co.uk'] }),

  // India
  shop('Flipkart', ['flipkart'], { domains: ['flipkart.com'] }),
  shop('Croma', ['croma'], { domains: ['croma.com'] }),
  shop('Reliance Digital', ['reliance digital', 'reliancedigital'], { domains: ['reliancedigital.in'] }),
  shop('Vijay Sales', ['vijay sales', 'vijaysales'], { domains: ['vijaysales.com'] }),
  shop('Tata CLiQ', ['tata cliq', 'tatacliq'], { domains: ['tatacliq.com'] }),

  // Southeast Asia
  shop('Lazada', ['lazada'], { domains: ['lazada.com', 'lazada.sg', 'lazada.com.my', 'lazada.co.th', 'lazada.co.id', 'lazada.com.ph', 'lazada.vn'] }),
  shop('Shopee', ['shopee'], { domains: ['shopee.sg', 'shopee.com.my', 'shopee.co.th', 'shopee.co.id', 'shopee.ph', 'shopee.vn', 'shopee.tw'] }),
  shop('Tokopedia', ['tokopedia'], { domains: ['tokopedia.com'] }),
  shop('Bukalapak', ['bukalapak'], { domains: ['bukalapak.com'] }),
  shop('Courts', ['courts'], { domains: ['courts.com.sg', 'courts.com.my'] }),
  shop('Challenger', ['challenger'], { domains: ['challenger.sg'] }),
  shop('Senheng', ['senheng'], { domains: ['senheng.com.my'] }),
  shop('Power Buy', ['power buy', 'powerbuy'], { domains: ['powerbuy.co.th'] }),

  // East Asia
  shop('Rakuten', ['rakuten', 'rakuten ichiba'], { domains: ['rakuten.co.jp', 'rakuten.com'] }),
  shop('Yodobashi Camera', ['yodobashi', 'yodobashi camera'], { domains: ['yodobashi.com'] }),
  shop('Bic Camera', ['bic camera', 'biccamera'], { domains: ['biccamera.com'] }),
  shop('Mercari', ['mercari'], { domains: ['mercari.com', 'mercari.jp'] }),
  shop('Alibaba', ['alibaba'], { domains: ['alibaba.com'] }),
  shop('Tmall', ['tmall'], { domains: ['tmall.com'] }),
  shop('JD.com', ['jd', 'jd.com', 'jingdong'], { domains: ['jd.com'] }),
  shop('Suning', ['suning'], { domains: ['suning.com'] }),
  shop('PChome', ['pchome'], { domains: ['pchome.com.tw', 'pchome.com'] }),
  shop('momo', ['momo shop', 'momoshop'], { domains: ['momoshop.com.tw'] }),
  shop('Fortress', ['fortress'], { domains: ['fortress.com.hk'] }),
  shop('Broadway', ['broadway'], { domains: ['broadwayhk.com'] }),

  // Latin America
  shop('Mercado Libre', ['mercado libre', 'mercadolibre'], { domains: ['mercadolibre.com', 'mercadolibre.com.ar', 'mercadolibre.com.mx', 'mercadolibre.cl', 'mercadolibre.com.co', 'mercadolibre.com.pe'] }),
  shop('Mercado Livre', ['mercado livre', 'mercadolivre'], { domains: ['mercadolivre.com.br'] }),
  shop('Americanas', ['americanas'], { domains: ['americanas.com.br'] }),
  shop('Magazine Luiza', ['magazine luiza', 'magazineluiza'], { domains: ['magazineluiza.com.br'] }),
  shop('Casas Bahia', ['casas bahia', 'casasbahia'], { domains: ['casasbahia.com.br'] }),
  shop('Falabella', ['falabella'], { domains: ['falabella.com', 'falabella.com.pe', 'falabella.com.co'] }),
  shop('Ripley', ['ripley'], { domains: ['ripley.com.pe', 'ripley.cl'] }),
  shop('Liverpool', ['liverpool'], { domains: ['liverpool.com.mx'] }),
  shop('Coppel', ['coppel'], { domains: ['coppel.com'] }),

  // Middle East
  shop('Noon', ['noon'], { domains: ['noon.com', 'noon.ae', 'noon.com.sa', 'noon.com.eg'] }),
  shop('Sharaf DG', ['sharaf dg', 'sharafdg'], { domains: ['sharafdg.com'] }),
  shop('Jumbo', ['jumbo'], { domains: ['jumbo.ae', 'jumbo.eg'] }),
  shop('Jarir Bookstore', ['jarir', 'jarir bookstore'], { domains: ['jarir.com'] }),
  shop('eXtra', ['extra', 'extra stores'], { domains: ['extra.com'] }),
  shop('Emax', ['emax'], { domains: ['emax.com.ae', 'emaxme.com'] }),
  shop('Virgin Megastore', ['virgin megastore', 'virginmegastore'], { domains: ['virginmegastore.me', 'virginmegastore.ae'] }),

  // Africa
  shop('Takealot', ['takealot'], { domains: ['takealot.com'] }),
  shop('Incredible Connection', ['incredible connection', 'incredibleconnection'], { domains: ['incredibleconnection.co.za'] }),
  shop('Makro', ['makro'], { domains: ['makro.co.za'] }),
  shop('Game', ['game stores'], { domains: ['game.co.za'] }),

  // Global direct and online
  shop('AliExpress', ['aliexpress'], { domains: ['aliexpress.com', 'aliexpress.us'] }),
  shop('Temu', ['temu'], { domains: ['temu.com'] }),
  shop('Shein', ['shein'], { domains: ['shein.com'] }),
  shop('Etsy', ['etsy'], { domains: ['etsy.com'] }),
  shop('Nike', ['nike'], { domains: ['nike.com'] }),
  shop('Adidas', ['adidas'], { domains: ['adidas.com', 'adidas.com.au'] }),
  shop('Uniqlo', ['uniqlo'], { domains: ['uniqlo.com'] }),
  shop('Sony', ['sony store'], { domains: ['sony.com', 'sony.com.au'] }),
  shop('LG', ['lg store'], { domains: ['lg.com'] }),
  shop('Panasonic', ['panasonic store'], { domains: ['panasonic.com'] }),
  shop('Dyson', ['dyson store'], { domains: ['dyson.com', 'dyson.com.au'] }),
  shop('Anker', ['anker store'], { domains: ['anker.com'] }),
  shop('Belkin', ['belkin store'], { domains: ['belkin.com'] }),
  shop('Dell', ['dell store'], { domains: ['dell.com'] }),
  shop('HP', ['hp store'], { domains: ['hp.com'] }),
  shop('Lenovo', ['lenovo store'], { domains: ['lenovo.com'] }),
  shop('Asus', ['asus store'], { domains: ['asus.com'] }),
  shop('Acer', ['acer store'], { domains: ['acer.com'] }),
  shop('Microsoft', ['microsoft store'], { domains: ['microsoft.com'] }),
];

const DIRECTORY_EMAILS = new Set(
  RETAILERS.flatMap((retailer) => (retailer.email ? [retailer.email.toLowerCase()] : []))
);

/** True when this address is one the directory saved, so a custom shop can drop it. */
export function isDirectorySupportEmail(email: string): boolean {
  return DIRECTORY_EMAILS.has(email.trim().toLowerCase());
}

function retailerByHost(host: string): Retailer | undefined {
  let best: { retailer: Retailer; length: number } | undefined;
  for (const retailer of RETAILERS) {
    for (const domain of retailer.domains ?? []) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        if (!best || domain.length > best.length) best = { retailer, length: domain.length };
      }
    }
  }
  return best?.retailer;
}

/** The shop this text names, when it is one of the known ones. Custom names return nothing. */
export function matchRetailer(text: string): Retailer | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  const key = compact(trimmed);
  if (key.length >= 2) {
    const byAlias = RETAILERS.find((retailer) => retailer.aliases.includes(key));
    if (byAlias) return byAlias;
  }
  const host = sourceDomain(trimmed);
  return host ? retailerByHost(host) : undefined;
}

/** Shops to offer while the name is still being typed, or when a typed domain matches a known shop. */
export function retailerSuggestions(text: string): readonly Retailer[] {
  if (text.trim() === '') return [];
  const key = compact(text);
  const host = sourceDomain(text);
  if (host) {
    const byHost = retailerByHost(host);
    return byHost ? [byHost] : [];
  }
  if (key.length < 2) return [];
  const exact = matchRetailer(text);
  if (exact && compact(exact.name) === key) return [];
  const starts = (alias: string) => alias.startsWith(key);
  const contains = (alias: string) => alias.includes(key);
  return RETAILERS.filter((retailer) => retailer.aliases.some(contains))
    .sort((left, right) => {
      const leftStarts = left.aliases.some(starts) ? 0 : 1;
      const rightStarts = right.aliases.some(starts) ? 0 : 1;
      return leftStarts - rightStarts;
    })
    .slice(0, 6);
}

/**
 * The shop name to show or save: a matched official name from the typed/store value, otherwise the typed text;
 * when nothing was typed yet, a known shop named by the item's Source URL.
 */
export function resolveStoreName(store: string | undefined, source?: string): string {
  const typed = (store ?? '').trim();
  if (typed !== '') return matchRetailer(typed)?.name ?? typed;
  return matchRetailer(source ?? '')?.name ?? '';
}

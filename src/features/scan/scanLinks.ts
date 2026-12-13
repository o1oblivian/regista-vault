/**
 * A QR code can point anywhere. Fetching or opening what it points at tells that site this phone's address, and a
 * page opened in the in-app browser can run its own scripts, so a link is shown to the person first. A maker's own
 * registration host, which Regista already knows, is not asked about.
 */

export interface LinkToConfirm {
  /** The address as it will be opened. */
  url: string;
  /** The site, without `www.`, in the words the prompt shows. */
  host: string;
  /** False for a plain `http://` address, which anyone on the network can read and change. */
  secure: boolean;
}

/** Hosts a scan opens without asking: the makers whose registration codes Regista already reads, and GS1's own resolver. */
const TRUSTED_HOSTS: readonly RegExp[] = [
  // The name must be the whole registrable domain, so `registryourninja.com.example.net` is not a maker's.
  /(^|\.)(ninjakitchen|sharkninja|registeryourninja|registryourninja)\.(?:com|net|org|ca|co\.uk|com\.au|co\.nz|co\.za|co\.in|de|fr|es|it|nl|ie|se|dk|jp|sg|mx|ae)$/i,
  /(^|\.)gs1\.(org|com)$/i,
];

/** `example.com/register?m=1` is the same link as one with a scheme, and is read that way. */
function withScheme(text: string): string {
  if (/^https?:\/\//i.test(text)) return text;
  return /^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text) ? `https://${text}` : text;
}

/** The address as a web link, or undefined for anything that is not one. */
export function webLinkOf(raw: string | undefined): URL | undefined {
  const first = raw?.trim().split(/\r?\n/, 1)[0] ?? '';
  if (first === '') return undefined;
  try {
    const url = new URL(withScheme(first));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}

/** What to ask the person before this address is fetched or opened, or null when it needs no asking. */
export function linkToConfirm(raw: string | undefined): LinkToConfirm | null {
  const url = webLinkOf(raw);
  if (!url) return null;
  const secure = url.protocol === 'https:';
  if (secure && TRUSTED_HOSTS.some((pattern) => pattern.test(url.hostname))) return null;
  return { url: url.toString(), host: url.hostname.replace(/^www\./i, ''), secure };
}

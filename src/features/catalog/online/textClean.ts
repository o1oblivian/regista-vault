const EDGE = /^[\s"'`“”‘’.,;:!?()[\]{}<>|]+|[\s"'`“”‘’.,;:!?()[\]{}<>|]+$/g;

/** Drops surrounding whitespace and punctuation. A hyphen or slash inside the value stays. */
export function tidy(value: string): string {
  let text = value.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(EDGE, '').trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

/** A web address or a raw query string. It is not an item name. */
export function looksLikeLocator(value: string): boolean {
  const text = value.trim();
  return (
    /^https?:\/\//i.test(text) ||
    /^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text) ||
    /[?&][a-z0-9_]+=/i.test(text) ||
    /^[a-z0-9_]+=[^&\s]+(&|$)/i.test(text)
  );
}

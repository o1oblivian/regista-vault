import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { PRIVACY_FOOTER, PRIVACY_LEDE, PRIVACY_SECTIONS, PRIVACY_UPDATED } from './privacyCopy';

/** The public page, as plain text: tags dropped, entities decoded, whitespace collapsed. */
function publicPageText(): string {
  const html = readFileSync(join(process.cwd(), 'public', 'privacy.html'), 'utf8');
  return html
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

describe('privacy policy', () => {
  it('says the same thing in the app and on the public page', () => {
    const page = publicPageText();
    const expected = [
      PRIVACY_LEDE,
      PRIVACY_FOOTER,
      ...PRIVACY_SECTIONS.flatMap((section) => [section.title, section.body, ...(section.points ?? [])]),
    ].filter((text): text is string => Boolean(text));
    for (const text of expected) {
      // Headings are upper-cased by the page's own style, never in the text, so a plain match is enough.
      assert.ok(page.includes(text.replace(/\s+/g, ' ')), `missing from public/privacy.html: ${text.slice(0, 70)}`);
    }
  });

  it('has a date and no section without content', () => {
    assert.match(PRIVACY_UPDATED, /^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    for (const section of PRIVACY_SECTIONS) {
      assert.ok(section.body || section.points?.length, section.title);
    }
  });

  it('does not print any email address', () => {
    const all = JSON.stringify(PRIVACY_SECTIONS);
    assert.doesNotMatch(all, /@[a-z0-9-]+\.[a-z]{2,}/i);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ACCENT_IDS, ACCENTS, applyAccent, DEFAULT_ACCENT, isAccentId, subtleAccent } from './accents';
import { darkPalette, lightPalette } from './palettes';

/** WCAG relative luminance contrast between two #rrggbb colors. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('accents', () => {
  it('leaves the palette untouched for the default accent', () => {
    assert.equal(applyAccent(darkPalette, 'dark', DEFAULT_ACCENT), darkPalette);
  });

  it('matches the palette accents to the default accent', () => {
    assert.equal(lightPalette.accent, ACCENTS[DEFAULT_ACCENT].light.color);
    assert.equal(darkPalette.accent, ACCENTS[DEFAULT_ACCENT].dark.color);
  });

  it('swaps only the accent colors', () => {
    const themed = applyAccent(lightPalette, 'light', 'signal');
    assert.equal(themed.accent, ACCENTS.signal.light.color);
    assert.equal(themed.brand, themed.accent);
    assert.equal(themed.onBrand, ACCENTS.signal.light.on);
    assert.equal(themed.danger, lightPalette.danger);
    assert.equal(themed.background, lightPalette.background);
    assert.deepEqual(themed.categories, lightPalette.categories);
  });

  it('keeps button text readable on every accent in both schemes', () => {
    for (const id of ACCENT_IDS) {
      for (const scheme of ['dark', 'light'] as const) {
        const { color, on } = ACCENTS[id][scheme];
        assert.ok(contrast(color, on) >= 4.5, `${id} ${scheme} button text is ${contrast(color, on).toFixed(2)}:1`);
      }
    }
  });

  it('keeps each accent visible against its canvas', () => {
    for (const id of ACCENT_IDS) {
      assert.ok(contrast(ACCENTS[id].dark.color, darkPalette.background) >= 4.5, `${id} on dark canvas`);
      assert.ok(contrast(ACCENTS[id].light.color, lightPalette.background) >= 4.5, `${id} on light canvas`);
    }
  });

  it('softens every accent into a ledger tint that still clears its canvas', () => {
    const seen = new Set<string>();
    for (const id of ACCENT_IDS) {
      const dark = subtleAccent(ACCENTS[id].dark.color, 'dark');
      const light = subtleAccent(ACCENTS[id].light.color, 'light');
      assert.ok(contrast(dark, darkPalette.background) >= 4.5, `${id} ledger tint on dark is ${contrast(dark, darkPalette.background).toFixed(2)}:1`);
      assert.ok(contrast(light, lightPalette.background) >= 4.5, `${id} ledger tint on light is ${contrast(light, lightPalette.background).toFixed(2)}:1`);
      assert.notEqual(dark, ACCENTS[id].dark.color);
      seen.add(dark);
    }
    assert.equal(seen.size, ACCENT_IDS.length);
    assert.notEqual(subtleAccent(ACCENTS.ink.dark.color, 'dark'), '#ffffff');
  });

  it('recognises stored ids and rejects anything else', () => {
    assert.equal(isAccentId('signal'), true);
    assert.equal(isAccentId('neon'), false);
    assert.equal(isAccentId(null), false);
  });
});

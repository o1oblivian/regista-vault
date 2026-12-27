import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ACCENT_IDS,
  ACCENT_RIBBON_WEIGHTS,
  ACCENTS,
  accentLabel,
  accentLabelKey,
  accentRibbonShade,
  accentSwitchTrack,
  applyAccent,
  DEFAULT_ACCENT,
  isAccentId,
  resolveAccentId,
  subtleAccent,
} from './accents';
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
    assert.equal(lightPalette.brand, ACCENTS[DEFAULT_ACCENT].light.fill);
    assert.equal(lightPalette.onBrand, ACCENTS[DEFAULT_ACCENT].light.on);
    assert.equal(darkPalette.accent, ACCENTS[DEFAULT_ACCENT].dark.color);
    assert.equal(darkPalette.brand, ACCENTS[DEFAULT_ACCENT].dark.fill);
    assert.equal(darkPalette.onBrand, ACCENTS[DEFAULT_ACCENT].dark.on);
  });

  it('offers the eight editorial swatches in order', () => {
    assert.deepEqual(ACCENT_IDS, ['signal', 'oxblood', 'rust', 'bottle', 'prussian', 'aubergine', 'rose', 'sepia']);
    assert.deepEqual(
      ACCENT_IDS.map((id) => ACCENTS[id].label),
      ['Signal red', 'Oxblood', 'Orange', 'Bottle green', 'Prussian blue', 'Pink', 'Dusty rose', 'Sepia']
    );
    assert.equal(isAccentId('ink'), false);
    assert.equal(isAccentId('mustard'), false);
    assert.equal(isAccentId('verdigris'), false);
  });

  it('names the Orange/Rust and Pink slots by scheme and uses the vivid Light colours', () => {
    assert.equal(accentLabel('rust', 'light'), 'Orange');
    assert.equal(accentLabel('rust', 'dark'), 'Rust');
    assert.equal(accentLabel('aubergine', 'light'), 'Pink');
    assert.equal(accentLabel('aubergine', 'dark'), 'Pink');
    assert.equal(accentLabelKey('rust', 'light'), 'accents.orange');
    assert.equal(accentLabelKey('rust', 'dark'), 'accents.rust');
    assert.equal(accentLabelKey('aubergine', 'light'), 'accents.pink');
    assert.equal(accentLabelKey('aubergine', 'dark'), 'accents.pink');
    assert.equal(ACCENTS.rust.light.color, '#FF5E00');
    assert.equal(ACCENTS.rust.light.fill, '#FF5E00');
    assert.equal(ACCENTS.aubergine.light.color, '#E6007E');
    assert.equal(ACCENTS.aubergine.light.fill, '#E6007E');
    assert.equal(ACCENTS.rust.dark.color, '#F2A06A');
    assert.equal(ACCENTS.aubergine.dark.color, '#D9A3D2');
  });

  it('swaps the luminous accent and the button fill separately', () => {
    const themed = applyAccent(darkPalette, 'dark', 'signal');
    assert.equal(themed.accent, ACCENTS.signal.dark.color);
    assert.equal(themed.brand, ACCENTS.signal.dark.fill);
    assert.equal(themed.onBrand, ACCENTS.signal.dark.on);
    assert.equal(themed.danger, darkPalette.danger);
    assert.equal(themed.background, darkPalette.background);
    assert.deepEqual(themed.categories, darkPalette.categories);
  });

  it('keeps button text readable on every accent in both schemes', () => {
    for (const id of ACCENT_IDS) {
      for (const scheme of ['dark', 'light'] as const) {
        const { fill, on } = ACCENTS[id][scheme];
        assert.ok(contrast(fill, on) >= 4.5, `${id} ${scheme} button text is ${contrast(fill, on).toFixed(2)}:1`);
      }
    }
  });

  it('keeps each accent visible against its canvas', () => {
    for (const id of ACCENT_IDS) {
      assert.ok(contrast(ACCENTS[id].dark.color, darkPalette.background) >= 4.5, `${id} on dark canvas`);
      const lightFloor = id === 'rust' || id === 'aubergine' ? 2.7 : 4.5;
      assert.ok(
        contrast(ACCENTS[id].light.color, lightPalette.background) >= lightFloor,
        `${id} on light canvas is ${contrast(ACCENTS[id].light.color, lightPalette.background).toFixed(2)}:1`
      );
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
    assert.equal(isAccentId('oxblood'), true);
    assert.equal(isAccentId('cobalt'), false);
    assert.equal(isAccentId('neon'), false);
    assert.equal(isAccentId(null), false);
  });

  it('maps removed and legacy swatches onto a safe remaining accent', () => {
    assert.equal(resolveAccentId('cobalt'), 'prussian');
    assert.equal(resolveAccentId('amber'), 'rust');
    assert.equal(resolveAccentId('mustard'), 'rust');
    assert.equal(resolveAccentId('verdigris'), 'bottle');
    assert.equal(resolveAccentId('orange'), 'rust');
    assert.equal(resolveAccentId('emerald'), 'bottle');
    assert.equal(resolveAccentId('titanium'), 'ink');
    assert.equal(resolveAccentId('ink'), DEFAULT_ACCENT);
    assert.equal(resolveAccentId('neon'), DEFAULT_ACCENT);
    assert.equal(resolveAccentId('oxblood'), 'oxblood');
    for (const legacy of ['ink', 'mustard', 'verdigris', 'amber', 'cobalt', 'titanium']) {
      assert.doesNotThrow(() => ACCENTS[resolveAccentId(legacy)]);
    }
  });

  it('steps the cost-basis bar down through the accent, never into grey', () => {
    assert.deepEqual([...ACCENT_RIBBON_WEIGHTS], [1, 0.72, 0.48, 0.28, 0.15]);
    const accent = ACCENTS.signal.dark.color;
    const shades = ACCENT_RIBBON_WEIGHTS.map((_, index) => accentRibbonShade(accent, index));
    assert.equal(shades[0], accent);
    assert.equal(new Set(shades).size, shades.length);
    for (const shade of shades) {
      const red = parseInt(shade.slice(1, 3), 16);
      const green = parseInt(shade.slice(3, 5), 16);
      const blue = parseInt(shade.slice(5, 7), 16);
      assert.ok(red > green && red > blue, `${shade} stays in the red family`);
    }
    assert.equal(accentRibbonShade(ACCENTS.prussian.light.color, 4), accentRibbonShade(ACCENTS.prussian.light.color, 9));
  });

  it('tints an on switch with 28% of the accent over black', () => {
    assert.equal(accentSwitchTrack('#FFFFFF'), '#474747');
    assert.equal(accentSwitchTrack('#FF5A5F'), '#47191b');
    assert.notEqual(accentSwitchTrack('#8DB4E8'), '#8DB4E8');
  });
});

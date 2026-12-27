import assert from 'node:assert/strict';
import i18n from 'i18next';
import { describe, it } from 'node:test';

import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { hi } from './hi';
import { applyLanguagePreference } from './index';
import { ja } from './ja';
import { ko } from './ko';
import { pt } from './pt';
import { zh } from './zh';

function flattenKeys(value: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, nested]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    return nested && typeof nested === 'object' ? flattenKeys(nested as Record<string, unknown>, path) : [path];
  });
}

function leafValues(value: Record<string, unknown>, prefix = ''): [string, unknown][] {
  return Object.entries(value).flatMap(([key, nested]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    return nested && typeof nested === 'object'
      ? leafValues(nested as Record<string, unknown>, path)
      : [[path, nested] as [string, unknown]];
  });
}

const instance = i18n;

describe('locale dictionaries', () => {
  it('every locale has exactly the same keys as en, with non-empty strings', () => {
    const baseKeys = flattenKeys(en).sort();
    assert.ok(baseKeys.length > 0);
    const dictionaries: Record<string, object> = { zh, fr, de, hi, ja, ko, pt, es };
    for (const [code, dictionary] of Object.entries(dictionaries)) {
      const keys = flattenKeys(dictionary as Record<string, unknown>).sort();
      assert.deepEqual(keys, baseKeys, `${code} keys match en`);
      for (const [key, value] of leafValues(dictionary as Record<string, unknown>)) {
        assert.equal(typeof value, 'string', `${code}.${key} is text`);
        assert.ok(String(value).trim() !== '', `${code}.${key} is not empty`);
      }
    }
  });

  it('switches to a non-English locale immediately and falls back to English for a missing key', async () => {
    await applyLanguagePreference('fr', ['fr-FR']);
    assert.equal(instance.t('settings.language'), 'Langue');
    assert.equal(instance.t('common.cancel'), 'Annuler');

    // A key present only in the English fallback still resolves to English while French is active.
    instance.addResource('en', 'translation', 'test.fallbackProbe', 'English fallback');
    assert.equal(instance.t('test.fallbackProbe'), 'English fallback');

    // A key missing everywhere renders its key instead of an empty string.
    assert.equal(instance.t('test.missingEverywhere'), 'test.missingEverywhere');

    await applyLanguagePreference('en', ['en-AU']);
    assert.equal(instance.t('settings.language'), 'Language');
  });
});

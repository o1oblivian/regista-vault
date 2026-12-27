import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  LANGUAGE_OPTIONS,
  isLanguageBundled,
  languageFromTag,
  languageOptionLabel,
  parseLanguagePreference,
  resolveLanguage,
  sortedLanguageOptions,
} from './languages';

describe('language preference rules', () => {
  it('defaults to Auto and ignores unknown saved values', () => {
    assert.equal(parseLanguagePreference(null), 'auto');
    assert.equal(parseLanguagePreference(''), 'auto');
    assert.equal(parseLanguagePreference('xx'), 'auto');
    assert.equal(parseLanguagePreference('en'), 'en');
    assert.equal(parseLanguagePreference('ES'), 'es');
  });

  it('resolves Auto from the device language and falls back to English', () => {
    assert.equal(resolveLanguage('auto', ['es-MX']), 'es');
    assert.equal(resolveLanguage('auto', ['fr-FR', 'en-US']), 'fr');
    assert.equal(resolveLanguage('auto', ['it-IT']), 'en');
    assert.equal(resolveLanguage('auto', []), 'en');
    assert.equal(languageFromTag('es-MX'), 'es');
    assert.equal(languageFromTag('zh-Hans-CN'), 'zh');
    assert.equal(resolveLanguage('auto', ['es-MX', 'en-US'], ['en']), 'en');
  });

  it('keeps an explicit bundled choice and falls back to English for an unavailable language', () => {
    assert.equal(resolveLanguage('en', ['es-MX']), 'en');
    assert.equal(resolveLanguage('es', ['es-MX']), 'es');
    assert.equal(resolveLanguage('es', ['es-MX'], ['en']), 'en');
    assert.equal(resolveLanguage('de', ['fr-FR']), 'de');
  });

  it('labels the row value and keeps LTR placeholders ready for future dictionaries', () => {
    assert.equal(languageOptionLabel('auto', ['en-AU']), 'Auto (English)');
    assert.equal(languageOptionLabel('auto', ['es-MX']), 'Auto (Español)');
    assert.equal(languageOptionLabel('en', ['es-MX']), 'English');
    assert.equal(LANGUAGE_OPTIONS.find((option) => option.code === 'fr')?.label, 'Français');
    const codes = LANGUAGE_OPTIONS.map((option) => option.code);
    for (const code of ['auto', 'en', 'es', 'hi', 'zh', 'fr', 'de', 'ja', 'ko', 'pt']) {
      assert.equal(codes.includes(code as never), true, code);
    }
    assert.equal(LANGUAGE_OPTIONS.every((option) => option.dir === 'ltr'), true);
  });

  it('pins Auto first and sorts every language option consistently by its native name', () => {
    const ordered = sortedLanguageOptions().map((option) => option.code);
    assert.deepEqual(ordered, ['auto', 'de', 'en', 'es', 'fr', 'pt', 'hi', 'ko', 'zh', 'ja']);
    const labels = sortedLanguageOptions()
      .slice(1)
      .map((option) => option.label);
    assert.deepEqual(labels, [...labels].sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' })));
    assert.equal(LANGUAGE_OPTIONS.every((option) => isLanguageBundled(option.code)), true);
  });
});

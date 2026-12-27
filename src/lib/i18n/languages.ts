/**
 * Language preference rules. `auto` follows the device's preferred languages, picking the first one Regista has
 * a bundled dictionary for, and falls back to English. Only LTR is supported in v1; no RTL flipping is enabled.
 */

export type LanguagePreference = 'auto' | 'en' | 'es' | 'hi' | 'zh' | 'fr' | 'de' | 'ja' | 'ko' | 'pt';
export type AppLanguage = Exclude<LanguagePreference, 'auto'>;

export interface LanguageOption {
  code: LanguagePreference;
  /** Native language name, shown in the selector and in the Settings row value. */
  label: string;
  /** LTR only for now; kept on each option so RTL can be added later without changing components. */
  dir: 'ltr';
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'auto', label: 'Auto (device language)', dir: 'ltr' },
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'es', label: 'Español', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी', dir: 'ltr' },
  { code: 'zh', label: '中文', dir: 'ltr' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', dir: 'ltr' },
  { code: 'ja', label: '日本語', dir: 'ltr' },
  { code: 'ko', label: '한국어', dir: 'ltr' },
  { code: 'pt', label: 'Português', dir: 'ltr' },
];

/** Auto stays pinned first; every other language is sorted A-Z by its displayed label. */
export function sortedLanguageOptions(options: readonly LanguageOption[] = LANGUAGE_OPTIONS): LanguageOption[] {
  const auto = options.filter((option) => option.code === 'auto');
  const rest = options
    .filter((option) => option.code !== 'auto')
    .sort((left, right) => left.label.localeCompare(right.label, 'en', { sensitivity: 'base' }));
  return [...auto, ...rest];
}

/** Languages with a dictionary file wired into the loader today. */
export const BUNDLED_LANGUAGES: readonly AppLanguage[] = ['en', 'es', 'hi', 'zh', 'fr', 'de', 'ja', 'ko', 'pt'];

export const FALLBACK_LANGUAGE: AppLanguage = 'en';

const LANGUAGE_CODES = new Set<string>(LANGUAGE_OPTIONS.map((option) => option.code));

export function parseLanguagePreference(value: string | null | undefined): LanguagePreference {
  const trimmed = (value ?? '').trim().toLowerCase();
  return LANGUAGE_CODES.has(trimmed) ? (trimmed as LanguagePreference) : 'auto';
}

export function isLanguageBundled(
  code: LanguagePreference,
  bundled: readonly AppLanguage[] = BUNDLED_LANGUAGES
): boolean {
  if (code === 'auto') return true;
  return bundled.includes(code);
}

/** Primary language of a locale tag: "es-MX" -> "es", "zh-Hans-CN" -> "zh", "pt_BR" -> "pt". */
export function languageFromTag(tag: string): string | null {
  const first = tag.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return /^[a-z]{2,3}$/.test(first) ? first : null;
}

/** Device language tags from Intl, used when expo-localization has not answered yet or is unavailable. */
export function deviceLanguageTagsFromIntl(): string[] {
  try {
    const resolved = new Intl.DateTimeFormat().resolvedOptions().locale;
    return resolved ? [resolved] : [];
  } catch {
    return [];
  }
}

/**
 * The dictionary language to show. An explicit choice uses its language when bundled, otherwise English.
 * `auto` takes the first device language that is bundled, then falls back to English.
 */
export function resolveLanguage(
  preference: LanguagePreference,
  deviceTags: readonly string[],
  bundled: readonly AppLanguage[] = BUNDLED_LANGUAGES
): AppLanguage {
  if (preference !== 'auto') {
    return bundled.includes(preference) ? preference : FALLBACK_LANGUAGE;
  }
  for (const tag of deviceTags) {
    const code = languageFromTag(tag);
    if (code && bundled.includes(code as AppLanguage)) return code as AppLanguage;
  }
  return FALLBACK_LANGUAGE;
}

function labelFor(code: AppLanguage): string {
  return LANGUAGE_OPTIONS.find((option) => option.code === code)?.label ?? 'English';
}

/** The value shown at the right of the Settings row, such as "Auto (English)" or "English". */
export function languageOptionLabel(
  preference: LanguagePreference,
  deviceTags: readonly string[],
  bundled: readonly AppLanguage[] = BUNDLED_LANGUAGES
): string {
  if (preference === 'auto') return `Auto (${labelFor(resolveLanguage('auto', deviceTags, bundled))})`;
  return labelFor(bundled.includes(preference) ? preference : FALLBACK_LANGUAGE);
}

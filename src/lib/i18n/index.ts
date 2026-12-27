import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en } from './en';
import {
  deviceLanguageTagsFromIntl,
  LANGUAGE_OPTIONS,
  resolveLanguage,
  type AppLanguage,
  type LanguagePreference,
} from './languages';

type Dictionary = Record<string, unknown>;

/**
 * Only the active language's dictionary is wired into memory. To add a language later:
 * 1. add `src/lib/i18n/es.ts` exporting `es` with the same keys as `en`;
 * 2. add `es: () => import('./es').then((module) => module.es)` to LOADERS;
 * 3. add 'es' to BUNDLED_LANGUAGES in `languages.ts`.
 * No component needs to change: they all read strings through `useTranslation()`.
 */
const LOADERS: Partial<Record<AppLanguage, () => Promise<Dictionary>>> = {
  en: () => Promise.resolve(en as unknown as Dictionary),
  es: () => import('./es').then((module) => module.es as unknown as Dictionary),
  hi: () => import('./hi').then((module) => module.hi as unknown as Dictionary),
  zh: () => import('./zh').then((module) => module.zh as unknown as Dictionary),
  fr: () => import('./fr').then((module) => module.fr as unknown as Dictionary),
  de: () => import('./de').then((module) => module.de as unknown as Dictionary),
  ja: () => import('./ja').then((module) => module.ja as unknown as Dictionary),
  ko: () => import('./ko').then((module) => module.ko as unknown as Dictionary),
  pt: () => import('./pt').then((module) => module.pt as unknown as Dictionary),
};

const instance = i18n;

let activeDictionary: AppLanguage = 'en';

function initialise(): void {
  if (i18n.isInitialized) return;
  void instance.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: resolveLanguage('auto', deviceLanguageTagsFromIntl()),
    fallbackLng: 'en',
    supportedLngs: LANGUAGE_OPTIONS.map((option) => option.code).filter((code) => code !== 'auto'),
    defaultNS: 'translation',
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
    returnNull: false,
  });
}

initialise();

export async function deviceLanguageTags(): Promise<string[]> {
  try {
    const Localization = await import('expo-localization');
    const locales = Localization.getLocales?.() ?? [];
    const tags = locales
      .map((locale) => locale.languageTag || [locale.languageCode, locale.regionCode].filter(Boolean).join('-'))
      .filter((tag): tag is string => typeof tag === 'string' && tag !== '');
    if (tags.length > 0) return tags;
  } catch {
    // Expo Go, web or a test without the native module: Intl is enough for a first-launch language.
  }
  return deviceLanguageTagsFromIntl();
}

/** Loads only the chosen dictionary, drops the previously loaded one, and switches i18next. */
export async function applyLanguagePreference(
  preference: LanguagePreference,
  deviceTags?: readonly string[]
): Promise<AppLanguage> {
  initialise();
  const tags = deviceTags ?? (await deviceLanguageTags());
  const target = resolveLanguage(preference, tags);
  const loader = LOADERS[target];
  if (target !== 'en') {
    if (!loader) {
      if (activeDictionary !== 'en') instance.removeResourceBundle(activeDictionary, 'translation');
      activeDictionary = 'en';
      if (instance.language !== 'en') await instance.changeLanguage('en');
      return 'en';
    }
    const dictionary = await loader();
    if (activeDictionary !== 'en' && activeDictionary !== target) {
      instance.removeResourceBundle(activeDictionary, 'translation');
    }
    instance.addResourceBundle(target, 'translation', dictionary, true, true);
    activeDictionary = target;
  } else if (activeDictionary !== 'en') {
    instance.removeResourceBundle(activeDictionary, 'translation');
    activeDictionary = 'en';
  }
  if (instance.language !== target) await instance.changeLanguage(target);
  return target;
}

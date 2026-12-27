import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { accentLabelKey, useAccent, useThemePreference, useThemeScheme, type ThemePreference } from '@/core/theme';
import { useCurrency } from '@/db/hooks';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/money';

import { AccentSelector } from './AccentSelector';
import { CurrencySelector } from './CurrencySelector';
import { LanguageSelector } from './LanguageSelector';
import { useSettingsPanel } from './SettingsAccordion';
import { ThemeModeSelector } from './ThemeModeSelector';
import { useAppLanguage } from './useAppLanguage';

/** How Regista is used and how it looks. Each row opens its own controls; Language opens a sheet. */
export function CustomiseGroup() {
  const { t } = useTranslation();
  const { data: currencyCode } = useCurrency();
  const currency = CURRENCY_OPTIONS.find((option) => option.code === (currencyCode ?? DEFAULT_CURRENCY));
  const { preference } = useThemePreference();
  const scheme = useThemeScheme();
  const { accent } = useAccent();
  const language = useAppLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const currencyPanel = useSettingsPanel('currency');
  const themePanel = useSettingsPanel('theme');
  const accentPanel = useSettingsPanel('accent');
  const themeLabels: Record<ThemePreference, string> = {
    system: t('settings.themeSystem'),
    light: t('settings.themeLight'),
    dark: t('settings.themeDark'),
  };

  return (
    <>
      <SettingGroup index={3} title={t('settings.customise')}>
        <SettingRow
          icon={{ ios: 'dollarsign.circle', android: 'payments' }}
          title={t('settings.countryCurrency')}
          value={currency?.code ?? DEFAULT_CURRENCY}
          expanded={currencyPanel.expanded}
          onPress={currencyPanel.toggle}>
          <CurrencySelector />
        </SettingRow>
        <SettingRow
          icon={{ ios: 'globe', android: 'language' }}
          title={t('settings.language')}
          value={language.label}
          onPress={() => setLanguageOpen(true)}
        />
        <SettingRow
          icon={{ ios: 'circle.lefthalf.filled', android: 'brightness_6' }}
          title={t('settings.theme')}
          value={themeLabels[preference]}
          expanded={themePanel.expanded}
          onPress={themePanel.toggle}>
          <ThemeModeSelector />
        </SettingRow>
        <SettingRow
          icon={{ ios: 'paintpalette', android: 'palette' }}
          title={t('settings.accentColour')}
          value={t(accentLabelKey(accent, scheme))}
          expanded={accentPanel.expanded}
          onPress={accentPanel.toggle}>
          <AccentSelector />
        </SettingRow>
      </SettingGroup>
      <LanguageSelector
        visible={languageOpen}
        preference={language.preference}
        options={language.options}
        onChoose={language.choose}
        onClose={() => setLanguageOpen(false)}
      />
    </>
  );
}

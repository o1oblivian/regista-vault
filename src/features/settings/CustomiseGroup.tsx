import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ACCENTS, useAccent, useThemePreference, type ThemePreference } from '@/core/theme';
import { useCurrency } from '@/db/hooks';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/money';

import { AccentSelector } from './AccentSelector';
import { CurrencySelector } from './CurrencySelector';
import { useSettingsPanel } from './SettingsAccordion';
import { ThemeModeSelector } from './ThemeModeSelector';

const THEME_LABELS: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' };

/** How Regista is used and how it looks. Each row opens in place, one at a time. */
export function CustomiseGroup() {
  const { data: currencyCode } = useCurrency();
  const currency = CURRENCY_OPTIONS.find((option) => option.code === (currencyCode ?? DEFAULT_CURRENCY));
  const { preference } = useThemePreference();
  const { accent } = useAccent();
  const currencyPanel = useSettingsPanel('currency');
  const themePanel = useSettingsPanel('theme');
  const accentPanel = useSettingsPanel('accent');

  return (
    <SettingGroup index={3} title="Customise">
      <SettingRow
        icon={{ ios: 'dollarsign.circle', android: 'payments' }}
        title="Country and currency"
        value={currency?.code ?? DEFAULT_CURRENCY}
        expanded={currencyPanel.expanded}
        onPress={currencyPanel.toggle}>
        <CurrencySelector />
      </SettingRow>
      <SettingRow
        icon={{ ios: 'circle.lefthalf.filled', android: 'brightness_6' }}
        title="Theme"
        value={THEME_LABELS[preference]}
        expanded={themePanel.expanded}
        onPress={themePanel.toggle}>
        <ThemeModeSelector />
      </SettingRow>
      <SettingRow
        icon={{ ios: 'paintpalette', android: 'palette' }}
        title="Accent colour"
        value={ACCENTS[accent].label}
        expanded={accentPanel.expanded}
        onPress={accentPanel.toggle}>
        <AccentSelector />
      </SettingRow>
    </SettingGroup>
  );
}

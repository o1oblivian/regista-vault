import { useState } from 'react';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ACCENTS, useAccent, useThemePreference, type ThemePreference } from '@/core/theme';
import { useCurrency } from '@/db/hooks';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/money';

import { AccentSelector } from './AccentSelector';
import { CurrencySelector } from './CurrencySelector';
import { ThemeModeSelector } from './ThemeModeSelector';

type Panel = 'currency' | 'theme' | 'accent';

const THEME_LABELS: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' };

/** How Regista is used and how it looks. Each row opens in place, one at a time. */
export function CustomiseGroup() {
  const { data: currencyCode } = useCurrency();
  const currency = CURRENCY_OPTIONS.find((option) => option.code === (currencyCode ?? DEFAULT_CURRENCY));
  const { preference } = useThemePreference();
  const { accent } = useAccent();
  const [open, setOpen] = useState<Panel | null>(null);

  const toggle = (panel: Panel) => setOpen((current) => (current === panel ? null : panel));

  return (
    <SettingGroup index={3} title="Customise">
      <SettingRow
        icon={{ ios: 'dollarsign.circle', android: 'payments' }}
        title="Country and currency"
        value={currency?.code ?? DEFAULT_CURRENCY}
        expanded={open === 'currency'}
        onPress={() => toggle('currency')}>
        <CurrencySelector />
      </SettingRow>
      <SettingRow
        icon={{ ios: 'circle.lefthalf.filled', android: 'brightness_6' }}
        title="Theme"
        value={THEME_LABELS[preference]}
        expanded={open === 'theme'}
        onPress={() => toggle('theme')}>
        <ThemeModeSelector />
      </SettingRow>
      <SettingRow
        icon={{ ios: 'paintpalette', android: 'palette' }}
        title="Accent colour"
        value={ACCENTS[accent].label}
        expanded={open === 'accent'}
        onPress={() => toggle('accent')}>
        <AccentSelector />
      </SettingRow>
    </SettingGroup>
  );
}


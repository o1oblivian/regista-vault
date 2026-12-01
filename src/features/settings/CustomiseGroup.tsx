import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { IconToggle } from '@/components/IconToggle';
import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ACCENTS, useAccent, useTheme, useThemePreference, type ThemePreference } from '@/core/theme';
import { useAccountType, useCurrency } from '@/db/hooks';
import { setAccountType } from '@/db/repositories/preferences';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_DESCRIPTIONS,
  ACCOUNT_TYPE_LABELS,
  DEFAULT_ACCOUNT_TYPE,
  type AccountType,
} from '@/features/account/accountType';
import { ACCOUNT_TYPE_SYMBOLS } from '@/features/account/AccountTypeSelector';
import { haptics } from '@/lib/haptics';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/money';

import { AccentSelector } from './AccentSelector';
import { CurrencySelector } from './CurrencySelector';
import { ThemeModeSelector } from './ThemeModeSelector';

type Panel = 'mode' | 'currency' | 'theme' | 'accent';

const THEME_LABELS: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' };

/** How Regista is used and how it looks. Each row opens in place, one at a time. */
export function CustomiseGroup() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useAccountType();
  const { data: currencyCode } = useCurrency();
  const currency = CURRENCY_OPTIONS.find((option) => option.code === (currencyCode ?? DEFAULT_CURRENCY));
  const { preference } = useThemePreference();
  const { accent } = useAccent();
  const [open, setOpen] = useState<Panel | null>(null);
  const mode = data ?? DEFAULT_ACCOUNT_TYPE;

  const toggle = (panel: Panel) => setOpen((current) => (current === panel ? null : panel));

  const changeMode = (next: AccountType) => {
    haptics.tap();
    setAccountType(db, next).catch((error: unknown) => {
      Alert.alert('Could not save', error instanceof Error ? error.message : String(error));
    });
  };

  return (
    <SettingGroup index={4} title="Customise">
      <SettingRow
        icon={{ ios: 'briefcase', android: 'work' }}
        title="What you keep here"
        value={ACCOUNT_TYPE_LABELS[mode]}
        expanded={open === 'mode'}
        onPress={() => toggle('mode')}>
        <IconToggle
          options={ACCOUNT_TYPES.map((type) => ({ id: type, label: ACCOUNT_TYPE_LABELS[type], symbol: ACCOUNT_TYPE_SYMBOLS[type] }))}
          value={mode}
          onChange={changeMode}
        />
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {ACCOUNT_TYPE_DESCRIPTIONS[mode]} Only changes which categories the Assets menu offers; nothing is deleted.
        </Text>
      </SettingRow>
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
        title="Dark mode"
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

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 18 },
});

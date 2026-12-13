import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_DESCRIPTIONS,
  ACCOUNT_TYPE_LABELS,
  type AccountType,
} from '@/domain/account/accountType';

export const ACCOUNT_TYPE_SYMBOLS: Record<AccountType, SymbolViewProps['name']> = {
  personal: { ios: 'person', android: 'person' },
  business: { ios: 'briefcase', android: 'work' },
  dual: { ios: 'square.split.2x1', android: 'splitscreen' },
};

interface AccountTypeSelectorProps {
  /** Null until a card has been chosen. */
  value: AccountType | null;
  onChange: (value: AccountType) => void;
}

/** Residential or Commercial. Both is not offered: the plan decides which list opens. */
export function AccountTypeSelector({ value, onChange }: AccountTypeSelectorProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const choices = ACCOUNT_TYPES.filter((type) => type !== 'dual');

  return (
    <View accessibilityRole="radiogroup" style={styles.stack}>
      {choices.map((type) => {
        const isSelected = type === value;
        return (
          <Pressable
            key={type}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${ACCOUNT_TYPE_LABELS[type]}. ${ACCOUNT_TYPE_DESCRIPTIONS[type]}`}
            android_ripple={ripple}
            onPress={() => onChange(type)}
            style={[
              styles.card,
              {
                borderColor: isSelected ? colors.accent : colors.border,
                backgroundColor: isSelected ? colors.backgroundSelected : 'transparent',
              },
            ]}>
            <SymbolView name={ACCOUNT_TYPE_SYMBOLS[type]} tintColor={colors.text} size={22} />
            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.text }]}>{ACCOUNT_TYPE_LABELS[type]}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{ACCOUNT_TYPE_DESCRIPTIONS[type]}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: 1,
    minHeight: 72,
  },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: DISPLAY_FONT, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' },
  body: { fontSize: 14, lineHeight: 20 },
});

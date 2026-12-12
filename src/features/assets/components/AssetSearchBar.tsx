import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { SERIF_FONT, Spacing, useTheme } from '@/core/theme';

interface AssetSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  autoFocus?: boolean;
  /** A control on the same underline, such as the barcode scan. */
  trailing?: ReactNode;
  /** Layout overrides for the field, e.g. flex: 1 and no side margin when it shares a row. */
  style?: StyleProp<ViewStyle>;
}

/** A search field with no box: a magnifier, an underline that takes the accent on focus, and an italic serif voice. */
export function AssetSearchBar({
  value,
  onChangeText,
  placeholder = 'What are you looking for?',
  accessibilityLabel = 'Search assets',
  autoFocus = false,
  trailing,
  style,
}: AssetSearchBarProps) {
  const colors = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View
      style={[
        styles.container,
        { borderBottomColor: isFocused ? colors.accent : colors.border },
        style,
      ]}>
      <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={18} />
      <TextInput
        accessibilityLabel={accessibilityLabel}
        autoFocus={autoFocus}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        selectionColor={colors.accent}
        style={[styles.input, { color: colors.text }]}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={Spacing.two}
          onPress={() => onChangeText('')}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={16} />
        </Pressable>
      ) : null}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 2,
    marginHorizontal: Spacing.three,
    paddingHorizontal: Spacing.three,
    height: 52,
    borderBottomWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: SERIF_FONT,
    fontSize: 18,
    paddingVertical: 0,
  },
});

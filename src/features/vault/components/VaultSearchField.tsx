import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Control, useTheme } from '@/core/theme';

/** Search box used on the Vault: a query, and a clear control once something is typed. */
export function VaultSearchField({ query, onChange }: { query: string; onChange: (next: string) => void }) {
  const colors = useTheme();
  return (
    <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
      <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor={colors.textMuted} size={16} />
      <TextInput
        value={query}
        onChangeText={onChange}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        placeholder="Search title, item, store, serial or date"
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.accent}
        accessibilityLabel="Search vault documents"
        style={[styles.input, { color: colors.text }]}
      />
      {query !== '' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          onPress={() => onChange('')}
          style={styles.clear}>
          <SymbolView name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }} tintColor={colors.textMuted} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Control.gap,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Control.pad,
    height: Control.height,
    marginHorizontal: Control.pad,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});

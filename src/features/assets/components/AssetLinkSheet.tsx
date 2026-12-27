import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import type { Asset } from '@/types/asset';

interface AssetLinkSheetProps {
  visible: boolean;
  title: string;
  options: readonly Asset[];
  /** The item already linked, shown as picked. */
  selectedId?: string;
  /** When given, adds a row that clears the link. */
  noneLabel?: string;
  onPick: (asset: Asset | null) => void;
  onClose: () => void;
}

function subtitle(asset: Asset): string {
  return [asset.brand, asset.modelNumber].map((part) => part.trim()).filter((part) => part !== '').join(' ');
}

/** Picks one existing item from a searchable list, for linking or unlinking a main item and its accessories. */
export function AssetLinkSheet({ visible, title, options, selectedId, noneLabel, onPick, onClose }: AssetLinkSheetProps) {
  const colors = useTheme();
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term === '') return options;
    return options.filter((asset) =>
      `${asset.name} ${asset.brand} ${asset.modelNumber}`.toLowerCase().includes(term)
    );
  }, [options, query]);

  const close = () => {
    setQuery('');
    onClose();
  };
  const choose = (asset: Asset | null) => {
    setQuery('');
    onPick(asset);
  };

  return (
    <BottomSheet visible={visible} title={title} onClose={close}>
      <TextInput
        accessibilityLabel="Search items"
        placeholder="Search items"
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        value={query}
        onChangeText={setQuery}
        style={[styles.search, { color: colors.text, borderColor: colors.border }]}
      />
      {noneLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={noneLabel}
          onPress={() => choose(null)}
          style={[styles.row, { borderColor: colors.border }]}>
          <Text style={[styles.name, { color: colors.text }]}>{noneLabel}</Text>
        </Pressable>
      ) : null}
      {shown.map((asset) => {
        const picked = asset.id === selectedId;
        const under = subtitle(asset);
        return (
          <Pressable
            key={asset.id}
            accessibilityRole="button"
            accessibilityLabel={picked ? `${asset.name}, selected` : asset.name}
            accessibilityState={{ selected: picked }}
            onPress={() => choose(asset)}
            style={[
              styles.row,
              { borderColor: picked ? colors.accent : colors.border, backgroundColor: picked ? colors.backgroundSelected : 'transparent' },
            ]}>
            <View style={styles.rowText}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {asset.name}
              </Text>
              {under !== '' ? (
                <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
                  {under}
                </Text>
              ) : null}
            </View>
            {picked ? <Text style={[styles.picked, { color: colors.accent }]}>LINKED</Text> : null}
          </Pressable>
        );
      })}
      {shown.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          {options.length === 0 ? 'No other items to pick from yet.' : 'No items match that search.'}
        </Text>
      ) : null}
      <PrimaryButton label="Close" variant="secondary" onPress={close} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  search: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.three - 6,
    minHeight: 52,
  },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 15 },
  sub: { fontSize: 12 },
  picked: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4 },
  empty: { fontSize: 13, lineHeight: 19 },
});

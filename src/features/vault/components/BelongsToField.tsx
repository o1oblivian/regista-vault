import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Control, DISPLAY_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { CATEGORY_ICONS } from '@/domain/assets/categories';
import { CategoryPill } from '@/features/assets/components/CategoryPill';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

import { assetSubtitle } from '../assetPicker';
import { AssetPickerSheet } from './AssetPickerSheet';

interface BelongsToFieldProps {
  assets: readonly Asset[];
  /** The linked item's id, or `null` for none. */
  value: string | null;
  onChange: (assetId: string | null) => void;
  /** An item the scanned receipt or label seems to belong to, offered for one-tap linking. */
  suggestion?: Asset | null;
}

/**
 * Which item a document belongs to, sized for a long list: None when nothing is linked, or only the chosen item as a card
 * you can clear, and one bar that opens the searchable picker.
 */
export function BelongsToField({ assets, value, onChange, suggestion = null }: BelongsToFieldProps) {
  const colors = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  const selected = useMemo(() => assets.find((asset) => asset.id === value) ?? null, [assets, value]);
  const showSuggestion = suggestion !== null && suggestion.id !== value;

  return (
    <View style={styles.container}>
      {showSuggestion ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Suggested item: ${suggestion.name}. Link to it.`}
          onPress={() => {
            haptics.select();
            onChange(suggestion.id);
          }}
          style={({ pressed }) => [styles.suggested, { borderColor: colors.accent, backgroundColor: pressed ? colors.backgroundSelected : 'transparent' }]}>
          <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome' }} tintColor={colors.accent} size={14} />
          <Text numberOfLines={1} style={[styles.suggestedText, { color: colors.accent }]}>
            Suggested: {suggestion.name}
          </Text>
          <Text style={[styles.suggestedAction, { color: colors.text }]}>Link</Text>
        </Pressable>
      ) : null}

      {selected ? (
        <View style={[styles.selected, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
          <View style={[styles.marker, { backgroundColor: colors.accent }]} />
          <AssetPhoto uri={selected.photoUrl} icon={CATEGORY_ICONS[selected.category]} iconSize={16} style={styles.thumb} />
          <View style={styles.selectedText}>
            <Text numberOfLines={2} style={[styles.selectedName, { color: colors.text }]}>
              {selected.name}
            </Text>
            <Text numberOfLines={1} style={[styles.selectedSub, { color: colors.textSecondary }]}>
              {assetSubtitle(selected)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${selected.name}, link to no item`}
            hitSlop={8}
            onPress={() => {
              haptics.select();
              onChange(null);
            }}
            style={[styles.clear, { borderColor: colors.border }]}>
            <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={14} />
          </Pressable>
        </View>
      ) : null}

      {selected ? null : (
        <View style={styles.none}>
          <CategoryPill label="None" isSelected onPress={() => onChange(null)} />
        </View>
      )}

      {assets.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Browse all ${assets.length} items`}
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => [styles.browse, { borderColor: colors.border, backgroundColor: pressed ? colors.backgroundSelected : 'transparent' }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={16} />
          <Text style={[styles.browseText, { color: colors.text }]}>Search all items</Text>
          <Text style={[styles.browseCount, { color: colors.textMuted }]}>{assets.length}</Text>
        </Pressable>
      ) : null}

      <AssetPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assets={assets}
        selectedId={selected ? selected.id : null}
        onSelect={onChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.three },
  none: { flexDirection: 'row' },
  suggested: { flexDirection: 'row', alignItems: 'center', gap: Control.gap, borderWidth: 1, paddingHorizontal: Control.pad, minHeight: Control.height },
  suggestedText: { flex: 1, fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 0.5 },
  suggestedAction: { fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' },
  selected: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.two, paddingRight: Spacing.two, paddingLeft: Spacing.three },
  marker: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  thumb: { width: 44, height: 44 },
  selectedText: { flex: 1, gap: 2 },
  selectedName: { fontSize: 15, lineHeight: 20 },
  selectedSub: { fontSize: 13 },
  clear: { width: Control.chip, height: Control.chip, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  browse: { flexDirection: 'row', alignItems: 'center', gap: Control.gap, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Control.pad, height: Control.height },
  browseText: { flex: 1, fontFamily: DISPLAY_FONT, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' },
  browseCount: { fontFamily: DISPLAY_FONT, fontSize: 13 },
});

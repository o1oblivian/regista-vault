import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAsset, useAssets } from '@/db/hooks';
import { linkableParents } from '@/domain/assets/linking';
import type { Asset } from '@/types/asset';

import { AssetLinkSheet } from '@/features/assets/components/AssetLinkSheet';

interface ParentAssetFieldProps {
  value: string;
  onChange: (parentAssetId: string) => void;
  /** The item being edited, so it and its own accessories cannot be picked as the main item. */
  itemId?: string;
}

function subtitle(asset: Asset | null): string {
  if (!asset) return '';
  return [asset.brand, asset.modelNumber].map((part) => part.trim()).filter((part) => part !== '').join(' ');
}

/** Optional "Link to main item" picker for an accessory. Clears and changes the link the same way the detail page does. */
export function ParentAssetField({ value, onChange, itemId }: ParentAssetFieldProps) {
  const colors = useTheme();
  const { data: assets } = useAssets();
  const { data: fetched } = useAsset(value || '');
  const [open, setOpen] = useState(false);
  const options = useMemo(() => linkableParents(assets ?? [], itemId), [assets, itemId]);
  const chosen = fetched ?? (assets ?? []).find((asset) => asset.id === value) ?? null;
  const under = subtitle(chosen);

  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>Link to main item</Text>
      {value !== '' ? (
        <View style={[styles.chosen, { borderColor: colors.border }]}>
          <View style={styles.chosenText}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {chosen?.name ?? 'Linked main item'}
            </Text>
            {under !== '' ? (
              <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
                {under}
              </Text>
            ) : null}
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change main item"
              hitSlop={LINK_HIT_SLOP}
              onPress={() => setOpen(true)}>
              <Text style={[styles.action, { color: colors.accent }]}>CHANGE</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove main item link"
              hitSlop={LINK_HIT_SLOP}
              onPress={() => onChange('')}>
              <Text style={[styles.action, { color: colors.danger }]}>REMOVE</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose a main item"
          onPress={() => setOpen(true)}
          style={[styles.choose, { borderColor: colors.border }]}>
          <Text style={[styles.chooseText, { color: options.length === 0 ? colors.textMuted : colors.textSecondary }]}>
            {options.length === 0 ? 'No other items to link yet' : 'Choose main item'}
          </Text>
          <Text style={[styles.action, { color: colors.accent }]}>CHOOSE</Text>
        </Pressable>
      )}
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        Optional. Keeps this accessory with the item it belongs to, while its own receipt and warranty stay with it.
      </Text>
      <AssetLinkSheet
        visible={open}
        title="Link to main item"
        options={options}
        selectedId={value}
        noneLabel="No main item"
        onPick={(asset) => {
          setOpen(false);
          onChange(asset?.id ?? '');
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
    minHeight: 64,
  },
  chosenText: { flex: 1, gap: 2 },
  name: { fontSize: 15 },
  sub: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: Spacing.three },
  choose: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.three - 6,
    minHeight: 64,
  },
  chooseText: { fontSize: 15 },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4 },
  hint: { fontSize: 12, lineHeight: 17 },
});

import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAsset, useAssets, useCanEditItem, useLinkedAccessories } from '@/db/hooks';
import { setAssetParent } from '@/db/repositories/assetLinks';
import { linkableAccessories, linkableParents } from '@/domain/assets/linking';
import { errorMessage } from '@/lib/errorMessage';
import type { Asset } from '@/types/asset';

import { AssetLinkSheet } from '../components/AssetLinkSheet';
import { Section } from './Section';

function subtitle(asset: Asset): string {
  return [asset.brand, asset.modelNumber].map((part) => part.trim()).filter((part) => part !== '').join(' ');
}

function openAsset(id: string) {
  router.push({ pathname: '/asset/[id]', params: { id } });
}

function LinkedRow({ asset, onPress }: { asset: Asset; onPress: () => void }) {
  const colors = useTheme();
  const under = subtitle(asset);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${asset.name}`}
      onPress={onPress}
      style={[styles.row, { borderColor: colors.border }]}>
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
      <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
    </Pressable>
  );
}

/** On an accessory: the main item it belongs to, tappable, with Change and Remove for whoever may edit it. */
export function LinkedToSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const canEdit = useCanEditItem(asset);
  const parentId = asset.parentAssetId;
  const { data: parent } = useAsset(parentId ?? '');
  const { data: assets } = useAssets();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => linkableParents(assets ?? [], asset.id), [assets, asset.id]);

  if (!parentId) return null;

  const change = async (next: Asset | null) => {
    setPicking(false);
    if (busy) return;
    setBusy(true);
    try {
      await setAssetParent(db, asset.id, next ? next.id : null);
    } catch (error) {
      Alert.alert('Could not update the link', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Linked to" action={canEdit ? { label: 'Change', onPress: () => setPicking(true) } : undefined}>
      {parent ? (
        <LinkedRow asset={parent} onPress={() => openAsset(parent.id)} />
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary }]}>The main item is not in your library right now.</Text>
      )}
      {canEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove main item link"
          disabled={busy}
          hitSlop={LINK_HIT_SLOP}
          onPress={() => void change(null)}>
          <Text style={[styles.action, { color: colors.danger }]}>REMOVE LINK</Text>
        </Pressable>
      ) : null}
      {canEdit ? (
        <AssetLinkSheet
          visible={picking}
          title="Link to main item"
          options={options}
          selectedId={parentId}
          noneLabel="No main item"
          onPick={(next) => void change(next)}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </Section>
  );
}

/** On a main item: the accessories linked to it, tappable, plus adding a new one or linking an existing item. */
export function LinkedAccessoriesSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const canEdit = useCanEditItem(asset);
  const { data: children } = useLinkedAccessories(asset.id);
  const { data: assets } = useAssets();
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => linkableAccessories(assets ?? [], asset.id), [assets, asset.id]);
  const linked = children ?? [];

  if (linked.length === 0 && (!canEdit || asset.category === 'accessories')) return null;

  const linkExisting = async (child: Asset | null) => {
    setLinking(false);
    if (!child || busy) return;
    setBusy(true);
    try {
      await setAssetParent(db, child.id, asset.id);
    } catch (error) {
      Alert.alert('Could not link the accessory', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const addAccessory = () => {
    router.push({
      pathname: '/asset/new',
      params: { parentAssetId: asset.id, category: 'accessories' },
    });
  };

  return (
    <Section title="Linked accessories" action={canEdit ? { label: 'Add accessory', onPress: addAccessory } : undefined}>
      {linked.length > 0 ? (
        linked.map((child) => <LinkedRow key={child.id} asset={child} onPress={() => openAsset(child.id)} />)
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary }]}>No accessories linked yet.</Text>
      )}
      {canEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Link an existing accessory"
          disabled={busy}
          hitSlop={LINK_HIT_SLOP}
          onPress={() => setLinking(true)}>
          <Text style={[styles.action, { color: colors.accent }]}>LINK EXISTING ACCESSORY</Text>
        </Pressable>
      ) : null}
      {canEdit ? (
        <AssetLinkSheet
          visible={linking}
          title="Link existing accessory"
          options={options}
          onPick={(child) => void linkExisting(child)}
          onClose={() => setLinking(false)}
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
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
  chevron: { fontSize: 20 },
  note: { fontSize: 13, lineHeight: 19 },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4 },
});

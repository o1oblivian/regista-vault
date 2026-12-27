import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetDocuments, useAssetPhotos, useCanEditItem } from '@/db/hooks';
import { daysUntil } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { kindLabel } from '@/features/registry/registry';
import { keepLast } from '../keepLast';
import { entryForProof } from '../logic/proofDestination';
import { PROOF_TIER_LABELS, computeProofScore } from '../logic/proofScore';
import { openProofEntry } from './openProofEntry';
import { PhotoGallery } from './PhotoGallery';

const NO_PHOTOS: never[] = [];

const NO_DOCUMENTS: VaultDocument[] = [];

interface FactProps {
  label: string;
  value: string;
  note: string;
  /** Colors the value with the danger tone. */
  alert?: boolean;
  first?: boolean;
}

function Fact({ label, value, note, alert, first }: FactProps) {
  const colors = useTheme();

  return (
    <View style={[styles.fact, !first && { borderLeftColor: colors.border, borderLeftWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.factLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        style={[styles.factValue, { color: alert ? colors.danger : colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[styles.factNote, { color: colors.textMuted }]} numberOfLines={1}>
        {note}
      </Text>
    </View>
  );
}

/**
 * The top of an item's page: an edge-to-edge photograph, what it is called, and the three facts people
 * look for first (what it cost, how long it is covered, how well it is documented), each said once.
 */
export function AssetHero({ asset }: { asset: Asset }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const ripple = useRipple();
  const canEdit = useCanEditItem(asset);
  const { data } = useAssetDocuments(asset.id);
  const { data: extraPhotos } = useAssetPhotos(asset.id);
  const extras = keepLast('asset-photos', asset.id, extraPhotos) ?? NO_PHOTOS;
  const hasPhoto = asset.photoUrl.trim() !== '' || extras.some((photo) => photo.uri.trim() !== '');
  const proof = useMemo(() => computeProofScore(asset, data ?? NO_DOCUMENTS), [asset, data]);

  const daysRemaining = daysUntil(asset.warrantyEndDate);
  const cover =
    daysRemaining > 1
      ? { value: `${daysRemaining} days`, note: 'of cover left' }
      : daysRemaining === 1
        ? { value: '1 day', note: 'of cover left' }
        : daysRemaining === 0
          ? { value: 'Today', note: 'cover ends' }
          : { value: 'Expired', note: `${Math.abs(daysRemaining)} days ago` };

  return (
    <View>
      {hasPhoto ? (
        <PhotoGallery asset={asset} />
      ) : !canEdit ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          android_ripple={ripple}
          onPress={() => openProofEntry(asset.id, entryForProof('photo'))}
          style={({ pressed }) => [styles.photoFrame, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <SymbolView name={{ ios: 'camera', android: 'photo_camera' }} tintColor={colors.textSecondary} size={22} />
          <Text style={[styles.photoFrameLabel, { color: colors.textSecondary }]}>Add photo</Text>
        </Pressable>
      )}

      <View style={styles.identity}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]} numberOfLines={1}>
          {[asset.brand.trim(), kindLabel(asset)].filter((part) => part !== '').join('  ·  ')}
        </Text>
        {asset.listingStatus ? (
          <Text style={[styles.badge, { color: asset.listingStatus === 'sold' ? colors.danger : colors.accent }]}>
            {asset.listingStatus === 'sold' ? t('assets.sold') : t('assets.listed')}
          </Text>
        ) : null}
        <Text style={[styles.name, { color: colors.text }]}>{asset.name}</Text>
        {asset.secondName ? (
          <Text style={[styles.secondName, { color: colors.textSecondary }]}>{asset.secondName}</Text>
        ) : null}
        <View style={styles.ruleRow}>
          <RedRule />
        </View>
      </View>

      <View style={[styles.strip, { borderColor: colors.border }]}>
        <Fact first label="Paid" value={formatMoney(asset.purchasePrice, asset.currency)}
          note={
            asset.originalCurrency && asset.originalCurrency !== asset.currency
              ? `paid ${formatMoney(asset.originalPrice ?? asset.purchasePrice, asset.originalCurrency, true)}`
              : asset.currency
          }
        />
        <Fact label="Warranty" value={cover.value} note={cover.note} alert={daysRemaining < 0} />
        <Fact label="Proof" value={`${proof.score}%`} note={PROOF_TIER_LABELS[proof.tier]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { gap: 6, paddingHorizontal: Spacing.three, paddingTop: Spacing.three + 4, paddingBottom: Spacing.three },
  eyebrow: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  badge: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  name: { fontFamily: SERIF_FONT, fontSize: 30, lineHeight: 36 },
  secondName: { fontFamily: SERIF_FONT, fontSize: 18, lineHeight: 24 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginTop: Spacing.one },
  photoFrame: {
    height: 88,
    marginHorizontal: Spacing.three,
    marginTop: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  photoFrameLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  strip: {
    flexDirection: 'row',
    marginHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fact: { flex: 1, gap: 3, paddingVertical: Spacing.three, paddingHorizontal: Spacing.two + 2 },
  factLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  factValue: { fontFamily: HEADING_FONT, fontSize: 18, letterSpacing: 0 },
  factNote: { fontSize: 12 },
});

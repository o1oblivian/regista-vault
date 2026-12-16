import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssetPhoto } from '@/components/AssetPhoto';
import { SheetModal } from '@/components/SheetModal';
import { Control, LABEL_FONT, Radius, Spacing, useTheme } from '@/core/theme';
import { describeServiceWhen } from '@/domain/reminders/reminderSchedule';
import { placeLabel } from '@/features/assets/form/locationPlaces';
import { warrantyStanding } from '@/features/maintenance/logic/serviceLabel';
import { formatShortDate, isValidIsoDate, todayIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import { coverageOf } from './coverageStatus';

/** Warranty and service standing for one item, with the full record one step away. */
export function CoverageSheet({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const today = todayIso();
  const status = coverageOf(asset, today);
  const place = placeLabel(asset.location, asset.recordClass === 'work');
  const identity = [place, asset.modelNumber, asset.serialNumber].filter((part) => part && part.trim() !== '').join(' · ');
  const covered =
    isValidIsoDate(asset.purchaseDate) && isValidIsoDate(asset.warrantyEndDate)
      ? `${formatShortDate(asset.purchaseDate)} to ${formatShortDate(asset.warrantyEndDate)}`
      : '';
  const note = asset.extendedWarrantyNote?.trim();

  return (
    <SheetModal
      visible
      onClose={onClose}
      closeLabel={`Close coverage for ${asset.name}`}
      bottomPadding={insets.bottom + 16}
      header={
        <View style={styles.asset}>
          <AssetPhoto uri={asset.photoUrl} style={styles.photo} />
          <View style={styles.identity}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {asset.name}
            </Text>
            {identity ? (
              <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={2}>
                {identity}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.badge, { color: colors.text, borderColor: colors.border }]}>
            {warrantyStanding(asset.warrantyEndDate, today)}
          </Text>
        </View>
      }>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        <Text style={[styles.section, { color: colors.textSecondary }]}>Warranty</Text>
        <Text style={[styles.line, { color: colors.text }]}>{status.warrantyLabel}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {`Provider · ${asset.warrantyProvider?.trim() || 'Not recorded'}`}
        </Text>
        {covered ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{covered}</Text> : null}
        {asset.extendedWarranty ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{note ? `Extended cover · ${note}` : 'Extended cover'}</Text>
        ) : null}

        <Text style={[styles.section, { color: colors.textSecondary }]}>Service</Text>
        <Text style={[styles.line, { color: colors.text }]}>{status.serviceLabel}</Text>
        {status.service !== 'none' ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {`Due ${describeServiceWhen(asset.nextServiceDate, asset.nextServiceTime)}`}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push({ pathname: '/asset/[id]', params: { id: asset.id } });
          }}
          style={styles.link}>
          <Text style={[styles.linkLabel, { color: colors.textSecondary }]}>View full asset record</Text>
        </Pressable>
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  asset: { flexDirection: 'row', alignItems: 'center', gap: Control.gap },
  photo: { width: Control.chip, height: Control.chip, borderRadius: Radius.chip },
  identity: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 18 },
  badge: {
    flexShrink: 1,
    maxWidth: 120,
    borderWidth: 1,
    paddingHorizontal: Control.gap,
    paddingVertical: Spacing.one,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  scroll: { flexShrink: 1 },
  body: { gap: Spacing.two },
  section: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: Spacing.two },
  line: { fontSize: 15, lineHeight: 21 },
  link: { minHeight: Control.height, justifyContent: 'center' },
  linkLabel: { fontSize: 15, textDecorationLine: 'underline' },
});

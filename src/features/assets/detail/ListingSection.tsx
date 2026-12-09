import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { moveToBin } from '@/db/repositories/bin';
import { markSold, snoozeListingCheck } from '@/db/repositories/saleRecord';
import { formatShortDate, toIsoDate } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { isListingCheckDue, LISTING_PLATFORM_NAME, nextListingCheckAt } from '../resale/saleCheck';
import { SaleFlow } from './SaleFlow';

/**
 * Sits under the List button. Mark as Sold stays off until the item is listed, which Regista notices when the
 * listing is shared or opened. A sold item shows its sale instead, and the check-in asks once the wait is up.
 */
export function ListingSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [saleOpen, setSaleOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [now] = useState(() => Date.now());

  const listed = asset.listingStatus === 'listed';
  const sold = asset.listingStatus === 'sold';
  const due = listed && isListingCheckDue(asset, now);
  const platform = asset.listedPlatform ? LISTING_PLATFORM_NAME[asset.listedPlatform] : 'a marketplace';
  const asking = asset.listedPrice !== undefined ? formatMoney(asset.listedPrice, asset.currency) : '';

  const snooze = () => {
    if (asset.listedAt === undefined) return;
    const now = Date.now();
    snoozeListingCheck(db, asset.id, asset.listedAt, now).then(
      () => {
        haptics.tap();
        setNote(`We'll ask again on ${formatShortDate(toIsoDate(new Date(nextListingCheckAt(asset.listedAt ?? now, now))))}.`);
      },
      (error: unknown) => Alert.alert('Could not snooze the check-in', error instanceof Error ? error.message : String(error)),
    );
  };

  const confirmSale = async (price: number) => {
    setBusy(true);
    try {
      await markSold(db, asset.id, { price, at: Date.now(), platform: asset.listedPlatform });
      haptics.success();
      return true;
    } catch (error) {
      haptics.error();
      Alert.alert('Could not record the sale', error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    moveToBin(db, asset.id).then(
      () => {
        setSaleOpen(false);
        router.back();
      },
      (error: unknown) => Alert.alert('Could not move to bin', error instanceof Error ? error.message : String(error)),
    );
  };

  return (
    <View style={styles.stack}>
      {sold ? (
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {`Sold${asset.soldPrice !== undefined ? ` for ${formatMoney(asset.soldPrice, asset.currency)}` : ''}${
            asset.soldAt ? ` on ${formatShortDate(toIsoDate(new Date(asset.soldAt)))}` : ''
          }. The receipt and dossier stay with it.`}
        </Text>
      ) : (
        <>
          {listed ? (
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {`Listed on ${platform}${asking ? ` for ${asking}` : ''}.`}
            </Text>
          ) : null}
          {due ? (
            <View style={styles.stack}>
              <Text style={[styles.ask, { color: colors.text }]}>{`Has ${asset.name} sold yet?`}</Text>
              <View style={styles.row}>
                <Pressable accessibilityRole="button" accessibilityLabel="Yes, sold" onPress={() => setSaleOpen(true)} style={[styles.choice, { borderColor: colors.border }]}>
                  <Text style={[styles.choiceLabel, { color: colors.text }]}>Yes, Sold</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Not yet" onPress={snooze} style={[styles.choice, { borderColor: colors.border }]}>
                  <Text style={[styles.choiceLabel, { color: colors.text }]}>Not Yet</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <PrimaryButton label="Mark as Sold" variant="secondary" disabled={!listed} onPress={() => setSaleOpen(true)} />
          )}
          {note ? <Text style={[styles.body, { color: colors.accent }]}>{note}</Text> : null}
        </>
      )}
      <SaleFlow
        asset={asset}
        visible={saleOpen}
        busy={busy}
        onConfirm={confirmSale}
        onKeep={() => setSaleOpen(false)}
        onDelete={remove}
        onClose={() => setSaleOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.three },
  body: { fontSize: 14, lineHeight: 20 },
  ask: { fontFamily: SERIF_FONT, fontSize: 22, lineHeight: 28 },
  row: { flexDirection: 'row', gap: Spacing.two },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  choiceLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
});

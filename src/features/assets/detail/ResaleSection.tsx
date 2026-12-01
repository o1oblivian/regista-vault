import { useActiveCurrency } from '@/db/hooks';
import * as WebBrowser from 'expo-web-browser';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import {
  addResaleEstimate,
  getResaleHistory,
  isResaleCategory,
  parseDollars,
  resaleSearchUrl,
  resaleSourceLabel,
  retentionPercent,
  type ResaleEstimate,
} from '@/features/assets/resale/resale';
import { formatShortDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { Section } from './Section';

/**
 * Resale check for categories with a live second-hand market. It opens recent sold listings in an in-app
 * browser and lets the owner record what they think the item would fetch, so value retention can be followed.
 * The figure is the owner's own estimate; Regista does not price anything.
 */
export function ResaleSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const currency = useActiveCurrency();
  const [history, setHistory] = useState<ResaleEstimate[]>([]);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const eligible = isResaleCategory(asset.category);

  const load = useCallback(() => getResaleHistory(db, asset.id).then(setHistory, () => setHistory([])), [db, asset.id]);
  useEffect(() => {
    if (eligible) void load();
  }, [eligible, load]);

  if (!eligible) return null;

  const latest = history[history.length - 1];
  const retention = latest ? retentionPercent(asset.purchasePrice, latest.value) : null;

  const openListings = async () => {
    try {
      await WebBrowser.openBrowserAsync(resaleSearchUrl(asset));
    } catch (error) {
      Alert.alert('Could not open the browser', error instanceof Error ? error.message : String(error));
    }
  };

  const save = async () => {
    const value = parseDollars(input);
    if (value === null) {
      Alert.alert('Enter an amount', 'Type the estimated resale value in dollars, for example 6500.');
      return;
    }
    try {
      setHistory(await addResaleEstimate(db, asset.id, { at: todayIso(), value }));
      setInput('');
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the estimate', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Section title="Resale value">
      {latest ? (
        <>
          <InfoRow label="Your estimate" value={`${formatMoney(latest.value, currency, true)} ${currency}`} />
          <InfoRow
            label="Kept of price paid"
            value={retention === null ? 'n/a' : `${retention}% of ${formatMoney(asset.purchasePrice, currency, true)}`}
          />
        </>
      ) : (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          See what similar items have recently sold for, then note your own estimate to follow how well it holds its value.
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Check resale value"
        onPress={() => {
          haptics.tap();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.button, { backgroundColor: colors.text, opacity: pressed ? 0.8 : 1 }]}>
        <SymbolView name={{ ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' }} tintColor={colors.background} size={18} />
        <Text style={[styles.buttonLabel, { color: colors.background }]}>Check resale value</Text>
      </Pressable>

      <BottomSheet visible={open} title="Resale value" onClose={() => setOpen(false)}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {`Recent sold listings for ${asset.brand} ${asset.modelNumber || asset.name} open on ${resaleSourceLabel(asset.category)}. Prices there are what people paid, not an offer or a valuation.`}
        </Text>
        <PrimaryButton label={`Open ${resaleSourceLabel(asset.category)}`} variant="secondary" onPress={() => void openListings()} />

        <Text style={[styles.label, { color: colors.textSecondary }]}>Current estimated resale value (${currency})</Text>
        <TextInput
          value={input}
          onChangeText={setInput}
          keyboardType="decimal-pad"
          placeholder="e.g. 6500"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Current estimated resale value in Australian dollars"
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton label="Save estimate" onPress={() => void save()} disabled={input.trim() === ''} />

        {history.length > 0 ? (
          <View style={styles.history}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Estimates so far</Text>
            {[...history].reverse().map((entry) => (
              <InfoRow
                key={entry.at}
                label={formatShortDate(entry.at)}
                value={`${formatMoney(entry.value, currency, true)} (${retentionPercent(asset.purchasePrice, entry.value) ?? '-'}%)`}
              />
            ))}
          </View>
        ) : null}
      </BottomSheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, lineHeight: 20 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, minHeight: 48 },
  buttonLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.8, textTransform: 'uppercase' },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  input: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, minHeight: 48, fontSize: 16 },
  history: { gap: Spacing.one },
});

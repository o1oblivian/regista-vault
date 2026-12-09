import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { addResaleEstimate, estimateResale, getResaleHistory, isResaleCategory, parseDollars, type ResaleEstimate } from '@/features/assets/resale/resale';
import { RESALE_NOTICE } from '@/features/records/disclaimers';
import { todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { ListBuilder } from './ListBuilder';
import { ListingSection } from './ListingSection';
import { Section } from './Section';

/**
 * The estimated resale sits on the item. Edit and List stay closed until the owner asks for them.
 * List checks the chosen marketplace before anything is shared. The figure is an estimate, not a sale price.
 */
export function ResaleSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const currency = useActiveCurrency();
  const [history, setHistory] = useState<ResaleEstimate[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [input, setInput] = useState('');
  const eligible = isResaleCategory(asset.category);

  const load = useCallback(() => getResaleHistory(db, asset.id).then(setHistory, () => setHistory([])), [db, asset.id]);
  useEffect(() => {
    if (eligible) void load();
  }, [eligible, load]);

  if (!eligible) return null;

  const saved = history[history.length - 1];
  const calculated = estimateResale(asset, todayIso());
  const shown = saved?.value ?? calculated;
  const priceLabel = shown > 0 ? `${formatMoney(shown, currency, true)} ${currency}` : 'No estimate yet';

  const savePrice = async (text: string) => {
    const value = parseDollars(text);
    if (value === null) {
      Alert.alert('Enter an amount', 'Type the estimated resale in dollars, for example 420.');
      return false;
    }
    try {
      setHistory(await addResaleEstimate(db, asset.id, { at: todayIso(), value }));
      haptics.success();
      return true;
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the estimate', error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  return (
    <Section title="Resale value">
      <Text style={[styles.figure, { color: colors.text }]}>{priceLabel}</Text>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        {saved ? 'Your figure. ' : calculated > 0 ? 'Estimated from the price paid and the age of the item. ' : ''}
        An estimate only, not a guaranteed sale price.
      </Text>
      <Pressable accessibilityRole="link" onPress={() => router.push('/terms')} hitSlop={8}>
        <Text style={[styles.terms, { color: colors.text }]}>Terms</Text>
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit resale value"
          onPress={() => {
            haptics.tap();
            setInput(shown > 0 ? String(shown) : '');
            setEditOpen(true);
          }}
          style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.text }]}>Edit</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="List on a marketplace"
          onPress={() => {
            haptics.tap();
            setListOpen(true);
          }}
          style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.text }]}>List</Text>
        </Pressable>
      </View>
      <ListingSection asset={asset} />

      <BottomSheet
        visible={editOpen}
        title="Edit resale"
        onClose={() => setEditOpen(false)}>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{RESALE_NOTICE}</Text>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Estimated resale ({currency})</Text>
        <TextInput
          value={input}
          onChangeText={setInput}
          keyboardType="decimal-pad"
          placeholder="e.g. 420"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Estimated resale"
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton
          label="Save"
          onPress={() => {
            void savePrice(input).then((savedOk) => {
              if (savedOk) setEditOpen(false);
            });
          }}
          disabled={input.trim() === ''}
        />
      </BottomSheet>

      <BottomSheet visible={listOpen} title="List" onClose={() => setListOpen(false)}>
        <ListBuilder asset={asset} price={shown} currency={currency} active={listOpen} onPrice={savePrice} />
      </BottomSheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  figure: { fontSize: 28, lineHeight: 34 },
  caption: { fontSize: 14, lineHeight: 20 },
  terms: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  actionLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  input: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, minHeight: 48, fontSize: 16 },
});

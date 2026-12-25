import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useRipple } from '@/components/useRipple';
import { Control, HEADING_FONT, LABEL_FONT, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency, useCanEditItem } from '@/db/hooks';
import { RESALE_NOTICE } from '@/features/records/disclaimers';
import { todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { FormField } from '../form/components/FormField';
import {
  addResaleEstimate,
  estimateResale,
  getResaleHistory,
  isResaleCategory,
  parseDollars,
  type ResaleEstimate,
} from '../resale/resale';
import { ListingSection } from './ListingSection';
import { Section } from './Section';
import { ListBuilder } from './listBuilder/ListBuilder';

/**
 * The estimated resale sits on the item. Edit and List stay closed until the owner asks for them.
 * List checks the chosen marketplace before anything is shared. The figure is an estimate, not a sale price.
 */
export function ResaleSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const currency = useActiveCurrency();
  const canEdit = useCanEditItem(asset);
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
  const priceLabel =
    shown <= 0
      ? 'No estimate yet'
      : saved
        ? `${formatMoney(shown, currency, true)} ${currency}`
        : `About ${formatMoney(shown, currency)}`;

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
      Alert.alert('Could not save the estimate', errorMessage(error));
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
      {canEdit ? <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit resale value"
          android_ripple={ripple}
          onPress={() => {
            haptics.tap();
            setInput(shown > 0 ? String(shown) : '');
            setEditOpen(true);
          }}
          style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.text }]}>Edit</Text>
        </Pressable>
        {saved || asset.listingStatus === 'listed' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="List on a marketplace"
            android_ripple={ripple}
            onPress={() => {
              haptics.tap();
              setListOpen(true);
            }}
            style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[styles.actionLabel, { color: colors.text }]}>List</Text>
          </Pressable>
        ) : null}
      </View> : null}
      <ListingSection asset={asset} />

      <BottomSheet
        visible={editOpen && canEdit}
        title="Edit resale"
        onClose={() => setEditOpen(false)}>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{RESALE_NOTICE}</Text>
        <FormField
          label={`Estimated resale (${currency})`}
          value={input}
          onChangeText={setInput}
          keyboardType="decimal-pad"
          placeholder="e.g. 420"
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

      <BottomSheet visible={listOpen && canEdit} title="List" onClose={() => setListOpen(false)}>
        <ListBuilder asset={asset} price={shown} currency={currency} active={listOpen} onPrice={savePrice} />
      </BottomSheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  figure: { fontFamily: HEADING_FONT, ...Typography.tabular, fontSize: 28, lineHeight: 34 },
  caption: { fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  action: { flex: 1, height: Control.height, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  actionLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
});

import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAsset, useAssetDocuments } from '@/db/hooks';
import {
  MAX_SERVICE_INTERVAL_DAYS,
  clearRecurringService,
  scheduleRecurringService,
  updatePurchaseDetails,
} from '@/db/repositories/intake';
import { leaveAddFlow } from '@/features/add/addFlowNav';
import { DateField } from '@/features/assets/form/components/DateField';
import { parseDollars } from '@/features/assets/resale/resale';
import { attachImageToAsset } from '@/features/vault/attachProof';
import { formatShortDate } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

const PRESETS = [
  { days: 90, label: '90 days', note: 'Quarterly inspection' },
  { days: 180, label: '180 days', note: 'Semi-annual maintenance' },
  { days: 365, label: '365 days', note: 'Annual service or calibration' },
] as const;

function StepCard({ step, title, done, children }: { step: number; title: string; done: boolean; children: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={[styles.card, { borderColor: done ? colors.text : colors.border }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.step, { color: colors.textMuted }]}>{`Step ${step}`}</Text>
        {done ? <SymbolView name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }} tintColor={colors.text} size={18} /> : null}
      </View>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  const colors = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...props}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
    </View>
  );
}

function ReceiptDetails({ asset }: { asset: Asset }) {
  const currency = asset.originalCurrency ?? asset.currency;
  const db = useSQLiteContext();
  const colors = useTheme();
  const [price, setPrice] = useState(String(asset.originalPrice ?? asset.purchasePrice));
  const [date, setDate] = useState(asset.purchaseDate);
  const [store, setStore] = useState(asset.store ?? '');
  const [saved, setSaved] = useState(false);

  const confirm = async () => {
    const amount = parseDollars(price);
    if (amount === null) {
      Alert.alert('Enter the total paid', 'Type the total on the receipt in dollars, for example 1299.95.');
      return;
    }
    try {
      await updatePurchaseDetails(db, asset.id, { price: amount, date: date.trim(), store });
      setSaved(true);
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.stack}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        Check these against the receipt. Regista does not read the receipt for you.
      </Text>
      <Field label={`Total paid (${currency})`} value={price} onChangeText={(v) => { setPrice(v); setSaved(false); }} keyboardType="decimal-pad" />
      <DateField label="Date of purchase" value={date} onChange={(iso) => { setDate(iso); setSaved(false); }} />
      <Field label="Store" value={store} onChangeText={(v) => { setStore(v); setSaved(false); }} autoCapitalize="words" />
      <PrimaryButton label={saved ? 'Details confirmed' : 'Confirm details'} variant={saved ? 'secondary' : 'primary'} onPress={() => void confirm()} />
    </View>
  );
}

function ServiceSetup({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const existing = asset.maintenanceIntervalDays;
  const [enabled, setEnabled] = useState(existing !== undefined);
  const [days, setDays] = useState<number | 'custom'>(
    existing === undefined ? 180 : PRESETS.some((p) => p.days === existing) ? existing : 'custom'
  );
  const [custom, setCustom] = useState(existing !== undefined && !PRESETS.some((p) => p.days === existing) ? String(existing) : '');
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    try {
      if (!enabled) {
        await clearRecurringService(db, asset.id);
        setMessage('No recurring service for this item.');
        return;
      }
      const interval = days === 'custom' ? Number(custom) : days;
      const due = await scheduleRecurringService(db, asset.id, interval);
      haptics.success();
      setMessage(`First service due ${formatShortDate(due)}. A reminder is set for 3 days before and on the day.`);
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the schedule', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.stack}>
      <View style={styles.switchRow}>
        <Text style={[styles.switchLabel, { color: colors.text }]}>Requires recurring service or maintenance?</Text>
        <Switch
          accessibilityLabel="Requires recurring service or maintenance"
          value={enabled}
          onValueChange={(v) => {
            setEnabled(v);
            setMessage(null);
          }}
          trackColor={{ true: colors.accent }}
        />
      </View>
      {enabled ? (
        <>
          <View style={styles.chips}>
            {PRESETS.map((preset) => (
              <Pressable
                key={preset.days}
                accessibilityRole="button"
                accessibilityState={{ selected: days === preset.days }}
                onPress={() => { haptics.select(); setDays(preset.days); setMessage(null); }}
                style={[styles.chip, { borderColor: days === preset.days ? colors.text : colors.border, backgroundColor: days === preset.days ? colors.text : 'transparent' }]}>
                <Text style={[styles.chipLabel, { color: days === preset.days ? colors.background : colors.text }]}>{preset.label}</Text>
                <Text style={[styles.chipNote, { color: days === preset.days ? colors.background : colors.textMuted }]}>{preset.note}</Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: days === 'custom' }}
              onPress={() => { haptics.select(); setDays('custom'); setMessage(null); }}
              style={[styles.chip, { borderColor: days === 'custom' ? colors.text : colors.border, backgroundColor: days === 'custom' ? colors.text : 'transparent' }]}>
              <Text style={[styles.chipLabel, { color: days === 'custom' ? colors.background : colors.text }]}>Custom</Text>
              <Text style={[styles.chipNote, { color: days === 'custom' ? colors.background : colors.textMuted }]}>Your own interval</Text>
            </Pressable>
          </View>
          {days === 'custom' ? (
            <Field label={`Days between services (1 to ${MAX_SERVICE_INTERVAL_DAYS})`} value={custom} onChangeText={setCustom} keyboardType="number-pad" />
          ) : null}
        </>
      ) : null}
      <PrimaryButton label="Save schedule" onPress={() => void save()} disabled={enabled && days === 'custom' && custom.trim() === ''} />
      {message ? <Text style={[styles.note, { color: colors.textSecondary }]}>{message}</Text> : null}
    </View>
  );
}

/**
 * Shown straight after an item is saved: attach the receipt and warranty card while they are in hand, and set up
 * servicing. Every step is optional and can be done later from the item page.
 */
export default function AssetSetupScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: asset, isLoading } = useAsset(id);
  const { data: documents } = useAssetDocuments(id);
  const [busy, setBusy] = useState<'receipt' | 'warranty' | null>(null);

  const hasReceipt = Boolean(asset?.receiptUrl) || (documents ?? []).some((d) => d.kind === 'receipt');
  const hasWarranty = (documents ?? []).some((d) => d.kind === 'warranty');

  const attach = async (kind: 'receipt' | 'warranty') => {
    if (!asset || busy) return;
    setBusy(kind);
    try {
      await attachImageToAsset(db, asset, kind);
    } finally {
      setBusy(null);
    }
  };

  // The item form is pushed over the Add screen, so a plain back would land on the Add search. Close the whole flow.
  const finish = () => leaveAddFlow(router);

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerLeft: () => null,
          headerRight: () => <HeaderTextButton label="Done" compact onPress={finish} />,
        }}
      />
      {isLoading ? (
        <ActivityIndicator style={styles.screen} />
      ) : asset ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={[styles.lede, { color: colors.text }]}>{`${asset.name} is saved. Add its proof while you have the paperwork in hand.`}</Text>

          <StepCard step={1} title="Scan tax receipt / invoice" done={hasReceipt}>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              The receipt or invoice from the shop. It is the proof of when you bought it and what you paid.
            </Text>
            <PrimaryButton
              label={hasReceipt ? 'Scan another receipt' : 'Scan receipt'}
              variant={hasReceipt ? 'secondary' : 'primary'}
              loading={busy === 'receipt'}
              onPress={() => void attach('receipt')}
            />
            {hasReceipt ? <ReceiptDetails asset={asset} /> : null}
          </StepCard>

          <StepCard step={2} title="Scan warranty card" done={hasWarranty}>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              The warranty sheet, guarantee certificate or serial card that came in the box.
            </Text>
            <PrimaryButton
              label={hasWarranty ? 'Scan another card' : 'Scan warranty card'}
              variant={hasWarranty ? 'secondary' : 'primary'}
              loading={busy === 'warranty'}
              onPress={() => void attach('warranty')}
            />
          </StepCard>

          <StepCard step={3} title="Maintenance & reminders" done={asset.maintenanceIntervalDays !== undefined}>
            <ServiceSetup asset={asset} />
          </StepCard>

          <PrimaryButton label="Done" onPress={finish} />
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => leaveAddFlow(router, { pathname: '/asset/[id]', params: { id } })} style={styles.view}>
            <Text style={[styles.viewLabel, { color: colors.textSecondary }]}>View the item</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary, padding: Spacing.four }]}>This item no longer exists.</Text>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  lede: { fontSize: 18, lineHeight: 26 },
  card: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.three },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  stack: { gap: Spacing.three },
  note: { fontSize: 13, lineHeight: 19 },
  field: { gap: 4 },
  fieldLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  input: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, minHeight: 48, fontSize: 16 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  switchLabel: { flex: 1, fontSize: 15, lineHeight: 21 },
  chips: { gap: Spacing.two },
  chip: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two + 2, gap: 2 },
  chipLabel: { fontSize: 15, fontWeight: '600' },
  chipNote: { fontSize: 12 },
  view: { alignSelf: 'center', paddingVertical: Spacing.two },
  viewLabel: { fontSize: 13, textDecorationLine: 'underline' },
});

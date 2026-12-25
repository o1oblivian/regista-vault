import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAccessoryAsked, useAccountOfferSeen, useAsset, useAssetDocuments, useOwnAssets, useReminderSchedule, useRemindersEnabled } from '@/db/hooks';
import {
  MAX_SERVICE_INTERVAL_DAYS,
  clearRecurringService,
  scheduleRecurringService,
  serviceDateProblem,
  updatePurchaseDetails,
} from '@/db/repositories/intake';
import { markAccessoryAsked } from '@/db/repositories/preferences';
import { DEFAULT_SCHEDULE } from '@/domain/reminders/reminderSchedule';
import { endVaultEditing } from '@/db/vaultSession';
import { leaveAddFlow } from '@/features/add/addFlowNav';
import { shouldAskAccessory } from '@/features/assets/accessoryPrompt';
import { AccessoryPromptCard } from '@/features/assets/components/AccessoryPromptCard';
import { DateField } from '@/features/assets/form/components/DateField';
import { FormField } from '@/features/assets/form/components/FormField';
import { KeptWithItem } from '@/features/assets/form/components/KeptWithItem';
import { SaveLocationLine } from '@/features/assets/form/components/SaveLocationLine';
import { parseDollars } from '@/features/assets/resale/resale';
import { setupStepPlan } from '@/features/assets/setupSteps';
import { shouldOfferAccount } from '@/features/auth/accountOffer';
import { useAuth } from '@/features/auth/AuthContext';
import { claimPackSetupNote } from '@/features/records/recordPackCopy';
import { useRecordPackShare } from '@/features/records/useRecordPackShare';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { reminderWhenText, serviceReminderMessage } from '@/features/reminders/reminderReadiness';
import { turnOnReminders } from '@/features/reminders/turnOnReminders';
import { attachImageToAsset } from '@/features/vault/attachProof';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import { daysBetweenIso, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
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

/** An item saved with no price, as Quick Save does, still needs one. A gift can simply skip it. */
function hasNoPrice(asset: Asset): boolean {
  return (asset.originalPrice ?? asset.purchasePrice) <= 0;
}

function ReceiptDetails({ asset, hasReceipt, onConfirmed }: { asset: Asset; hasReceipt: boolean; onConfirmed: () => void }) {
  const currency = asset.originalCurrency ?? asset.currency;
  const db = useSQLiteContext();
  const colors = useTheme();
  const paid = asset.originalPrice ?? asset.purchasePrice;
  const [price, setPrice] = useState(paid > 0 ? String(paid) : '');
  const [date, setDate] = useState(asset.purchaseDate);
  const [store, setStore] = useState(asset.store ?? '');
  const [saved, setSaved] = useState(false);

  const confirm = async () => {
    const amount = parseDollars(price);
    if (amount === null) {
      Alert.alert('Enter the total paid', 'Type the total in dollars, for example 1299.95.');
      return;
    }
    try {
      await updatePurchaseDetails(db, asset.id, { price: amount, date: date.trim(), store });
      setSaved(true);
      onConfirmed();
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save', errorMessage(error));
    }
  };

  return (
    <View style={styles.stack}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {hasReceipt
          ? 'Check these against the receipt. Regista does not read the receipt for you.'
          : 'This item was saved with no price and today’s date. Enter what you paid and the day you bought it, so your totals and the warranty are right. Skip this for a gift.'}
      </Text>
      <FormField
        label={`Total paid (${currency})`}
        value={price}
        onChangeText={(v) => { setPrice(v); setSaved(false); }}
        keyboardType="decimal-pad"
      />
      <DateField label="Date of purchase" value={date} onChange={(iso) => { setDate(iso); setSaved(false); }} />
      <FormField label="Store" value={store} onChangeText={(v) => { setStore(v); setSaved(false); }} autoCapitalize="words" />
      <PrimaryButton label={saved ? 'Details confirmed' : 'Confirm details'} variant={saved ? 'secondary' : 'primary'} onPress={() => void confirm()} />
    </View>
  );
}

function ServiceSetup({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const existing = asset.maintenanceIntervalDays;
  const [enabled, setEnabled] = useState(existing !== undefined);
  const [days, setDays] = useState<number | 'custom'>(
    existing === undefined ? 180 : PRESETS.some((p) => p.days === existing) ? existing : 'custom'
  );
  const [custom, setCustom] = useState(existing !== undefined && !PRESETS.some((p) => p.days === existing) ? String(existing) : '');
  // Custom is the one choice that asks for a date: the calendar opens the moment it is picked.
  const [firstDate, setFirstDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: schedule } = useReminderSchedule();
  const { data: remindersOn } = useRemindersEnabled();
  const canNotify = areRemindersSupported();
  const cadence = schedule ?? DEFAULT_SCHEDULE;
  const remindersOff = canNotify && remindersOn === false;

  const dateProblem = days === 'custom' && firstDate !== '' ? serviceDateProblem(firstDate) : undefined;
  // Nothing is shown, and nothing can be saved, for an item that has no service and is not asked to have one.
  const nothingToSave = !enabled && existing === undefined;

  const pickDate = (iso: string) => {
    setFirstDate(iso);
    setMessage(null);
    // The days between services follow from the date the first time, and stay the owner's to change.
    if (custom.trim() === '') {
      const gap = daysBetweenIso(todayIso(), iso);
      if (gap >= 1 && gap <= MAX_SERVICE_INTERVAL_DAYS) setCustom(String(gap));
    }
  };

  /**
   * A saved date only rings the phone once notifications are allowed and reminders are on, so both are settled here
   * and the owner is told what will happen, rather than being promised a reminder that cannot fire.
   */
  const settleReminders = async (due: string) => {
    const readiness = await turnOnReminders(db);
    setMessage(serviceReminderMessage({ due, schedule: cadence, now: new Date(), readiness }));
    if (readiness === 'denied') {
      Alert.alert('Notifications are off', 'Allow notifications for Regista in your phone settings to get service reminders.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ]);
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!enabled) {
        await clearRecurringService(db, asset.id);
        setMessage('No recurring service for this item.');
        return;
      }
      const interval = days === 'custom' ? Number(custom) : days;
      const due = await scheduleRecurringService(db, asset.id, interval, days === 'custom' && firstDate !== '' ? firstDate : undefined);
      haptics.success();
      await settleReminders(due);
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the schedule', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  /** For a service saved earlier (the item form sets one) when reminders are still off. */
  const turnOn = async () => {
    if (busy || !asset.nextServiceDate) return;
    setBusy(true);
    try {
      await settleReminders(asset.nextServiceDate);
    } finally {
      setBusy(false);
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
                android_ripple={ripple}
                onPress={() => { haptics.select(); setDays(preset.days); setMessage(null); }}
                style={[styles.chip, { borderColor: days === preset.days ? colors.text : colors.border, backgroundColor: days === preset.days ? colors.text : 'transparent' }]}>
                <Text style={[styles.chipLabel, { color: days === preset.days ? colors.background : colors.text }]}>{preset.label}</Text>
                <Text style={[styles.chipNote, { color: days === preset.days ? colors.background : colors.textMuted }]}>{preset.note}</Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: days === 'custom' }}
              android_ripple={ripple}
              onPress={() => { haptics.select(); setDays('custom'); setMessage(null); setCalendarOpen(true); }}
              style={[styles.chip, { borderColor: days === 'custom' ? colors.text : colors.border, backgroundColor: days === 'custom' ? colors.text : 'transparent' }]}>
              <Text style={[styles.chipLabel, { color: days === 'custom' ? colors.background : colors.text }]}>Custom</Text>
              <Text style={[styles.chipNote, { color: days === 'custom' ? colors.background : colors.textMuted }]}>Your own interval</Text>
            </Pressable>
          </View>
          {days === 'custom' ? (
            <>
              <DateField
                label="First service date"
                value={firstDate}
                onChange={pickDate}
                error={dateProblem}
                minDate={todayIso()}
                clearable
                open={calendarOpen}
                onOpenChange={setCalendarOpen}
              />
              <FormField label={`Days between services (1 to ${MAX_SERVICE_INTERVAL_DAYS})`} value={custom} onChangeText={(text) => { setCustom(text); setMessage(null); }} keyboardType="number-pad" />
              <Text style={[styles.note, { color: colors.textMuted }]}>
                {firstDate === ''
                  ? 'Pick a date, or leave it empty to count from today.'
                  : `You will be reminded ${reminderWhenText(cadence.offsets)}.`}
              </Text>
            </>
          ) : null}
          {!canNotify ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              This version of the app cannot show notifications, so the dates are saved but no alerts will fire.
            </Text>
          ) : remindersOff ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              Reminders are off on this phone. Saving asks to allow notifications and turns them on.
            </Text>
          ) : null}
        </>
      ) : null}
      {nothingToSave ? null : (
        <PrimaryButton
          label={enabled ? 'Save schedule' : 'Remove schedule'}
          onPress={() => void save()}
          loading={busy}
          disabled={enabled && days === 'custom' && (custom.trim() === '' || dateProblem !== undefined)}
        />
      )}
      {enabled && remindersOff && existing !== undefined && asset.nextServiceDate ? (
        <PrimaryButton label="Turn on reminders" variant="secondary" onPress={() => void turnOn()} disabled={busy} />
      ) : null}
      {message ? <Text style={[styles.note, { color: colors.textSecondary }]}>{message}</Text> : null}
    </View>
  );
}

/** The insurer PDF, offered at the end of saving a new item. Same pack as on the item page. No account. */
function ClaimPackStep({ step, asset }: { step: number; asset: Asset }) {
  const colors = useTheme();
  const { ready, busy, share } = useRecordPackShare(asset);
  const [made, setMade] = useState(false);

  const create = async () => {
    const ok = await share('insurer');
    if (ok) setMade(true);
  };

  return (
    <StepCard step={step} title="Warranty claim PDF" done={made}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>{claimPackSetupNote()}</Text>
      <PrimaryButton
        label={made ? 'Create it again' : 'Create the claim PDF'}
        variant={made ? 'secondary' : 'primary'}
        loading={busy === 'insurer'}
        disabled={!ready || busy !== null}
        onPress={() => void create()}
      />
    </StepCard>
  );
}

/**
 * Shown straight after an item is saved: attach the receipt and warranty card while they are in hand, set up
 * servicing, and make the insurer PDF. Every step is optional and can be done later from the item page.
 */
function AssetSetupScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: asset, isLoading } = useAsset(id);
  const { data: documents } = useAssetDocuments(id);
  const { data: ownAssets } = useOwnAssets();
  const { data: accountOfferSeen } = useAccountOfferSeen();
  const { data: accessoryAsked } = useAccessoryAsked();
  const { status } = useAuth();
  const [busy, setBusy] = useState<'receipt' | 'warranty' | null>(null);
  /** Stays true once the details were confirmed, so the card does not vanish the moment a price is saved. */
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const [accessoryAnswered, setAccessoryAnswered] = useState(false);

  const hasReceipt = Boolean(asset?.receiptUrl) || (documents ?? []).some((d) => d.kind === 'receipt');
  const hasWarranty = (documents ?? []).some((d) => d.kind === 'warranty');
  const showDetails = detailsConfirmed || hasReceipt || (asset ? hasNoPrice(asset) : false);
  const steps = setupStepPlan(hasReceipt, hasWarranty, showDetails);
  const proofStillOpen = !hasReceipt || !hasWarranty;
  const accountOfferPending = shouldOfferAccount({
    authStatus: status,
    ownItemCount: ownAssets?.length,
    alreadyOffered: accountOfferSeen,
  });
  const askAccessory =
    !accessoryAnswered &&
    shouldAskAccessory({
      asset,
      alreadyAsked: accessoryAsked === undefined || !asset ? undefined : accessoryAsked.includes(asset.id),
      accountOfferPending: accountOfferSeen === undefined || ownAssets === undefined ? undefined : accountOfferPending,
    });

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
  const finish = () => {
    if (askAccessory && asset) {
      void markAccessoryAsked(db, asset.id).catch(() => undefined);
    }
    leaveAddFlow(router);
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerLeft: () => null,
        }}
      />
      {isLoading || (asset && documents === undefined) ? (
        <ActivityIndicator style={styles.screen} />
      ) : asset ? (
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Text style={[styles.lede, { color: colors.text }]}>
              {proofStillOpen
                ? `${asset.name} is saved. Add its proof while you have the paperwork in hand.`
                : `${asset.name} is saved.`}
            </Text>
            <SaveLocationLine style={styles.note} />
            <KeptWithItem />

            {steps.receipt ? (
              <StepCard step={steps.receipt} title="Scan tax receipt / invoice" done={hasReceipt}>
                <Text style={[styles.note, { color: colors.textSecondary }]}>
                  The receipt or invoice from the shop. It is the proof of when you bought it and what you paid.
                </Text>
                <PrimaryButton
                  label={hasReceipt ? 'Scan another receipt' : 'Scan receipt'}
                  variant={hasReceipt ? 'secondary' : 'primary'}
                  loading={busy === 'receipt'}
                  onPress={() => void attach('receipt')}
                />
              </StepCard>
            ) : null}

            {steps.details ? (
              <StepCard step={steps.details} title="What you paid" done={detailsConfirmed || !hasNoPrice(asset)}>
                <ReceiptDetails asset={asset} hasReceipt={hasReceipt} onConfirmed={() => setDetailsConfirmed(true)} />
              </StepCard>
            ) : null}

            {steps.warranty ? (
              <StepCard step={steps.warranty} title="Scan warranty card" done={hasWarranty}>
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
            ) : null}

            <StepCard step={steps.maintenance} title="Maintenance & reminders" done={asset.maintenanceIntervalDays !== undefined}>
              <ServiceSetup asset={asset} />
            </StepCard>

            <ClaimPackStep step={steps.claim} asset={asset} />

            {askAccessory ? <AccessoryPromptCard asset={asset} onAnswered={() => setAccessoryAnswered(true)} /> : null}

            <PrimaryButton label="Done" onPress={finish} />
            <Pressable
              accessibilityRole="button"
              hitSlop={LINK_HIT_SLOP}
              onPress={() => {
                endVaultEditing();
                leaveAddFlow(router, { pathname: '/asset/[id]', params: { id } });
              }}
              style={styles.view}>
              <Text style={[styles.viewLabel, { color: colors.textSecondary }]}>View the item</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary, padding: Spacing.four }]}>This item no longer exists.</Text>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  lede: { fontSize: 18, lineHeight: 26 },
  card: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.three },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  cardTitle: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 24 },
  stack: { gap: Spacing.three },
  note: { fontSize: 13, lineHeight: 19 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  switchLabel: { flex: 1, fontSize: 15, lineHeight: 21 },
  chips: { gap: Spacing.two },
  chip: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two + 2, gap: 2 },
  chipLabel: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  chipNote: { fontSize: 12 },
  view: { alignSelf: 'center', paddingVertical: Spacing.two },
  viewLabel: { fontSize: 13, textDecorationLine: 'underline' },
});

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedAssetSetupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate edit subject="asset" id={id} hint="Your item is saved. Unlock the Vault to add its proof and reminders." onClose={() => leaveAddFlow(router)}>
      <AssetSetupScreen />
    </VaultItemGate>
  );
}

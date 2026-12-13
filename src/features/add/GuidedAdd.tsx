import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { ThemedView } from '@/components/ThemedView';
import { useTheme } from '@/core/theme';
import { useReminderSchedule } from '@/db/hooks';
import { setRemindersEnabled } from '@/db/repositories/preferences';
import { categoryChoices } from '@/domain/account/accountType';
import { DEFAULT_SCHEDULE } from '@/domain/reminders/reminderSchedule';
import { confidentCategory } from '@/features/assets/categorySuggestions';
import { useCategorySuggestions } from '@/features/assets/form/useCategorySuggestions';
import { fieldLabels } from '@/features/capture/extract/applyExtraction';
import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';
import { useExtraction } from '@/features/capture/extract/useExtraction';
import { acquireImage } from '@/features/media/acquireImage';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { reminderWhenText } from '@/features/reminders/reminderReadiness';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { useLedger } from '@/features/subscription/usePlan';
import { addMonthsIso, formatShortDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import type { AssetCategory } from '@/types/asset';

import { ProductStep } from './components/ProductStep';
import { ReceiptStep } from './components/ReceiptStep';
import { ReminderStep } from './components/ReminderStep';
import { WarrantyStep } from './components/WarrantyStep';
import { styles } from './components/guidedStyles';
import { WARRANTY_CHOICES, monthsLabel } from './guidedFormat';
import { type GuidedParams } from './guidedParams';
import { paramsFromReading } from './readingParams';
import { useGuidedPhoto } from './useGuidedPhoto';
import { useServicePlan } from './useServicePlan';

const STEPS = ['Product', 'Receipt', 'Warranty', 'Reminders'] as const;

interface GuidedAddProps {
  params: GuidedParams;
}

/**
 * The path a product takes into the portfolio: confirm what it is, photograph the receipt, give the warranty
 * (a photo of the card, or just how long it lasts), set the reminders, and only then the details form where it
 * is saved. The documents and dates are what make a record worth having, so they are asked for up front
 * instead of being left for "later".
 */
export function GuidedAdd({ params }: GuidedAddProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const [step, setStep] = useState(0);
  const [receiptUri, setReceiptUri] = useState('');
  const [warrantyCardUri, setWarrantyCardUri] = useState('');
  const [isFinishing, setIsFinishing] = useState(false);
  const ledger = useLedger();
  const categoryOptions = categoryChoices(ledger, '');
  const allowedCategories = categoryOptions.map((option) => option.value);
  // The search result's own category, else a clear one read from its name, else the first on the list. The owner can
  // change it with suggestions shown, so the first on the list is only the last resort.
  const [category, setCategory] = useState<AssetCategory>(
    () =>
      categoryOptions.find((option) => option.value === params.category)?.value ??
      confidentCategory({ name: params.name ?? '', brand: params.brand, modelNumber: params.modelNumber }, allowedCategories)?.category ??
      categoryOptions[0].value
  );
  const suggestions = useCategorySuggestions({
    name: params.name ?? '',
    brand: params.brand ?? '',
    modelNumber: params.modelNumber ?? '',
    allowed: allowedCategories,
  });
  const [isChangingCategory, setIsChangingCategory] = useState(false);

  const { photo, photoIsStandIn, markPhotoFailed } = useGuidedPhoto(params, category);

  const suggestedMonths = Number(params.warrantyMonths) > 0 ? Number(params.warrantyMonths) : 12;
  const [warrantyMonths, setWarrantyMonths] = useState(suggestedMonths);
  const warrantyOptions = [...new Set([...WARRANTY_CHOICES, suggestedMonths])]
    .sort((a, b) => a - b)
    .map((value) => ({ value, label: monthsLabel(value) }));

  const servicePlan = useServicePlan(params);
  const { serviceOn, serviceMonths, serviceDate, serviceDateIsPast } = servicePlan;

  const remindersSupported = areRemindersSupported();
  const [remind, setRemind] = useState(remindersSupported);
  const { data: reminderSchedule } = useReminderSchedule();
  const serviceReminderTimes = reminderWhenText((reminderSchedule ?? DEFAULT_SCHEDULE).offsets);

  const capture = async (title: string, set: (uri: string) => void) => {
    const image = await acquireImage(title, { quality: 0.9 });
    if (image) {
      haptics.success();
      set(image.uri);
    }
  };

  /** What the phone read off the receipt. It rides along to the form, where every value can still be changed. */
  const [readFields, setReadFields] = useState<ExtractedFields | null>(null);
  const extraction = useExtraction();
  const captureReceiptPhoto = () =>
    void capture('Receipt or invoice', (uri) => {
      setReceiptUri(uri);
      setReadFields(null);
      void extraction.run(uri, 'receipt', (fields) => {
        setReadFields(fields);
        return { patch: {}, undo: {}, filled: fieldLabels(fields) };
      });
    });

  const finish = async () => {
    setIsFinishing(true);
    try {
      if (remind && remindersSupported) {
        if (await requestReminderPermission()) {
          await setRemindersEnabled(db, true);
        } else {
          Alert.alert('Notifications are off', 'Reminders are not on yet. You can allow notifications for Regista in your phone settings, then turn reminders on in Settings.');
        }
      }
    } catch {
      // Reminders are a convenience: a failure here must not stop the item from being added.
    }

    // The photo saved is the one on screen, whatever the search first said: it may have been replaced or failed to load.
    const { barcode: _barcode, warrantyNote: _note, photoIsStandIn: _standIn, photo: _shown, ...draft } = params;
    if (serviceOn && serviceDateIsPast) {
      Alert.alert('Pick a future date', 'The first service date has already passed, so no reminder could fire. Choose a date from today onward.');
      setIsFinishing(false);
      return;
    }
    const service = serviceOn;
    router.replace({
      pathname: '/asset/new',
      params: {
        ...draft,
        ...(photo ? { photo } : {}),
        category,
        warrantyMonths: String(warrantyMonths),
        serviceDays: service ? String(Math.round((serviceMonths * 365) / 12)) : '0',
        serviceTask: service ? (params.serviceTask ?? '') : '',
        ...(service ? { nextService: serviceDate } : {}),
        ...(receiptUri ? { receiptUri } : {}),
        ...(warrantyCardUri ? { warrantyCardUri } : {}),
        ...paramsFromReading(readFields, draft),
      },
    });
  };

  const skipReceipt = () =>
    Alert.alert(
      'Skip the receipt?',
      'Without it this item will show as missing proof, and a claim or resale is harder. You can add it later from the item.',
      [
        { text: 'Go back', style: 'cancel' },
        { text: 'Skip for now', style: 'destructive', onPress: () => setStep(2) },
      ]
    );

  const next = () => setStep((current) => Math.min(current + 1, STEPS.length - 1));
  const warrantyEnds = formatShortDate(addMonthsIso(todayIso(), warrantyMonths));

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.progress} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((label, index) => (
            <View key={label} style={styles.progressCell}>
              <View style={[styles.bar, { backgroundColor: index <= step ? colors.accent : colors.border }]} />
              <Text style={[styles.progressLabel, { color: index === step ? colors.text : colors.textMuted }]}>
                {String(index + 1).padStart(2, '0')} {label}
              </Text>
            </View>
          ))}
        </View>

        {step === 0 ? (
          <ProductStep
            params={params}
            photo={photo}
            photoIsStandIn={photoIsStandIn}
            onPhotoError={markPhotoFailed}
            category={category}
            categoryOptions={categoryOptions}
            suggestions={suggestions}
            onCategoryChange={setCategory}
            isChangingCategory={isChangingCategory}
            onToggleChangingCategory={() => setIsChangingCategory((open) => !open)}
            suggestedMonths={suggestedMonths}
            onContinue={next}
          />
        ) : null}

        {step === 1 ? (
          <ReceiptStep
            receiptUri={receiptUri}
            extraction={extraction}
            onCapture={captureReceiptPhoto}
            onUndoReading={() => setReadFields(null)}
            onSkip={skipReceipt}
            onContinue={next}
          />
        ) : null}

        {step === 2 ? (
          <WarrantyStep
            params={params}
            warrantyOptions={warrantyOptions}
            warrantyMonths={warrantyMonths}
            onWarrantyMonthsChange={setWarrantyMonths}
            suggestedMonths={suggestedMonths}
            warrantyEnds={warrantyEnds}
            warrantyCardUri={warrantyCardUri}
            onCaptureCard={() => void capture('Warranty card', setWarrantyCardUri)}
            onContinue={next}
          />
        ) : null}

        {step === 3 ? (
          <ReminderStep
            params={params}
            warrantyMonths={warrantyMonths}
            servicePlan={servicePlan}
            remindersSupported={remindersSupported}
            remind={remind}
            onRemindChange={setRemind}
            serviceReminderTimes={serviceReminderTimes}
            isFinishing={isFinishing}
            onFinish={() => void finish()}
          />
        ) : null}
      </ScrollView>
    </ThemedView>
  );
}

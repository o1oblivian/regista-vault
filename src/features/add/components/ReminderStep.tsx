import { Switch, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { WARRANTY_LEAD_DAYS } from '@/domain/reminders/warrantyReminders';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { DateField } from '@/features/assets/form/components/DateField';
import { formatShortDate, todayIso } from '@/lib/dates';

import { leadText, monthsLabel } from '../guidedFormat';
import type { GuidedParams } from '../guidedParams';
import type { useServicePlan } from '../useServicePlan';
import { styles } from './guidedStyles';

interface ReminderStepProps {
  params: GuidedParams;
  warrantyMonths: number;
  servicePlan: ReturnType<typeof useServicePlan>;
  /** False when this build cannot show notifications. */
  remindersSupported: boolean;
  remind: boolean;
  onRemindChange: (on: boolean) => void;
  /** When the service reminders fire, in words. */
  serviceReminderTimes: string;
  isFinishing: boolean;
  onFinish: () => void;
}

/** Step four: the warranty reminder, whether the item is serviced, and the notification switch. */
export function ReminderStep({
  params,
  warrantyMonths,
  servicePlan,
  remindersSupported,
  remind,
  onRemindChange,
  serviceReminderTimes,
  isFinishing,
  onFinish,
}: ReminderStepProps) {
  const colors = useTheme();
  const {
    needsService,
    serviceOn,
    setServiceOn,
    serviceMonths,
    setServiceMonths,
    setPickedServiceDate,
    serviceDate,
    serviceDateIsPast,
    serviceOptions,
    needsOptions,
  } = servicePlan;
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>Set your reminders</Text>
      <Text style={[styles.why, { color: colors.textSecondary }]}>
        {`Warranty: ${monthsLabel(warrantyMonths)}. You will be reminded ${leadText(WARRANTY_LEAD_DAYS)} before it ends, so there is still time to claim.`}
      </Text>

      <Text style={[styles.heading, { color: colors.text }]}>Does this item need servicing?</Text>
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {needsService
          ? `${params.serviceTask ?? 'Servicing'} is usual for this kind of item, but you decide.`
          : 'Say yes for anything with a regular service, such as a car, a watch or an appliance.'}
      </Text>
      <ChoiceChips options={needsOptions} selected={serviceOn ? 1 : 0} onSelect={(value) => setServiceOn(value === 1)} />

      {serviceOn ? (
        <>
          <Text style={[styles.note, { color: colors.textSecondary }]}>How often is it serviced?</Text>
          <ChoiceChips
            options={serviceOptions}
            selected={serviceMonths}
            onSelect={(value) => {
              setServiceMonths(value);
              setPickedServiceDate('');
            }}
          />
          <DateField label="Next service date (pick from the calendar)" value={serviceDate} minDate={todayIso()} onChange={(iso) => setPickedServiceDate(iso)} />
          <Text style={[styles.note, { color: serviceDateIsPast ? colors.tones.danger.foreground : colors.textMuted }]}>
            {serviceDateIsPast
              ? 'That date has passed. Pick a date from today onward.'
              : remindersSupported && remind
                ? `First service ${formatShortDate(serviceDate)}. You will be reminded ${serviceReminderTimes}, then every ${monthsLabel(serviceMonths)}.`
                : `First service ${formatShortDate(serviceDate)}, then every ${monthsLabel(serviceMonths)}. Reminders are off, so no alert will fire.`}
          </Text>
        </>
      ) : (
        <Text style={[styles.note, { color: colors.textMuted }]}>No service reminders for this item.</Text>
      )}

      {remindersSupported ? (
        <View style={[styles.switchRow, { borderColor: colors.borderSubtle }]}>
          <View style={styles.switchText}>
            <Text style={[styles.heading, { color: colors.text }]}>Remind me</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Notifications from this phone only. Change it any time in Settings.
            </Text>
          </View>
          <Switch value={remind} onValueChange={onRemindChange} trackColor={{ true: colors.accent }} accessibilityLabel="Remind me" />
        </View>
      ) : (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          This version of the app cannot show notifications, so the dates are saved but no alerts will fire.
        </Text>
      )}
      <PrimaryButton label="Review and add to portfolio" onPress={onFinish} loading={isFinishing} />
    </>
  );
}

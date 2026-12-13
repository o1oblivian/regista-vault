import { Text } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';

import { monthsLabel } from '../guidedFormat';
import type { GuidedParams } from '../guidedParams';
import { DocumentFrame } from './DocumentFrame';
import { styles } from './guidedStyles';

interface WarrantyStepProps {
  params: GuidedParams;
  warrantyOptions: { value: number; label: string }[];
  warrantyMonths: number;
  onWarrantyMonthsChange: (months: number) => void;
  suggestedMonths: number;
  /** When the warranty would end if the item were bought today, already formatted. */
  warrantyEnds: string;
  warrantyCardUri: string;
  onCaptureCard: () => void;
  onContinue: () => void;
}

/** Step three: how long the warranty lasts, with the option to photograph the card. */
export function WarrantyStep({
  params,
  warrantyOptions,
  warrantyMonths,
  onWarrantyMonthsChange,
  suggestedMonths,
  warrantyEnds,
  warrantyCardUri,
  onCaptureCard,
  onContinue,
}: WarrantyStepProps) {
  const colors = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>How long is the warranty?</Text>
      <Text style={[styles.why, { color: colors.textSecondary }]}>
        {params.warrantyNote
          ? `${params.warrantyNote} Pick the length on your card or order.`
          : 'Pick the length on your warranty card or order, or photograph the card below.'}
      </Text>
      <ChoiceChips options={warrantyOptions} selected={warrantyMonths} onSelect={onWarrantyMonthsChange} />
      <Text style={[styles.note, { color: colors.textMuted }]}>
        {`Suggested: ${monthsLabel(suggestedMonths)}. It ends around ${warrantyEnds} if you bought it today; the exact date comes from your purchase date.`}
      </Text>
      <DocumentFrame label="Warranty card" uri={warrantyCardUri} onCapture={onCaptureCard} />
      <PrimaryButton label={warrantyCardUri ? 'Continue' : 'Photograph the warranty card'} onPress={warrantyCardUri ? onContinue : onCaptureCard} />
      {warrantyCardUri ? null : <PrimaryButton label={`Continue with ${monthsLabel(warrantyMonths)}, no card`} variant="secondary" onPress={onContinue} />}
    </>
  );
}

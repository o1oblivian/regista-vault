import { Pressable, Text } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { ExtractionNotice } from '@/features/capture/extract/ExtractionNotice';
import type { useExtraction } from '@/features/capture/extract/useExtraction';

import { DocumentFrame } from './DocumentFrame';
import { styles } from './guidedStyles';

interface ReceiptStepProps {
  receiptUri: string;
  /** What the phone made of the receipt photo. */
  extraction: ReturnType<typeof useExtraction>;
  onCapture: () => void;
  /** Throws away what was read off the receipt, keeping the photo. */
  onUndoReading: () => void;
  onSkip: () => void;
  onContinue: () => void;
}

/** Step two: photograph the receipt, which starts the warranty clock and fills in what it says. */
export function ReceiptStep({ receiptUri, extraction, onCapture, onUndoReading, onSkip, onContinue }: ReceiptStepProps) {
  const colors = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>Add your receipt</Text>
      <Text style={[styles.why, { color: colors.textSecondary }]}>
        Your receipt proves when you bought it, which starts the warranty clock. It is the first thing a claim or a buyer asks for.
      </Text>
      <DocumentFrame label="Receipt or invoice" uri={receiptUri} onCapture={onCapture} />
      {receiptUri ? (
        <ExtractionNotice
          state={extraction.state}
          subject="receipt"
          photoSaved
          onUndo={() => {
            onUndoReading();
            extraction.reset();
          }}
          onDismiss={extraction.reset}
        />
      ) : null}
      {receiptUri ? (
        <>
          <PrimaryButton label="Continue" onPress={onContinue} />
          <PrimaryButton label="Retake or replace" variant="secondary" onPress={onCapture} />
        </>
      ) : (
        <>
          <PrimaryButton label="Scan or choose receipt" onPress={onCapture} />
          <Pressable accessibilityRole="button" onPress={onSkip} style={styles.skip}>
            <Text style={[styles.skipText, { color: colors.textMuted }]}>I don’t have it right now</Text>
          </Pressable>
        </>
      )}
    </>
  );
}

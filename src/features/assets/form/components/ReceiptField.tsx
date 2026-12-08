import { StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { PrimaryButton } from '@/components/primary-button';
import { ScanSweep } from '@/components/ScanSweep';
import { useCaptureSweep } from '@/components/useCaptureSweep';
import { Radius, useTheme } from '@/core/theme';
import { acquireImage } from '@/features/media/acquireImage';

interface ReceiptFieldProps {
  uri: string;
  onChange: (uri: string) => void;
  /** What is being captured, used in the picker title and the accessibility label. */
  subject?: string;
  emptyHint?: string;
  filledHint?: string;
  captureLabel?: string;
}

/** Captures a proof document (by default the receipt or invoice) and previews it. */
export function ReceiptField({
  uri,
  onChange,
  subject = 'Receipt or invoice',
  emptyHint = 'Photograph the receipt to prove ownership.',
  filledHint = 'Receipt attached. It is also saved in your Vault.',
  captureLabel = 'Scan receipt',
}: ReceiptFieldProps) {
  const colors = useTheme();
  const sweep = useCaptureSweep(uri);

  const capture = async () => {
    const image = await acquireImage(subject, { quality: 0.9 });
    if (image) onChange(image.uri);
  };

  return (
    <View style={styles.row}>
      <View style={[styles.thumb, { borderColor: colors.borderSubtle }]}>
        <AssetPhoto uri={uri || undefined} style={StyleSheet.absoluteFill} accessibilityLabel={`${subject} preview`} />
        <ScanSweep active={sweep} passes={1} trigger={uri} />
      </View>
      <View style={styles.actions}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{uri ? filledHint : emptyHint}</Text>
        <View style={styles.buttons}>
          <PrimaryButton
            label={uri ? 'Replace' : captureLabel}
            variant="secondary"
            onPress={capture}
            style={styles.button}
          />
          {uri ? (
            <PrimaryButton label="Remove" variant="danger" onPress={() => onChange('')} style={styles.button} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  thumb: {
    width: 72,
    height: 96,
    borderRadius: Radius.chip,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  actions: { flex: 1, gap: 10 },
  hint: { fontSize: 13, lineHeight: 18 },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, paddingHorizontal: 12 },
});

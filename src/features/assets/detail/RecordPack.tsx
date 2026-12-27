import { useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { recordPackShareTitle } from '@/features/records/recordPackCopy';
import { useRecordPackShare } from '@/features/records/useRecordPackShare';
import type { Asset } from '@/types/asset';

import { Section } from './Section';

/**
 * One item, one PDF, two covers. An insurer sees the price, replacement cost and tax. A buyer pack leaves
 * those off and keeps the date, the shop, the warranty, the service history and the photos.
 */
export function RecordPack({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const { ready, busy, share } = useRecordPackShare(asset);

  return (
    <Section title="Record pack">
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        A PDF of this item, its photos, receipts and service history. The code on the last page changes if the file is altered after this phone makes it.
      </Text>
      <View style={styles.row}>
        <PackButton
          label="For an insurer"
          accessibilityLabel={recordPackShareTitle('insurer')}
          busy={busy === 'insurer'}
          disabled={!ready || busy !== null}
          onPress={() => share('insurer')}
        />
        <PackButton
          label="For a buyer"
          accessibilityLabel={recordPackShareTitle('buyer')}
          busy={busy === 'buyer'}
          disabled={!ready || busy !== null}
          onPress={() => share('buyer')}
        />
      </View>
    </Section>
  );
}

function PackButton({
  label,
  accessibilityLabel,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => Promise<unknown> | void;
}) {
  const colors = useTheme();
  // One tap, one export: blocks a second press in the same frame before the busy prop renders.
  const tapped = useRef(false);
  const handlePress = () => {
    if (tapped.current || disabled) return;
    tapped.current = true;
    void Promise.resolve(onPress()).finally(() => {
      tapped.current = false;
    });
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: colors.text, opacity: disabled && !busy ? 0.4 : pressed ? 0.6 : 1 },
      ]}>
      {busy ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <Text style={[styles.buttonLabel, { color: colors.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: SERIF_FONT, fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  button: {
    flex: 1,
    height: Control.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.two,
  },
  buttonLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 0.6, textAlign: 'center', textTransform: 'uppercase' },
});

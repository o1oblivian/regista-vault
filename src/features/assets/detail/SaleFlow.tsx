import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Control, DISPLAY_FONT, LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { LISTING_PLATFORM_NAME, parseSalePrice, saleDelta } from '@/domain/assets/saleCheck';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

const CONFETTI = ['#FF5A5F', '#C6A15B', '#FFFFFF', '#E7C98A'];
const RIBBON = '#C6A15B';
const RIBBON_INK = '#1A1208';

/** How the sale sits against the price that was paid. */
export function saleComparison(paid: number, sold: number, currency: string): string {
  const delta = saleDelta(paid, sold);
  const paidLabel = formatMoney(paid, currency);
  if (delta.direction === 'even') return `The same as the ${paidLabel} you paid.`;
  const gap = formatMoney(delta.difference, currency);
  return delta.direction === 'up' ? `${gap} above the ${paidLabel} you paid.` : `${gap} below the ${paidLabel} you paid.`;
}

/**
 * The sale: first the price, then the congratulations. Keeping the item and moving it to the bin
 * both happen from the celebration, after the price is already on the record.
 */
export function SaleFlow({
  asset,
  visible,
  busy,
  onConfirm,
  onKeep,
  onDelete,
  onClose,
}: {
  asset: Asset;
  visible: boolean;
  busy: boolean;
  onConfirm: (price: number) => Promise<boolean>;
  onKeep: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {visible ? (
        <SaleBody asset={asset} busy={busy} onConfirm={onConfirm} onKeep={onKeep} onDelete={onDelete} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function SaleBody({
  asset,
  busy,
  onConfirm,
  onKeep,
  onDelete,
  onClose,
}: {
  asset: Asset;
  busy: boolean;
  onConfirm: (price: number) => Promise<boolean>;
  onKeep: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const colors = useTheme();
  const [step, setStep] = useState<'price' | 'celebrate'>('price');
  const [text, setText] = useState(asset.listedPrice !== undefined ? String(asset.listedPrice) : '');
  const [soldFor, setSoldFor] = useState(asset.listedPrice ?? 0);
  const price = parseSalePrice(text);

  const save = async () => {
    if (price === null || busy) return;
    const saved = await onConfirm(price);
    if (!saved) return;
    setSoldFor(price);
    setStep('celebrate');
  };

  return (
    <View style={[styles.scrim, step === 'celebrate' ? styles.scrimCenter : null, { backgroundColor: colors.scrim }]}>
      <Pressable accessibilityLabel="Close sale" style={StyleSheet.absoluteFill} onPress={step === 'celebrate' ? onKeep : onClose} />
      {step === 'celebrate' ? <ConfettiBurst /> : null}
      {step === 'price' ? (
        <View style={[styles.sheet, { backgroundColor: colors.backgroundSheet }]}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>Sale price</Text>
          <Text style={[styles.question, { color: colors.text }]}>How much did it sell for? ({asset.currency})</Text>
          <TextInput
            accessibilityLabel={`Sale price in ${asset.currency}`}
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.backgroundElement }]}
          />
          <Text style={[styles.compare, { color: colors.textSecondary }]}>
            {price === null ? `You paid ${formatMoney(asset.purchasePrice, asset.currency)}.` : saleComparison(asset.purchasePrice, price, asset.currency)}
          </Text>
          <PrimaryButton label={busy ? 'Saving…' : 'Confirm sale'} disabled={price === null || busy} onPress={() => void save()} />
          <PrimaryButton label="Back" variant="secondary" onPress={onClose} />
        </View>
      ) : (
        <Celebration asset={asset} soldFor={soldFor} onKeep={onKeep} onDelete={onDelete} />
      )}
    </View>
  );
}

function Celebration({
  asset,
  soldFor,
  onKeep,
  onDelete,
}: {
  asset: Asset;
  soldFor: number;
  onKeep: () => void;
  onDelete: () => void;
}) {
  const colors = useTheme();
  const platform = asset.soldPlatform ?? asset.listedPlatform;
  return (
    <View style={[styles.celebrate, { backgroundColor: colors.background }]}>
      <View style={styles.ribbonRow}>
        <View style={styles.notchLeft} />
        <View style={styles.ribbon}>
          <Text style={styles.ribbonText}>Sold</Text>
        </View>
        <View style={styles.notchRight} />
      </View>
      <Text accessibilityRole="header" style={[styles.congrats, { color: colors.text }]}>
        Congratulations!
      </Text>
      <Text style={[styles.summaryName, { color: colors.textSecondary }]}>{asset.name}</Text>
      <Text style={[styles.summaryPrice, { color: colors.text }]}>{formatMoney(soldFor, asset.currency)}</Text>
      <Text style={[styles.compare, { color: colors.textSecondary }]}>{saleComparison(asset.purchasePrice, soldFor, asset.currency)}</Text>
      {platform ? <Text style={[styles.compare, { color: colors.textMuted }]}>{LISTING_PLATFORM_NAME[platform]}</Text> : null}
      <View style={styles.actions}>
        <PrimaryButton label="Keep in Portfolio" onPress={onKeep} />
        <PrimaryButton label="Delete Item" variant="danger" onPress={onDelete} />
      </View>
    </View>
  );
}

function ConfettiBurst() {
  const reduce = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, index) => ({
        left: `${(index * 37) % 100}%` as const,
        delay: (index % 7) * 70,
        color: CONFETTI[index % CONFETTI.length] ?? CONFETTI[0],
        spin: index % 2 === 0 ? 1 : -1,
        drift: index % 3 === 0 ? -18 : 16,
      })),
    [],
  );
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((piece, index) => (
        <ConfettiPiece key={index} {...piece} />
      ))}
    </View>
  );
}

function ConfettiPiece({
  left,
  delay,
  color,
  spin,
  drift,
}: {
  left: `${number}%`;
  delay: number;
  color: string;
  spin: number;
  drift: number;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(delay, withTiming(1, { duration: 1700, easing: Easing.out(Easing.quad) }));
  }, [delay, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateY: -20 + progress.value * 520 },
      { translateX: progress.value * drift },
      { rotate: `${progress.value * spin * 220}deg` },
    ],
  }));
  return <Animated.View style={[styles.piece, { left, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end' },
  scrimCenter: { justifyContent: 'center', padding: Spacing.four },
  sheet: { gap: Spacing.three, padding: Spacing.four, paddingBottom: Spacing.five },
  kicker: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  question: { fontFamily: SERIF_FONT, fontSize: 28, lineHeight: 34 },
  input: { borderWidth: StyleSheet.hairlineWidth, height: Control.height, paddingHorizontal: Control.pad, fontSize: 22, fontVariant: ['tabular-nums'] },
  compare: { fontSize: 14, lineHeight: 20 },
  celebrate: { alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  ribbonRow: { flexDirection: 'row', alignItems: 'center' },
  ribbon: { backgroundColor: RIBBON, paddingVertical: 10 },
  notchLeft: {
    width: 0,
    height: 0,
    borderTopWidth: 18,
    borderBottomWidth: 18,
    borderRightWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: RIBBON,
  },
  notchRight: {
    width: 0,
    height: 0,
    borderTopWidth: 18,
    borderBottomWidth: 18,
    borderLeftWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: RIBBON,
  },
  ribbonText: { fontFamily: LABEL_FONT, fontSize: 13, letterSpacing: 3, textTransform: 'uppercase', color: RIBBON_INK, paddingHorizontal: Spacing.four },
  congrats: { fontFamily: DISPLAY_FONT, fontSize: 28, letterSpacing: 1, textAlign: 'center' },
  summaryName: { fontSize: 16, textAlign: 'center' },
  summaryPrice: { fontFamily: SERIF_FONT, fontSize: 40, lineHeight: 46 },
  actions: { alignSelf: 'stretch', gap: Spacing.two, marginTop: Spacing.three },
  piece: { position: 'absolute', top: 0, width: 8, height: 14 },
});

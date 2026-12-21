import { Image } from 'expo-image';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { AssetPhoto } from '@/components/AssetPhoto';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LABEL_FONT, Radius, SIGNAL_RED, Spacing, useTheme, useThemeScheme } from '@/core/theme';
import { PhotoCropper } from '@/features/media/PhotoCropper';
import { captureWithFeedback, chooseCaptureSource } from '@/features/media/acquireImage';
import type { CapturedImage, CaptureSource } from '@/features/media/capture';
import { previewFrame } from '@/features/media/cropFrame';

import { HolographicVaultShimmer } from './HolographicVaultShimmer';

const CAPTURE = { quality: 0.9 };
/**
 * The Regista Vault shield with its black field taken out (see scripts/assets/build-vault-mark.ps1): just the gold, so it
 * sits on the card's own surface in either theme, with no dark square behind it.
 */
const VAULT_MARK = require('../../../../../assets/vault-mark.png') as number;
/** The same shield in a deeper gold, so its thin lines stay crisp on the light card. */
const VAULT_MARK_LIGHT = require('../../../../../assets/vault-mark-light.png') as number;
const MARK_OPACITY = 1;
const MARK_COMPACT_OPACITY = 0.35;

export interface PhotoFieldHandle {
  /** Keeps a photo that is only previewed so far. Returns true when one was waiting. */
  commitPending: () => boolean;
}

interface PhotoFieldProps {
  uri: string;
  onChange: (uri: string) => void;
  error?: string;
  /** A small square beside the name instead of the full-width hero. */
  compact?: boolean;
  /**
   * Shown only while there is no photo of this item, including when a photo address fails to load.
   * A picture of the kind of product, not of this one.
   */
  standInUri?: string;
  /** Short status lines drawn on the photo: a suggestion, or something the reader found. */
  badges?: readonly string[];
  /** Counts in the corner while a lookup or a photo read is still running. */
  loading?: boolean;
}

/** Hero photo of the item: frame it, preview it, then keep it or take another. */
export const PhotoField = forwardRef<PhotoFieldHandle, PhotoFieldProps>(function PhotoField(
  { uri, onChange, error, compact = false, standInUri, badges = [], loading = false },
  ref
) {
  const colors = useTheme();
  const [pending, setPending] = useState<string | null>(null);
  /** A photo just taken or picked, waiting to be framed. Both sources go through the same crop and polish step. */
  const [framing, setFraming] = useState<CapturedImage | null>(null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [ratio, setRatio] = useState(4 / 3);
  const [slotWidth, setSlotWidth] = useState(0);
  const liveUri = uri !== '' && failedUri === uri ? '' : uri;
  const shown = pending ?? liveUri;
  const standIn = !shown && standInUri ? standInUri : undefined;
  const fittedSize = previewFrame(slotWidth, ratio);
  const fitted = fittedSize
    ? { width: fittedSize.width, height: fittedSize.height, alignSelf: 'center' as const }
    : { width: '100%' as const, aspectRatio: ratio, alignSelf: 'center' as const };

  useImperativeHandle(
    ref,
    () => ({
      commitPending: () => {
        if (!pending) return false;
        onChange(pending);
        setPending(null);
        return true;
      },
    }),
    [onChange, pending]
  );

  const applyUri = (next: string) => {
    if (compact) onChange(next);
    else setPending(next);
  };

  const capture = async (source: CaptureSource) => {
    const image = await captureWithFeedback(source, CAPTURE);
    if (image) setFraming(image);
  };

  const choosePhoto = async () => {
    const source = await chooseCaptureSource('Item photo');
    if (source) await capture(source);
  };

  const keepFramedPhoto = (image: CapturedImage) => {
    setFraming(null);
    if (image.width && image.height) setRatio(image.width / image.height);
    applyUri(image.uri);
  };

  return (
    <View style={styles.container}>
      <View
        style={compact ? undefined : styles.slot}
        onLayout={
          compact
            ? undefined
            : (event: LayoutChangeEvent) => {
                const next = Math.round(event.nativeEvent.layout.width);
                if (next > 0 && next !== slotWidth) setSlotWidth(next);
              }
        }>
      <View
        style={[
          styles.frame,
          compact ? styles.compactFrame : fitted,
          { borderColor: error ? colors.danger : colors.borderSubtle },
        ]}>
        {compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uri ? 'Change item photo' : 'Add item photo'}
            onPress={() => void choosePhoto()}
            style={StyleSheet.absoluteFill}>
            {uri ? <AssetPhoto uri={uri} style={styles.photo} /> : standIn ? <AssetPhoto uri={standIn} style={styles.photo} contentFit="contain" /> : <RegistaMark compact />}
          </Pressable>
        ) : shown ? (
          <AssetPhoto
            uri={shown}
            style={styles.photo}
            contentFit="contain"
            onError={() => {
              // A lookup paints a progress count over the frame. A local file that is still being copied must not
              // be thrown away because that first paint failed.
              if (loading && /^(file|content|ph|assets-library):/i.test(uri)) return;
              setFailedUri(uri);
            }}
          />
        ) : standIn ? (
          <AssetPhoto
            uri={standIn}
            style={styles.photo}
            contentFit="contain"
            accessibilityLabel="Stand-in image, not this exact model"
          />
        ) : (
          <RegistaMark />
        )}
        <LoadPercent active={loading} />
        {shown && !pending && !loading && badges.length > 0 ? <PhotoBadges badges={badges} /> : null}
        {compact ? (
          <View pointerEvents="none" style={[styles.pill, styles.compactPill, { backgroundColor: colors.backgroundSheet, borderColor: colors.border }]}>
            <Text style={[styles.pillLabel, { color: colors.text }]}>{uri ? 'Change' : 'Photo'}</Text>
          </View>
        ) : null}
      </View>
      </View>
      {!compact && standIn ? <Text style={[styles.standIn, { color: colors.textMuted }]}>Stand-in image, not this exact model</Text> : null}
      {compact ? null : pending ? (
        <View style={styles.actions}>
          <View style={styles.actionRow}>
            <PrimaryButton label="Retake" variant="secondary" onPress={() => void capture('camera')} style={styles.action} />
            <PrimaryButton label="Change" variant="secondary" onPress={() => void capture('library')} style={styles.action} />
          </View>
          <PrimaryButton
            label="Use photo"
            onPress={() => {
              onChange(pending);
              setPending(null);
            }}
          />
        </View>
      ) : shown ? (
        <View style={styles.actionRow}>
          <PrimaryButton label="Retake" variant="secondary" onPress={() => void capture('camera')} style={styles.action} />
          <PrimaryButton label="Change" variant="secondary" onPress={() => void capture('library')} style={styles.action} />
        </View>
      ) : (
        <View style={styles.actionRow}>
          <PrimaryButton label="Take photo" onPress={() => void capture('camera')} style={styles.action} />
          <PrimaryButton label="Library" variant="secondary" onPress={() => void capture('library')} style={styles.action} />
        </View>
      )}
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
      {framing ? <PhotoCropper enhance image={framing} onCancel={() => setFraming(null)} onConfirm={keepFramedPhoto} /> : null}
    </View>
  );
});

/** 1% to 100% in the corner of the photo, then gone once the read has finished. */
function LoadPercent({ active }: { active: boolean }) {
  const [value, setValue] = useState<number | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (active) {
      ran.current = true;
      const started = Date.now();
      const kick = setTimeout(() => setValue(1), 0);
      const timer = setInterval(() => {
        const seconds = (Date.now() - started) / 1000;
        const next = Math.min(96, Math.round(1 + 95 * (1 - Math.exp(-seconds / 2.2))));
        setValue(next);
      }, 90);
      return () => {
        clearTimeout(kick);
        clearInterval(timer);
      };
    }
    if (!ran.current) return;
    const finish = setTimeout(() => setValue(100), 0);
    const hide = setTimeout(() => {
      setValue(null);
      ran.current = false;
    }, 320);
    return () => {
      clearTimeout(finish);
      clearTimeout(hide);
    };
  }, [active]);

  if (value === null) return null;
  return (
    <View accessibilityLiveRegion="polite" accessibilityLabel={`${value} percent`} pointerEvents="none" style={styles.percent}>
      <Text style={styles.percentText}>{value}%</Text>
    </View>
  );
}

/** Empty-frame watermark with a holographic dot-matrix shimmer wave. A chosen photo unmounts the whole mark. */
function RegistaMark({ compact = false }: { compact?: boolean }) {
  const colors = useTheme();
  const scheme = useThemeScheme();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.photo, styles.markWrap, { backgroundColor: colors.backgroundElement }]}>
      <Image source={scheme === 'dark' ? VAULT_MARK : VAULT_MARK_LIGHT} contentFit="contain" style={compact ? styles.markCompact : styles.mark} />
      {compact ? null : <HolographicVaultShimmer />}
    </View>
  );
}

function PhotoBadges({ badges }: { badges: readonly string[] }) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.badges} pointerEvents="none">
      {badges.map((label) => {
        const chip = (
          <View style={styles.badge}>
            <Text numberOfLines={1} style={styles.badgeText}>
              {label}
            </Text>
          </View>
        );
        if (reduceMotion) return <View key={label}>{chip}</View>;
        return (
          <Animated.View key={label} entering={FadeIn.duration(240)}>
            {chip}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  slot: { width: '100%', alignItems: 'center' },
  frame: {
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  compactFrame: { width: 104, aspectRatio: 1 },
  photo: { ...StyleSheet.absoluteFill },
  markWrap: { alignItems: 'center', justifyContent: 'center' },
  mark: { width: '72%', aspectRatio: 1, opacity: MARK_OPACITY },
  markCompact: { width: '78%', aspectRatio: 1, opacity: MARK_COMPACT_OPACITY },
  compactPill: { bottom: 6, paddingHorizontal: 10, paddingVertical: 4 },
  pill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillLabel: { fontSize: 13, fontWeight: '600' },
  percent: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  percentText: { color: '#FFFFFF', fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 0.4, fontVariant: ['tabular-nums'] },
  badges: { position: 'absolute', top: Spacing.two, left: Spacing.two, right: Spacing.five, gap: Spacing.one },
  badge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderLeftWidth: 2,
    borderLeftColor: SIGNAL_RED,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  badgeText: { color: '#FFFFFF', fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  actions: { gap: Spacing.two },
  actionRow: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1, paddingHorizontal: Spacing.two },
  standIn: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  error: { fontSize: 12 },
});

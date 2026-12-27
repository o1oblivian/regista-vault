import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, Typography, useTheme } from '@/core/theme';

import { VaultCrest } from './VaultCrest';

interface VaultLockOverlayProps {
  isAuthenticating: boolean;
  /** True for the brief moment after authentication succeeds, before the Vault opens. */
  isGranted: boolean;
  /** Why the last attempt failed, shown under the button. Empty when there is nothing to say. */
  message: string;
  onUnlock: () => void;
  /** The document vault keeps its own words. Luxury passes its own, so that tab does not call itself a vault. */
  lockedTitle?: string;
  unlockedTitle?: string;
  lockedHint?: string;
  unlockedHint?: string;
  unlockLabel?: string;
  /** The word on the crest. Defaults to VAULT. */
  crestLabel?: string;
}

const CREST_WIDTH = 196;
const CREST_HEIGHT = (CREST_WIDTH * 240) / 200;

/**
 * The crest shown in place of the Vault until the owner authenticates. The edge is a thin gold line with a
 * sparkle travelling it. On success the lock opens and the crest gives a small spring.
 */
export function VaultLockOverlay({
  isAuthenticating,
  isGranted,
  message,
  onUnlock,
  lockedTitle,
  unlockedTitle,
  lockedHint,
  unlockedHint,
  unlockLabel,
  crestLabel,
}: VaultLockOverlayProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const titleLocked = lockedTitle ?? t('vault.lockTitle');
  const titleUnlocked = unlockedTitle ?? t('vault.unlockedTitle');
  const hintLocked = lockedHint ?? t('vault.lockHint');
  const hintUnlocked = unlockedHint ?? t('vault.unlockedHint');
  const cta = unlockLabel ?? t('vault.unlock');
  const spring = useSharedValue(1);

  useEffect(() => {
    if (!isGranted) return;
    spring.set(
      withSequence(
        withSpring(1.1, { damping: 10, stiffness: 220, reduceMotion: ReduceMotion.System }),
        withSpring(1, { damping: 14, reduceMotion: ReduceMotion.System })
      )
    );
  }, [isGranted, spring]);

  const crestStyle = useAnimatedStyle(() => ({
    transform: [{ scale: spring.get() }],
  }));

  return (
    <Animated.View exiting={FadeOut.duration(260)} style={styles.container}>
      <View style={styles.crestWrap}>
        <Animated.View style={crestStyle}>
          <VaultCrest width={CREST_WIDTH} open={isGranted} sparkle label={crestLabel} />
        </Animated.View>
      </View>

      <Animated.Text key={isGranted ? 'granted' : 'locked'} entering={FadeIn.duration(300)} style={[styles.title, { color: colors.text }]}>
        {isGranted ? titleUnlocked : titleLocked}
      </Animated.Text>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>{isGranted ? hintUnlocked : hintLocked}</Text>
      {isGranted ? null : (
        <PrimaryButton label={cta} onPress={onUnlock} loading={isAuthenticating} style={styles.button} />
      )}
      {message !== '' ? (
        <Text style={[styles.message, { color: colors.tones.danger.foreground }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.six,
  },
  crestWrap: {
    width: CREST_WIDTH,
    height: CREST_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  title: { ...Typography.display, fontSize: 28, lineHeight: 32, textAlign: 'center' },
  hint: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  button: { alignSelf: 'stretch', marginTop: Spacing.two },
  message: { fontSize: 13, textAlign: 'center' },
});

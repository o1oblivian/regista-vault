import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Radius, Spacing, Typography, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

const SEAL = 112;
const SHOW_MS = 2600;

interface ClaimReadyCelebrationProps {
  visible: boolean;
  itemName: string;
  onDone: () => void;
}

/**
 * A short moment of reward when an item's record becomes claim-ready: a seal springs in, a ring spreads
 * out from it and the phone gives a success tap. Dismisses itself, or on tap. Honors Reduce Motion by
 * skipping the movement and just showing the seal.
 */
export function ClaimReadyCelebration({ visible, itemName, onDone }: ClaimReadyCelebrationProps) {
  const colors = useTheme();
  const scale = useSharedValue(0.4);
  const ring = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    haptics.success();
    scale.set(0.4);
    ring.set(0);
    scale.set(withSequence(withSpring(1.12, { damping: 9, stiffness: 200, reduceMotion: ReduceMotion.System }), withSpring(1, { damping: 14, reduceMotion: ReduceMotion.System })));
    ring.set(withDelay(120, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })));

    const timer = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(timer);
  }, [visible, onDone, scale, ring]);

  const sealStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - ring.get()),
    transform: [{ scale: 1 + ring.get() * 1.6 }],
  }));

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onDone} statusBarTranslucent>
      <Animated.View
        entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)}
        exiting={FadeOut.duration(220).reduceMotion(ReduceMotion.System)}
        style={[styles.scrim, { backgroundColor: colors.scrim }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onDone}
          style={styles.fill}>
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${itemName} has a complete record. It has everything an insurer will ask for.`}
            style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
            <View style={styles.sealWrap}>
              <Animated.View style={[styles.ring, { borderColor: colors.accent }, ringStyle]} />
              <Animated.View style={[styles.seal, { backgroundColor: colors.accent }, sealStyle]}>
                <SymbolView
                  name={{ ios: 'checkmark.seal.fill', android: 'verified' }}
                  tintColor={colors.onBrand}
                  size={56}
                />
              </Animated.View>
            </View>
            <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>RECORD COMPLETE</Text>
            <Text style={[styles.title, { color: colors.text }]}>Record complete</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {`${itemName} has everything an insurer or a buyer will ask for.`}
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sealWrap: { width: SEAL, height: SEAL, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: SEAL / 2,
    borderWidth: 2,
  },
  seal: { width: SEAL, height: SEAL, borderRadius: SEAL / 2, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { ...Typography.micro },
  title: { ...Typography.display, fontSize: 40, lineHeight: 44 },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});

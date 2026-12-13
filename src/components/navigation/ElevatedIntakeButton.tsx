import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { useTheme } from '@/core/theme';
import { withTimeout } from '@/lib/withTimeout';

import { TAB_BAR_HEIGHT } from './tabBarMetrics';

interface ElevatedIntakeButtonProps {
  onPress: () => void;
}

const PLUS_SIZE = 34;

/** Fire-and-forget: haptics are a nicety and must never block or break the tap. */
function playTapHaptic() {
  withTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), 'haptics.add').catch(
    () => undefined
  );
}

/**
 * The add button: a bare, bold plus in true black, set into the middle of the bar in line with the tabs.
 * It is the one creation trigger in the app and opens the add sheet; it is not a route.
 */
export function ElevatedIntakeButton({ onPress }: ElevatedIntakeButtonProps) {
  const colors = useTheme();
  const ripple = useRipple(true);

  return (
    <View style={styles.slot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add to Regista"
        android_ripple={ripple}
        onPressIn={playTapHaptic}
        onPress={onPress}
        hitSlop={8}
        style={({ pressed }) => [
          styles.touchArea,
          { opacity: pressed ? 0.55 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] },
        ]}>
        <SymbolView
          name={{ ios: 'plus', android: 'add' }}
          tintColor={colors.text}
          size={PLUS_SIZE}
          weight="semibold"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    flex: 1,
    height: TAB_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  touchArea: { alignItems: 'center', justifyContent: 'center', width: 56, height: 48 },
});

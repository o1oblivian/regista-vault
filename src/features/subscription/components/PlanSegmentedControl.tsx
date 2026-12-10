import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Radius, Spacing, useTheme, useThemeScheme } from '@/core/theme';
import { planTone } from '@/features/subscription/planAccents';
import { haptics } from '@/lib/haptics';
import type { PlanGroup } from '@/types/subscription';

const OPTIONS: readonly { id: PlanGroup; label: string }[] = [
  { id: 'residential', label: 'Residential' },
  { id: 'industrial', label: 'Commercial' },
];

const TRACK_PADDING = Spacing.one;
const SLIDE_MS = 220;

interface PlanSegmentedControlProps {
  selected: PlanGroup;
  onSelect: (group: PlanGroup) => void;
}

/** Residential | Commercial switch: a high-contrast pill that slides between the two labels. */
export function PlanSegmentedControl({ selected, onSelect }: PlanSegmentedControlProps) {
  const colors = useTheme();
  const tone = planTone(selected, useThemeScheme());
  const selectedIndex = OPTIONS.findIndex((option) => option.id === selected);
  const position = useSharedValue(selectedIndex);
  const trackWidth = useSharedValue(0);
  // Derived on the UI thread from the shared track width, so no render-phase reads are needed.
  const segmentWidth = useDerivedValue(() => Math.max(0, (trackWidth.get() - TRACK_PADDING * 2) / OPTIONS.length));

  useEffect(() => {
    position.set(withTiming(selectedIndex, { duration: SLIDE_MS }));
  }, [position, selectedIndex]);

  const pillStyle = useAnimatedStyle(() => ({
    width: segmentWidth.get(),
    transform: [{ translateX: position.get() * segmentWidth.get() }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => trackWidth.set(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.backgroundElement, borderColor: tone.edge }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { backgroundColor: colors.inverse }, pillStyle]}
      />
      {OPTIONS.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              if (!isSelected) haptics.select();
              onSelect(option.id);
            }}
            style={styles.segment}>
            <Text style={[styles.label, { color: isSelected ? colors.onInverse : colors.textSecondary }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: TRACK_PADDING,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: Radius.pill,
  },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 },
  label: { fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
});

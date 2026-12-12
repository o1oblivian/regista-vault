import { useEffect, useMemo, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing, useTheme } from '@/core/theme';

/** A pull past this many points closes the sheet. */
const DISMISS_DISTANCE = 90;
/** So does a quick flick, in points per millisecond. */
const DISMISS_VELOCITY = 0.8;

interface SheetModalProps {
  visible: boolean;
  onClose: () => void;
  /** What a screen reader hears for the dimmed area behind the sheet. */
  closeLabel: string;
  /** Sits under the grabber. Dragging anywhere on it, or on the grabber, pulls the sheet down. */
  header?: ReactNode;
  children: ReactNode;
  maxHeight?: DimensionValue;
  /** Insets the content 16px from each side. Pass false for rows that run edge to edge. */
  padded?: boolean;
}

/**
 * The one bottom sheet every list and form sheet in the app is built on: a dimmed scrim that closes it, a grabber, a
 * header that can be pulled down to dismiss, and the content below. The content scrolls on its own, so it never
 * competes with the pull.
 */
export function SheetModal({ visible, onClose, closeLabel, header, children, maxHeight = '86%', padded = true }: SheetModalProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const offset = useSharedValue(0);

  useEffect(() => {
    if (visible) offset.set(0);
  }, [visible, offset]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => offset.set(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > DISMISS_DISTANCE || gesture.vy > DISMISS_VELOCITY) onClose();
          else offset.set(withSpring(0, { damping: 22, stiffness: 260 }));
        },
        onPanResponderTerminate: () => offset.set(withSpring(0, { damping: 22, stiffness: 260 })),
      }),
    [offset, onClose],
  );

  const sheetMotion = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* Padding on Android too: a modal with a translucent status bar is not resized by the keyboard, so without it the
          keyboard covers the lower fields and the button. Where the window does resize, no extra padding is added. */}
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <Pressable accessibilityLabel={closeLabel} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <Animated.View
          style={[
            {
              backgroundColor: colors.backgroundSheet,
              maxHeight,
              paddingHorizontal: padded ? Spacing.three : 0,
              paddingBottom: Math.max(insets.bottom, Spacing.three),
            },
            sheetMotion,
          ]}>
          <View {...responder.panHandlers}>
            <View style={styles.grabZone} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.grabber, { backgroundColor: colors.sheetHandle }]} />
            </View>
            {header}
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  // The band is the touch area; the visible grabber is the 3px bar inside it.
  grabZone: { height: 28, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 36, height: 3 },
});

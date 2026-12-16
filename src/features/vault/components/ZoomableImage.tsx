import { Image } from 'expo-image';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;

function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

interface ZoomableImageProps {
  uri: string;
  accessibilityLabel: string;
  onError?: () => void;
}

/** Full-bleed image with pinch to zoom, drag to pan while zoomed and double-tap to toggle 2.5x. */
export function ZoomableImage({ uri, accessibilityLabel, onError }: ZoomableImageProps) {
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const onLayout = (event: LayoutChangeEvent) => {
    width.set(event.nativeEvent.layout.width);
    height.set(event.nativeEvent.layout.height);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.set(clamp(savedScale.get() * event.scale, 1, MAX_SCALE));
    })
    .onEnd(() => {
      savedScale.set(scale.get());
      const maxX = (width.get() * (scale.get() - 1)) / 2;
      const maxY = (height.get() * (scale.get() - 1)) / 2;
      const nextX = clamp(translateX.get(), -maxX, maxX);
      const nextY = clamp(translateY.get(), -maxY, maxY);
      translateX.set(withTiming(nextX));
      translateY.set(withTiming(nextY));
      savedX.set(nextX);
      savedY.set(nextY);
    });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .manualActivation(true)
    .onTouchesMove((_event, manager) => {
      // At rest, a sideways drag turns the page. Panning the photo starts once it is zoomed.
      if (scale.get() > 1.01) manager.activate();
      else manager.fail();
    })
    .onUpdate((event) => {
      const maxX = (width.get() * (scale.get() - 1)) / 2;
      const maxY = (height.get() * (scale.get() - 1)) / 2;
      translateX.set(clamp(savedX.get() + event.translationX, -maxX, maxX));
      translateY.set(clamp(savedY.get() + event.translationY, -maxY, maxY));
    })
    .onEnd(() => {
      savedX.set(translateX.get());
      savedY.set(translateY.get());
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const target = scale.get() > 1 ? 1 : DOUBLE_TAP_SCALE;
      scale.set(withTiming(target));
      savedScale.set(target);
      translateX.set(withTiming(0));
      translateY.set(withTiming(0));
      savedX.set(0);
      savedY.set(0);
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }, { translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return (
    <View style={styles.stage} onLayout={onLayout}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.fill, animatedStyle]}>
          <Image
            source={{ uri, cacheKey: uri }}
            style={styles.fill}
            contentFit="contain"
            cachePolicy="memory-disk"
            allowDownscaling
            priority="high"
            transition={150}
            accessibilityLabel={accessibilityLabel}
            onError={onError}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
});

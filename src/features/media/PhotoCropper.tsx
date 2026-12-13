import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LABEL_FONT, SIGNAL_RED, Spacing } from '@/core/theme';
import { errorMessage } from '@/lib/errorMessage';

import { cropCapturedImage, type CapturedImage } from './capture';
import {
  CROP_ASPECTS,
  centeredPan,
  containBase,
  cropBounds,
  cropPixels,
  frameForAspect,
  layoutNumber,
  maxZoom,
  minCoverScale,
  panTransform,
  pinchTransform,
  type CropAspect,
  type Rect,
} from './cropFrame';
import { polishCaptured } from './polishImage';

const DIM = 'rgba(0,0,0,0.62)';

interface PhotoCropperProps {
  image: CapturedImage;
  onCancel: () => void;
  onConfirm: (image: CapturedImage) => void;
  /** Offers "Auto-enhance" (on by default): the saved photo has its tones and colour tidied. For photos of items. */
  enhance?: boolean;
  /** The file could not be drawn. The caller closes this screen and explains why. */
  onUnavailable?: () => void;
}

/**
 * Frames a photo before it lands on Name & photo: one step for a library picture and for one just taken.
 * The window matches the picture by default, or locks to square, 4:3, or 3:4.
 * Pinch zooms around the fingers. Drag moves the photo. The saved file is the region inside the window,
 * tidied when `enhance` is on and the person has left Auto-enhance switched on.
 */
export function PhotoCropper({ image, onCancel, onConfirm, enhance = false, onUnavailable }: PhotoCropperProps) {
  const insets = useSafeAreaInsets();
  const aspectRef = useRef<CropAspect>('original');
  const sizeRef = useRef({ width: image.width ?? 0, height: image.height ?? 0 });
  const [aspect, setAspect] = useState<CropAspect>('original');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [enhanceOn, setEnhanceOn] = useState(true);

  const stageW = useSharedValue(0);
  const stageH = useSharedValue(0);
  const frameX = useSharedValue(0);
  const frameY = useSharedValue(0);
  const frameW = useSharedValue(0);
  const frameH = useSharedValue(0);
  const imageW = useSharedValue(image.width ?? 0);
  const imageH = useSharedValue(image.height ?? 0);
  const base = useSharedValue(1);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  const place = (next: CropAspect, width: number, height: number) => {
    const photo = sizeRef.current;
    if (!(width >= 2) || !(height >= 2) || !(photo.width >= 2) || !(photo.height >= 2)) return;
    const stage = { width, height };
    const bounds = cropBounds(stage);
    const frame = frameForAspect(bounds, next, photo);
    if (![frame.x, frame.y, frame.width, frame.height].every((value) => Number.isFinite(value) && value >= 0 && frame.width >= 1 && frame.height >= 1)) return;
    const fitted = containBase(photo, bounds);
    const minScale = minCoverScale(photo, frame, fitted);
    const pan = centeredPan(stage, frame, photo, fitted, minScale);
    stageW.set(width);
    stageH.set(height);
    frameX.set(frame.x);
    frameY.set(frame.y);
    frameW.set(frame.width);
    frameH.set(frame.height);
    imageW.set(photo.width);
    imageH.set(photo.height);
    base.set(fitted);
    scale.set(minScale);
    savedScale.set(minScale);
    tx.set(pan.tx);
    ty.set(pan.ty);
    savedTx.set(pan.tx);
    savedTy.set(pan.ty);
    setReady(true);
  };

  const onStageLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    place(aspectRef.current, width, height);
  };

  const onImageLoad = (event: { source: { width: number; height: number } }) => {
    const { width, height } = event.source;
    if (width < 2 || height < 2 || sizeRef.current.width > 1) return;
    sizeRef.current = { width, height };
    place(aspectRef.current, stageW.get(), stageH.get());
  };

  const chooseAspect = (next: CropAspect) => {
    if (busy) return;
    aspectRef.current = next;
    setAspect(next);
    const width = stageW.get();
    const height = stageH.get();
    if (Number.isFinite(width) && Number.isFinite(height)) place(next, width, height);
  };

  const confirm = async () => {
    if (busy || !ready) return;
    const photo = sizeRef.current;
    setBusy(true);
    try {
      const crop = cropPixels({
        stage: { width: stageW.get(), height: stageH.get() },
        image: photo,
        frame: { x: frameX.get(), y: frameY.get(), width: frameW.get(), height: frameH.get() },
        base: base.get(),
        scale: scale.get(),
        tx: tx.get(),
        ty: ty.get(),
      });
      const saved = await cropCapturedImage({ ...image, width: photo.width, height: photo.height }, crop);
      // Never fails: a photo that cannot be tidied is kept as it is.
      onConfirm(enhance && enhanceOn ? await polishCaptured(saved) : saved);
    } catch (error) {
      setBusy(false);
      Alert.alert('Could not crop the photo', errorMessage(error));
    }
  };

  const readFrame = (): Rect => {
      'worklet';
      return { x: frameX.get(), y: frameY.get(), width: frameW.get(), height: frameH.get() };
    };
    const readStage = () => {
      'worklet';
      return { width: stageW.get(), height: stageH.get() };
    };
    const readImage = () => {
      'worklet';
      return { width: imageW.get(), height: imageH.get() };
    };
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(0)
      .onBegin(() => {
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      })
      .onUpdate((event) => {
        const stage = readStage();
        const photo = readImage();
        const fitted = base.get();
        const frame = readFrame();
        const moved = panTransform(
          savedTx.get(),
          savedTy.get(),
          layoutNumber(event.translationX, 0),
          layoutNumber(event.translationY, 0),
          stage,
          frame,
          photo,
          fitted,
          layoutNumber(scale.get(), 1),
        );
        tx.set(moved.tx);
        ty.set(moved.ty);
      })
      .onFinalize(() => {
        savedTx.set(tx.get());
        savedTy.set(ty.get());
        savedScale.set(scale.get());
      });

    const pinch = Gesture.Pinch()
      .onBegin(() => {
        savedScale.set(scale.get());
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      })
      .onUpdate((event) => {
        const photo = readImage();
        const frame = readFrame();
        const fitted = base.get();
        const minScale = minCoverScale(photo, frame, fitted);
        const next = pinchTransform({
          startScale: savedScale.get(),
          startTx: savedTx.get(),
          startTy: savedTy.get(),
          factor: layoutNumber(event.scale, 1),
          focalX: layoutNumber(event.focalX, stageW.get() / 2),
          focalY: layoutNumber(event.focalY, stageH.get() / 2),
          stage: readStage(),
          frame,
          image: photo,
          base: fitted,
          minScale,
          maxScale: maxZoom(minScale),
        });
        scale.set(next.scale);
        tx.set(next.tx);
        ty.set(next.ty);
      })
      .onFinalize(() => {
        savedScale.set(scale.get());
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      });

  const gesture = Gesture.Simultaneous(pinch, pan);

  const imageStyle = useAnimatedStyle(() => {
    const known = imageW.get() > 1 && imageH.get() > 1;
    const stageWidth = layoutNumber(stageW.get(), 1);
    const stageHeight = layoutNumber(stageH.get(), 1);
    const width = Math.max(1, known ? layoutNumber(imageW.get() * base.get(), 1) : stageWidth);
    const height = Math.max(1, known ? layoutNumber(imageH.get() * base.get(), 1) : stageHeight);
    const zoom = layoutNumber(scale.get(), 1);
    return {
      position: 'absolute',
      width,
      height,
      left: (stageWidth - width) / 2,
      top: (stageHeight - height) / 2,
      transform: [{ translateX: layoutNumber(tx.get(), 0) }, { translateY: layoutNumber(ty.get(), 0) }, { scale: zoom > 0 ? zoom : 1 }],
    };
  });
  const topDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: Math.max(0, layoutNumber(frameY.get(), 0)),
    backgroundColor: DIM,
  }));
  const bottomDim = useAnimatedStyle(() => {
    const top = layoutNumber(frameY.get() + frameH.get(), 0);
    return {
      position: 'absolute',
      left: 0,
      right: 0,
      top,
      height: Math.max(0, layoutNumber(stageH.get(), 0) - top),
      backgroundColor: DIM,
    };
  });
  const leftDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: 0,
    top: layoutNumber(frameY.get(), 0),
    width: Math.max(0, layoutNumber(frameX.get(), 0)),
    height: Math.max(0, layoutNumber(frameH.get(), 0)),
    backgroundColor: DIM,
  }));
  const rightDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: layoutNumber(frameX.get() + frameW.get(), 0),
    top: layoutNumber(frameY.get(), 0),
    width: Math.max(0, layoutNumber(stageW.get() - (frameX.get() + frameW.get()), 0)),
    height: Math.max(0, layoutNumber(frameH.get(), 0)),
    backgroundColor: DIM,
  }));
  const border = useAnimatedStyle(() => ({
    position: 'absolute',
    left: layoutNumber(frameX.get(), 0),
    top: layoutNumber(frameY.get(), 0),
    width: Math.max(0, layoutNumber(frameW.get(), 0)),
    height: Math.max(0, layoutNumber(frameH.get(), 0)),
    borderWidth: 1.5,
    borderColor: SIGNAL_RED,
  }));

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.top, { paddingTop: Math.max(insets.top, Spacing.three) }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={12} onPress={onCancel} disabled={busy}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>

        <GestureDetector gesture={gesture}>
          <Animated.View style={styles.stage} onLayout={onStageLayout} collapsable={false}>
            <Animated.View style={imageStyle}>
              <Image
                source={{ uri: image.uri }}
                style={styles.fill}
                contentFit="fill"
                cachePolicy="none"
                onLoad={onImageLoad}
                onError={() => onUnavailable?.()}
                accessibilityLabel="Photo to crop"
              />
            </Animated.View>
            <Animated.View pointerEvents="none" style={topDim} />
            <Animated.View pointerEvents="none" style={bottomDim} />
            <Animated.View pointerEvents="none" style={leftDim} />
            <Animated.View pointerEvents="none" style={rightDim} />
            <Animated.View pointerEvents="none" style={border} />
          </Animated.View>
        </GestureDetector>

        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <Text style={styles.hint}>Pinch to zoom. Drag to move the photo.</Text>
          {enhance ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Auto-enhance"
              accessibilityHint="Evens out the light and colour of the photo when it is saved"
              accessibilityState={{ checked: enhanceOn, disabled: busy }}
              disabled={busy}
              onPress={() => setEnhanceOn((current) => !current)}
              style={styles.enhance}>
              <Text style={styles.chipLabel}>AUTO-ENHANCE</Text>
              <Text style={[styles.enhanceState, enhanceOn && styles.enhanceStateOn]}>{enhanceOn ? 'ON' : 'OFF'}</Text>
            </Pressable>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.aspects}>
            {CROP_ASPECTS.map((option) => {
              const selected = option.id === aspect;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.label} crop`}
                  onPress={() => chooseAspect(option.id)}
                  style={[styles.chip, selected && styles.chipSelected]}>
                  <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Use photo"
            disabled={!ready || busy}
            onPress={() => void confirm()}
            style={[styles.confirm, (!ready || busy) && styles.confirmDisabled]}>
            <Text style={styles.confirmLabel}>{busy ? 'Saving photo…' : 'Use photo'}</Text>
          </Pressable>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  top: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  cancel: { color: '#FFFFFF', fontSize: 16 },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: '#000000' },
  fill: { width: '100%', height: '100%' },
  bottom: { gap: Spacing.three, paddingTop: Spacing.three, paddingHorizontal: Spacing.three },
  hint: { color: 'rgba(255,255,255,0.72)', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  aspects: { gap: Spacing.two, paddingVertical: Spacing.one },
  chip: {
    height: 32,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  chipSelected: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  chipLabel: { color: '#FFFFFF', fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 0.4 },
  chipLabelSelected: { color: '#000000' },
  enhance: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, minHeight: 36 },
  enhanceState: { color: 'rgba(255,255,255,0.55)', fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 0.4 },
  enhanceStateOn: { color: SIGNAL_RED },
  confirm: { height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  confirmDisabled: { opacity: 0.45 },
  confirmLabel: { color: '#000000', fontSize: 16, fontWeight: '600' },
});

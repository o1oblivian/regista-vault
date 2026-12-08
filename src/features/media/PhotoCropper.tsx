import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LABEL_FONT, SIGNAL_RED, Spacing } from '@/core/theme';

import { cropCapturedImage, type CapturedImage } from './capture';
import {
  CROP_ASPECTS,
  centeredPan,
  containBase,
  cropBounds,
  cropPixels,
  frameForAspect,
  hitCorner,
  maxZoom,
  minCoverScale,
  panTransform,
  pinchTransform,
  resizeFrame,
  settleFrame,
  type CropAspect,
  type CropCorner,
  type Rect,
} from './cropFrame';

const DIM = 'rgba(0,0,0,0.62)';

interface PhotoCropperProps {
  image: CapturedImage;
  onCancel: () => void;
  onConfirm: (image: CapturedImage) => void;
}

/**
 * Frames a library photo before it lands on Name & photo.
 * The window matches the picture by default and can be square, 4:3, 3:4, or any shape.
 * Pinch zooms around the fingers. Drag moves the photo. The saved file is the region inside the window.
 */
export function PhotoCropper({ image, onCancel, onConfirm }: PhotoCropperProps) {
  const insets = useSafeAreaInsets();
  const aspectRef = useRef<CropAspect>('original');
  const sizeRef = useRef({ width: image.width ?? 0, height: image.height ?? 0 });
  const [aspect, setAspect] = useState<CropAspect>('original');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const stageW = useSharedValue(0);
  const stageH = useSharedValue(0);
  const boundsX = useSharedValue(0);
  const boundsY = useSharedValue(0);
  const boundsW = useSharedValue(0);
  const boundsH = useSharedValue(0);
  const frameX = useSharedValue(0);
  const frameY = useSharedValue(0);
  const frameW = useSharedValue(0);
  const frameH = useSharedValue(0);
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const originW = useSharedValue(0);
  const originH = useSharedValue(0);
  const imageW = useSharedValue(image.width ?? 0);
  const imageH = useSharedValue(image.height ?? 0);
  const base = useSharedValue(1);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const free = useSharedValue(0);
  const resizing = useSharedValue<CropCorner | ''>('');

  const place = (next: CropAspect, width: number, height: number) => {
    const photo = sizeRef.current;
    if (width < 2 || height < 2 || photo.width < 2 || photo.height < 2) return;
    const stage = { width, height };
    const bounds = cropBounds(stage);
    const frame = frameForAspect(bounds, next, photo);
    const fitted = containBase(photo, bounds);
    const minScale = minCoverScale(photo, frame, fitted);
    const pan = centeredPan(stage, frame, photo, fitted, minScale);
    stageW.set(width);
    stageH.set(height);
    boundsX.set(bounds.x);
    boundsY.set(bounds.y);
    boundsW.set(bounds.width);
    boundsH.set(bounds.height);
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
    free.set(next === 'free' ? 1 : 0);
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
    place(next, stageW.get(), stageH.get());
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
      onConfirm(saved);
    } catch (error) {
      setBusy(false);
      Alert.alert('Could not crop the photo', error instanceof Error ? error.message : String(error));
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
    const readBounds = (): Rect => {
      'worklet';
      return { x: boundsX.get(), y: boundsY.get(), width: boundsW.get(), height: boundsH.get() };
    };

    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(0)
      .onBegin((event) => {
        savedTx.set(tx.get());
        savedTy.set(ty.get());
        originX.set(frameX.get());
        originY.set(frameY.get());
        originW.set(frameW.get());
        originH.set(frameH.get());
        const corner = free.get() === 1 ? hitCorner(event.x, event.y, readFrame()) : null;
        resizing.set(corner ?? '');
      })
      .onUpdate((event) => {
        const corner = resizing.get();
        const stage = readStage();
        const photo = readImage();
        const fitted = base.get();
        if (corner) {
          const next = resizeFrame(
            { x: originX.get(), y: originY.get(), width: originW.get(), height: originH.get() },
            corner,
            { x: event.x, y: event.y },
            readBounds(),
          );
          const settled = settleFrame(next, tx.get(), ty.get(), scale.get(), stage, photo, fitted);
          frameX.set(next.x);
          frameY.set(next.y);
          frameW.set(next.width);
          frameH.set(next.height);
          scale.set(settled.scale);
          savedScale.set(settled.scale);
          tx.set(settled.tx);
          ty.set(settled.ty);
          return;
        }
        const frame = readFrame();
        const moved = panTransform(savedTx.get(), savedTy.get(), event.translationX, event.translationY, stage, frame, photo, fitted, scale.get());
        tx.set(moved.tx);
        ty.set(moved.ty);
      })
      .onFinalize(() => {
        savedTx.set(tx.get());
        savedTy.set(ty.get());
        savedScale.set(scale.get());
        resizing.set('');
      });

    const pinch = Gesture.Pinch()
      .onBegin(() => {
        savedScale.set(scale.get());
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      })
      .onUpdate((event) => {
        if (resizing.get()) return;
        const photo = readImage();
        const frame = readFrame();
        const fitted = base.get();
        const minScale = minCoverScale(photo, frame, fitted);
        const next = pinchTransform({
          startScale: savedScale.get(),
          startTx: savedTx.get(),
          startTy: savedTy.get(),
          factor: event.scale,
          focalX: event.focalX,
          focalY: event.focalY,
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
    const width = known ? imageW.get() * base.get() : Math.max(stageW.get(), 1);
    const height = known ? imageH.get() * base.get() : Math.max(stageH.get(), 1);
    return {
      position: 'absolute',
      width,
      height,
      left: (stageW.get() - width) / 2,
      top: (stageH.get() - height) / 2,
      transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
    };
  });
  const topDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: Math.max(0, frameY.get()),
    backgroundColor: DIM,
  }));
  const bottomDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: 0,
    right: 0,
    top: frameY.get() + frameH.get(),
    bottom: 0,
    backgroundColor: DIM,
  }));
  const leftDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: 0,
    top: frameY.get(),
    width: Math.max(0, frameX.get()),
    height: frameH.get(),
    backgroundColor: DIM,
  }));
  const rightDim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: frameX.get() + frameW.get(),
    right: 0,
    top: frameY.get(),
    height: frameH.get(),
    backgroundColor: DIM,
  }));
  const border = useAnimatedStyle(() => ({
    position: 'absolute',
    left: frameX.get(),
    top: frameY.get(),
    width: frameW.get(),
    height: frameH.get(),
    borderWidth: 1.5,
    borderColor: SIGNAL_RED,
  }));
  const cornerTL = useCornerStyle(frameX, frameY, frameW, frameH, 0, 0);
  const cornerTR = useCornerStyle(frameX, frameY, frameW, frameH, 1, 0);
  const cornerBL = useCornerStyle(frameX, frameY, frameW, frameH, 0, 1);
  const cornerBR = useCornerStyle(frameX, frameY, frameW, frameH, 1, 1);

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
                onLoad={onImageLoad}
                accessibilityLabel="Photo to crop"
              />
            </Animated.View>
            <Animated.View pointerEvents="none" style={topDim} />
            <Animated.View pointerEvents="none" style={bottomDim} />
            <Animated.View pointerEvents="none" style={leftDim} />
            <Animated.View pointerEvents="none" style={rightDim} />
            <Animated.View pointerEvents="none" style={border} />
            {aspect === 'free' ? (
              <>
                <Animated.View pointerEvents="none" style={cornerTL} />
                <Animated.View pointerEvents="none" style={cornerTR} />
                <Animated.View pointerEvents="none" style={cornerBL} />
                <Animated.View pointerEvents="none" style={cornerBR} />
              </>
            ) : null}
          </Animated.View>
        </GestureDetector>

        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <Text style={styles.hint}>
            {aspect === 'free' ? 'Drag a corner to reshape. Pinch to zoom, drag to move.' : 'Pinch to zoom. Drag to move the photo.'}
          </Text>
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

function useCornerStyle(
  frameX: SharedValue<number>,
  frameY: SharedValue<number>,
  frameW: SharedValue<number>,
  frameH: SharedValue<number>,
  dx: 0 | 1,
  dy: 0 | 1,
) {
  return useAnimatedStyle(() => ({
    position: 'absolute',
    width: 12,
    height: 12,
    backgroundColor: '#FFFFFF',
    left: frameX.get() + (dx ? frameW.get() : 0) - 6,
    top: frameY.get() + (dy ? frameH.get() : 0) - 6,
  }));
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
  confirm: { height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  confirmDisabled: { opacity: 0.45 },
  confirmLabel: { color: '#000000', fontSize: 16, fontWeight: '600' },
});

import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Radius, Spacing, Typography, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import type { NextMove } from '../logic/nextBestMove';
import { describeNextMove, type NextMoveTarget } from '../logic/nextMoveCopy';

const GAP = 10;
/** How much of the next card shows at the edge, so it is obvious the row slides. */
const PEEK = 28;

function open(target: NextMoveTarget) {
  if (target.to === 'add') router.push('/add');
  else router.push({ pathname: '/asset/[id]', params: { id: target.assetId } });
}

/**
 * What is worth doing now, as a row of slim cards that slide sideways: the most urgent first, the rest a swipe
 * away. Urgent and suggested moves sit on the accent colour; "all in order" is a quiet outlined card.
 */
export function NextMovesCarousel({ moves }: { moves: readonly NextMove[] }) {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);

  const isSingle = moves.length === 1;
  const cardWidth = width - Spacing.three * 2 - (isSingle ? 0 : PEEK);
  const step = cardWidth + GAP;

  const onSettle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.min(moves.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / step))));

  return (
    <Animated.View entering={FadeInDown.duration(420).reduceMotion(ReduceMotion.System)} style={styles.wrap}>
      <ScrollView
        horizontal
        scrollEnabled={!isSingle}
        snapToInterval={step}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onSettle}
        contentContainerStyle={styles.row}>
        {moves.map((move, index) => (
          <MoveCard key={moveKey(move, index)} move={move} width={cardWidth} />
        ))}
      </ScrollView>

      {isSingle ? null : (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {moves.map((move, index) => (
            <View
              key={moveKey(move, index)}
              style={[styles.dot, { width: index === page ? 18 : 6, backgroundColor: index === page ? colors.text : colors.border }]}
            />
          ))}
        </View>
      )}
    </Animated.View>
  );
}

function moveKey(move: NextMove, index: number): string {
  switch (move.kind) {
    case 'service':
      return `service-${move.item.id}`;
    case 'warranty':
    case 'proof':
      return `${move.kind}-${move.asset.id}`;
    default:
      return `${move.kind}-${index}`;
  }
}

function MoveCard({ move, width }: { move: NextMove; width: number }) {
  const colors = useTheme();
  const copy = describeNextMove(move);
  const isQuiet = copy.emphasis === 'calm';

  const ink = isQuiet ? colors.text : colors.onBrand;
  const soft = isQuiet ? colors.textSecondary : colors.onBrand;
  const action = copy.action;

  return (
    <Pressable
      disabled={!action}
      accessibilityRole={action ? 'button' : 'text'}
      accessibilityLabel={`${copy.label.toLowerCase()}. ${copy.title}. ${copy.body}`}
      onPress={() => {
        haptics.tap();
        if (action) open(action.target);
      }}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          backgroundColor: isQuiet ? 'transparent' : colors.accent,
          borderColor: isQuiet ? colors.border : colors.accent,
          opacity: pressed ? 0.88 : 1,
        },
      ]}>
      <View style={styles.top}>
        <Text style={[styles.eyebrow, { color: soft, opacity: isQuiet ? 1 : 0.72 }]} numberOfLines={1}>
          {copy.label}
        </Text>
        {action ? (
          <View style={styles.action}>
            <Text style={[styles.actionLabel, { color: ink }]}>{action.label}</Text>
            <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward' }} tintColor={ink} size={12} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.title, { color: ink }]} numberOfLines={2}>
        {copy.title}
      </Text>
      <Text style={[styles.body, { color: soft, opacity: isQuiet ? 1 : 0.82 }]} numberOfLines={2}>
        {copy.body}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  row: { paddingHorizontal: Spacing.three, gap: GAP },
  card: {
    minHeight: 112,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { ...Typography.micro, flexShrink: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionLabel: { ...Typography.label, fontSize: 10 },
  title: { ...Typography.display, fontSize: 15, lineHeight: 21 },
  body: { fontSize: 12.5, lineHeight: 17 },
  dots: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 4 },
  dot: { height: 2 },
});

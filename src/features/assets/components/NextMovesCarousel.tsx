import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { HEADING_FONT, Radius, Spacing, Typography, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import { openProofEntry } from '../detail/openProofEntry';
import type { NextMove } from '../logic/nextBestMove';
import { entryForProof } from '../logic/proofDestination';
import { describeNextMove, type NextMoveTarget } from '../logic/nextMoveCopy';

const GAP = 8;
/** How much of the next card shows at the edge, so it is obvious the row slides. */
const PEEK = 24;

function open(target: NextMoveTarget) {
  if (target.to === 'add') router.push('/add');
  else if (target.to === 'proof') openProofEntry(target.assetId, entryForProof(target.proof));
  else router.push({ pathname: '/asset/[id]', params: { id: target.assetId } });
}

const PROMPT_SURFACE = '#111113';
const PROMPT_INK = '#F4F4F5';
const PROMPT_SOFT = '#A1A1AA';
const PROMPT_LINE = 'rgba(255,255,255,0.14)';

/**
 * What is worth doing now, as a row of dark cards with a hairline.
 * Only an overdue service, a service due today, or a warranty inside a week takes a red mark.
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
    case 'listing':
      return `${move.kind}-${move.asset.id}`;
    default:
      return `${move.kind}-${index}`;
  }
}

function MoveCard({ move, width }: { move: NextMove; width: number }) {
  const colors = useTheme();
  const copy = describeNextMove(move);
  const isUrgent = copy.emphasis === 'urgent';
  const action = copy.action;
  const line = isUrgent ? colors.danger : PROMPT_LINE;

  return (
    <Pressable
      disabled={!action}
      accessibilityRole={action ? 'button' : 'text'}
      accessibilityLabel={`${copy.label.toLowerCase()}. ${copy.title}. ${copy.body}`}
      android_ripple={{ color: PROMPT_LINE }}
      onPress={() => {
        haptics.tap();
        if (action) open(action.target);
      }}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          backgroundColor: PROMPT_SURFACE,
          borderColor: PROMPT_LINE,
          borderLeftColor: isUrgent ? colors.danger : PROMPT_LINE,
          opacity: pressed ? 0.88 : 1,
        },
      ]}>
      <View style={styles.top}>
        <View style={[styles.badge, { borderColor: line }]}>
          <Text style={[styles.eyebrow, { color: isUrgent ? colors.danger : PROMPT_SOFT }]} numberOfLines={1}>
            {copy.label}
          </Text>
        </View>
        {action ? (
          <View style={styles.action}>
            <Text style={[styles.actionLabel, { color: PROMPT_INK }]}>{action.label}</Text>
            <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward' }} tintColor={PROMPT_INK} size={12} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.title, { color: PROMPT_INK }]} numberOfLines={2}>
        {copy.title}
      </Text>
      <Text style={[styles.body, { color: PROMPT_SOFT }]} numberOfLines={2}>
        {copy.body}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { paddingHorizontal: Spacing.three, gap: GAP },
  card: {
    minHeight: 108,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.two,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    flexShrink: 1,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  eyebrow: { ...Typography.micro, fontSize: 11, flexShrink: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  actionLabel: { ...Typography.label, fontSize: 11 },
  title: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  body: { fontSize: 13, lineHeight: 18 },
  dots: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: Spacing.one },
  dot: { height: 1 },
});

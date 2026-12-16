import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { Control, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import { IntroSlide } from './components/IntroSlide';
import { WELCOME_STEPS, type WelcomeStep } from './welcomeSteps';

/**
 * The tour shown once, before sign-in: three swipeable pages on what Regista does. Continue moves through them.
 * Skip, or Continue on the last page, calls `onDone`. It is only information, so skipping loses nothing.
 */
export function IntroScreen({ onDone }: { onDone: () => void }) {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<WelcomeStep>>(null);
  const [page, setPage] = useState(0);
  // A page is as tall as the list. Measured, not left to flex: list cells do not stretch the same way everywhere.
  const [pageHeight, setPageHeight] = useState(0);
  const isLastPage = page === WELCOME_STEPS.length - 1;

  const next = () => {
    haptics.tap();
    if (isLastPage) onDone();
    else {
      // Set the page here as well: a scroll started from code does not reliably fire the momentum-end event
      // (it never does on web), which left Continue stuck on the second page.
      setPage(page + 1);
      listRef.current?.scrollToIndex({ index: page + 1, animated: true });
    }
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.top}>
          <Text style={[styles.brand, { color: colors.textSecondary }]}>REGISTA</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Skip the introduction" hitSlop={LINK_HIT_SLOP} onPress={onDone}>
            <Text style={[styles.topAction, { color: colors.text }]}>Skip</Text>
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={WELCOME_STEPS as WelcomeStep[]}
          keyExtractor={(step) => step.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          renderItem={({ item, index }) => (
            <IntroSlide step={item} index={index} total={WELCOME_STEPS.length} width={width} height={pageHeight} active={index === page} />
          )}
        />

        <View style={styles.bottom}>
          <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${WELCOME_STEPS.length}`}>
            {WELCOME_STEPS.map((step, index) => (
              <View key={step.id} style={[styles.dot, { backgroundColor: index === page ? colors.text : colors.border }]} />
            ))}
          </View>
          <PrimaryButton label="Continue" onPress={next} />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    minHeight: Control.height,
  },
  brand: { ...Typography.micro, letterSpacing: 2.4 },
  topAction: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  bottom: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.four },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 2 },
});

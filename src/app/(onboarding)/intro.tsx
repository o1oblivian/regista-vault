import { router } from 'expo-router';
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

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { PrimaryButton } from '@/components/primary-button';
import { RedRule } from '@/components/RedRule';
import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { SlideMark } from '@/features/onboarding/components/SlideMark';
import { WELCOME_STEPS, type WelcomeStep } from '@/features/onboarding/welcomeSteps';
import { haptics } from '@/lib/haptics';

/**
 * Slice 1: what Regista does, in a few swipeable pages ("Everything you own, in one place" first). Continue moves
 * through them and then on to the account type. Skip jumps ahead: it is only information, so nothing is lost.
 */
export default function IntroStep() {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<WelcomeStep>>(null);
  const [page, setPage] = useState(0);
  const isLastPage = page === WELCOME_STEPS.length - 1;

  const goOn = () => router.push('/account-type');

  const next = () => {
    haptics.tap();
    if (isLastPage) goOn();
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
          <Pressable accessibilityRole="button" accessibilityLabel="Skip the introduction" hitSlop={LINK_HIT_SLOP} onPress={goOn}>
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
          onMomentumScrollEnd={onScrollEnd}          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          renderItem={({ item, index }) => (
            <View style={[styles.page, { width }]}>
              <SlideMark id={item.id} color={colors.text} />
              <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{`${index + 1} of ${WELCOME_STEPS.length}`}</Text>
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                {item.title}
              </Text>
              <RedRule />
              <Text style={[styles.body, { color: colors.textSecondary }]}>{item.body}</Text>
            </View>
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
    minHeight: 44,
  },
  brand: { ...Typography.micro, letterSpacing: 2.4 },
  topAction: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  page: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.five, gap: Spacing.three },
  eyebrow: { ...Typography.serif, fontSize: 17 },
  title: { ...Typography.display, fontSize: 32, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 25 },
  bottom: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.four },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 2 },
});

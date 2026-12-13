import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { Spacing, Typography, useTheme } from '@/core/theme';

import { SlideArt } from '../art/SlideArt';
import type { WelcomeStep } from '../welcomeSteps';

interface IntroSlideProps {
  step: WelcomeStep;
  /** Counting from 0. */
  index: number;
  total: number;
  /** The page's size: as wide as the screen, as tall as the list. Zero until the list has been measured. */
  width: number;
  height: number;
  /** This is the slide on screen, so any drawing on it should play. */
  active: boolean;
}

/**
 * One page of the introduction: a picture above the slide's words, the two centred on the page as a pair. The
 * words are measured first and the picture is given what they leave, so a short phone gets a smaller picture and
 * the text always fits. The page stays invisible for the frame or two that takes, so nothing jumps.
 */
export function IntroSlide({ step, index, total, width, height, active }: IntroSlideProps) {
  const colors = useTheme();
  const [copyHeight, setCopyHeight] = useState(0);
  const measured = height > 0 && copyHeight > 0;
  const room = {
    width: width - PAGE_PADDING_X * 2,
    height: Math.max(0, height - PAGE_PADDING_Y * 2 - PAGE_GAP - copyHeight),
  };

  return (
    <View style={[styles.page, { width, height: height > 0 ? height : undefined, opacity: measured ? 1 : 0 }]}>
      {measured ? <SlideArt id={step.id} active={active} color={colors.text} labelColor={colors.textSecondary} room={room} /> : null}
      <View style={styles.copy} onLayout={(event) => setCopyHeight(Math.round(event.nativeEvent.layout.height))}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{`${index + 1} of ${total}`}</Text>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {step.title}
        </Text>
        <RedRule />
        <Text style={[styles.body, { color: colors.textSecondary }]}>{step.body}</Text>
      </View>
    </View>
  );
}

const PAGE_PADDING_X = Spacing.five;
const PAGE_PADDING_Y = Spacing.three;
const PAGE_GAP = Spacing.three;

const styles = StyleSheet.create({
  page: { justifyContent: 'center', paddingHorizontal: PAGE_PADDING_X, paddingVertical: PAGE_PADDING_Y, gap: PAGE_GAP },
  copy: { gap: Spacing.three },
  eyebrow: { ...Typography.serif, fontSize: 17 },
  title: { ...Typography.display, fontSize: 32, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 25 },
});

import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { SheetModal } from '@/components/SheetModal';
import { Control, DISPLAY_FONT, useTheme } from '@/core/theme';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Space under the content, above the system navigation bar. */
  bottomPadding?: number;
  /** Lets a sheet scroll a focused field into view when the keyboard opens. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
}

/** A slide-up sheet with a grabber, a tracked title and a red rule. Tapping outside it, or pulling it down, closes it. */
export function BottomSheet({ visible, title, onClose, children, bottomPadding, scrollRef }: BottomSheetProps) {
  const colors = useTheme();

  return (
    <SheetModal
      visible={visible}
      onClose={onClose}
      closeLabel={`Close ${title}`}
      bottomPadding={bottomPadding}
      header={
        <>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          <RedRule style={styles.rule} />
        </>
      }>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  rule: { marginTop: Control.gap, marginBottom: Control.pad },
  scroll: { flexShrink: 1 },
  content: { gap: Control.pad },
});

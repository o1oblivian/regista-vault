import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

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
}

/** A slide-up sheet with a grabber, a tracked title and a red rule. Tapping outside it, or pulling it down, closes it. */
export function BottomSheet({ visible, title, onClose, children, bottomPadding }: BottomSheetProps) {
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
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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

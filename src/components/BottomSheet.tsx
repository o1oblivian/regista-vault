import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RedRule } from '@/components/RedRule';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A slide-up sheet with a tracked title and a red rule; tapping outside it closes it. */
export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* Padding on Android too: a modal with a translucent status bar is not resized by the keyboard, so without it the
          keyboard covers the lower fields and the button. Where the window does resize, no extra padding is added. */}
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <Pressable accessibilityLabel={`Close ${title}`} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.backgroundSheet, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          <RedRule style={styles.rule} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '86%', padding: Spacing.three },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.three },
  content: { gap: Spacing.three },
});

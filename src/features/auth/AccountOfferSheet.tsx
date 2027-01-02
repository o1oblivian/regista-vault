import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { ACCENTS, LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface AccountOfferSheetProps {
  visible: boolean;
  onDismiss: () => void;
}

/**
 * Soft prompt after a guest's first saved item. Create account and Sign in open the same form Settings uses.
 * Not now closes the sheet and does not ask again on this phone.
 */
export function AccountOfferSheet({ visible, onDismiss }: AccountOfferSheetProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  const go = (mode: 'sign-up' | 'sign-in') => {
    onDismiss();
    router.push({ pathname: '/account', params: { mode } });
  };

  return (
    <BottomSheet visible={visible} title="Account" onClose={onDismiss} bottomPadding={insets.bottom + 16}>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Keep this on this phone only, or create a free account so it can sync and back up?
      </Text>
      <View style={styles.actions}>
        <PrimaryButton label="Create account" variant="coral" onPress={() => go('sign-up')} />
        <PrimaryButton
          label="Sign in"
          variant="secondary"
          onPress={() => go('sign-in')}
          style={{ borderColor: ACCENTS.signal.dark.fill }}
        />
        <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={onDismiss}>
          <Text style={[styles.skip, { color: colors.text }]}>Not now</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22 },
  actions: { gap: Spacing.three, alignItems: 'stretch' },
  skip: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingVertical: Spacing.two,
  },
});

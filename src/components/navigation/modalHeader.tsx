import { router } from 'expo-router';
import { useMemo } from 'react';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { useTheme } from '@/core/theme';

/** A modal leaves with Close, where a pushed screen goes back with an arrow. A screen that needs Cancel or Done sets its own. */
function CloseButton() {
  return <HeaderTextButton label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

/**
 * Modal screens share one header: a centred title with Close on the left, and no back label, so a custom Cancel on
 * the left can never run into the title or the name of the screen underneath.
 *
 * The header is solid, in the screen's own colour, with a hairline under it. A see-through or glass header (the
 * iOS default on newer versions) lets the form scroll up underneath the title, so the two overlap. A solid bar keeps
 * the content below it and the title readable on both the dark and the light theme.
 */
export function useModalHeaderOptions() {
  const colors = useTheme();
  return useMemo(
    () =>
      ({
        presentation: 'modal',
        headerShown: true,
        headerTransparent: false,
        headerBlurEffect: 'none',
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: true,
        headerTintColor: colors.text,
        headerTitleAlign: 'center',
        headerBackButtonDisplayMode: 'minimal',
        headerTitleStyle: { fontSize: 16, color: colors.text },
        headerLeft: () => <CloseButton />,
        contentStyle: { backgroundColor: colors.background },
      }) as const,
    [colors.background, colors.text]
  );
}

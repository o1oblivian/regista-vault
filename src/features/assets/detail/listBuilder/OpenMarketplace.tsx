import { createElement } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Control, HEADING_FONT, LABEL_FONT, useTheme } from '@/core/theme';
import { PLATFORM_URL } from '@/features/assets/resale/listing/platforms';
import type { ListingPlatform } from '@/types/asset';

export function OpenMarketplace({
  platform,
  ready,
  busy = false,
  onOpen,
}: {
  platform: ListingPlatform;
  ready: boolean;
  busy?: boolean;
  onOpen: () => void;
}) {
  const colors = useTheme();
  const label = busy ? 'Opening…' : `Open ${marketplaceName(platform)}`;
  if (Platform.OS !== 'web') {
    return <PrimaryButton label={label} variant="secondary" disabled={!ready || busy} onPress={onOpen} />;
  }
  // A real link opens the marketplace in a new tab. Scripted window.open is blocked, and it would also leave this page.
  return createElement(
    'a',
    {
      href: ready && !busy ? PLATFORM_URL[platform] : undefined,
      target: '_blank',
      rel: 'noreferrer',
      'aria-disabled': !ready || busy,
      onClick: (event: { preventDefault: () => void }) => {
        if (!ready || busy) {
          event.preventDefault();
          return;
        }
        onOpen();
      },
      style: {
        display: 'flex',
        minHeight: Control.height,
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        border: `1px solid ${colors.text}`,
        color: colors.text,
        background: 'transparent',
        fontFamily: LABEL_FONT,
        fontSize: 12,
        letterSpacing: '1.8px',
        textTransform: 'uppercase',
        textDecoration: 'none',
        textAlign: 'center',
        padding: '12px 24px',
        opacity: ready && !busy ? 1 : 0.45,
        pointerEvents: ready && !busy ? 'auto' : 'none',
      },
    },
    label,
  );
}

const EBAY_WORD = [
  { letter: 'e', color: '#E53238' },
  { letter: 'b', color: '#0064D2' },
  { letter: 'a', color: '#F5AF02' },
  { letter: 'y', color: '#86B817' },
] as const;

/** The tab is the name itself: Facebook in ink, the eBay letters, Gumtree in its green. */
export function PlatformWordmark({ id }: { id: ListingPlatform }) {
  if (id === 'ebay') {
    return (
      <View style={wordStyles.ebay}>
        {EBAY_WORD.map((part) => (
          <Text key={part.letter} style={[wordStyles.ebayLetter, { color: part.color }]}>
            {part.letter}
          </Text>
        ))}
      </View>
    );
  }
  return (
    <Text style={[wordStyles.name, id === 'gumtree' ? wordStyles.gumtree : wordStyles.facebook]}>
      {id === 'facebook' ? 'Facebook' : 'Gumtree'}
    </Text>
  );
}

const wordStyles = StyleSheet.create({
  name: { fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 20, letterSpacing: -0.3 },
  facebook: { color: '#1877F2' },
  gumtree: { color: '#8FCB6B' },
  ebay: { flexDirection: 'row', alignItems: 'center' },
  ebayLetter: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 22, letterSpacing: -0.5 },
});

export function marketplaceName(platform: ListingPlatform): string {
  if (platform === 'facebook') return 'Facebook Marketplace';
  if (platform === 'ebay') return 'eBay Australia';
  return 'Gumtree Australia';
}

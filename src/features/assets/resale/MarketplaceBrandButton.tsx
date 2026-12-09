import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { HEADING_FONT } from '@/core/theme';
import type { MarketplaceId } from '@/features/assets/resale/listing';

const EBAY = [
  { letter: 'e', color: '#E53238' },
  { letter: 'b', color: '#0064D2' },
  { letter: 'a', color: '#F5AF02' },
  { letter: 'y', color: '#86B817' },
] as const;

const INK = '#F4F4F5';
const LINE = 'rgba(255,255,255,0.14)';

/** A dark row with the marketplace's mark. Opening it still only starts the check. */
export function MarketplaceBrandButton({
  id,
  name,
  onPress,
}: {
  id: MarketplaceId;
  name: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`List on ${name}`}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.mark}>
        <PlatformMark id={id} />
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

/** The Facebook, eBay, and Gumtree marks, drawn small enough for a tab or a row. */
export function PlatformMark({ id, size = 22 }: { id: MarketplaceId; size?: number }) {
  if (id === 'ebay') {
    return (
      <View style={styles.ebayRow}>
        {EBAY.map((part) => (
          <Text key={part.letter} style={[styles.ebayLetter, { color: part.color, fontSize: size, lineHeight: size + 2 }]}>
            {part.letter}
          </Text>
        ))}
      </View>
    );
  }
  if (id === 'facebook') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          fill={INK}
          d="M13.6 22v-8.2h2.8l.4-3.1h-3.2V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.2c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.5H8.2v3.1h2.7V22h2.7z"
        />
      </Svg>
    );
  }
  if (id === 'gumtree') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          fill="#8FCB6B"
          d="M12 1.8c2.8 0 5 1.9 5.4 4.5 2 .5 3.4 2.2 3.4 4.2 0 2.4-1.9 4.3-4.3 4.3h-.3c-.4 1.7-1.9 3-3.7 3.2V22h-1v-3.9c-1.8-.3-3.3-1.6-3.7-3.3h-.3C5.1 14.8 3.2 12.9 3.2 10.5c0-2 1.4-3.7 3.4-4.2C7 3.7 9.2 1.8 12 1.8z"
        />
      </Svg>
    );
  }
  if (id === 'grays') return <Text style={[styles.mono, { color: '#E6B325', fontSize: size }]}>G</Text>;
  if (id === 'craigslist') return <Text style={[styles.mono, { color: '#C4B5FD', fontSize: size * 0.8 }]}>cl</Text>;
  return <Text style={[styles.mono, { color: '#FF6B6B', fontSize: size }]}>m</Text>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    backgroundColor: '#111113',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LINE,
  },
  pressed: { opacity: 0.72 },
  mark: { width: 72, alignItems: 'flex-start', justifyContent: 'center' },
  name: { flex: 1, fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 22, color: INK },
  ebayRow: { flexDirection: 'row', alignItems: 'center' },
  ebayLetter: { fontFamily: HEADING_FONT, fontSize: 22, lineHeight: 26, letterSpacing: -0.6 },
  mono: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 22 },
});

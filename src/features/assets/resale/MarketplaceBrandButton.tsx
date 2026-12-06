import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { DISPLAY_FONT, HEADING_FONT } from '@/core/theme';
import type { MarketplaceId } from '@/features/assets/resale/listing';

const EBAY = [
  { letter: 'e', color: '#E53238' },
  { letter: 'b', color: '#0064D2' },
  { letter: 'a', color: '#F5AF02' },
  { letter: 'y', color: '#86B817' },
] as const;

const LABEL: Record<MarketplaceId, string> = {
  ebay: 'eBay',
  facebook: 'Facebook Marketplace',
  depop: 'Depop',
  gumtree: 'Gumtree',
};

/** A brand-coloured button for one marketplace. The mark identifies the destination. Regista still does not publish the listing. */
export function MarketplaceBrandButton({ id, onPress }: { id: MarketplaceId; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`List on ${LABEL[id]}`}
      onPress={onPress}
      style={({ pressed }) => [styles.button, buttonFace[id], pressed && styles.pressed]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {id === 'ebay' ? <EbayWordmark /> : null}
        {id === 'facebook' ? <FacebookLockup /> : null}
        {id === 'depop' ? <DepopWordmark /> : null}
        {id === 'gumtree' ? <GumtreeLockup /> : null}
      </View>
    </Pressable>
  );
}

function EbayWordmark() {
  return (
    <View style={styles.ebayRow}>
      {EBAY.map((part) => (
        <Text key={part.letter} style={[styles.ebayLetter, { color: part.color }]}>
          {part.letter}
        </Text>
      ))}
    </View>
  );
}

function FacebookLockup() {
  return (
    <View style={styles.lockup}>
      <Svg width={26} height={26} viewBox="0 0 24 24">
        <Path
          fill="#FFFFFF"
          d="M13.6 22v-8.2h2.8l.4-3.1h-3.2V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.2c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.5H8.2v3.1h2.7V22h2.7z"
        />
      </Svg>
      <Text style={styles.facebookLabel}>Marketplace</Text>
    </View>
  );
}

function DepopWordmark() {
  return <Text style={styles.depop}>depop</Text>;
}

function GumtreeLockup() {
  return (
    <View style={styles.lockup}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path
          fill="#FFFFFF"
          d="M12 1.8c2.8 0 5 1.9 5.4 4.5 2 .5 3.4 2.2 3.4 4.2 0 2.4-1.9 4.3-4.3 4.3h-.3c-.4 1.7-1.9 3-3.7 3.2V22h-1v-3.9c-1.8-.3-3.3-1.6-3.7-3.3h-.3C5.1 14.8 3.2 12.9 3.2 10.5c0-2 1.4-3.7 3.4-4.2C7 3.7 9.2 1.8 12 1.8z"
        />
      </Svg>
      <Text style={styles.gumtree}>gumtree</Text>
    </View>
  );
}

const buttonFace = StyleSheet.create({
  ebay: { backgroundColor: '#FFFFFF', borderColor: '#D5D5D5' },
  facebook: { backgroundColor: '#1877F2', borderColor: '#1877F2' },
  depop: { backgroundColor: '#FF2300', borderColor: '#FF2300' },
  gumtree: { backgroundColor: '#6FBE44', borderColor: '#6FBE44' },
});

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  pressed: { opacity: 0.82 },
  ebayRow: { flexDirection: 'row', alignItems: 'center' },
  ebayLetter: { fontFamily: DISPLAY_FONT, fontSize: 32, lineHeight: 36, letterSpacing: -0.8 },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  facebookLabel: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 22, color: '#FFFFFF' },
  depop: { fontFamily: DISPLAY_FONT, fontSize: 26, lineHeight: 30, letterSpacing: 0.4, color: '#FFFFFF' },
  gumtree: { fontFamily: DISPLAY_FONT, fontSize: 22, lineHeight: 26, letterSpacing: 0.2, color: '#FFFFFF' },
});

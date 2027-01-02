import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, Keyframe, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { ACCENTS, Control, HEADING_FONT, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { AuthForm, type AuthMode } from '@/features/auth/AuthForm';
import { setLocalOnly } from '@/features/auth/localOnly';
import { VaultCrest } from '@/features/vault/components/VaultCrest';
import { haptics } from '@/lib/haptics';
import {
  trackAnalyticsEvent,
  type WelcomeCtaAction,
  type WelcomeSpecimenTab,
} from '@/services/analytics/events';

type Stage = 'entry' | AuthMode;

const OLED_BLACK = '#000000';
/** Regista's existing coral/salmon primary accent (the original Create Account button fill). */
const ACCENT = ACCENTS.signal.dark.fill;
const ACCENT_ON = ACCENTS.signal.dark.on;
const CARD_SURFACE = '#111111';
const TRACK_SURFACE = '#1A1A1A';
const HAIRLINE = '#2A2A2A';
const WHITE = '#FFFFFF';
const MUTED = '#9CA3AF';

const SPECIMEN_TABS: readonly { id: WelcomeSpecimenTab; label: string }[] = [
  { id: 'warranty', label: 'Warranty Claim' },
  { id: 'insurance', label: 'Insurance Payout' },
  { id: 'tax', label: 'EOFY Tax Export' },
];

const SPECIMEN_PROOFS: Record<WelcomeSpecimenTab, readonly string[]> = {
  warranty: ['Proof of purchase PDF', 'Serial & model match', '30-day expiry alert'],
  insurance: ['Timestamped photos', 'Purchase value record', 'Ownership certificate'],
  tax: ['GST receipt summary', 'Depreciation ready', 'Accountant CSV/PDF bundle'],
};

interface SpecimenItem {
  name: string;
  serial: string;
  value: string;
  verified: string;
  status: string;
  image: number;
}

const ITEM_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 6 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }] },
})
  .duration(300)
  .reduceMotion(ReduceMotion.System);

const SPECIMEN_ITEMS: readonly SpecimenItem[] = [
  {
    name: 'MacBook Pro 14"',
    serial: 'S/N •••••••7Q2L',
    value: '$2,450 AUD',
    verified: 'RECEIPT VERIFIED · PDF',
    status: 'WARRANTY ACTIVE · 214 DAYS LEFT',
    image: require('../../../assets/images/specimen-macbook.png'),
  },
  {
    name: 'iPhone 16 Pro',
    serial: 'S/N •••••••9K4M',
    value: '$1,799 AUD',
    verified: 'RECEIPT VERIFIED · PDF',
    status: 'WARRANTY ACTIVE · 302 DAYS LEFT',
    image: require('../../../assets/images/specimen-mobile.png'),
  },
  {
    name: 'Commercial Espresso Machine',
    serial: 'S/N •••••••4X8R',
    value: '$4,850 AUD',
    verified: 'INVOICE VERIFIED · PDF',
    status: 'SERVICE DUE · 45 DAYS',
    image: require('../../../assets/images/specimen-commercial.png'),
  },
];

function SpecimenCard({
  activeTab,
  item,
  itemIndex,
  onSelectTab,
}: {
  activeTab: WelcomeSpecimenTab;
  item: SpecimenItem;
  itemIndex: number;
  onSelectTab: (tab: WelcomeSpecimenTab) => void;
}) {
  return (
    <View style={styles.card}>
      <Animated.View key={itemIndex} entering={ITEM_ENTER}>
        <View style={styles.itemRow}>
          <View style={styles.thumbnailFrame}>
            <Image source={item.image} style={styles.thumbnailImage} resizeMode="cover" accessible={false} />
            {itemIndex === 2 ? <View pointerEvents="none" style={styles.espressoDim} /> : null}
          </View>
          <View style={styles.itemCopy}>
            <Text style={styles.itemName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
              {item.name}
            </Text>
            <Text style={styles.serial} numberOfLines={1}>
              {item.serial}
            </Text>
          </View>
          <Text style={styles.itemValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {item.value}
          </Text>
        </View>

        <View style={styles.badgeRow}>
          <View style={styles.receiptTag}>
            <Text style={styles.receiptTagText} numberOfLines={1}>
              {item.verified}
            </Text>
          </View>
          <View style={styles.warrantyTag}>
            <Text style={styles.warrantyTagText} numberOfLines={1}>
              {item.status}
            </Text>
          </View>
        </View>
      </Animated.View>

      <View style={styles.segmentTrack} accessibilityRole="tablist">
        {SPECIMEN_TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="button"
              accessibilityLabel={`${tab.label} proof preview`}
              accessibilityState={{ selected }}
              onPress={() => onSelectTab(tab.id)}
              style={({ pressed }) => [styles.segment, selected && styles.segmentSelected, pressed && styles.pressed]}>
              <Text
                style={[styles.segmentText, selected && styles.segmentTextSelected]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}>
                {tab.label}
              </Text>
              {selected ? <View style={styles.segmentUnderline} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Animated.View
        key={activeTab}
        entering={FadeInDown.duration(180).reduceMotion(ReduceMotion.System)}
        style={styles.proofList}>
        {SPECIMEN_PROOFS[activeTab].map((row) => (
          <View key={row} style={styles.proofRow}>
            <Text style={styles.check} accessible={false}>
              ✓
            </Text>
            <Text style={styles.proofText}>{row}</Text>
          </View>
        ))}
      </Animated.View>

      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {SPECIMEN_ITEMS.map((_, index) => (
          <View key={index} style={[styles.dot, index === itemIndex && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

function CoralPrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: 'rgba(10,10,10,0.14)' }}
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
      <Text style={styles.primaryLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </Pressable>
  );
}

function OutlineButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
      onPress={onPress}
      style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}>
      <Text style={styles.outlineLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The first page whenever nobody is signed in. An OLED-black landing screen: a live specimen card proves the
 * vault's value before auth, with the app's coral primary CTA opening account creation and the existing
 * sign-in/offline flows unchanged. The old tour stays available only from the developer intro-preview route.
 */
export default function WelcomeScreen() {
  const colors = useTheme();
  const [stage, setStage] = useState<Stage>('entry');
  const [activeTab, setActiveTab] = useState<WelcomeSpecimenTab>('warranty');
  const [itemIndex, setItemIndex] = useState(0);
  const [pauseToken, setPauseToken] = useState(0);
  const viewed = useRef(false);
  const pausedUntil = useRef(0);

  useEffect(() => {
    if (stage === 'entry' && !viewed.current) {
      viewed.current = true;
      trackAnalyticsEvent({ name: 'welcome_screen_viewed' });
    }
  }, [stage]);

  useEffect(() => {
    if (stage !== 'entry') return;
    const advance = () => setItemIndex((current) => (current + 1) % SPECIMEN_ITEMS.length);
    let interval: ReturnType<typeof setInterval> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wait = pausedUntil.current - Date.now();
    if (wait > 0) {
      timeout = setTimeout(() => {
        advance();
        interval = setInterval(advance, 4000);
      }, wait);
    } else {
      interval = setInterval(advance, 4000);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [stage, pauseToken]);

  if (stage !== 'entry') {
    return (
      <ThemedView style={styles.screen}>
        <SafeAreaView style={styles.screen}>
          <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.top}>
              <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={() => setStage('entry')}>
                <Text style={[styles.topAction, { color: colors.text }]}>Back</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
              <AuthForm mode={stage} onChangeMode={setStage} onSuccess={() => undefined} onSkip={() => setLocalOnly(true)} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const selectTab = (tab: WelcomeSpecimenTab) => {
    // Pause the 4-second item rotation for 10 seconds, then resume with one timer and no duplicates.
    pausedUntil.current = Date.now() + 10_000;
    setPauseToken((token) => token + 1);
    if (tab === activeTab) return;
    haptics.select();
    setActiveTab(tab);
    trackAnalyticsEvent({ name: 'welcome_specimen_toggled', properties: { tab } });
  };

  const cta = (action: WelcomeCtaAction, run: () => void) => {
    haptics.tap();
    trackAnalyticsEvent({ name: 'welcome_cta_tapped', properties: { action } });
    run();
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}>
          <View style={styles.stack}>
            <Animated.View entering={FadeIn.duration(420).reduceMotion(ReduceMotion.System)} style={styles.hero}>
              <VaultCrest width={108} sparkle />
              <Text style={styles.headline} accessibilityRole="header">
                Your gear, on record.
              </Text>
              <Text style={styles.micro}>Receipts, warranties &amp; tax records in one private vault.</Text>
            </Animated.View>

            <Animated.View
              entering={FadeInDown.delay(60).duration(360).reduceMotion(ReduceMotion.System)}
              style={styles.specimenWrap}>
              <SpecimenCard
                activeTab={activeTab}
                item={SPECIMEN_ITEMS[itemIndex] ?? SPECIMEN_ITEMS[0]!}
                itemIndex={itemIndex}
                onSelectTab={selectTab}
              />
            </Animated.View>

            <Animated.View
              entering={FadeInDown.delay(120).duration(360).reduceMotion(ReduceMotion.System)}
              style={styles.actions}>
              <CoralPrimaryButton label="Create free account" onPress={() => cta('primary', () => setStage('sign-up'))} />
              <OutlineButton label="Sign in" onPress={() => cta('sign_in', () => setStage('sign-in'))} />
              <Pressable
                accessibilityRole="button"
                hitSlop={LINK_HIT_SLOP}
                onPress={() => cta('offline', () => setLocalOnly(true))}
                style={({ pressed }) => [styles.offlineButton, pressed && styles.pressed]}>
                <Text style={styles.offlineLink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  Continue offline — no account required
                </Text>
              </Pressable>
              <Text style={styles.trust} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                On-device by default · Optional encrypted sync
              </Text>
            </Animated.View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: OLED_BLACK },
  scrollContent: { flexGrow: 1, backgroundColor: OLED_BLACK },
  stack: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 18,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  hero: { alignItems: 'center', gap: 4 },
  headline: {
    fontFamily: HEADING_FONT,
    fontSize: 26,
    lineHeight: 31,
    color: WHITE,
    textAlign: 'center',
    letterSpacing: 0.15,
    marginTop: -2,
  },
  micro: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '400',
    color: MUTED,
    textAlign: 'center',
    letterSpacing: 0.05,
  },
  specimenWrap: { width: '100%' },
  card: {
    backgroundColor: CARD_SURFACE,
    borderRadius: 20,
    padding: 16,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbnailFrame: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262626',
    backgroundColor: '#0A0A0A',
    overflow: 'hidden',
  },
  thumbnailImage: { width: '100%', height: '100%', backgroundColor: '#0A0A0A' },
  espressoDim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.18)' },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemName: { fontFamily: HEADING_FONT, fontSize: 14.5, lineHeight: 18, color: WHITE },
  serial: { ...Typography.mono, fontSize: 10.5, lineHeight: 13.5, color: MUTED },
  itemValue: { fontFamily: HEADING_FONT, fontSize: 13.5, lineHeight: 18, color: WHITE, fontVariant: ['tabular-nums'] },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  receiptTag: {
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: 'rgba(255,90,95,0.13)',
  },
  receiptTagText: {
    fontFamily: LABEL_FONT,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 0.45,
    color: ACCENT,
    paddingVertical: 2,
  },
  warrantyTag: {
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  warrantyTagText: {
    fontFamily: LABEL_FONT,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 0.45,
    color: '#D1D5DB',
    paddingVertical: 2,
  },
  segmentTrack: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 12,
    padding: 3,
    borderRadius: 12,
    backgroundColor: TRACK_SURFACE,
  },
  segment: {
    flex: 1,
    minHeight: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  segmentSelected: { backgroundColor: 'rgba(255,90,95,0.15)' },
  segmentText: {
    fontFamily: LABEL_FONT,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 0.25,
    color: MUTED,
    textAlign: 'center',
  },
  segmentTextSelected: { color: ACCENT },
  segmentUnderline: {
    position: 'absolute',
    bottom: 2,
    width: '42%',
    height: 2,
    borderRadius: 1,
    backgroundColor: ACCENT,
  },
  proofList: { marginTop: 13, gap: 8, paddingHorizontal: 2 },
  proofRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { fontFamily: HEADING_FONT, fontSize: 11, lineHeight: 15, color: ACCENT },
  proofText: { flex: 1, fontSize: 12.5, lineHeight: 16, color: '#E5E7EB' },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 13 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#4B5563' },
  dotActive: { backgroundColor: ACCENT, width: 7, height: 7, borderRadius: 4 },
  actions: { gap: 9 },
  primaryButton: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT,
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: LABEL_FONT, fontSize: 14, letterSpacing: 0.1, color: ACCENT_ON, textAlign: 'center' },
  outlineButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: HAIRLINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineLabel: { fontFamily: LABEL_FONT, fontSize: 14, letterSpacing: 0.1, color: WHITE, textAlign: 'center' },
  offlineButton: { minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  offlineLink: { fontSize: 12.5, lineHeight: 17, color: MUTED, textAlign: 'center' },
  trust: {
    fontSize: 10.5,
    lineHeight: 14,
    color: MUTED,
    textAlign: 'center',
    letterSpacing: 0.15,
  },
  pressed: { opacity: 0.82 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    minHeight: Control.height,
  },
  topAction: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  formContent: { padding: Spacing.four, paddingBottom: Spacing.six },
});

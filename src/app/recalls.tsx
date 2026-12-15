import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/ThemedView';
import { ToneBadge } from '@/components/ToneBadge';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useOwnAssets } from '@/db/hooks';
import { pairKey } from '@/features/recalls/recallAlerts';
import { agencyLabel, describeChecked, type RecallMatch } from '@/features/recalls/recalls';
import { useRecallWatch } from '@/features/recalls/useRecallWatch';
import { formatShortDate } from '@/lib/dates';

const NO_ASSETS: never[] = [];

interface MatchCardProps {
  match: RecallMatch;
  acknowledged: boolean;
  onDismiss: (match: RecallMatch) => void;
  onAcknowledge: (match: RecallMatch) => void;
}

function MatchCard({ match, acknowledged, onDismiss, onAcknowledge }: MatchCardProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const { asset, recall } = match;
  const model = recall.products.find((product) => product.model)?.model;
  const isLikely = match.confidence === 'likely';
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.backgroundElement,
          borderColor: colors.border,
          // A likely match carries a red bar on its leading edge, so it reads before the badge does.
          borderLeftColor: isLikely ? colors.tones.danger.border : colors.border,
          borderLeftWidth: isLikely ? 3 : StyleSheet.hairlineWidth,
        },
      ]}>
      <View style={styles.cardHead}>
        <ToneBadge label={match.confidence === 'likely' ? 'Likely match' : 'Possible match'} tone={match.confidence === 'likely' ? 'danger' : 'warning'} />
        {acknowledged ? <Text style={[styles.source, { color: colors.textMuted }]}>Acknowledged</Text> : null}
      </View>
      <Text style={[styles.source, { color: colors.textMuted }]}>
        {agencyLabel(recall)}
        {recall.date ? ` · Published ${formatShortDate(recall.date)}` : ''}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${asset.name}`}
        android_ripple={ripple}
        hitSlop={LINK_HIT_SLOP}
        onPress={() => router.push({ pathname: '/asset/[id]', params: { id: asset.id } })}>
        <Text style={[styles.itemName, { color: colors.text }]}>{asset.name}</Text>
      </Pressable>
      <Text style={[styles.title, { color: colors.text }]}>{recall.title}</Text>
      {recall.brand ? <Text style={[styles.line, { color: colors.textSecondary }]}>Brand: {recall.brand}</Text> : null}
      {model ? <Text style={[styles.line, { color: colors.textSecondary }]}>Model: {model}</Text> : null}
      {recall.hazard ? <Text style={[styles.line, { color: colors.textSecondary }]}>Hazard: {recall.hazard}</Text> : null}
      {recall.remedy ? <Text style={[styles.line, { color: colors.textSecondary }]}>Remedy: {recall.remedy}</Text> : null}
      <Text style={[styles.why, { color: colors.textMuted }]}>{match.reason}. Compare the notice with your item before acting.</Text>
      <View style={styles.actions}>
        {recall.url ? (
          <Pressable accessibilityRole="link" accessibilityLabel="Read the official notice" hitSlop={LINK_HIT_SLOP} onPress={() => void Linking.openURL(recall.url)}>
            <Text style={[styles.action, { color: colors.accent }]}>READ NOTICE</Text>
          </Pressable>
        ) : null}
        {acknowledged ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Got it: hide the alert for ${asset.name}`} hitSlop={LINK_HIT_SLOP} onPress={() => onAcknowledge(match)}>
            <Text style={[styles.action, { color: colors.accent }]}>GOT IT</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={`Not my item: hide this notice for ${asset.name}`} hitSlop={LINK_HIT_SLOP} onPress={() => onDismiss(match)}>
          <Text style={[styles.action, { color: colors.textSecondary }]}>NOT MY ITEM</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Items that public recall notices may concern, from agencies worldwide (OECD GlobalRecalls, EU Safety Gate, US CPSC,
 * Australia ACCC, UK OPSS, Health Canada, NZ Product Safety). Matching happens on this device from a saved list, so the
 * screen opens instantly and still works offline; the list refreshes quietly in the background.
 */
export default function RecallsScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { data, isLoading } = useOwnAssets();
  const watch = useRecallWatch(data ?? NO_ASSETS, true);
  const [now] = useState(() => Date.now());

  if (isLoading || !watch.ready) return <ActivityIndicator style={styles.screen} color={colors.accent} />;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={watch.checking} onRefresh={() => void watch.refresh()} tintColor={colors.accent} />}>
        <Text style={[styles.headline, { color: colors.text }]}>
          {watch.matches.length === 0 ? 'No matching recalls' : `${watch.matches.length} possible ${watch.matches.length === 1 ? 'recall' : 'recalls'}`}
        </Text>
        <Text style={[styles.status, { color: colors.textSecondary }]}>
          {watch.checking ? 'Checking the recall lists…' : describeChecked(watch.checkedAt, now)}
          {' · pull down to check again'}
        </Text>
        <Text style={[styles.status, { color: colors.textSecondary }]}>
          Worldwide coverage: the OECD GlobalRecalls portal (40+ countries), EU Safety Gate, US CPSC, Australia ACCC, UK OPSS, Health Canada and NZ Product Safety. Regista checks when you open the app and in the background, and alerts you to new matches.
        </Text>
        {watch.notice ? <Text style={[styles.notice, { color: colors.textSecondary, borderColor: colors.border }]}>{watch.notice}</Text> : null}

        {watch.matches.map((match) => (
          <MatchCard
            key={pairKey(match)}
            match={match}
            acknowledged={watch.acknowledged.has(pairKey(match))}
            onDismiss={(m) => void watch.dismiss(m)}
            onAcknowledge={(m) => void watch.acknowledge([m])}
          />
        ))}

        {watch.matches.length === 0 && !watch.checking ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            Regista compares the brand and model of each item with the latest notices. Items with a brand and model number match best.
          </Text>
        ) : null}
        <Text style={[styles.fine, { color: colors.textMuted }]}>
          Matching is automatic and can miss things or flag the wrong item. It is not a safety guarantee. Only the public notice lists are downloaded; nothing about your items is sent anywhere.
        </Text>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  headline: { ...Typography.heading, fontSize: 24 },
  status: { fontSize: 13, lineHeight: 18 },
  notice: { fontSize: 13, lineHeight: 18, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.two + 2 },
  card: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  source: { fontSize: 12 },
  itemName: { fontFamily: HEADING_FONT, fontSize: 17, lineHeight: 22 },
  title: { fontSize: 15, lineHeight: 21 },
  line: { fontSize: 13, lineHeight: 18 },
  why: { fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: Spacing.four, paddingTop: Spacing.two },
  action: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4 },
  empty: { fontSize: 14, lineHeight: 20 },
  fine: { fontSize: 12, lineHeight: 17 },
});

import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Card } from '@/components/Card';
import { InfoRow } from '@/components/InfoRow';
import { RedRule } from '@/components/RedRule';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, Typography, useTheme } from '@/core/theme';
import {
  getAppFirstOpenAt,
  getAppOpenDay,
  getAppOpenPingAt,
  getAppOpenPingStatus,
  getInstallId,
} from '@/db/repositories/preferences';

function shown(value: string | null): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

/** Development check: the local first-open time and the last anonymous ping. */
export function OpenTimestamps() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [firstOpen, setFirstOpen] = useState<string | null>(null);
  const [pingAt, setPingAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [installId, setInstallId] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      getAppFirstOpenAt(db),
      getAppOpenPingAt(db),
      getAppOpenPingStatus(db),
      getAppOpenDay(db),
      getInstallId(db),
    ]).then(([first, ping, pingStatus, openDay, id]) => {
      setFirstOpen(first);
      setPingAt(ping);
      setStatus(pingStatus);
      setDay(openDay);
      setInstallId(id);
    });
  }, [db]);

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Open timestamps</Text>
        <RedRule />
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Development only. The first open is saved on this phone before the anonymous ping is sent.
        </Text>
        <Card style={styles.card}>
          <InfoRow label="First open" value={shown(firstOpen)} />
          <InfoRow label="Last ping attempt" value={shown(pingAt)} />
          <InfoRow label="Ping status" value={status ?? 'Not recorded'} />
          <InfoRow label="Last successful day" value={day ?? 'Not recorded'} />
          <InfoRow label="Install id" value={installId ?? 'Not recorded'} />
        </Card>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  title: { ...Typography.heading, fontSize: 20 },
  body: { fontSize: 14, lineHeight: 20 },
  card: { gap: Spacing.two },
});

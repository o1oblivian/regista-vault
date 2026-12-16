import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SERIF_FONT, SIGNAL_RED, Spacing, Typography, useTheme } from '@/core/theme';
import { useKeptNoteSeen } from '@/db/hooks';
import { setKeptNoteSeen } from '@/db/repositories/preferences';
import { useAuth } from '@/features/auth/AuthContext';

import { keptWithItem } from '../keptWithItem';

/**
 * Shown once, on the screen after an item is saved. It names the record pack and the backup, then stays gone.
 * The first answer is kept for this visit, so marking it seen does not pull the card away while it is being read.
 */
export function KeptWithItem() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { status, user } = useAuth();
  const { data: seen } = useKeptNoteSeen();
  const [decision, setDecision] = useState<'pending' | 'show' | 'hide'>('pending');
  if (decision === 'pending' && seen !== undefined && status !== 'loading') {
    setDecision(seen ? 'hide' : 'show');
  }
  const signedIn = status === 'signedIn' && user !== null;

  useEffect(() => {
    if (decision === 'show') void setKeptNoteSeen(db);
  }, [db, decision]);

  if (decision !== 'show') return null;

  const note = keptWithItem(signedIn);

  return (
    <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
      <View style={[styles.rule, { backgroundColor: SIGNAL_RED }]} />
      <View style={styles.copy}>
        <Text style={[styles.kicker, { color: colors.textSecondary }]}>{note.kicker}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{note.title}</Text>
        {note.lines.map((line) => (
          <View key={line.index} style={styles.line}>
            <Text style={[styles.index, { color: SIGNAL_RED }]}>{line.index}</Text>
            <View style={styles.words}>
              <Text style={[styles.label, { color: colors.text }]}>{line.label}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{line.body}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth },
  rule: { width: 3 },
  copy: { flex: 1, padding: Spacing.three, gap: Spacing.three },
  kicker: { ...Typography.micro },
  title: { fontFamily: SERIF_FONT, fontSize: 22, lineHeight: 28 },
  line: { flexDirection: 'row', gap: Spacing.two },
  index: { ...Typography.micro, width: 28, paddingTop: 2 },
  words: { flex: 1, gap: 2 },
  label: { ...Typography.label },
  body: { fontSize: 14, lineHeight: 20 },
});

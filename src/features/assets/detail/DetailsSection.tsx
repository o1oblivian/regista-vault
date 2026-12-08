import { useSQLiteContext } from 'expo-sqlite';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { setItemFiling } from '@/db/repositories/assets';
import { RECORD_CLASS_LABELS, workUseOf } from '@/features/records/recordClass';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { RECORD_CLASSES, type Asset } from '@/types/asset';

import { Section } from './Section';

/**
 * What the item is, once: reference, serial, place and seller, then the specifications the owner recorded.
 * Anything not recorded is left out rather than listed as empty; the checklist already asks for what matters.
 * "Move to another file" re-files the item (Work, Personal, School / Kids, Collectible) in one tap.
 */
export function DetailsSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const rows: [string, string][] = [
    ['Reference', asset.modelNumber],
    ['Serial number', asset.serialNumber ?? ''],
    ['Location', asset.location],
    ['Bought from', asset.store ?? ''],
    ['Filed as', asset.recordClass ? RECORD_CLASS_LABELS[asset.recordClass] : 'Not filed'],
    ['Work use', asset.recordClass === 'work' ? `${workUseOf(asset)}%` : ''],
    ['Replacement cost', asset.replacementValue != null ? formatMoney(asset.replacementValue, asset.currency) : ''],
    ['Worth today (ACV)', asset.actualCashValue != null ? formatMoney(asset.actualCashValue, asset.currency) : ''],
    ...Object.entries(asset.specs),
  ];
  const filled = rows.filter(([, value]) => value.trim() !== '');

  const move = () =>
    Alert.alert('Move to another file', `Where does ${asset.name} belong?`, [
      ...RECORD_CLASSES.filter((value) => value !== asset.recordClass).map((value) => ({
        text: RECORD_CLASS_LABELS[value],
        onPress: () => {
          setItemFiling(db, asset.id, value).then(
            () => haptics.success(),
            (error: unknown) => Alert.alert('Could not move it', error instanceof Error ? error.message : String(error))
          );
        },
      })),
      ...(asset.recordClass
        ? [
            {
              text: 'Take out of every file',
              style: 'destructive' as const,
              onPress: () => void setItemFiling(db, asset.id, null),
            },
          ]
        : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return (
    <Section title="Details">
      {filled.map(([label, value]) => (
        <InfoRow key={label} label={label} value={value} />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Move to another file" onPress={move} hitSlop={8}>
        <Text style={[styles.move, { color: colors.accent }]}>MOVE TO ANOTHER FILE</Text>
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  move: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, paddingTop: 6 },
});

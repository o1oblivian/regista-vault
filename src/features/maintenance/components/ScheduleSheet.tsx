import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Control, Radius, Spacing, useTheme } from '@/core/theme';
import { useAssets } from '@/db/hooks';
import { ROUTINE_SERVICE_TITLE, scheduleMaintenance } from '@/db/repositories/maintenance';
import { CALIBRATION_TITLE, INSPECTION_TITLE } from '@/domain/assets/workRecord';
import { DEFAULT_TIME } from '@/domain/reminders/reminderSchedule';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { DateField } from '@/features/assets/form/components/DateField';
import { FormField } from '@/features/assets/form/components/FormField';
import { TimeField } from '@/features/reminders/components/TimeField';
import { isValidIsoDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import type { Asset } from '@/types/asset';

const KINDS = [
  { value: ROUTINE_SERVICE_TITLE, label: 'Routine service' },
  { value: CALIBRATION_TITLE, label: 'Calibration' },
  { value: INSPECTION_TITLE, label: 'Safety inspection' },
] as const;

type Kind = (typeof KINDS)[number]['value'];

const NO_ASSETS: Asset[] = [];

function intervalFrom(text: string): number | undefined | 'bad' {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (!/^[1-9]\d{0,3}$/.test(trimmed)) return 'bad';
  const days = Number(trimmed);
  return days >= 1 && days <= 3650 ? days : 'bad';
}

/** Pick an item already on record and put a routine service, calibration or safety inspection on the queue. */
export function ScheduleSheet({ onClose }: { onClose: () => void }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useAssets();
  const assets = useMemo(() => (data ?? NO_ASSETS).filter((asset) => !isVaultItem(asset)), [data]);
  const [query, setQuery] = useState('');
  const [assetId, setAssetId] = useState('');
  const [kind, setKind] = useState<Kind>(ROUTINE_SERVICE_TITLE);
  const [due, setDue] = useState(todayIso);
  const [time, setTime] = useState(DEFAULT_TIME);
  const [every, setEvery] = useState('');
  const [saving, setSaving] = useState(false);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle === '' ? assets : assets.filter((asset) => asset.name.toLowerCase().includes(needle));
    return list.slice(0, 12);
  }, [assets, query]);

  const interval = intervalFrom(every);
  const blocked = assetId === '' || !isValidIsoDate(due) || interval === 'bad';

  const save = async () => {
    if (interval === 'bad' || assetId === '' || !isValidIsoDate(due)) return;
    setSaving(true);
    try {
      await scheduleMaintenance(db, assetId, { title: kind, dueDate: due, dueTime: time, intervalDays: interval });
      onClose();
    } catch (error) {
      Alert.alert('Could not schedule', errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible title="Schedule" onClose={onClose}>
      {assets.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>Add an item first, then schedule its service from here.</Text>
      ) : (
        <>
          <FormField label="Item" value={query} onChangeText={setQuery} placeholder="Find an item" />
          <View style={styles.list}>
            {shown.map((asset) => {
              const selected = asset.id === assetId;
              return (
                <Pressable
                  key={asset.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setAssetId(asset.id)}
                  style={[styles.asset, { borderColor: selected ? colors.text : colors.border }]}>
                  <AssetPhoto uri={asset.photoUrl} style={styles.photo} />
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                    {asset.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <ChoiceChips options={KINDS} selected={kind} onSelect={setKind} wrap columns={2} />
          <DateField label="Due" value={due} onChange={setDue} />
          <FormField
            label="Every (days)"
            value={every}
            onChangeText={setEvery}
            keyboardType="number-pad"
            placeholder="180"
            error={interval === 'bad' ? 'Enter a number of days between 1 and 3650, or leave blank.' : undefined}
          />
          <TimeField label="Time" value={time} onChange={setTime} />
          <View style={styles.save}>
            <PrimaryButton label="Save" onPress={() => void save()} loading={saving} disabled={blocked} />
          </View>
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 15, lineHeight: 21 },
  list: { gap: Control.gap },
  asset: {
    minHeight: Control.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Control.gap,
    paddingHorizontal: Control.pad,
    borderWidth: 1,
  },
  photo: { width: Control.chip, height: Control.chip, borderRadius: Radius.chip },
  name: { flex: 1, fontSize: 15 },
  save: { marginTop: Spacing.two },
});

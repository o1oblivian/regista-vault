import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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

import { filterScheduleAssets, intervalFrom, showSchedulePicker } from '../logic/scheduleSheet';

const KINDS = [
  { value: ROUTINE_SERVICE_TITLE, label: 'Routine service' },
  { value: CALIBRATION_TITLE, label: 'Calibration' },
  { value: INSPECTION_TITLE, label: 'Safety inspection' },
] as const;

type Kind = (typeof KINDS)[number]['value'];

const NO_ASSETS: Asset[] = [];

/** Pick an item already on record and put a routine service, calibration or safety inspection on the queue. */
export function ScheduleSheet({ onClose }: { onClose: () => void }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useAssets();
  const assets = useMemo(() => (data ?? NO_ASSETS).filter((asset) => !isVaultItem(asset)), [data]);
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(true);
  const [assetId, setAssetId] = useState('');
  const [kind, setKind] = useState<Kind>(ROUTINE_SERVICE_TITLE);
  const [due, setDue] = useState(todayIso);
  const [time, setTime] = useState(DEFAULT_TIME);
  const [every, setEvery] = useState('');
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const intervalFocused = useRef(false);

  useEffect(() => {
    const subscription = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      if (intervalFocused.current) scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => subscription.remove();
  }, []);

  const shown = useMemo(() => filterScheduleAssets(assets, query), [assets, query]);
  const selectedAsset = useMemo(() => assets.find((asset) => asset.id === assetId), [assets, assetId]);
  const showPicker = showSchedulePicker(picking, selectedAsset);

  const interval = intervalFrom(every);
  const blocked = assetId === '' || !isValidIsoDate(due) || interval === 'bad';

  const chooseAsset = (asset: Asset) => {
    setAssetId(asset.id);
    setPicking(false);
  };

  const changeAsset = () => {
    setQuery('');
    setPicking(true);
  };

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
    <BottomSheet visible title="Schedule" onClose={onClose} scrollRef={scrollRef}>
      {assets.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>Add an item first, then schedule its service from here.</Text>
      ) : (
        <>
          {showPicker || !selectedAsset ? (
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
                      onPress={() => chooseAsset(asset)}
                      style={[styles.asset, { borderColor: selected ? colors.text : colors.border }]}>
                      <AssetPhoto uri={asset.photoUrl} style={styles.photo} />
                      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                        {asset.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Change item, ${selectedAsset.name}`}
              onPress={changeAsset}
              style={[styles.asset, styles.selected, { borderColor: colors.text }]}>
              <AssetPhoto uri={selectedAsset.photoUrl} style={styles.photo} />
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {selectedAsset.name}
              </Text>
              <Text style={[styles.change, { color: colors.accent }]}>Change</Text>
            </Pressable>
          )}
          <ChoiceChips options={KINDS} selected={kind} onSelect={setKind} wrap columns={2} />
          <DateField label="Due" value={due} onChange={setDue} />
          <FormField
            label="Every (days)"
            value={every}
            onChangeText={setEvery}
            onFocus={() => {
              intervalFocused.current = true;
            }}
            onBlur={() => {
              intervalFocused.current = false;
            }}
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
  selected: { paddingVertical: Spacing.one },
  change: { fontSize: 13, fontWeight: '600' },
  save: { marginTop: Spacing.two },
});

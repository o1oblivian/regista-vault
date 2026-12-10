import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { createDocument } from '@/db/repositories/documents';
import { SERVICE_KINDS, logServiceEntry, type ServiceKind } from '@/db/repositories/maintenance';
import { daysForDueDate, dueDateForDays } from '@/features/assets/detail/dueEntry';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { DateField } from '@/features/assets/form/components/DateField';
import { FormField } from '@/features/assets/form/components/FormField';
import { captureWithFeedback } from '@/features/media/acquireImage';
import { pickDocument } from '@/features/media/documents';
import { isValidIsoDate, todayIso } from '@/lib/dates';
import { formatBytes } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { parseMoneyInput } from '@/lib/money';
import { workAttachmentTitle } from '@/lib/workRecord';
import type { Asset } from '@/types/asset';

/** Days offered as one-tap choices for "next due", chosen for how trades and studios actually schedule checks. */
const NEXT_DUE_CHOICES = [
  { value: 91, label: '3 months' },
  { value: 182, label: '6 months' },
  { value: 365, label: '1 year' },
] as const;

const KIND_OPTIONS = SERVICE_KINDS.map((kind) => ({ value: kind, label: kind }));
const MAX_FILES = 6;

/** What to attach, said for the kind of work. */
const ATTACH_HINT: Record<ServiceKind, string> = {
  Service: 'The invoice or service record.',
  Calibration: 'The calibration certificate or report.',
  Inspection: 'The inspection report or certificate.',
  Repair: 'The repair receipt or invoice.',
};

interface AttachedFile {
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

/**
 * Log work that has been done in a few taps: what it was (service, calibration, inspection, repair), the day it was done,
 * an optional cost and note, the receipt or certificate, and when it is next due. It writes a dated record to the item's
 * history, files any attachments with the item's documents, and books the next one.
 */
export function LogServiceSheet({ asset, visible, onClose }: { asset: Asset; visible: boolean; onClose: () => void }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [today] = useState(todayIso);
  const [kind, setKind] = useState<ServiceKind>('Service');
  const [doneOn, setDoneOn] = useState(today);
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [due, setDue] = useState(() => {
    const starting = asset.maintenanceIntervalDays;
    return starting && starting > 0 ? dueDateForDays(todayIso(), starting) : '';
  });
  const [saving, setSaving] = useState(false);

  const parsedCost = cost.trim() === '' ? undefined : (parseMoneyInput(cost) ?? Number.NaN);
  const costError = parsedCost !== undefined && Number.isNaN(parsedCost) ? 'Enter an amount' : undefined;
  const doneError = !isValidIsoDate(doneOn) || doneOn > today ? 'Pick today or an earlier day' : undefined;
  // How many days after the day it was done the next one falls. Null when there is no next one, or the date is not usable.
  const days = due === '' || doneError ? null : daysForDueDate(doneOn, due);
  const dueError = due !== '' && !doneError && days === null ? 'Pick the day it was done or later, within 10 years' : undefined;
  const blocked = Boolean(costError || doneError || dueError);

  const changeDoneOn = (iso: string) => {
    // A next-due set by months or an interval keeps its length when the day it was done moves.
    if (days !== null && isValidIsoDate(iso)) setDue(dueDateForDays(iso, days));
    setDoneOn(iso);
  };

  const addFile = (file: AttachedFile | null) => {
    if (!file) return;
    if (files.length >= MAX_FILES) {
      Alert.alert('That is enough files', `Attach up to ${MAX_FILES} files to one piece of work.`);
      return;
    }
    haptics.select();
    setFiles((current) => [...current, file]);
  };
  const scan = async () => {
    const image = await captureWithFeedback('camera', { quality: 0.9 });
    if (image) addFile({ uri: image.uri, name: image.fileName ?? 'Scanned document', mimeType: image.mimeType, sizeBytes: image.sizeBytes });
  };
  const choosePhoto = async () => {
    const image = await captureWithFeedback('library', { quality: 0.9 });
    if (image) addFile({ uri: image.uri, name: image.fileName ?? 'Photo', mimeType: image.mimeType, sizeBytes: image.sizeBytes });
  };
  const chooseFile = async () => addFile(await pickDocument());

  const save = async () => {
    if (saving || blocked) return;
    setSaving(true);
    try {
      await logServiceEntry(db, asset.id, {
        title: kind,
        date: doneOn,
        cost: parsedCost,
        notes,
        nextDueInDays: days,
      });
    } catch (error) {
      Alert.alert('Could not log it', error instanceof Error ? error.message : String(error));
      setSaving(false);
      return;
    }

    // The work is on record. A file that fails is reported, and the rest still go in.
    let failed = 0;
    for (const [index, file] of files.entries()) {
      try {
        await createDocument(db, {
          assetId: asset.id,
          kind: 'other',
          title: workAttachmentTitle(kind, doneOn, index),
          fileUri: file.uri,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
        });
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) {
      haptics.error();
      Alert.alert(
        'Logged, but not every file was attached',
        `${failed} of ${files.length} ${files.length === 1 ? 'file' : 'files'} could not be saved. Add ${failed === 1 ? 'it' : 'them'} again from Documents.`
      );
    } else {
      haptics.success();
    }
    setSaving(false);
    onClose();
  };

  return (
    <BottomSheet visible={visible} title="Log work" onClose={onClose}>
      <ChoiceChips options={KIND_OPTIONS} selected={kind} onSelect={setKind} />

      <DateField label="Date done" value={doneOn} onChange={changeDoneOn} error={doneError} />
      <FormField
        label={`Cost (${asset.currency})`}
        value={cost}
        onChangeText={setCost}
        error={costError}
        keyboardType="decimal-pad"
        placeholder="0.00"
      />
      <FormField label="Note" value={notes} onChangeText={setNotes} multiline placeholder="Certificate number, what was replaced, who did it" />

      <View style={styles.block}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Attachments</Text>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{ATTACH_HINT[kind]}</Text>
        <View style={styles.sources}>
          <PrimaryButton label="Scan" variant="secondary" onPress={scan} style={styles.source} />
          <PrimaryButton label="Photos" variant="secondary" onPress={choosePhoto} style={styles.source} />
          <PrimaryButton label="Files" variant="secondary" onPress={chooseFile} style={styles.source} />
        </View>
        {files.map((file, index) => (
          <View key={`${file.uri}-${index}`} style={[styles.file, { borderColor: colors.border }]}>
            <SymbolView name={{ ios: 'paperclip', android: 'attach_file' }} tintColor={colors.textSecondary} size={16} />
            <Text numberOfLines={1} style={[styles.fileName, { color: colors.text }]}>
              {`${file.name}${file.sizeBytes ? ` · ${formatBytes(file.sizeBytes)}` : ''}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${file.name}`}
              hitSlop={10}
              onPress={() => setFiles((current) => current.filter((_, position) => position !== index))}
              style={styles.remove}>
              <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={14} />
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Next due</Text>
        <ChoiceChips
          options={NEXT_DUE_CHOICES}
          selected={NEXT_DUE_CHOICES.find((choice) => choice.value === days)?.value}
          onSelect={(choice) => setDue(dueDateForDays(isValidIsoDate(doneOn) ? doneOn : today, choice))}
        />
        <DateField label="Or pick a date" value={due} onChange={setDue} error={dueError} clearable />
      </View>

      <PrimaryButton label={`Log ${kind.toLowerCase()}`} onPress={() => void save()} loading={saving} disabled={blocked} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  label: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
  hint: { fontSize: 13, lineHeight: 18 },
  sources: { flexDirection: 'row', gap: Spacing.two },
  source: { flex: 1, minHeight: 40, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  file: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth, paddingLeft: Spacing.three, minHeight: 44 },
  fileName: { flex: 1, fontSize: 14 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

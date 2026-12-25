import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FactStrip } from '@/components/FactStrip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RedRule } from '@/components/RedRule';
import { Control, DISPLAY_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import type { PackClass } from '@/domain/records/recordClass';
import { FormField } from '@/features/assets/form/components/FormField';
import { askForReviewAfterExport } from '@/features/review/askForReview';
import { VaultLockedNote } from '@/features/vault/components/VaultLockedNote';
import { errorMessage } from '@/lib/errorMessage';
import { isFileOnDevice } from '@/lib/mediaStorage';
import { formatMoney } from '@/lib/money';
import {
  collectRecordsPack,
  previewRecordsPackPdf,
  shareAccountantSchedule,
  shareRecordsPackCsv,
} from '@/services/export/recordsPackService';
import type { Asset, VaultDocument } from '@/types/asset';

import { EXPORT_NOTICE } from '../disclaimers';
import { receiptRefsFor } from '../pack/packItems';

interface RecordsPackSheetProps {
  visible: boolean;
  onClose: () => void;
  /** The items the owner picked. */
  assets: readonly Asset[];
  documents: readonly VaultDocument[];
  /** The file the items come from. It names the exported files, so a forwarded schedule says what it holds. */
  recordClass: PackClass;
}

type Busy = 'preview' | 'csv' | 'schedule' | null;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** What an export does with a receipt it cannot find, for the confirmation below. */
const MISSING_OUTCOME = {
  pdf: 'will be missing from the PDF',
  schedule: 'will be listed in the schedule as missing and left out of its receipt counts',
  csv: 'will be listed in the CSV as missing and left out of its receipt count',
} as const;

/** Asks before exporting a pack that lacks receipt files the owner expects. Resolves true to carry on. */
function confirmMissingReceipts(failed: readonly { readError?: string }[], outcome: keyof typeof MISSING_OUTCOME): Promise<boolean> {
  const reason = failed.find((receipt) => receipt.readError)?.readError;
  return new Promise((resolve) => {
    Alert.alert(
      'Some receipts could not be added',
      `${plural(failed.length, 'receipt file', 'receipt files')} could not be found or read on this device, so ${
        failed.length === 1 ? 'it' : 'they'
      } ${MISSING_OUTCOME[outcome]}.${reason ? `\n\n${reason}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Export anyway', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

/**
 * The export sheet. It says what is in the pack. The PDF opens in the app to be read. Share and print
 * leave that preview open. The notice under the buttons is the mandatory record-keeping disclaimer.
 */
export function RecordsPackSheet({ visible, onClose, assets, documents, recordClass }: RecordsPackSheetProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [preparedFor, setPreparedFor] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const refs = assets.map((asset) => receiptRefsFor(asset, documents));
  // A receipt counts only when its file is really on this device, not just recorded.
  const hereRefs = refs.map((list) => list.filter((ref) => isFileOnDevice(ref.fileUri)));
  const withReceipt = hereRefs.filter((list) => list.length > 0).length;
  const withoutReceipt = assets.length - withReceipt;
  const missingFiles = refs.reduce((sum, list, index) => sum + list.length - (hereRefs[index]?.length ?? 0), 0);
  const withMissingOnly = refs.filter((list, index) => list.length > 0 && (hereRefs[index]?.length ?? 0) === 0).length;
  const unembeddable = hereRefs.reduce((sum, list) => sum + list.filter((ref) => ref.kind !== 'image').length, 0);
  const total = assets.reduce((sum, asset) => sum + asset.purchasePrice, 0);

  const run = async (kind: Exclude<Busy, null>) => {
    setBusy(kind);
    try {
      if (kind === 'schedule') {
        if (missingFiles > 0 && !(await confirmMissingReceipts(new Array(missingFiles).fill({}), 'schedule'))) return;
        await shareAccountantSchedule(assets, documents, db, recordClass);
        askForReviewAfterExport(db);
        return;
      }
      const pack = await collectRecordsPack(assets, documents);
      if (kind === 'preview') {
        const failed = pack.items.flatMap((item) => item.receipts).filter((receipt) => receipt.missing || (receipt.kind === 'image' && !receipt.dataUri));
        if (failed.length > 0 && !(await confirmMissingReceipts(failed, 'pdf'))) return;
        setPreviewOpen(true);
        const forwarded = await previewRecordsPackPdf(pack, preparedFor, recordClass).finally(() => setPreviewOpen(false));
        if (forwarded) askForReviewAfterExport(db);
        return;
      }
      if (pack.summary.missingFiles > 0 && !(await confirmMissingReceipts(new Array(pack.summary.missingFiles).fill({}), 'csv'))) return;
      await shareRecordsPackCsv(pack, recordClass);
      askForReviewAfterExport(db);
    } catch (error) {
      Alert.alert('Could not create the pack', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={visible && !previewOpen} animationType="slide" onRequestClose={busy ? undefined : onClose} presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={[styles.root, { backgroundColor: colors.background, paddingTop: Platform.OS === 'ios' ? Spacing.three : insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.top, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            Records pack
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} disabled={busy !== null} onPress={onClose}>
            <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={20} />
          </Pressable>
        </View>
        <RedRule style={styles.rule} />

        {/* The content starts below the header and never slides under it, so the title cannot overlap it. */}
        <ScrollView
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, Spacing.three) + Spacing.three }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={[styles.lede, { color: colors.text }]}>
            A schedule of the {plural(assets.length, 'item', 'items')} you picked, followed by their receipts and warranty cards at full size.
          </Text>

          <FactStrip
            facts={[
              { label: 'Items', value: String(assets.length) },
              { label: 'With a receipt', value: String(withReceipt) },
              { label: 'Price paid', value: formatMoney(total, currency, true) },
            ]}
          />

          {withoutReceipt - withMissingOnly > 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {plural(withoutReceipt - withMissingOnly, 'picked item has', 'picked items have')} no receipt on file. They are
              listed in the schedule without one.
            </Text>
          ) : null}
          {missingFiles > 0 ? (
            <Text style={[styles.note, { color: colors.danger }]}>
              {plural(missingFiles, 'receipt file is', 'receipt files are')} recorded but no longer on this device, so{' '}
              {missingFiles === 1 ? 'it' : 'they'} cannot go in the pack. Attach {missingFiles === 1 ? 'it' : 'them'} again
              from the item, then export.
            </Text>
          ) : null}
          {unembeddable > 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {plural(unembeddable, 'receipt is a PDF or unreadable file', 'receipts are PDFs or unreadable files')}. They
              are listed in the schedule but cannot be placed in the PDF, so send the originals separately.
            </Text>
          ) : null}

          <VaultLockedNote />

          <FormField
            label="Prepared for (optional)"
            value={preparedFor}
            onChangeText={setPreparedFor}
            autoCapitalize="words"
            placeholder="Your accountant or adviser"
          />

          <View style={styles.buttons}>
            <PrimaryButton
              label="Export Accountant Pack (Excel / Sheets)"
              onPress={() => {
                void run('schedule');
              }}
              loading={busy === 'schedule'}
              disabled={busy !== null || assets.length === 0}
            />
            <PrimaryButton
              label="Preview & export PDF"
              onPress={() => {
                void run('preview');
              }}
              loading={busy === 'preview'}
              disabled={busy !== null || assets.length === 0}
            />
            <PrimaryButton
              label="Share simple CSV"
              variant="secondary"
              onPress={() => {
                void run('csv');
              }}
              loading={busy === 'csv'}
              disabled={busy !== null || assets.length === 0}
            />
          </View>

          <Text style={[styles.notice, { color: colors.textMuted }]}>{EXPORT_NOTICE}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.four },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: Control.height,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 18, letterSpacing: 2, textTransform: 'uppercase' },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.three },
  content: { gap: Spacing.four },
  lede: { fontFamily: SERIF_FONT, fontSize: 20, lineHeight: 28 },
  note: { fontSize: 13, lineHeight: 19 },
  buttons: { gap: Spacing.two },
  notice: { fontSize: 11, lineHeight: 16 },
});

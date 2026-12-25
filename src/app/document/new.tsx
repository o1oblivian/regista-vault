import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SectionCard } from '@/components/SectionCard';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useAssets, useVaultEditingId } from '@/db/hooks';
import { createDocument } from '@/db/repositories/documents';
import { canEditItem } from '@/domain/vault/vaultPrivacy';
import { leaveAddFlow } from '@/features/add/addFlowNav';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { FormField } from '@/features/assets/form/components/FormField';
import { captureWithFeedback } from '@/features/media/acquireImage';
import { pickDocument } from '@/features/media/documents';
import { fileDocument } from '@/features/records/documentFiling';
import { BelongsToField } from '@/features/vault/components/BelongsToField';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { useSuggestedAsset } from '@/features/vault/useSuggestedAsset';
import { errorMessage } from '@/lib/errorMessage';
import { formatBytes } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { DOCUMENT_KINDS, type DocumentKind } from '@/types/asset';

interface SelectedFile {
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

const KIND_OPTIONS = DOCUMENT_KINDS.map((value) => ({ value, label: DOCUMENT_KIND_LABELS[value] }));
const UNLINKED = 'none';
const SCANNED_TITLE = 'Scanned invoice';

/** Set when the shutter's Scan Invoice flow has already captured the image. */
type NewDocumentParams = {
  assetId?: string;
  fileUri?: string;
  mimeType?: string;
  sizeBytes?: string;
  kind?: string;
  /** `add` when opened from the Add screen, which saving closes along with this form. */
  from?: string;
};

function fileFromParams({ fileUri, mimeType, sizeBytes }: NewDocumentParams): SelectedFile | null {
  if (!fileUri) return null;
  return { uri: fileUri, name: SCANNED_TITLE, mimeType, sizeBytes: sizeBytes ? Number(sizeBytes) : undefined };
}

function stripExtension(name: string): string {
  return name.replace(/\.[a-z0-9]{2,5}$/i, '');
}

/** Adds a file to the vault from the camera, the photo library or Files, optionally linked to an item. */
export default function NewDocumentScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const params = useLocalSearchParams<NewDocumentParams>();
  const { data: assets } = useAssets();
  const editingId = useVaultEditingId();

  const [file, setFile] = useState<SelectedFile | null>(() => fileFromParams(params));
  const [title, setTitle] = useState(() => (params.fileUri ? SCANNED_TITLE : ''));
  const [kind, setKind] = useState<DocumentKind>(
    () => DOCUMENT_KINDS.find((item) => item === params.kind) ?? 'other'
  );
  const [assetId, setAssetId] = useState(params.assetId ?? UNLINKED);
  const [saving, setSaving] = useState<'close' | 'another' | null>(null);
  /** Documents filed so far on this screen, and the title of the latest, for the confirmation. */
  const [savedCount, setSavedCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // A Luxury item takes new papers only while it is open from inside the Vault.
  const itemList = useMemo(() => (assets ?? []).filter((asset) => canEditItem(asset, editingId)), [assets, editingId]);
  const suggestion = useSuggestedAsset(file?.uri ?? null, file?.mimeType, itemList);

  const select = (selected: SelectedFile | null) => {
    if (!selected) return;
    setNotice(null);
    setFile(selected);
    if (title.trim() === '') setTitle(stripExtension(selected.name));
  };

  const takePhoto = async () => {
    const image = await captureWithFeedback('camera', { quality: 0.9 });
    if (image) select({ uri: image.uri, name: image.fileName ?? 'Scanned document', mimeType: image.mimeType, sizeBytes: image.sizeBytes });
  };

  const choosePhoto = async () => {
    const image = await captureWithFeedback('library', { quality: 0.9 });
    if (image) select({ uri: image.uri, name: image.fileName ?? 'Photo', mimeType: image.mimeType, sizeBytes: image.sizeBytes });
  };

  const choosePdfOrFile = async () => select(await pickDocument());

  const leave = () => {
    if (params.from === 'add') leaveAddFlow(router);
    else router.back();
  };

  /** Files the document. Returns what was saved, or null when it failed (the owner has been told). */
  const persist = async (): Promise<string | null> => {
    if (!file) return null;
    const savedTitle = title.trim() || stripExtension(file.name);
    try {
      await createDocument(db, {
        assetId: assetId === UNLINKED ? undefined : assetId,
        kind,
        title: savedTitle,
        fileUri: file.uri,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      });
      return savedTitle;
    } catch (error) {
      Alert.alert('Could not save document', errorMessage(error));
      return null;
    }
  };

  const save = async () => {
    setSaving('close');
    if ((await persist()) !== null) leave();
    else setSaving(null);
  };

  /**
   * Files this one and clears the file, type and title for the next, keeping the linked item. The item lives only in
   * this screen's state, so closing the screen drops it and the next Add document starts unlinked.
   */
  const saveAndAddAnother = async () => {
    setSaving('another');
    const savedTitle = await persist();
    setSaving(null);
    if (savedTitle === null) return;
    haptics.success();
    setFile(null);
    setTitle('');
    setKind('other');
    setSavedCount((count) => count + 1);
    setNotice(savedTitle);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const filing = fileDocument({ kind }, itemList.find((asset) => asset.id === assetId));
  const linkedItem = itemList.find((asset) => asset.id === assetId);

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          title: 'Add document',
          headerLeft: () =>
            savedCount > 0 ? <HeaderTextButton label="Done" onPress={leave} /> : <HeaderTextButton label="Cancel" onPress={router.back} />,
        }}
      />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {notice !== null ? (
            <View style={[styles.notice, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]} accessibilityLiveRegion="polite">
              <Text style={[styles.noticeTitle, { color: colors.text }]} numberOfLines={2}>
                {`Saved “${notice}”`}
              </Text>
              <Text style={[styles.noticeBody, { color: colors.textSecondary }]}>
                {linkedItem
                  ? `Still linked to ${linkedItem.name}. Add the next file, or tap Done.`
                  : 'Add the next file, or tap Done.'}
              </Text>
            </View>
          ) : null}
          <SectionCard title="File">
            <View style={styles.sources}>
              <PrimaryButton label="Scan" variant="secondary" onPress={takePhoto} style={styles.source} />
              <PrimaryButton label="Photos" variant="secondary" onPress={choosePhoto} style={styles.source} />
              <PrimaryButton label="Files" variant="secondary" onPress={choosePdfOrFile} style={styles.source} />
            </View>
            {file ? (
              <Text style={[styles.fileInfo, { color: colors.text }]} numberOfLines={1}>
                {`${file.name}${file.sizeBytes ? ` · ${formatBytes(file.sizeBytes)}` : ''}`}
              </Text>
            ) : null}
          </SectionCard>

          <SectionCard title="Type">
            <ChoiceChips options={KIND_OPTIONS} selected={kind} onSelect={setKind} scrollable />
          </SectionCard>

          <FormField label="Title" value={title} onChangeText={setTitle} placeholder="Name this document" />

          <SectionCard title="Belongs to">
            <BelongsToField
              assets={itemList}
              value={assetId === UNLINKED ? null : assetId}
              onChange={(next) => setAssetId(next ?? UNLINKED)}
              suggestion={suggestion}
            />
            <Text style={[styles.filing, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
              {filing.hint}
            </Text>
          </SectionCard>

          <View style={styles.actions}>
            <PrimaryButton label="Save to Vault" onPress={save} loading={saving === 'close'} disabled={!file || saving !== null} />
            {linkedItem ? (
              <PrimaryButton
                label="Save & add another"
                variant="secondary"
                onPress={saveAndAddAnother}
                loading={saving === 'another'}
                disabled={!file || saving !== null}
              />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  sources: { flexDirection: 'row', gap: Spacing.two },
  source: { flex: 1, paddingHorizontal: Spacing.two },
  fileInfo: { fontSize: 13 },
  filing: { fontSize: 13, lineHeight: 19 },
  actions: { gap: Spacing.two },
  notice: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: 4 },
  noticeTitle: { fontSize: 15, fontWeight: '600' },
  noticeBody: { fontSize: 13, lineHeight: 19 },
});

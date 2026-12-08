import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { PrimaryButton } from '@/components/primary-button';
import { SectionCard } from '@/components/SectionCard';
import { ThemedView } from '@/components/themed-view';
import { Spacing, useTheme } from '@/core/theme';
import { useAssets } from '@/db/hooks';
import { createDocument } from '@/db/repositories/documents';
import { leaveAddFlow } from '@/features/add/addFlowNav';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { FormField } from '@/features/assets/form/components/FormField';
import { captureWithFeedback } from '@/features/media/acquireImage';
import { pickDocument } from '@/features/media/documents';
import { fileDocument } from '@/features/records/documentFiling';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { formatBytes } from '@/lib/format';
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

  const [file, setFile] = useState<SelectedFile | null>(() => fileFromParams(params));
  const [title, setTitle] = useState(() => (params.fileUri ? SCANNED_TITLE : ''));
  const [kind, setKind] = useState<DocumentKind>(
    () => DOCUMENT_KINDS.find((item) => item === params.kind) ?? 'other'
  );
  const [assetId, setAssetId] = useState(params.assetId ?? UNLINKED);
  const [isSaving, setIsSaving] = useState(false);

  const select = (selected: SelectedFile | null) => {
    if (!selected) return;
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

  const save = async () => {
    if (!file) return;
    setIsSaving(true);
    try {
      await createDocument(db, {
        assetId: assetId === UNLINKED ? undefined : assetId,
        kind,
        title: title.trim() || stripExtension(file.name),
        fileUri: file.uri,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      });
      if (params.from === 'add') leaveAddFlow(router);
      else router.back();
    } catch (error) {
      Alert.alert('Could not save document', error instanceof Error ? error.message : String(error));
      setIsSaving(false);
    }
  };

  const filing = fileDocument({ kind }, (assets ?? []).find((asset) => asset.id === assetId));

  const assetOptions = [
    { value: UNLINKED, label: 'None' },
    ...(assets ?? []).map((asset) => ({ value: asset.id, label: asset.name })),
  ];

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Add document', headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} /> }}
      />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
            <ChoiceChips options={assetOptions} selected={assetId} onSelect={setAssetId} scrollable />
            <Text style={[styles.filing, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
              {filing.hint}
            </Text>
          </SectionCard>

          <PrimaryButton label="Save to Vault" onPress={save} loading={isSaving} disabled={!file} />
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
});

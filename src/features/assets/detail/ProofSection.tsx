import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { Control, useTheme } from '@/core/theme';
import { useAssetDocuments, useCanEditItem } from '@/db/hooks';
import { previewKind } from '@/features/media/documentPreview';
import { shareDocument } from '@/features/media/documents';
import { printDocument } from '@/features/media/printDocument';
import { DocumentLightbox } from '@/features/vault/components/DocumentLightbox';
import { openDocument } from '@/features/vault/openDocument';
import { haptics } from '@/lib/haptics';
import type { Asset, VaultDocument } from '@/types/asset';

import { ClaimReadyCelebration } from '../components/ClaimReadyCelebration';
import { entryForProof, resolveProofDestination } from '../logic/proofDestination';
import { computeProofScore, didReachClaimReady, type ProofItemKey, type ProofTier } from '../logic/proofScore';
import { openProofEntry } from './openProofEntry';
import { Section } from './Section';

const NO_DOCUMENTS: VaultDocument[] = [];

/** The checklist's original marks, at their original 18px: a ticked circle in the text colour, or an empty muted one. */
function ProofBadge({ isDone }: { isDone: boolean }) {
  const colors = useTheme();
  return (
    <SymbolView
      name={
        isDone
          ? { ios: 'checkmark.circle.fill', android: 'check_circle' }
          : { ios: 'circle', android: 'radio_button_unchecked' }
      }
      tintColor={isDone ? colors.text : colors.textMuted}
      size={18}
    />
  );
}

/**
 * What is on file and what is missing, as one line plus the checklist. Every row opens the exact place to view, replace
 * or add that proof: the filed document or Add document with its type chosen, or Edit item on the serial, provider
 * or photo.
 */
export function ProofSection({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const ripple = useRipple();
  const canEdit = useCanEditItem(asset);
  const { data } = useAssetDocuments(asset.id);
  const documents = data ?? NO_DOCUMENTS;
  const proof = useMemo(() => computeProofScore(asset, documents), [asset, documents]);
  const [isOpen, setIsOpen] = useState(false);
  const [receiptView, setReceiptView] = useState<VaultDocument | null>(null);

  // Celebrate when this item becomes claim-ready while it is open. Nothing is recorded until the documents
  // have loaded, otherwise an already-complete item would look like it had just crossed the line.
  const previousTier = useRef<ProofTier | undefined>(undefined);
  const [isCelebrating, setIsCelebrating] = useState(false);
  useEffect(() => {
    if (data === undefined) return;
    if (didReachClaimReady(previousTier.current, proof.tier)) setIsCelebrating(true);
    previousTier.current = proof.tier;
  }, [data, proof.tier]);
  const stopCelebrating = useCallback(() => setIsCelebrating(false), []);

  /** With no editing allowed, a row still opens a file that is there, and does nothing else. */
  const canGo = (key: ProofItemKey) => {
    if (canEdit) return true;
    const destination = resolveProofDestination(key, asset, documents);
    if (destination.to !== 'document' && destination.to !== 'receipt-file') return false;
    return previewKind(destination.document.fileUri, destination.document.mimeType) !== 'missing';
  };

  const go = (key: ProofItemKey) => {
    if (!canGo(key)) return;
    haptics.tap();
    const destination = resolveProofDestination(key, asset, documents);
    if (destination.to === 'document' || destination.to === 'receipt-file') {
      const { document } = destination;
      // A document whose file has gone cannot be viewed; send the owner to upload it again.
      if (previewKind(document.fileUri, document.mimeType) === 'missing') {
        openProofEntry(asset.id, entryForProof(key));
      } else if (destination.to === 'receipt-file') {
        setReceiptView(document);
      } else {
        openDocument(document);
      }
      return;
    }
    openProofEntry(asset.id, destination);
  };

  return (
    <Section title="Proof" action={{ label: isOpen ? 'Hide' : 'Checklist', onPress: () => setIsOpen((open) => !open) }}>
      {proof.next ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={proof.next.hint}
          disabled={!canGo(proof.next.key)}
          android_ripple={ripple}
          onPress={() => proof.next && go(proof.next.key)}
          style={({ pressed }) => [styles.next, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.nextText, { color: colors.text }]}>{proof.next.hint}</Text>
        </Pressable>
      ) : (
        <Text style={[styles.done, { color: colors.textSecondary }]}>
          Everything an insurer or buyer asks for is on file.
        </Text>
      )}

      {isOpen ? (
        <View>
          {proof.items.map((item) => {
            const opensField = item.key === 'serial' || item.key === 'provider' || item.key === 'photo';
            const opens = canGo(item.key);
            const status = item.isDone ? 'On file' : canEdit ? 'Add' : 'Missing';
            const action = item.isDone ? (opensField ? 'Opens Edit item.' : 'Opens it.') : opensField ? 'Opens Edit item.' : 'Opens Add document.';
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.label}, ${item.isDone ? 'on file' : 'missing'}.${opens ? ` ${action}` : ''}`}
                disabled={!opens}
                android_ripple={ripple}
                onPress={() => go(item.key)}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
                <ProofBadge isDone={item.isDone} />
                <Text style={[styles.label, { color: item.isDone ? colors.text : colors.textSecondary }]}>{item.label}</Text>
                <Text style={[styles.status, { color: colors.textMuted }]}>{status}</Text>
                {opens ? (
                  <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={11} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {receiptView ? (
        <Modal visible animationType="fade" onRequestClose={() => setReceiptView(null)}>
          <DocumentLightbox
            document={receiptView}
            onClose={() => setReceiptView(null)}
            onShare={() => void shareDocument(receiptView.fileUri, receiptView.mimeType)}
            onPrint={() => void printDocument(receiptView.fileUri, receiptView.mimeType)}
            onDelete={
              canEdit
                ? () => {
                    setReceiptView(null);
                    Alert.alert('Replace this receipt from Documents.', 'Choose Add, then Replace receipt, to file a new one.');
                  }
                : undefined
            }
          />
        </Modal>
      ) : null}
      <ClaimReadyCelebration visible={isCelebrating} itemName={asset.name} onDone={stopCelebrating} />
    </Section>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Control.pad, minHeight: Control.height },
  nextText: { flex: 1, fontSize: 15, fontWeight: '500' },
  done: { fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Control.pad, minHeight: Control.height },
  label: { flex: 1, fontSize: 14 },
  status: { fontSize: 13 },
});

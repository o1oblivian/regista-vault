import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAssetDocuments } from '@/db/hooks';
import { haptics } from '@/lib/haptics';
import type { Asset, VaultDocument } from '@/types/asset';

import { ClaimReadyCelebration } from '../components/ClaimReadyCelebration';
import { focusForProofPrompt } from '../form/editFocus';
import { computeProofScore, didReachClaimReady, type ProofTier } from '../logic/proofScore';
import { Section } from './Section';
import { useProofActions } from './useProofActions';

const NO_DOCUMENTS: VaultDocument[] = [];

/**
 * What is still missing, as one line. The serial and the warranty provider open Edit.
 * Photos are added only from Edit item. Receipts, warranty cards and manuals are filed from Documents.
 */
export function ProofSection({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const { data } = useAssetDocuments(asset.id);
  const actions = useProofActions(asset);
  const proof = useMemo(() => computeProofScore(asset, data ?? NO_DOCUMENTS), [asset, data]);
  const [isOpen, setIsOpen] = useState(false);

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

  const openEdit = (key: 'serial' | 'provider') => {
    haptics.tap();
    actions.editDetails(focusForProofPrompt(key));
  };

  return (
    <Section title="Proof" action={{ label: isOpen ? 'Hide' : 'Checklist', onPress: () => setIsOpen((open) => !open) }}>
      {proof.next ? (
        proof.next.key === 'serial' || proof.next.key === 'provider' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${proof.next.hint} Adds ${proof.next.points} points.`}
            onPress={() => openEdit(proof.next && proof.next.key === 'serial' ? 'serial' : 'provider')}
            style={({ pressed }) => [styles.next, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[styles.nextText, { color: colors.text }]}>{proof.next.hint}</Text>
            <Text style={[styles.points, { color: colors.textSecondary }]}>{`+${proof.next.points}`}</Text>
          </Pressable>
        ) : (
          <View style={styles.next}>
            <Text style={[styles.nextText, { color: colors.text }]}>
              {proof.next.key === 'photo' ? 'Add a photo in Edit.' : proof.next.hint}
            </Text>
            <Text style={[styles.points, { color: colors.textSecondary }]}>{`+${proof.next.points}`}</Text>
          </View>
        )
      ) : (
        <Text style={[styles.done, { color: colors.textSecondary }]}>
          Everything an insurer or buyer asks for is on file.
        </Text>
      )}

      {isOpen ? (
        <View>
          {proof.items.map((item) => {
            const toEdit = !item.isDone && (item.key === 'serial' || item.key === 'provider');
            const status = item.isDone ? 'On file' : toEdit ? 'Edit' : `+${item.points}`;
            const row = (
              <>
                <SymbolView
                  name={
                    item.isDone
                      ? { ios: 'checkmark.circle.fill', android: 'check_circle' }
                      : { ios: 'circle', android: 'radio_button_unchecked' }
                  }
                  tintColor={item.isDone ? colors.text : colors.textMuted}
                  size={18}
                />
                <Text style={[styles.label, { color: item.isDone ? colors.text : colors.textSecondary }]}>{item.label}</Text>
                <Text style={[styles.status, { color: colors.textMuted }]}>{status}</Text>
              </>
            );
            return toEdit ? (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.label}, missing. Opens Edit.`}
                onPress={() => openEdit(item.key === 'serial' ? 'serial' : 'provider')}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
                {row}
              </Pressable>
            ) : (
              <View key={item.key} accessibilityLabel={item.isDone ? `${item.label}, on file` : `${item.label}, not on file`} style={styles.row}>
                {row}
              </View>
            );
          })}
        </View>
      ) : null}
      <ClaimReadyCelebration visible={isCelebrating} itemName={asset.name} onDone={stopCelebrating} />
    </Section>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 },
  nextText: { flex: 1, fontSize: 15, fontWeight: '500' },
  points: { fontSize: 14, fontVariant: ['tabular-nums'] },
  done: { fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  label: { flex: 1, fontSize: 14 },
  status: { fontSize: 13 },
});

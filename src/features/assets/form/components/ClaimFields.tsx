import { StyleSheet, Switch, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { taxRegionFor } from '@/domain/tax/taxRegions';

import type { RecordClass } from '@/types/asset';

import { claimHint, claimUseCopy, claimableInfo } from '../fieldInfo';
import { FormField } from './FormField';
import { InfoButton } from './InfoButton';

interface ClaimFieldsProps {
  /** The country whose tax applies, as a currency code. Names the tax in the hint. */
  regionCode: string;
  /** The file the record is in. A School / Kids record is worded for family claims, every other for work ones. */
  recordClass: RecordClass | '';
  claimable: boolean;
  onClaimable: (on: boolean) => void;
  /** The share of use, as typed. */
  usePct: string;
  onUsePct: (value: string) => void;
  usePctError?: string;
  /** The record is filed as Work or School / Kids, so its share of use is asked for even when it is not marked claimable. */
  askUse: boolean;
}

/**
 * "Tax deductible / claimable": the owner's own mark that they intend to claim the item, with the share of use
 * that counts. Off by default and never required. Regista does not decide what can be claimed.
 */
export function ClaimFields({ regionCode, recordClass, claimable, onClaimable, usePct, onUsePct, usePctError, askUse }: ClaimFieldsProps) {
  const colors = useTheme();
  const tax = taxRegionFor(regionCode).name;
  const useCopy = claimUseCopy(recordClass);
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.textSecondary }]}>Tax deductible / claimable</Text>
            <InfoButton info={claimableInfo(regionCode, recordClass)} label="About tax deductible or claimable" />
          </View>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>{claimHint(recordClass, tax)}</Text>
        </View>
        <Switch
          accessibilityLabel="Tax deductible or claimable"
          value={claimable}
          onValueChange={onClaimable}
          trackColor={{ true: colors.accent }}
        />
      </View>
      {claimable || askUse ? (
        <FormField
          label={useCopy.label}
          value={usePct}
          onChangeText={onUsePct}
          error={usePctError}
          keyboardType="number-pad"
          placeholder="100"
          info={useCopy.info}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.one },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  hint: { fontSize: 13, lineHeight: 18 },
});

import { StyleSheet, Switch, Text, View } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';
import { taxRegionFor } from '@/features/tax/taxRegions';

import { claimableInfo } from '../fieldInfo';
import { FormField } from './FormField';
import { InfoButton } from './InfoButton';

interface ClaimFieldsProps {
  /** The country whose tax applies, as a currency code. Names the tax in the hint. */
  regionCode: string;
  claimable: boolean;
  onClaimable: (on: boolean) => void;
  /** Business use, as typed. */
  usePct: string;
  onUsePct: (value: string) => void;
  usePctError?: string;
  /** The record is filed as Work, so its business use is asked for even when it is not marked claimable. */
  askUse: boolean;
}

/**
 * "Tax deductible / claimable": the owner's own mark that they intend to claim the item, with the share of use
 * that is for business. Off by default and never required. Regista does not decide what can be claimed.
 */
export function ClaimFields({ regionCode, claimable, onClaimable, usePct, onUsePct, usePctError, askUse }: ClaimFieldsProps) {
  const colors = useTheme();
  const tax = taxRegionFor(regionCode).name;
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]}>Tax deductible / claimable</Text>
            <InfoButton info={claimableInfo(regionCode)} label="About tax deductible or claimable" />
          </View>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Turn on if you plan to claim this item, or the {tax} on it, as a business or work expense.
          </Text>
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
          label="Business use (%)"
          value={usePct}
          onChangeText={onUsePct}
          error={usePctError}
          keyboardType="number-pad"
          placeholder="100"
          info={{
            title: 'Business use',
            message:
              'The share of this item that is used for work or business, as a whole number from 1 to 100. Use 100 when it is all for work, and a lower number when you also use it personally. Your accountant decides how it applies.',
          }}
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
  title: { fontSize: 16 },
  hint: { fontSize: 13, lineHeight: 18 },
});

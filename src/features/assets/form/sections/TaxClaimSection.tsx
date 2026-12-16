import { Text } from 'react-native';

import { Disclosure } from '@/components/Disclosure';
import { useTheme } from '@/core/theme';
import { categoryForFiling, filingLedger, recordChoices, type AccountType } from '@/domain/account/accountType';
import { isPackClass } from '@/domain/records/recordClass';
import { suggestedTaxAmount } from '@/domain/tax/taxAmount';
import type { RecordClass } from '@/types/asset';

import { ClaimFields } from '../components/ClaimFields';
import { FilingField } from '../components/FilingField';
import { FormField } from '../components/FormField';
import { PriceTaxFields } from '../components/PriceTaxFields';
import { editFocusOpens } from '../editFocus';
import { formTaxCode } from '../fieldInfo';
import { taxAndClaimSummary } from '../formSummaries';
import type { PriceTaxMode } from '../formValues';
import { FocusAnchor } from '../useEditFocus';
import { sectionStyles as styles, type SectionProps } from './sectionShared';

/** Tax, how the item is filed, whether it can be claimed, and what it would cost to replace. */
export function TaxClaimSection({
  form,
  focus,
  targeting,
  account,
  initialRecordClass,
}: SectionProps & { account: AccountType; initialRecordClass: RecordClass | '' }) {
  const colors = useTheme();
  const { values, errors, setValue } = form;
  const opened = editFocusOpens(focus);
  return (
    <FocusAnchor name="tax" active={focus === 'tax'} handles={targeting}>
      <Disclosure
        title="Tax & claim"
        summary={taxAndClaimSummary(values)}
        defaultOpen={opened.tax}
        forceOpen={
          errors.gstPaid !== undefined ||
          errors.workUsePct !== undefined ||
          errors.recordClass !== undefined ||
          errors.replacementValue !== undefined ||
          errors.actualCashValue !== undefined
        }>
        <PriceTaxFields
          currency={values.currency}
          taxRegion={values.taxRegion}
          onTaxRegion={(code) => setValue('taxRegion', code)}
          gstPaid={values.gstPaid}
          onGst={(text) => setValue('gstPaid', text)}
          gstError={errors.gstPaid}
          priceTax={values.priceTax}
          onTaxMode={(mode: PriceTaxMode) => {
            setValue('priceTax', mode);
            if (mode === 'hidden') {
              setValue('gstPaid', '');
              return;
            }
            const next = suggestedTaxAmount(values.purchasePrice, mode, formTaxCode(values.currency, values.taxRegion));
            if (next !== null) setValue('gstPaid', next);
          }}
        />
        <FilingField
          regionCode={formTaxCode(values.currency, values.taxRegion)}
          options={recordChoices(account, initialRecordClass)}
          selected={values.recordClass === '' ? undefined : values.recordClass}
          onSelect={(c) => {
            setValue('recordClass', c);
            const moved = categoryForFiling(values.category, filingLedger(account, c));
            if (moved !== values.category) setValue('category', moved);
            if (!isPackClass(c)) setValue('taxClaimable', false);
            else if (c === 'work' && values.recordClass !== 'work') setValue('taxClaimable', true);
          }}
          error={errors.recordClass}
        />
        <ClaimFields
          regionCode={formTaxCode(values.currency, values.taxRegion)}
          recordClass={values.recordClass}
          claimable={values.taxClaimable}
          onClaimable={(on) => setValue('taxClaimable', on)}
          usePct={values.workUsePct}
          onUsePct={(t) => setValue('workUsePct', t)}
          usePctError={errors.workUsePct}
          askUse={isPackClass(values.recordClass)}
        />
        <FormField label={`Replacement cost today (${values.currency})`} value={values.replacementValue} onChangeText={(t) => setValue('replacementValue', t)} error={errors.replacementValue} keyboardType="decimal-pad" />
        <FormField label={`Worth today, actual cash value (${values.currency})`} value={values.actualCashValue} onChangeText={(t) => setValue('actualCashValue', t)} error={errors.actualCashValue} keyboardType="decimal-pad" />
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Insurers ask what it would cost to replace this and what it is worth now. Left blank, claim exports show a marked estimate, not an appraisal.
        </Text>
      </Disclosure>
    </FocusAnchor>
  );
}

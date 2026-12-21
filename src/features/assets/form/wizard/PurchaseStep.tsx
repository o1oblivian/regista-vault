import { View } from 'react-native';

import { useTaxRateOverrides } from '@/db/hooks';
import { categoryForFiling, filingLedger, recordChoices, type AccountType } from '@/domain/account/accountType';
import { isPackClass } from '@/domain/records/recordClass';
import { suggestedTaxAmount, suggestionRate } from '@/domain/tax/taxAmount';
import { parseTaxRate } from '@/domain/tax/taxPresets';
import type { RecordClass } from '@/types/asset';

import { ClaimFields } from '../components/ClaimFields';
import { FilingField } from '../components/FilingField';
import { PriceTaxFields } from '../components/PriceTaxFields';
import { StoreField } from '../components/StoreField';
import { formTaxCode, purchasedFromInfo } from '../fieldInfo';
import type { PriceTaxMode } from '../formValues';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

interface PurchaseStepProps {
  form: AssetFormState;
  account: AccountType;
  /** The filing the item had when the form opened, which stays offered even if the plan no longer files it. */
  initialRecordClass: RecordClass | '';
  /** What the filing chips show. A Commercial plan starts on Work and can still be changed. */
  filedAs: RecordClass | '';
  onChooseTax: (mode: PriceTaxMode) => void;
}

/** Step three: what it cost, where it was bought, and how it is filed for tax. */
export function PurchaseStep({ form, account, initialRecordClass, filedAs, onChooseTax }: PurchaseStepProps) {
  const { values, errors, setValue } = form;
  const { data: rateOverrides } = useTaxRateOverrides();
  const taxCode = formTaxCode(values.currency, values.taxRegion);
  return (
    <View style={styles.block}>
      <PriceTaxFields
        currency={values.currency}
        price={values.purchasePrice}
        onPrice={(text) => {
          setValue('purchasePrice', text);
          const rate = suggestionRate(values.taxRate, taxCode, rateOverrides ?? {});
          if (rate === null) return;
          const next = suggestedTaxAmount(text, values.priceTax, taxCode, rate);
          if (next !== null) setValue('gstPaid', next);
        }}
        priceError={errors.purchasePrice}
        taxRegion={values.taxRegion}
        onTaxRegion={(code) => setValue('taxRegion', code)}
        gstPaid={values.gstPaid}
        onGst={(text) => setValue('gstPaid', text)}
        gstError={errors.gstPaid}
        taxRate={values.taxRate}
        onTaxRate={(text) => {
          setValue('taxRate', text);
          const rate = parseTaxRate(text);
          if (rate === null) return;
          const next = suggestedTaxAmount(values.purchasePrice, values.priceTax, taxCode, rate);
          if (next !== null) setValue('gstPaid', next);
        }}
        rateError={errors.taxRate}
        priceTax={values.priceTax}
        onTaxMode={onChooseTax}
        allowRegionChange={false}
        allowHidden={false}
      />
      <StoreField
        store={values.store}
        specs={values.specs}
        onStore={(text) => setValue('store', text)}
        onSpecs={(specs) => setValue('specs', specs)}
        info={purchasedFromInfo(taxCode)}
      />
      <FilingField
        regionCode={taxCode}
        options={recordChoices(account, initialRecordClass)}
        selected={filedAs === '' ? undefined : filedAs}
        onSelect={(record) => {
          setValue('recordClass', record);
          const moved = categoryForFiling(values.category, filingLedger(account, record));
          if (moved !== values.category) setValue('category', moved);
          // Work starts claimable. Another filing clears that mark. Choosing Work again leaves an explicit off as it is.
          if (!isPackClass(record)) setValue('taxClaimable', false);
          else if (record === 'work' && filedAs !== 'work') setValue('taxClaimable', true);
        }}
        error={errors.recordClass}
      />
      {isPackClass(filedAs) ? (
        <ClaimFields
          regionCode={taxCode}
          recordClass={filedAs}
          claimable={values.taxClaimable}
          onClaimable={(on) => setValue('taxClaimable', on)}
          usePct={values.workUsePct}
          onUsePct={(text) => setValue('workUsePct', text)}
          usePctError={errors.workUsePct}
          askUse
        />
      ) : null}
    </View>
  );
}

import { View } from 'react-native';

import { recordChoices, type AccountType } from '@/domain/account/accountType';
import { isPackClass } from '@/domain/records/recordClass';
import type { RecordClass } from '@/types/asset';

import { ClaimFields } from '../components/ClaimFields';
import { FilingField } from '../components/FilingField';
import { FormField } from '../components/FormField';
import { PriceTaxFields } from '../components/PriceTaxFields';
import { formTaxCode, purchasedFromInfo } from '../fieldInfo';
import type { PriceTaxMode } from '../formValues';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

interface PurchaseStepProps {
  form: AssetFormState;
  account: AccountType;
  /** The filing the item had when the form opened, which stays offered even if the plan no longer files it. */
  initialRecordClass: RecordClass | '';
  /** What the filing chips show: a Commercial plan has one choice, Work. */
  filedAs: RecordClass | '';
  onChooseTax: (mode: PriceTaxMode) => void;
}

/** Step three: what it cost, where it was bought, and how it is filed for tax. */
export function PurchaseStep({ form, account, initialRecordClass, filedAs, onChooseTax }: PurchaseStepProps) {
  const { values, errors, setValue } = form;
  return (
    <View style={styles.block}>
      <PriceTaxFields
        currency={values.currency}
        price={values.purchasePrice}
        onPrice={(text) => setValue('purchasePrice', text)}
        priceError={errors.purchasePrice}
        taxRegion={values.taxRegion}
        onTaxRegion={(code) => setValue('taxRegion', code)}
        gstPaid={values.gstPaid}
        onGst={(text) => setValue('gstPaid', text)}
        gstError={errors.gstPaid}
        priceTax={values.priceTax}
        onTaxMode={onChooseTax}
        allowRegionChange={false}
      />
      <FormField
        label="Purchased from"
        info={purchasedFromInfo(formTaxCode(values.currency, values.taxRegion))}
        value={values.store}
        onChangeText={(text) => setValue('store', text)}
        autoCapitalize="words"
      />
      <FilingField
        regionCode={formTaxCode(values.currency, values.taxRegion)}
        options={recordChoices(account, initialRecordClass)}
        selected={filedAs === '' ? undefined : filedAs}
        onSelect={(record) => {
          setValue('recordClass', record);
          // Only the files that show the claim switch keep its mark; moving to another file clears it.
          if (!isPackClass(record)) setValue('taxClaimable', false);
        }}
        error={errors.recordClass}
      />
      {isPackClass(filedAs) ? (
        <ClaimFields
          regionCode={formTaxCode(values.currency, values.taxRegion)}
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

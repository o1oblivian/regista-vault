import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { AccountType } from '@/domain/account/accountType';

import { DateField } from '../components/DateField';
import { LocationField } from '../components/LocationField';
import { purchaseDatePatch } from '../formValues';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

/** Step four: when it was bought and where it is kept. */
export function WhenWhereStep({ form, account }: { form: AssetFormState; account: AccountType }) {
  const { t } = useTranslation();
  const { values, errors, setValue } = form;
  return (
    <View style={styles.block}>
      <DateField
        label={t('wizard.purchaseDate')}
        value={values.purchaseDate}
        onChange={(date) => form.setMany(purchaseDatePatch(form.current(), date))}
        error={errors.purchaseDate}
      />
      <LocationField
        accountType={account}
        recordClass={values.recordClass}
        currency={values.currency}
        value={values.location}
        onChange={(place) => setValue('location', place)}
        error={errors.location}
      />
    </View>
  );
}

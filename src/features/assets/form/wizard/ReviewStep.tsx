import { Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAutoSync } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import type { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import { ACCOUNTS_AVAILABLE } from '@/services/auth/authService';

import { AddItemPreview } from '../components/AddItemPreview';
import { FormProofMeter } from '../components/FormProofMeter';
import { ReceiptField } from '../components/ReceiptField';
import type { computeFormProof } from '../formProof';
import { saveLocationNote } from '../saveLocation';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

interface ReviewStepProps {
  form: AssetFormState;
  proof: ReturnType<typeof computeFormProof>;
  extraction: ReturnType<typeof useFormExtraction>;
}

/** Where the item will live once saved: this phone, and the account only when signed in with Auto sync on. */
function SaveLocationLine() {
  const colors = useTheme();
  const { status, user } = useAuth();
  const { data: autoSync } = useAutoSync();
  // Say nothing while the sign-in is still being read, rather than flash "phone only" at someone who is signed in.
  if (status === 'loading') return null;
  const note = saveLocationNote({
    signedIn: status === 'signedIn' && user !== null,
    accountsAvailable: ACCOUNTS_AVAILABLE,
    autoSync,
  });
  return <Text style={[styles.hint, { color: colors.textSecondary }]}>{note}</Text>;
}

/** The last step: the item as it will be saved, with the receipt and the warranty card. */
export function ReviewStep({ form, proof, extraction }: ReviewStepProps) {
  const colors = useTheme();
  const { values, setValue } = form;
  return (
    <View style={styles.block}>
      <AddItemPreview values={values} />
      <FormProofMeter proof={proof} />
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        This is the item that will be saved. Add the receipt and the warranty card, or skip them and add both later.
      </Text>
      <SaveLocationLine />
      <ReceiptField
        uri={values.receiptUri}
        onChange={(uri) => {
          setValue('receiptUri', uri);
          extraction.readReceipt(uri);
        }}
      />
      <FormExtractionNotice extraction={extraction} kind="receipt" />
      <ReceiptField
        uri={values.warrantyCardUri}
        onChange={(uri) => setValue('warrantyCardUri', uri)}
        subject="Warranty card"
        emptyHint="Add the warranty card. A receipt and a warranty card together make the item Verified."
        filledHint="Warranty card attached. It is also saved in your Vault."
        captureLabel="Scan warranty card"
      />
    </View>
  );
}

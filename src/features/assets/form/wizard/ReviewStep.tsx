import { Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import type { useFormExtraction } from '@/features/capture/extract/useFormExtraction';

import { AddItemPreview } from '../components/AddItemPreview';
import { FormProofMeter } from '../components/FormProofMeter';
import { ReceiptField } from '../components/ReceiptField';
import { SaveLocationLine } from '../components/SaveLocationLine';
import type { computeFormProof } from '../formProof';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

interface ReviewStepProps {
  form: AssetFormState;
  proof: ReturnType<typeof computeFormProof>;
  extraction: ReturnType<typeof useFormExtraction>;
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
      <SaveLocationLine style={styles.hint} />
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

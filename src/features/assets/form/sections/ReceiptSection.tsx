import { Disclosure } from '@/components/Disclosure';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import type { useFormExtraction } from '@/features/capture/extract/useFormExtraction';

import { ReceiptField } from '../components/ReceiptField';
import { proofSummary } from '../formSummaries';
import type { AssetFormState } from '../useAssetForm';

/** The receipt and the warranty card. A receipt photo is read for the details it shows. */
export function ReceiptSection({
  form,
  extraction,
}: {
  form: AssetFormState;
  extraction: ReturnType<typeof useFormExtraction>;
}) {
  const { values, setValue } = form;
  return (
    <Disclosure title="Receipt & warranty card" summary={proofSummary(values)} defaultOpen>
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
    </Disclosure>
  );
}

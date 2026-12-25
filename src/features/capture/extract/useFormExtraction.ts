import { useState } from 'react';

import { useTaxRateOverrides } from '@/db/hooks';
import { suggestedTaxAmount, suggestionRate } from '@/domain/tax/taxAmount';
import { taxPresetFor } from '@/domain/tax/taxPresets';
import { taxRegionFor } from '@/domain/tax/taxRegions';
import type { AssetFormState } from '@/features/assets/form/useAssetForm';
import { todayIso } from '@/lib/dates';

import { guardBrand } from '../autofill/fieldGuards';
import { applyExtraction } from './applyExtraction';
import { useExtraction } from './useExtraction';

type FormHandle = Pick<AssetFormState, 'setMany' | 'current'>;

/**
 * Reads a receipt or a serial label in the background and fills the blank fields of an item form with what it finds.
 * Typing is never blocked, nothing the owner entered is replaced, and the read can be undone in one tap.
 */
export function useFormExtraction(form: FormHandle) {
  const { state, run, reset } = useExtraction();
  const { data: rateOverrides } = useTaxRateOverrides();
  const [subject, setSubject] = useState<'receipt' | 'label'>('receipt');

  const read = (uri: string, kind: 'receipt' | 'label') => {
    setSubject(kind);
    void run(uri, kind, (found) => {
      // A receipt often names the shop where a maker would be, and its numbers are not this unit's serial.
      const fields = kind === 'receipt' ? { ...found, serialNumber: undefined, brand: guardBrand(found.brand) } : found;
      const current = form.current();
      const code = current.taxRegion === '' ? current.currency : current.taxRegion;
      // The tax is named for the country whose tax applies to this item: GST, VAT, sales tax.
      const taxName = taxRegionFor(code).name;
      const preset = taxPresetFor(code);
      const mode =
        current.priceTax === 'included' || current.priceTax === 'extra' || current.priceTax === 'hidden'
          ? current.priceTax
          : (fields.priceTax ?? (preset.inclusive ? 'included' : 'extra'));
      const priceText = current.purchasePrice.trim() !== '' ? current.purchasePrice : fields.price ? String(fields.price) : '';
      const rate = suggestionRate(current.taxRate, code, rateOverrides ?? {});
      const defaultGst =
        rate === null || mode === 'hidden' ? undefined : (suggestedTaxAmount(priceText, mode, code, rate) ?? undefined);
      const applied = applyExtraction(current, fields, {
        today: todayIso(),
        taxName,
        defaultGst: defaultGst === '' ? undefined : defaultGst,
        inclusive: mode !== 'extra',
      });
      if (applied.filled.length > 0) form.setMany(applied.patch);
      return applied;
    });
  };

  return {
    state,
    subject,
    /** Call with the new receipt photo; an empty uri (receipt removed) clears the notice. */
    readReceipt: (uri: string) => (uri === '' ? reset() : read(uri, 'receipt')),
    readLabel: (uri: string) => read(uri, 'label'),
    undo: () => {
      if (state.status === 'done' && state.applied) form.setMany(state.applied.undo);
      reset();
    },
    dismiss: reset,
  };
}

import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { getTaxRateOverrides } from '@/db/repositories/preferences';

import { taxPrefillPatch } from './taxPrefill';
import type { AssetFormState } from './useAssetForm';

/** Fills the country tax default when the form still has no usable tax amount. */
export function useTaxPrefill(form: AssetFormState): void {
  const db = useSQLiteContext();
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current = form;
  }, [form]);

  useEffect(() => {
    let cancelled = false;
    const apply = (overrides: Awaited<ReturnType<typeof getTaxRateOverrides>>) => {
      if (cancelled) return;
      const values = formRef.current.current();
      const patch = taxPrefillPatch(values, overrides);
      if (patch) formRef.current.setMany(patch);
    };
    void getTaxRateOverrides(db).then(apply, () => apply({}));
    return () => {
      cancelled = true;
    };
  }, [
    db,
    form.values.purchasePrice,
    form.values.gstPaid,
    form.values.priceTax,
    form.values.taxRate,
    form.values.currency,
    form.values.taxRegion,
  ]);
}

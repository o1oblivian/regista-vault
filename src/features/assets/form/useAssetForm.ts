import { useEffect, useRef, useState } from 'react';

import type { NewAssetInput } from '@/types/asset';

import { toAssetInput, type AssetFormValues, type FormErrors } from './formValues';

export interface AssetFormState {
  values: AssetFormValues;
  errors: FormErrors;
  setValue: <K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K]) => void;
  /** Changes several fields at once, for example what was read from a receipt. */
  setMany: (patch: Partial<AssetFormValues>) => void;
  /** The form as it is right now. For code that finishes later, such as a background read, where `values` would be stale. */
  current: () => AssetFormValues;
  setErrors: (errors: FormErrors) => void;
  /** Validates and returns the repository input, or null after marking the invalid fields. */
  validate: () => NewAssetInput | null;
}

export function useAssetForm(initialValues: AssetFormValues): AssetFormState {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<FormErrors>({});
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });

  const setValue: AssetFormState['setValue'] = (key, value) => {
    latest.current = { ...latest.current, [key]: value };
    setValues(latest.current);
    // Editing a field clears its own error straight away.
    setErrors((previous) => (previous[key] ? { ...previous, [key]: undefined } : previous));
  };

  const setMany: AssetFormState['setMany'] = (patch) => {
    latest.current = { ...latest.current, ...patch };
    setValues(latest.current);
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch) as (keyof AssetFormValues)[]) next[key] = undefined;
      return next;
    });
  };

  const validate = () => {
    // `latest` already has a change made in this tap. `values` can still be the previous render.
    const result = toAssetInput(latest.current);
    setErrors(result.ok ? {} : result.errors);
    return result.ok ? result.input : null;
  };

  return { values, errors, setValue, setMany, current: () => latest.current, setErrors, validate };
}

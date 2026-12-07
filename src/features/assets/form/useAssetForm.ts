import { useState } from 'react';

import type { NewAssetInput } from '@/types/asset';

import { toAssetInput, type AssetFormValues, type FormErrors } from './formValues';

export interface AssetFormState {
  values: AssetFormValues;
  errors: FormErrors;
  setValue: <K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K]) => void;
  setErrors: (errors: FormErrors) => void;
  /** Validates and returns the repository input, or null after marking the invalid fields. */
  validate: () => NewAssetInput | null;
}

export function useAssetForm(initialValues: AssetFormValues): AssetFormState {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<FormErrors>({});

  const setValue: AssetFormState['setValue'] = (key, value) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    // Editing a field clears its own error straight away.
    setErrors((previous) => (previous[key] ? { ...previous, [key]: undefined } : previous));
  };

  const validate = () => {
    const result = toAssetInput(values);
    setErrors(result.ok ? {} : result.errors);
    return result.ok ? result.input : null;
  };

  return { values, errors, setValue, setErrors, validate };
}

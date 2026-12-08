import { useState } from 'react';

import type { AssetFormState } from '@/features/assets/form/useAssetForm';
import { todayIso } from '@/lib/dates';

import { applyExtraction } from './applyExtraction';
import { useExtraction } from './useExtraction';

type FormHandle = Pick<AssetFormState, 'setMany' | 'current'>;

/**
 * Reads a receipt or a serial label in the background and fills the blank fields of an item form with what it finds.
 * Typing is never blocked, nothing the owner entered is replaced, and the read can be undone in one tap.
 */
export function useFormExtraction(form: FormHandle, includeGst: boolean) {
  const { state, run, reset } = useExtraction();
  const [subject, setSubject] = useState<'receipt' | 'label'>('receipt');

  const read = (uri: string, kind: 'receipt' | 'label') => {
    setSubject(kind);
    void run(uri, kind, (fields) => {
      const applied = applyExtraction(form.current(), fields, { today: todayIso(), includeGst });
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

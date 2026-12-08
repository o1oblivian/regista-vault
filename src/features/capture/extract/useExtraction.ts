import { useCallback, useRef, useState } from 'react';

import type { AppliedExtraction } from './applyExtraction';
import { extractFromImage, type ExtractionOutcome } from './extractFromImage';
import type { DocumentKindHint, ExtractedFields } from './parseDocumentText';

export type ExtractionState =
  | { status: 'idle' }
  | { status: 'reading' }
  | { status: 'done'; outcome: ExtractionOutcome; applied: AppliedExtraction | null };

/**
 * Runs a read in the background and keeps its result for the notice. The caller supplies `apply`, which turns the
 * fields into form changes using the form as it is when the read finishes, so anything typed meanwhile is respected.
 * Starting a new read, or calling `reset`, makes an unfinished one harmless.
 */
export function useExtraction() {
  const [state, setState] = useState<ExtractionState>({ status: 'idle' });
  const generation = useRef(0);

  const run = useCallback(
    async (uri: string, kind: DocumentKindHint, apply: (fields: ExtractedFields) => AppliedExtraction | null) => {
      generation.current += 1;
      const mine = generation.current;
      setState({ status: 'reading' });
      const outcome = await extractFromImage(uri, kind);
      if (generation.current !== mine) return;
      setState({
        status: 'done',
        outcome,
        applied: outcome.status === 'found' ? apply(outcome.fields) : null,
      });
    },
    []
  );

  const reset = useCallback(() => {
    generation.current += 1;
    setState({ status: 'idle' });
  }, []);

  return { state, run, reset };
}

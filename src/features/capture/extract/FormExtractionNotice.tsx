import { ExtractionNotice } from './ExtractionNotice';
import type { useFormExtraction } from './useFormExtraction';

interface FormExtractionNoticeProps {
  extraction: ReturnType<typeof useFormExtraction>;
  /** Which read this slot belongs to. A receipt notice never shows under the serial field, or the other way round. */
  kind: 'receipt' | 'label';
}

export function FormExtractionNotice({ extraction, kind }: FormExtractionNoticeProps) {
  if (extraction.subject !== kind) return null;
  return (
    <ExtractionNotice
      state={extraction.state}
      subject={kind}
      photoSaved={kind === 'receipt'}
      onUndo={extraction.undo}
      onDismiss={extraction.dismiss}
    />
  );
}

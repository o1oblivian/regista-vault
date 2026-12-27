import type { DocumentKind } from '@/types/asset';

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  receipt: 'Receipt',
  warranty: 'Warranty',
  manual: 'Manual',
  insurance: 'Insurance',
  other: 'Other',
};

export type DocumentFilterId = 'all' | DocumentKind;

export const DOCUMENT_FILTERS: readonly { id: DocumentFilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'receipt', label: 'Receipts' },
  { id: 'warranty', label: 'Warranties' },
  { id: 'manual', label: 'Manuals' },
  { id: 'insurance', label: 'Insurance' },
  { id: 'other', label: 'Other' },
];

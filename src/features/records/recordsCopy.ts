import { RECORD_CLASS_LABELS, type PackClass } from '@/domain/records/recordClass';

import type { RecordsShow } from './recordsSummary';

export interface EmptyCopy {
  title: string;
  hint: string;
}

/**
 * What a records list says when it has nothing to show. Work / Business and School / Kids read the same way;
 * only the file's name changes. A list with items but none marked claimable explains how to mark one.
 */
export function recordsEmptyCopy(recordClass: PackClass, show: RecordsShow): EmptyCopy {
  if (show === 'claimable') {
    return {
      title: 'Nothing marked claimable yet',
      hint: 'Open an item, choose Edit tax & claim, and turn on Tax deductible / claimable. It then appears here.',
    };
  }
  return {
    title: recordClass === 'school' ? 'No school records yet' : 'No work records yet',
    hint: `File an item as ${RECORD_CLASS_LABELS[recordClass]} when you add or edit it, and it will appear here. Tap + below to add one.`,
  };
}

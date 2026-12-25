import { useLocalSearchParams } from 'expo-router';

import { FindOnline } from '@/features/add/FindOnline';

/**
 * The scan's fields, plus the name, brand, model and source URL Find it online read from the page.
 * `q` and `photoQuery` only choose which page to open.
 */
function carryFrom(params: Record<string, string | string[] | undefined>): Record<string, string> {
  const carry: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (key === 'q' || key === 'photoQuery') continue;
    const text = Array.isArray(value) ? value[0] : value;
    if (typeof text === 'string' && text !== '') carry[key] = text;
  }
  return carry;
}

/** A product page in the app, so its photo can be taken. After a scan, the item form follows. */
export default function FindOnlineRoute() {
  const params = useLocalSearchParams();
  const q = typeof params.q === 'string' ? params.q : '';
  const photoQuery = typeof params.photoQuery === 'string' ? params.photoQuery : '';
  const detailsOnly = params.detailsOnly === '1';
  return <FindOnline query={q} photoQuery={photoQuery} carry={carryFrom(params)} detailsOnly={detailsOnly} />;
}

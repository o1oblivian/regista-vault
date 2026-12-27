import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { AssetFormState } from '@/features/assets/form/useAssetForm';
import { acquireImage } from '@/features/media/acquireImage';
import { recognizePlate } from '@/features/scan/components/PlateReader';
import { discardTemp } from '@/lib/discardTemp';
import { getWebView } from '@/lib/webView';
import { withTimeout } from '@/lib/withTimeout';

import { deviceRecognizer, OCR_TIMEOUT_MS } from '../extract/extractFromImage';
import {
  currentFact,
  hasPageDetails,
  mergeItemFacts,
  noteOrigins,
  pageFillOutcome,
  pruneOrigins,
  undoItemFacts,
  type FactOrigin,
  type FactOrigins,
  type FilledFact,
} from './applyItemFacts';
import { FACT_KEYS, flat, type FactKey, type ItemFacts } from './itemFacts';
import { plateFacts } from './plateFacts';

export type AutofillSource = Extract<FactOrigin, 'rating plate' | 'product page' | 'item photo'>;

export type AutofillState =
  | { status: 'idle' }
  | { status: 'reading' }
  | { status: 'filled'; source: AutofillSource; filled: FilledFact[] }
  | { status: 'nothing'; source: AutofillSource }
  | { status: 'failed' };

const IDLE: AutofillState = { status: 'idle' };

/**
 * Fills the Step 5 fields, strongest source first: the owner's own typing, the rating plate, the product page, then the
 * barcode lookup. Everything is read on the phone, and the form stays usable while a plate is being read. `labelText`
 * is what the scan that opened the form read off the printed label, which counts as a plate.
 */
export function useItemAutofill(form: Pick<AssetFormState, 'setMany' | 'current'>, labelText = '') {
  const [state, setState] = useState<AutofillState>(IDLE);
  const [nativeReader] = useState(() => deviceRecognizer());
  const [picking, setPicking] = useState(false);
  const open = useRef(true);
  const origins = useRef<FactOrigins>({});
  const seeded = useRef(false);
  const canReadPlate = nativeReader !== null || (Platform.OS !== 'web' && getWebView() !== null);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const scanOrigin = (fallback: FactOrigin) => {
    const label = plateFacts(labelText);
    return (key: FactKey, value: string): FactOrigin => (flat(label[key] ?? '') === flat(value) ? 'rating plate' : fallback);
  };

  // The form opens holding only what a scan, a search or a receipt found. After that, a value that no longer matches
  // its record has been edited, and from then on it is the owner's.
  useEffect(() => {
    if (seeded.current) {
      origins.current = pruneOrigins(form.current(), origins.current);
      return;
    }
    seeded.current = true;
    origins.current = noteOrigins(null, form.current(), {}, scanOrigin('barcode lookup'));
  });

  /** Runs another part of the form that fills fields, and records what it filled as automatic. */
  const adopt = (origin: FactOrigin, write: () => void) => {
    const before = form.current();
    write();
    origins.current = noteOrigins(before, form.current(), origins.current, scanOrigin(origin));
  };

  const fill = (source: AutofillSource, facts: ItemFacts, before = form.current()) => {
    if (source === 'product page' && !hasPageDetails(facts)) {
      setState({ status: 'nothing', source });
      return;
    }
    const now = form.current();
    const emptied = FACT_KEYS.filter((key) => currentFact(before, key) !== '' && currentFact(now, key) === '');
    const { patch, filled, origins: next } = mergeItemFacts(now, origins.current, facts, source, emptied);
    if (filled.length > 0) form.setMany(patch);
    origins.current = next;
    if (source === 'item photo') {
      // This read was not asked for on Step 5, so it never hides the result of one that was.
      if (filled.length > 0) setState((shown) => (shown.status === 'idle' ? { status: 'filled', source, filled } : shown));
      return;
    }
    const filledNow = filled.length > 0 && (source !== 'product page' || pageFillOutcome(filled) === 'filled');
    setState(filledNow ? { status: 'filled', source, filled } : { status: 'nothing', source });
  };

  const readPlate = async () => {
    if (picking || state.status === 'reading') return;
    setPicking(true);
    const image = await acquireImage('Rating plate or label').finally(() => setPicking(false));
    if (!image) return;
    if (!open.current) {
      discardTemp(image.uri);
      return;
    }
    const before = form.current();
    setState({ status: 'reading' });
    try {
      // The page reader keeps its own, longer limit: its first use downloads the free engine.
      const text = nativeReader
        ? await withTimeout(() => nativeReader(image.uri), 'ocr.plate', OCR_TIMEOUT_MS)
        : await recognizePlate(image.uri);
      if (open.current) fill('rating plate', plateFacts(text), before);
    } catch (error) {
      console.warn('[autofill] could not read the plate', error);
      if (open.current) setState({ status: 'failed' });
    } finally {
      discardTemp(image.uri);
    }
  };

  return {
    state,
    canReadPlate,
    busy: picking || state.status === 'reading',
    /** True while the hidden reading page has to be on screen, on a phone with no built-in reader. */
    needsPageReader: nativeReader === null && state.status === 'reading',
    readPlate,
    fillFromPage: (facts: ItemFacts) => fill('product page', facts),
    fillFromPhoto: (facts: ItemFacts) => fill('item photo', facts),
    adopt,
    undo: () => {
      if (state.status === 'filled') {
        const { patch, origins: next } = undoItemFacts(form.current(), origins.current, state.filled);
        form.setMany(patch);
        origins.current = next;
      }
      setState(IDLE);
    },
    dismiss: () => setState(IDLE),
  };
}

export type ItemAutofill = ReturnType<typeof useItemAutofill>;
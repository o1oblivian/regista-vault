import { resolveScan } from './scanResolution';
import { type ResolvedScan, type ScanDeps } from './scanTypes';

/**
 * A scan is looked up twice on its way to the form: once to decide where to go (`routeScannedCode`), and again when
 * the form opens, to fill whatever the first lookup could not finish. When the first one got a real answer the
 * second asks the same catalogs the same question, which doubles the wait on a slow connection and spends a free
 * catalog's small daily allowance twice. This keeps an answer for a short while so the second look is free.
 *
 * An answer is kept only when the catalogs actually replied (found, or not listed). A busy or unreachable catalog is
 * exactly what the form's own retry is for, so those are never kept.
 */

const KEEP_MS = 90_000;
const KEEP_MAX = 8;

export interface ScanMemo {
  resolve: (raw: string, deps: ScanDeps, labelText?: string) => Promise<ResolvedScan>;
  clear: () => void;
}

interface MemoOptions {
  keepMs?: number;
  keepMax?: number;
  now?: () => number;
  /** Replaced in tests. */
  resolver?: typeof resolveScan;
}

function worthKeeping(scan: ResolvedScan): boolean {
  const status = scan.lookup?.status;
  return status !== 'busy' && status !== 'unreachable';
}

export function createScanMemo({ keepMs = KEEP_MS, keepMax = KEEP_MAX, now = Date.now, resolver = resolveScan }: MemoOptions = {}): ScanMemo {
  const entries = new Map<string, { at: number; pending: Promise<ResolvedScan> }>();

  const forget = (key: string, entry: { at: number; pending: Promise<ResolvedScan> }) => {
    if (entries.get(key) === entry) entries.delete(key);
  };

  return {
    resolve(raw, deps, labelText) {
      const key = `${raw.trim()}\n${labelText?.trim() ?? ''}`;
      const hit = entries.get(key);
      if (hit && now() - hit.at < keepMs) return hit.pending;

      const entry = { at: now(), pending: resolver(raw, deps, labelText) };
      entries.set(key, entry);
      while (entries.size > keepMax) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
      entry.pending.then(
        (scan) => {
          if (!worthKeeping(scan)) forget(key, entry);
        },
        () => forget(key, entry)
      );
      return entry.pending;
    },
    clear: () => entries.clear(),
  };
}

const shared = createScanMemo();

/** `resolveScan`, except that the same scan resolved a moment ago is not asked of the catalogs again. */
export function resolveScanOnce(raw: string, deps: ScanDeps, labelText?: string): Promise<ResolvedScan> {
  return shared.resolve(raw, deps, labelText);
}
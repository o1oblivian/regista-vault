// A small per-caller rate limiter for Edge Functions.
//
// The anon key ships inside the app, so anyone can extract it and call a public function in a loop. This keeps one
// caller from burning provider quota or the database. It counts in memory, per running instance, so it is a brake
// and not a hard cap: a caller spread over many instances gets more. For a hard cap, count in a table instead.

export interface RateLimiter {
  /** Records one hit for `key`. `allowed` is false once the key has used its share of the window. */
  check: (key: string, now?: number) => { allowed: boolean; retryAfterSeconds: number };
}

export function createRateLimiter(options: { limit: number; windowMs: number; maxKeys?: number }): RateLimiter {
  const { limit, windowMs, maxKeys = 5000 } = options;
  const hits = new Map<string, number[]>();

  return {
    check(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);

      if (recent.length >= limit) {
        hits.set(key, recent);
        const oldest = recent[0] ?? now;
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
      }

      recent.push(now);
      // Re-inserting keeps the map ordered by last use, so trimming below drops the quietest callers first.
      hits.delete(key);
      hits.set(key, recent);

      if (hits.size > maxKeys) {
        for (const stale of hits.keys()) {
          if (hits.size <= maxKeys) break;
          hits.delete(stale);
        }
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

/** The caller's address as the platform proxy reports it, or one shared bucket when it does not. */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get('cf-connecting-ip') ?? headers.get('x-forwarded-for') ?? '';
  const first = forwarded.split(',')[0]?.trim();
  return first && first.length <= 64 ? first : 'unknown';
}

/** True when the request body is declared larger than `maxBytes`. A missing length is checked after reading. */
export function declaresTooLarge(headers: Headers, maxBytes: number): boolean {
  const length = Number(headers.get('content-length'));
  return Number.isFinite(length) && length > maxBytes;
}

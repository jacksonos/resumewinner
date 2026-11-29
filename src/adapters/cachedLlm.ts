import { createHash } from 'node:crypto';
import type { CacheRepo, LlmPort } from '../application/ports';
import type { Fact } from '../domain/types';

const key = (method: string, args: unknown[]) =>
  createHash('sha256').update(method + JSON.stringify(args)).digest('hex');

/** Facts reduced to what the mapping depends on, so a status change does not miss the cache. */
const mapKey = (reqs: unknown, facts: Fact[]) =>
  key('mapRequirements', [reqs, facts.map((f) => ({ id: f.id, type: f.type, text: f.text })).sort((a, b) => a.id.localeCompare(b.id))]);

/**
 * Caches extractMaster, extractOffer and mapRequirements; every other method passes through. The master extraction key is the markdown
 * plus `salt` (provider + extraction model + prompt version), so a changed model or prompt re-extracts and the same master gives the same vault.
 */
export function cachedLlm(inner: LlmPort, cache: CacheRepo, opts: { salt?: string } = {}): LlmPort {
  const memo = <A extends unknown[], R>(keyOf: (...a: A) => string, fn: (...a: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const k = keyOf(...args);
      const hit = cache.get(k);
      if (hit !== undefined) return JSON.parse(hit) as R;
      const out = await fn(...args);
      cache.set(k, JSON.stringify(out));
      return out;
    };
  return {
    extractMaster: memo((m: string) => key('extractMaster', [opts.salt ?? '', m]), (m: string) => inner.extractMaster(m)),
    extractOffer: memo((r: string) => key('extractOffer', [r]), (r: string) => inner.extractOffer(r)),
    mapRequirements: memo(mapKey, (r: Parameters<LlmPort['mapRequirements']>[0], f: Parameters<LlmPort['mapRequirements']>[1]) => inner.mapRequirements(r, f)),
    writeBullets: (i) => inner.writeBullets(i),
    entails: (b, f) => inner.entails(b, f),
  };
}

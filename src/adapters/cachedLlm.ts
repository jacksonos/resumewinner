import { createHash } from 'node:crypto';
import type { CacheRepo, LlmPort } from '../application/ports';

const key = (method: string, args: unknown[]) =>
  createHash('sha256').update(method + JSON.stringify(args)).digest('hex');

/** Caches extractOffer and mapRequirements; every other method passes through. */
export function cachedLlm(inner: LlmPort, cache: CacheRepo): LlmPort {
  const memo = <A extends unknown[], R>(method: string, fn: (...a: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const k = key(method, args);
      const hit = cache.get(k);
      if (hit !== undefined) return JSON.parse(hit) as R;
      const out = await fn(...args);
      cache.set(k, JSON.stringify(out));
      return out;
    };
  return {
    extractMaster: (m) => inner.extractMaster(m),
    extractOffer: memo('extractOffer', (r: string) => inner.extractOffer(r)),
    mapRequirements: memo('mapRequirements', (r: Parameters<LlmPort['mapRequirements']>[0], f: Parameters<LlmPort['mapRequirements']>[1]) => inner.mapRequirements(r, f)),
    writeBullets: (i) => inner.writeBullets(i),
    entails: (b, f) => inner.entails(b, f),
  };
}

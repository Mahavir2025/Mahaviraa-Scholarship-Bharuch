import { createHash } from 'node:crypto';
import { resultsAvailability, resultsConfig } from './results-config.mjs';
import { createResultsService } from './results-live.mjs';

// Per-process metadata cache. Expired entries are never served while refreshing.
export const publicationCacheMs = 15_000;
// One budget covers the signed POST, Google redirect and response body.
export const publicationTimeoutMs = 8000;
export function createPublicationReader({ now = Date.now } = {}) {
  const cache = new Map();
  return async function readPublication({ env = process.env, transport, host } = {}) {
    const local = resultsAvailability(env, host);
    if (local.status !== 'published') return local;
    const config = resultsConfig(env);
    const key = createHash('sha256').update(JSON.stringify([
      config.endpoint.href, config.dataset, config.signingSecret, config.publication, config.origin,
    ])).digest('hex');
    let entry = cache.get(key);
    if (entry?.pending) return entry.pending;
    if (entry && entry.expiresAt > now()) return entry.value;
    if (!entry) {
      for (const [id, old] of cache) if (!old.pending && old.expiresAt <= now()) cache.delete(id);
      if (cache.size >= 32) return { status: 'unavailable' };
      entry = {};
      cache.set(key, entry);
    }
    entry.pending = (async () => {
      let value;
      try {
        const publication = await createResultsService({ env, transport, timeoutMs: publicationTimeoutMs }).publicationStatus();
        value = publication === 'off' ? { status: 'closed', remoteClosed: true }
          : publication === config.publication ? { status: 'published', publication }
            : { status: 'unavailable' };
      } catch { value = { status: 'unavailable' }; }
      entry.value = value;
      entry.expiresAt = now() + (value.status === 'unavailable' ? 5000 : publicationCacheMs);
      return value;
    })();
    try { return await entry.pending; }
    finally { entry.pending = undefined; }
  };
}
export const readResultsPublication = createPublicationReader();

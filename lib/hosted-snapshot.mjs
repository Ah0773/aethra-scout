import { provider, SourceError } from './market.mjs';

const MINUTE = 60_000;
const FRESH = 15 * MINUTE;
const MAX_AGE = 60 * MINUTE;
const BACKOFF = 5 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const MAX_ATTEMPTS = DAY / FRESH;

// Construct once per hosted process. Visitors share one immutable feed choice
// and a single request budget, regardless of their IP address or browser tabs.
export function createSnapshot({ key = '', publicFeed = false, fetcher = globalThis.fetch, now = Date.now } = {}) {
  const usePublicFeed = publicFeed === true && key === '';
  const configured = usePublicFeed || (typeof key === 'string' && /^[a-zA-Z0-9_-]{8,180}$/.test(key));
  const market = configured ? provider(key, fetcher) : null;
  const attempts = [];
  let cached = null, pending = null, retryAt = 0, unavailable = 503;

  async function refresh() {
    try {
      // The provider refuses redirects. No watchlist, follow-up calls or
      // browser-controlled parameters. One market read and at most one RPC.
      const data = await market.scan('new', [], {publicFeed:usePublicFeed});
      if (!data.pools?.length) throw new Error('No usable pools.');
      // Fail closed even if an upstream field unexpectedly echoes the header.
      if (key && JSON.stringify(data).includes(key)) throw new Error();
      if (usePublicFeed) data.provider = 'geckoterminal';
      cached = { ...data, source: 'live', feed: 'new', at: now() };
      retryAt = 0;
    } catch (error) {
      // Neither upstream response text nor an exception crosses this boundary.
      if (error instanceof SourceError && error.status === 403) cached = null;
      unavailable = error instanceof SourceError && error.status === 429 ? 429 : 503;
      retryAt = now() + BACKOFF;
    }
  }

  async function read() {
    if (!configured) throw new SourceError('Live snapshots are disabled.', 503);
    const start = now();
    if (!pending && (!cached || start - cached.at >= FRESH) && start >= retryAt) {
      while (attempts.length && start - attempts[0] >= DAY) attempts.shift();
      if (attempts.length >= MAX_ATTEMPTS) {
        unavailable = 429;
        retryAt = attempts[0] + DAY;
      } else {
        attempts.push(start); // Failed attempts also consume the rolling budget.
        pending = refresh().finally(() => { pending = null; });
      }
    }
    if (pending) await pending;
    const age = cached ? now() - cached.at : Infinity;
    if (age < 0 || age >= MAX_AGE) {
      throw new SourceError('Live snapshot unavailable. Try again later.', unavailable);
    }
    const snapshot = structuredClone(cached);
    if (age >= FRESH) {
      snapshot.stale = true;
      snapshot.notes.unshift('Refresh unavailable. Showing an older snapshot from the displayed scan time.');
    }
    return snapshot;
  }

  return { configured, read };
}

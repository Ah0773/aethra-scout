/* Public provider adapters. All market and mint reads are explicit and read-only. */
import { decode58, isCurve, readCurve } from './curve.mjs';
export const CG = 'https://api.coingecko.com/api/v3/onchain/networks/solana';
export const RPC = 'https://api.mainnet.solana.com';
const programs = new Map([
  ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'SPL Token'],
  ['TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', 'Token-2022']
]);

export class SourceError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function publicAddress(value) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false;
  let n = 0n;
  for (const c of value) {
    const digit = alphabet.indexOf(c);
    if (digit === -1) return false;
    n = n * 58n + BigInt(digit);
  }
  const leading = value.match(/^1*/)[0].length;
  return leading + (n ? Math.ceil(n.toString(2).length / 8) : 0) === 32;
}

export function transactionSignature(value) {
  return typeof value === 'string' && value.length >= 64 && value.length <= 88 &&
    decode58(value)?.length === 64;
}

const number = (v, min = 0) => {
  if (typeof v !== 'number' && (typeof v !== 'string' || !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min ? n : null;
};
const label = (s, fallback = '') => typeof s === 'string' ?
  s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().slice(0, 36) || fallback : fallback;
const tokenAddress = id => {
  const s = typeof id === 'string' ? id.replace(/^solana_/, '') : '';
  return publicAddress(s) ? s : null;
};
const include = 'include=base_token,quote_token,dex';
const publicNewPools = 'https://api.geckoterminal.com/api/v2/networks/solana/new_pools?page=1&' + include;
const unknown = () => ({ program: null, mint: null, freeze: null, extensions: [] });

export function parsePools(data) {
  if (!Array.isArray(data?.data)) throw new SourceError('Unexpected CoinGecko pool response.');
  const included = new Map((Array.isArray(data.included) ? data.included : [])
    .filter(v => v?.id && v.attributes).map(v => [v.id, v.attributes]));
  const pools = new Map();
  for (const record of data.data) {
    const a = record?.attributes;
    if (record?.type !== 'pool' || !publicAddress(a?.address) || pools.has(a.address)) continue;
    const relation = name => record.relationships?.[name]?.data?.id;
    const base = relation('base_token'), quote = relation('quote_token'), dex = relation('dex');
    const fallback = label(a.name).split(/\s*\/\s*/);
    const baseSymbol = label(included.get(base)?.symbol, fallback[0] || 'Unknown');
    const quoteSymbol = label(included.get(quote)?.symbol, fallback[1]?.split(' ')[0] || '?');
    const t = Date.parse(a.pool_created_at);
    pools.set(a.address, {
      id: a.address, base: baseSymbol, quote: quoteSymbol,
      mint: tokenAddress(base), quoteMint: tokenAddress(quote),
      dex: label(included.get(dex)?.name, label(dex, 'Unknown')),
      created: Number.isFinite(t) ? t : null, price: number(a.base_token_price_usd),
      liquidity: number(a.reserve_in_usd), volume: number(a.volume_usd?.h24),
      change: number(a.price_change_percentage?.h24, -100),
      buys: number(a.transactions?.h24?.buys), sells: number(a.transactions?.h24?.sells),
      composition: number(a.base_token_balance) != null && number(a.quote_token_balance) != null ?
        {base:number(a.base_token_balance), quote:number(a.quote_token_balance)} : null,
      authority: unknown()
    });
  }
  if (data.data.length && !pools.size) throw new SourceError('No valid Solana pool addresses in this response.');
  return [...pools.values()];
}

export function parseMint(account) {
  const parsed = account?.data?.parsed, info = parsed?.info;
  if (!programs.has(account?.owner) || account.executable !== false ||
      parsed?.type !== 'mint' || info?.isInitialized !== true) return unknown();
  // An absent field is different from an explicit null (revoked).
  const active = v => v === null ? false : publicAddress(v) ? true : null;
  return {
    program: programs.get(account.owner), mint: active(info.mintAuthority),
    freeze: active(info.freezeAuthority),
    extensions: Array.isArray(info.extensions) ?
      info.extensions.slice(0, 30).map(e => label(e?.extension)).filter(Boolean) : []
  };
}

export function parseCandles(payload) {
  const values = payload?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(values)) throw new SourceError('CoinGecko chart data is unavailable.');
  const points = new Map();
  for (const candle of values) {
    if (!Array.isArray(candle)) continue;
    const time = number(candle[0], 1), close = number(candle[4]);
    if (time && time < 10_000_000_000 && close !== null) points.set(time * 1000, close);
  }
  return [...points].sort(([a], [b]) => a - b);
}

// CoinGecko Demo returns at most 300 recent trades, with no cursor. These hints
// only decide which signatures to inspect. They never establish on-chain action.
function parseTrades(payload, id, fromMs, toMs) {
  if (!Array.isArray(payload?.data)) throw new SourceError('Unexpected CoinGecko trade response.');
  const hints = [];
  for (const entry of payload.data.slice(0,300)) {
    const a = entry?.attributes;
    if (entry?.type !== 'trade' || !transactionSignature(a?.tx_hash)) continue;
    const relation = entry.relationships?.pool?.data?.id;
    if ((relation != null && tokenAddress(relation) !== id) ||
        (a.pool_address != null && a.pool_address !== id)) continue;
    if (a.kind !== 'sell' && a.kind !== 'buy') continue;
    if (typeof a.block_timestamp !== 'string' ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(a.block_timestamp)) continue;
    const at = Date.parse(a.block_timestamp);
    const usd = number(a.volume_in_usd);
    if (!(at > fromMs && at <= toMs) || usd == null) continue;
    hints.push({signature:a.tx_hash, usd, side:a.kind, at});
  }
  return hints;
}

export async function request(fetcher, url, options, source) {
  let response;
  const timeout = AbortSignal.timeout(12_000);
  const signal = options.signal ? AbortSignal.any([options.signal,timeout]) : timeout;
  try {
    signal.throwIfAborted();
    response = await fetcher(url, { ...options, redirect: 'error', signal });
  } catch {
    if (options.signal?.aborted) throw new SourceError(source + ' request cancelled.',499);
    throw new SourceError(source + ' is unreachable. Check your connection and try again.');
  }
  if (!response.ok) {
    if (response.status === 429) throw new SourceError(source + ' rate limit reached. Wait before retrying.', 429);
    if ([401, 403].includes(response.status) && source === 'CoinGecko')
      throw new SourceError('CoinGecko denied access. Check that this is an active Demo key.', 403);
    throw new SourceError(source + ' returned HTTP ' + response.status + '.');
  }
  try {
    const payload = await response.json();
    signal.throwIfAborted();
    return payload;
  } catch {
    if (options.signal?.aborted) throw new SourceError(source + ' request cancelled.',499);
    throw new SourceError(source + ' returned unreadable data.');
  }
}

export function provider(key, fetcher = globalThis.fetch) {
  const market = (path,signal) => request(fetcher, CG + path, {
    headers: { 'x-cg-demo-api-key': key, accept: 'application/json' }, signal
  }, 'CoinGecko');
  return {
    async trades(id, fromMs, toMs, signal) {
      if (!publicAddress(id) || !Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) ||
          fromMs < 0 || toMs <= fromMs) throw new SourceError('Invalid trade window or pool.',400);
      const path = '/pools/' + id + '/trades?token=base&include_anomalous=true';
      return parseTrades(await market(path,signal),id,fromMs,toMs);
    },
    async recheck(pool, minSlot, signal) {
      if (!publicAddress(pool?.id) || !publicAddress(pool.mint) || !isCurve(pool) ||
          !Number.isSafeInteger(minSlot) || minSlot < 0 || minSlot >= Number.MAX_SAFE_INTEGER)
        throw new SourceError('Invalid curve or finalized slot.',400);
      const rpc = await request(fetcher,RPC,{
        method:'POST', headers:{'Content-Type':'application/json'}, signal,
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getAccountInfo',
          params:[pool.id,{encoding:'base64',commitment:'finalized',minContextSlot:minSlot+1}]})
      },'Solana RPC');
      const slot = rpc?.result?.context?.slot;
      if (rpc?.error || !Number.isSafeInteger(slot) || slot <= minSlot) return null;
      const curve = readCurve(pool,rpc.result.value);
      return curve ? {slot,curve} : null;
    },
    async scan(feed, watched = [], {expand=false,follow=[],publicFeed=false}={}) {
      if (!['new', 'top'].includes(feed)) throw new SourceError('Select a supported feed.', 400);
      // Public mode is restricted to a single fixed request. Never send the
      // CoinGecko Demo credential to a different origin or retry there.
      if (publicFeed && (key !== '' || feed !== 'new' || watched.length || expand || follow.length))
        throw new SourceError('Unsupported public scan options.', 400);
      const pages = publicFeed === true
        ? await request(fetcher, publicNewPools, {
          headers: { accept: 'application/json;version=20230203' }
        }, 'GeckoTerminal')
        : await market((feed === 'new' ? '/new_pools' : '/pools') + '?page=1&' + include);
      const pools = parsePools(pages);
      const notes = [];
      // One batch. Prioritize the user's stars, then previously open cases.
      const targets=new Map(follow.slice(0,4).filter(p=>publicAddress(p.id)).map(p=>[p.id,p]));
      const stars=new Set(watched.filter(publicAddress).slice(0,20));
      const eligible=expand?pools.filter(p=>isCurve(p) && !p.composition).map(p=>p.id):[];
      const queue=[...new Set([...stars,...targets.keys(),...eligible])]
        .filter(id=>!pools.some(p=>p.id===id && p.composition));
      const extra=queue.slice(0,30);
      const recalled=[...targets.keys()].filter(id=>extra.includes(id)||pools.some(p=>p.id===id));
      if(queue.length>extra.length)notes.push('Composition request capped at 30 addresses. Some curves have one source only.');
      if(extra.length) {
        try {
          const tracked=parsePools(await market('/pools/multi/'+extra.join(',')+'?include_composition=true&'+include));
          for(const p of tracked) {
            if(!extra.includes(p.id))continue;
            const current=pools.find(q=>q.id===p.id);
            const expected=current || targets.get(p.id);
            if(expected && (!p.mint || !p.quoteMint || p.mint!==expected.mint || p.quoteMint!==expected.quoteMint)) {
              notes.push('Skipped a batch result whose mints did not match '+p.id+'.');continue;
            }
            if(!current) pools.push(p);
            else if(p.composition) current.composition=p.composition;
          }
          if([...stars].some(id=>!pools.some(p=>p.id===id)))notes.push('Some watched pools were absent from the response.');
          if(eligible.some(id=>!pools.find(p=>p.id===id)?.composition))
            notes.push('Some SOL quantities were unavailable. Only paired observations are compared.');
        } catch {notes.push('Additional watchlist pools and balance comparisons could not be refreshed.');}
      }
      const mints = [...new Set(pools.map(p => p.mint).filter(Boolean))];
      const curves = pools.filter(isCurve).slice(0, Math.max(0, 100 - mints.length));
      const addresses = [...mints,...curves.map(p=>p.id)];
      let slot = null;
      if (mints.length) {
        try {
          const rpc = await request(fetcher, RPC, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts',
              params: [addresses, { encoding: 'jsonParsed', commitment: 'finalized' }] })
          }, 'Solana RPC');
          const values = rpc?.result?.value;
          if (rpc?.error || !Array.isArray(values) || values.length !== addresses.length ||
              !Number.isSafeInteger(rpc.result?.context?.slot)) throw new Error();
          slot = rpc.result.context.slot;
          const accounts = new Map(mints.map((m, i) => [m, parseMint(values[i])]));
          for (const p of pools) p.authority = accounts.get(p.mint) ?? unknown();
          curves.forEach((p,i)=>{p.curve = readCurve(p, values[mints.length + i]);});
          const missing = curves.filter(p=>!p.curve).length;
          if (missing) notes.push('Pump reserve data could not be verified for ' + missing + ' curve(s).');
        } catch {
          notes.push('Solana mint checks and reserve data unavailable. Authority fields are unknown.');
        }
      }
      if (!pools.length) notes.push('This feed returned no pools.');
      return { pools, notes, slot, recalled, batchSize:extra.length };
    },
    async chart(id) {
      if (!publicAddress(id)) throw new SourceError('Invalid pool address.', 400);
      const path = '/pools/' + id + '/ohlcv/minute?aggregate=5&limit=289&currency=usd&token=base&include_empty_intervals=true';
      return parseCandles(await market(path));
    }
  };
}

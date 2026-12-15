import { archiveName, briefLines, eventLines, eventList, priorReconciliation } from './brief.mjs';
import { marketCredit, venueLines } from './venues.mjs';
import { caseMemory, tickerGroups, evidenceLevel, caseFor } from './cases.mjs';
import { screenPool, signalWords, evidenceSummary } from './signals.mjs';
export const initialRules = Object.freeze({ floor: 25000, ratio: 8, age: 24, drop: 30 });
export const titles = Object.freeze({ ok: 'No flags', review: 'Review', flag: 'Flagged', missing: 'Incomplete' });

export function validateRules(input) {
  const limits = { floor: [1, 1000000000], ratio: [0.1, 10000], age: [1, 720], drop: [1, 100] };
  return Object.entries(limits).every(([key, [lo, hi]]) => Number.isFinite(input?.[key]) &&
    input[key] >= lo && input[key] <= hi);
}

export const usd = (v, short = true) => v == null ? '—' : '$' + v.toLocaleString('en-US', {
  notation: short && v >= 1000 ? 'compact' : 'standard',
  maximumFractionDigits: short ? (v >= 1000000 ? 2 : v >= 1000 ? 1 : 0) : 2
});
export const price = v => v == null ? '—' : '$' + (v > 0 && v < 0.0000001 ? v.toExponential(3) :
  v.toLocaleString('en-US', {maximumSignificantDigits: 6, minimumSignificantDigits: 3}));
export const pct = v => v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%';
export const shortId = a => a ? a.slice(0, 5) + '…' + a.slice(-5) : 'Unavailable';
export const ageLabel = hours => hours == null ? 'Unknown' : hours < 1 ? Math.floor(hours * 60) + 'm' :
  hours < 48 ? Math.floor(hours) + 'h' : Math.floor(hours / 24) + 'd';

export const sameMarket = (a,b) => !!a?.id && !!a.mint && !!a.quoteMint &&
  a.id === b?.id && a.mint === b.mint && a.quoteMint === b.quoteMint;
export const compareRules = (a,b) => Object.keys(initialRules).every(k=>a?.[k] === b?.[k]);
export const comparable = (next, prev, rules) => prev && next.source === prev.source &&
  next.feed === prev.feed && (!next.hosted || prev.provider===next.provider) &&
  next.at > prev.at && compareRules(rules,prev.rules);
export const priorFor = (data, history, rules) => history.find(s=>comparable(data,s,rules));
export const solUnits = value => {
  const n = BigInt(value), digits = (n < 0n ? -n : n).toString().padStart(10,'0');
  return (n < 0n ? '−' : '') + digits.slice(0,-9) + '.' + digits.slice(-9) + ' SOL';
};
export function reserveText(p) {
  if (p.curve) return (p.curve.simulated?'Simulated Pump reserves · ':'Finalized Pump reserves · ') + solUnits(p.curve.quoteLamports) +
    ' · ' + p.curve.baseRaw + ' base units (raw) · ' + (p.curve.complete?'complete':'open') +
    ' · Full account balance ' + solUnits(p.curve.accountLamports);
  if (p.composition) return 'Reported pool balances · ' + p.composition.base + ' base · ' +
    p.composition.quote + ' quote';
  return 'Reserve breakdown unavailable';
}
export const explorer = id => 'https://solscan.io/account/' + encodeURIComponent(id);
export const marketLink = id => 'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(id);
export const txLink = sig => 'https://solscan.io/tx/' + encodeURIComponent(sig);

function diagnose(p, prev, ordered) {
  const a = prev.curve, b = p.curve;
  if (a && b && ordered) {
    const dq = BigInt(b.quoteLamports) - BigInt(a.quoteLamports);
    const dt = BigInt(b.baseRaw) - BigInt(a.baseRaw);
    const dc = BigInt(b.accountLamports) - BigInt(a.accountLamports);
    const evidence = 'Trading reserve change ' + solUnits(dq) + ' · Base units ' + dt +
      ' (raw) · Account change ' + solUnits(dc);
    if (a.complete || b.complete) return ['Curve completed', 'Check for a migration to a new market before comparing liquidity.',evidence];
    if (dq < 0n && dt > 0n) return ['Consistent with net selling',
      'SOL reserves fell while tokens returned to the curve. Check sales and any separate fee movements.',evidence];
    if (dq === 0n && dt === 0n) return ['Trading reserves unchanged',
      'Repricing or quote timing may explain the USD move.' + (dc !== 0n ? ' Only the account balance changed. Check fees and transfers.' : ''),evidence];
    if (dq > 0n && dt < 0n) return ['Buying pattern despite USD decline',
      'SOL reserves grew while token inventory fell. Check the quote time and valuation.',evidence];
    return ['Mixed reserve movement','The reserve changes do not identify a single cause. Review the transactions.',evidence];
  }
  const old = prev.composition, next = p.composition;
  if (old && next && old.base > 0 && old.quote > 0) {
    const x = 100*(next.base/old.base-1), y = 100*(next.quote/old.quote-1);
    const evidence = 'Reported quantities · Base ' + pct(x) + ' · Quote ' + pct(y);
    if (Math.abs(x) < 1 && Math.abs(y) < 1)
      return ['Possible repricing','Both reported balances moved less than 1%. Compare prices and quote times.',evidence];
    if (x <= -1 && y <= -1)
      return ['Both balances fell','Check for a liquidity withdrawal, migration or other movement. A withdrawal requires transaction evidence.',evidence];
    if (x > 0 && y < 0)
      return ['Consistent with net selling','Base inventory rose and quote inventory fell. Check swaps in the interval.',evidence];
    return ['Mixed pool balances','Review trades and price changes before attributing the decline.',evidence];
  }
  return ['Cause unresolved','Two comparable reserve readings are missing. USD liquidity alone cannot establish a withdrawal.',
    a && b ? 'The finalized slots did not advance.' : 'Check trading activity and the timing of the market quotes.'];
}

function incident(p, prev, data, last) {
  const s = p.signal;
  const providerName=marketCredit(data).name;
  const [heading,note] = signalWords(s,providerName);
  const canTrace = !!prev && data.source === 'live' && !s.recovered && Number.isSafeInteger(last?.slot) &&
    Number.isSafeInteger(data.slot) && last.slot < data.slot;
  const baseText = s.now ? 'Curve ' + solUnits(s.now.chain) + (s.now.market!=null ?
    ' · ' + providerName + ' ' + solUnits(s.now.market) : ' · ' + providerName + ' SOL quantity unavailable') :
    'Latest reported liquidity ' + usd(p.liquidity,false);
  const [title,detail,evidence] = s.usdDrop || s.reserveDrop ? diagnose(p,prev,canTrace) : [heading,note,baseText];
  return {id:p.id, pair:p.base+' / '+p.quote, delta:p.delta, before:prev?.liquidity ?? null, after:p.liquidity, signal:s, heading, mint:p.mint, quoteMint:p.quoteMint,
    balancePair:canTrace && prev.curve && p.curve ? {from:last.slot,to:data.slot,
      before:prev.curve.accountLamports,after:p.curve.accountLamports}:null,
    title, detail, evidence, canTrace, previousReserve:prev ? reserveText(prev) : 'No earlier matching observation', reserve:reserveText(p),
    turnover:p.ratio >= data.rules.ratio ? 'High turnover can reflect a shrinking liquidity denominator.' : '',
    priceNote:'Base price ' + price(prev?.price) + ' → ' + price(p.price)};
}

export function traceLines(trace) {
  if (!trace) return [];
  return [evidenceSummary(trace),trace.coverage, ...trace.rows.map(row=>'Slot ' + row.slot + ' · ' + row.action +
    (row.lamports == null ? '' : ' · Account change ' + solUnits(row.lamports)) + ' · ' + txLink(row.signature))];
}

export function assess(pool, previous, now, rules) {
  const checks = [];
  const check = (name, value, level, reason) => checks.push({name, value, level, reason});
  const { liquidity, volume, authority, created } = pool;
  const age = created != null && created <= now ? (now - created) / 3600000 : null;
  const ratio = liquidity > 0 && volume != null ? volume / liquidity : null;
  const delta = sameMarket(pool, previous) && previous.liquidity > 0 && liquidity != null ?
    100 * (liquidity - previous.liquidity) / previous.liquidity : null;
  if (delta !== null) {
    const dropped = delta <= -rules.drop;
    check('Liquidity change', pct(delta), dropped ? 'flag' : 'ok', dropped ?
      'Liquidity fell at least ' + rules.drop + '% since the previous scan.' :
      'The change since the previous scan is within your drop limit.');
  }
  const young = age != null && age < rules.age && liquidity > 0;
  check('Pool liquidity', usd(liquidity), liquidity == null ? 'missing' :
    liquidity < rules.floor ? (young ? 'review' : 'flag') : 'ok',
    liquidity == null ? 'No valid liquidity amount was reported.' :
      (liquidity < rules.floor ? 'Below' : 'Meets') + ' your ' + usd(rules.floor, false) + ' minimum.' +
      (liquidity < rules.floor && young ? ' Thin new pool. Review its starting depth separately from a sudden decline.' : ''));
  check('24h turnover', ratio == null ? 'Unknown' : ratio.toFixed(2) + '×',
    ratio == null ? 'missing' : ratio >= rules.ratio ? 'review' : 'ok',
    ratio == null ? 'Volume or positive liquidity is missing.' :
      'Volume divided by current liquidity. Review at ' + rules.ratio + '× or higher.');
  check('Pool age', ageLabel(age), age == null ? 'missing' : age < rules.age ? 'review' : 'ok',
    age == null ? 'Creation date unavailable or in the future.' : 'Review pools younger than ' + rules.age + ' hours.');
  for (const [key, label, why] of [
    ['mint', 'Mint authority', 'The authority can create more base tokens.'],
    ['freeze', 'Freeze authority', 'The authority can freeze base token accounts.']
  ]) {
    const active = authority[key];
    check(label, active == null ? 'Unknown' : active ? 'Active' : 'Revoked',
      active == null ? 'missing' : active ? 'flag' : 'ok',
      active == null ? 'No reliable mint account result for this field.' : active ? why : 'The base mint reports no ' + key + ' authority.');
  }
  if (authority.program === 'Token-2022') {
    check('Token extensions', 'Inspect', 'review', 'Token-2022 capabilities need separate review. These checks only cover the two basic authorities.');
  }
  const status = ['flag', 'missing', 'review'].find(level => checks.some(c => c.level === level)) || 'ok';
  return { ...pool, age, ratio, delta, status, checks };
}

export function summarize(data, last, rules) {
  if (!comparable(data,last,rules)) last = null;
  const candidates = new Map((last?.pools ?? []).map(p => [p.id, p]));
  const prior = new Map(data.pools.filter(p=>sameMarket(p,candidates.get(p.id))).map(p=>[p.id,candidates.get(p.id)]));
  const pools = data.pools.map(p => assess(p, prior.get(p.id), data.at, rules));
  const ordered = data.source==='sample' ? data.step>last?.step : Number.isSafeInteger(last?.slot) && Number.isSafeInteger(data.slot) && data.slot>last.slot;
  for (const p of pools) {
    const s = p.signal = screenPool(p,prior.get(p.id),ordered,rules);
    if (s.now && s.now.market==null && s.then?.market!=null) {
      p.checks.push({name:'SOL comparison',value:'Unknown',level:'missing',
        reason:'The previous scan had a market quote. The latest scan cannot establish whether the readings agree.'});
      if (p.status!=='flag') p.status='missing';
    }
    if (!s.code || s.code==='usd' || s.recovered) continue;
    const [name,reason] = signalWords(s,marketCredit(data).name);
    p.checks.push({name,value:s.quotePct!=null && s.reserveDrop ? pct(s.quotePct) :
      s.now ? solUnits(s.now.chain) : 'Complete', level:s.attention,reason});
    if (s.attention==='flag' || p.status==='ok') p.status=s.attention;
  }
  const collisions=tickerGroups(pools);
  const memory=caseMemory(data,pools,last,rules);
  const counts = Object.fromEntries(Object.keys(titles).map(k => [k, pools.filter(p => p.status === k).length]));
  const total = k => pools.some(p => p[k] != null) ? pools.reduce((sum, p) => sum + (p[k] ?? 0), 0) : null;
  const changes = [], incidents = [];
  for (const p of pools) {
    const prev = prior.get(p.id);
    const notes = [];
    if (p.signal.code) {
      const row=incident(p,prev,{...data,rules},last);
      incidents.push(row);
      if (prev && (p.signal.usdDrop || p.signal.reserveDrop || p.signal.code!==prev.signal?.code))
        notes.push(p.signal.usdDrop ? 'Liquidity ' + pct(p.delta) : row.heading);
    }
    if (!prev) continue;
    for (const k of ['mint', 'freeze']) {
      if (prev.authority[k] !== p.authority[k])
        notes.push(k + ' authority ' + (p.authority[k] == null ? 'unknown' : p.authority[k] ? 'active' : 'revoked'));
    }
    if (prev.status !== p.status) notes.push(titles[prev.status] + ' → ' + titles[p.status]);
    if (notes.length) changes.push({ id: p.id, pair: p.base + ' / ' + p.quote, note: notes.join(' · ') });
  }
  const band = i=>i.signal.recovered?0:i.signal.attention==='flag'?3:i.signal.code==='gap'?2:1;
  incidents.sort((a,b)=>band(b)-band(a) || b.signal.advice.priority-a.signal.advice.priority ||
    (a.delta??0)-(b.delta??0) || b.before-b.after-(a.before-a.after));
  return { ...data, collisions, memory, incidents, previousSlot:last?.slot ?? null, rules: { ...rules }, pools, liquidity: total('liquidity'), volume: total('volume'),
    counts, changes, compared: pools.filter(p => prior.has(p.id)).length,
    previousAt: last?.at ?? null, unknown: pools.filter(p => p.checks.some(c => c.level === 'missing')).length };
}

export function restoreSummaries(scans) {
  const loaded=[];
  for (const row of [...scans].sort((a,b)=>a.at-b.at))
    loaded.unshift(summarize(row,priorFor(row,loaded,row.rules),row.rules));
  return loaded;
}

export function comparisonLines(i,providerName='CoinGecko') {
  return [['Previous',i.signal.then],['Current',i.signal.now]].filter(([,v])=>v)
    .map(([when,v])=>when+' · Real SOL reserve '+solUnits(v.chain)+' · '+providerName+' quote side '+
      (v.market==null?'unavailable':solUnits(v.market))+(v.gap==null?'':' · Reported minus on-chain '+solUnits(v.gap)));
}

export function runText(run) {
  const lines=['Agent · '+run.state, ...(run.cases?run.cases.map(c=>'Pool  '+c.id+' · '+c.code+' · '+c.state+' · transaction budget '+c.budget+(c.attempted==null?'':' planned · '+c.attempted+' attempted across intervals'+(c.escalation?' · recheck allowance '+c.escalation.budget:''))):run.id ? ['Pool  '+run.id] : []),...run.steps.map(x=>new Date(x.at).toISOString()+' · '+x.message)];
  return lines.join('\n');
}

export function reportText(scan) {
  const clean = s => String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');
  const {floor, ratio, age, drop} = scan.rules;
  const credit=marketCredit(scan);
  return [
    'AETHRA SCOUT  /  SOLANA POOL BRIEF', '',
    scan.source === 'sample' ? 'SAMPLE ONLY • Fictional pools and simulated market activity.' :
      credit.label+' • '+credit.url,
    ...(archiveName(scan)?['Saved '+archiveName(scan)+' observations • Reassessed locally with Scout V4.2.']:[]),
    'Scan time (UTC)  ' + new Date(scan.at).toISOString(),
    '',...briefLines(scan),'',
    ...eventList(scan).flatMap(e=>['RECHECK WINDOW',...eventLines(e),'']),
    'SCAN DETAIL',
    'Feed  ' + scan.feed + ' • ' + scan.pools.length + (scan.hosted?' pools from a shared snapshot':' pools including watched and revisited pools'),
    ...(scan.hosted?['Read-only snapshot. No scan-to-scan transaction tracing.'+(scan.stale?' Older reading returned.':'')]:[]),
    'Finalized Solana slot  ' + (scan.slot ?? 'unavailable'),
    'Minimum liquidity ' + usd(floor, false) + ' • Turnover ' + ratio + '× • Young pool ' + age + 'h • Liquidity drop ' + drop + '%',
    'Active base mint or freeze authority triggers a flag. Missing fields stay unknown.',
    'Low starting depth on a young pool goes to Review. Zero liquidity or a threshold drop triggers a flag.',
    ...scan.notes, '', 'SUMMARY',
    ...Object.entries(scan.counts).map(([k,v]) => titles[k] + '  ' + v),
    'Pools with missing required checks  ' + scan.unknown,
    'Comparable SOL quantities  ' + scan.pools.filter(p=>p.signal?.now?.market!=null).length +
       ' of ' + scan.pools.filter(p=>p.signal?.now).length + ' observed open curves',
    'Near-empty SOL reserves  ' + scan.pools.filter(p=>p.signal?.now?.low).length,
    'Material SOL differences  ' + scan.pools.filter(p=>p.signal?.now?.mismatch).length, '', 'CHANGES',
    scan.previousAt ? 'Compared ' + scan.compared + ' pools with ' + new Date(scan.previousAt).toISOString() :
      'First snapshot for these settings.',
    ...scan.changes.map(c => clean(c.pair) + '   ' + c.id + '   ' + c.note),
    ...(scan.previousAt && !scan.changes.length ? ['No scan-to-scan transitions among matching pools. Recheck windows are evaluated separately.'] : []),
    ...venueLines(scan),
    '', 'SHARED TICKERS  /  VERIFY MINTS',
    ...(scan.collisions.length?scan.collisions.flatMap(g=>[clean(g.symbol)+' · '+g.mints+' different mints',
      ...scan.pools.filter(p=>g.ids.includes(p.id)).map(p=>'Mint '+p.mint+' · Pool '+p.id+' · '+clean(p.dex)+' · '+usd(p.liquidity,false))]):['No shared tickers among known base mints.']),
    '', 'CASE MEMORY  /  SAME POOL AND BOTH MINTS',
    scan.memory.open.length+' open · '+scan.memory.closed.length+' recovered · '+(scan.recalled?.length??0)+' automatic revisits requested',
    ...[...scan.memory.open,...scan.memory.closed].map(m=>clean(m.pair)+' · '+m.id+' · '+m.status+' · '+m.state+' · '+m.reason+' · '+m.seen+(m.seen===1?' reading':' readings')+' · first '+new Date(m.first).toISOString()),
    '', 'SCOUT V4.2  /  INVESTIGATIONS',
    'Open Pump curves · Low SOL at 0.000010000 or less · Difference at least 0.01 SOL and 20% of the larger reading.',
    'Local model ranks follow-ups from synthetic examples. It does not establish cause or estimate probability.',
    ...(scan.run ? [runText(scan.run)] : []),
    ...(scan.incidents.length ? [
      scan.source==='sample'?'Simulated interval. No Solana requests.':'Finalized slot window  ' + (scan.previousSlot??'unknown') + ' (exclusive) → ' + (scan.slot??'unknown') + ' (inclusive)',
      'Market quotes and finalized accounts are read separately. Cause assessments are provisional.',
      ...scan.incidents.flatMap(i=>['',clean(i.pair)+' · '+i.id+' · '+i.heading,
        'Reported USD  '+(i.before??'unknown')+' → '+(i.after??'unknown')+' · '+pct(i.delta)+' · '+i.priceNote,
        'Evidence · '+evidenceLevel(i)+' · '+(caseFor(scan.run,i.id)?.state??'No automatic check for this pool'),
        'Local triage · '+i.signal.advice.label+' · '+i.signal.advice.brief, 'Initial suggestion · '+i.signal.advice.next,
        i.title+' · '+i.detail,i.evidence,
        ...comparisonLines(i,credit.name),'Before  '+i.previousReserve,'After  '+i.reserve,
        ...(i.turnover?[i.turnover]:[]),
        ...(scan.source==='live'?[explorer(i.id),marketLink(i.id),...traceLines(i.trace),...(priorReconciliation(i)?[priorReconciliation(i)]:[])]:[])])
    ] : ['No investigation triggers in this snapshot.']),
    '', 'POOL CHECKS',
    ...scan.pools.flatMap(p => [
      '', clean(p.base) + ' / ' + clean(p.quote) + ' · ' + clean(p.dex) + ' · ' + titles[p.status],
      'Pool  ' + p.id, 'Base mint  ' + (p.mint ?? 'unknown'), 'Quote mint  ' + (p.quoteMint ?? 'unknown'),
      'Reported liquidity USD  ' + (p.liquidity ?? 'unknown') + ' · Base price USD  ' + (p.price ?? 'unknown'),
      reserveText(p),
      ...p.checks.map(c => '  ' + c.name + ' · ' + c.value + ' · ' + titles[c.level] + ' · ' + c.reason)
    ]),
    '', 'For research. A clean result cannot establish safety, tradeability or token authenticity.'
  ].join('\n');
}

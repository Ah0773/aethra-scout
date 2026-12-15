import { advise } from '../lib/analyst.mjs';

// The low-reserve cutoff is a screening rule, never a claim about trade execution.
// Compare SOL against SOL. Never compare the value of both assets with one side.
export const reserveFloor = 10000n;
const minimumGap = 10000000n;
const percentMove = (x,y) => x > 0 && y != null ? (y-x)/x*100 : null;
const atomicMove = (x,y) => BigInt(x) > 0n ? 100*Number(BigInt(y)-BigInt(x))/Number(x) : null;

export function balanceCheck(pool) {
  if (!pool?.curve || pool.curve.complete) return null;
  const chain = BigInt(pool.curve.quoteLamports);
  const n = pool.composition?.quote;
  const atoms = Math.round(n*1e9);
  const market = Number.isFinite(n) && n>=0 && Number.isSafeInteger(atoms) ? BigInt(atoms) : null;
  const difference = market == null ? null : market-chain;
  const magnitude = difference == null ? null : (difference<0n ? -difference : difference);
  const mismatch = magnitude != null && magnitude>=minimumGap && magnitude*5n >= (market>chain ? market : chain);
  return {chain:String(chain), market:market==null?null:String(market),
    gap:difference==null?null:String(difference),direction:mismatch ? Math.sign(Number(difference)) : 0,
    mismatch, low:chain<=reserveFloor};
}

// prior is already scoped by source, feed, rules, pool address and both mint addresses.
export function screenPool(p,prior,ordered,rules) {
  const now = balanceCheck(p), then = ordered ? balanceCheck(prior) : null;
  const repeated = !!(now?.mismatch && then?.direction===now.direction);
  const realPair = !!(now && then);
  const tokenPair = !p.curve && !prior?.curve && prior?.composition && p.composition;
  const quotePct = realPair ? atomicMove(then.chain,now.chain) :
    tokenPair ? percentMove(prior.composition.quote,p.composition.quote) : null;
  const basePct = realPair ? atomicMove(prior.curve.baseRaw,p.curve.baseRaw) :
    tokenPair ? percentMove(prior.composition.base,p.composition.base) : null;
  const usdDrop = p.delta!=null && p.delta<=-rules.drop;
  const reserveDrop = realPair && !then.low && quotePct!=null && quotePct<=-rules.drop;
  const completed = !!(ordered && prior?.curve && !prior.curve.complete && p.curve?.complete);
  const aligned = !!(then?.mismatch && now?.market!=null && !now.mismatch);
  const refilled = !!(then?.low && now && !now.low);
  const usdRebound = !!(prior?.delta!=null && prior.delta<=-rules.drop && p.delta>0);
  const code = completed ? 'complete' : reserveDrop ? 'reserve' : usdDrop ? 'usd' :
    repeated ? 'repeat' : now?.mismatch ? 'gap' : now?.low ? 'thin' :
    aligned ? 'aligned' : refilled ? 'refill' : usdRebound ? 'rebound' : null;
  if (!code) return {now,then,code,quotePct};
  const features = {basePct,quotePct,usdPct:p.delta,repeatMismatch:repeated,
    lowReserve:!!now?.low,mismatch:!!now?.mismatch,complete:!!p.curve?.complete,
    hasPrior:!!prior && (!p.curve || ordered),turnover:p.ratio,ageMinutes:p.age==null ? null : p.age*60};
  const advice = advise(features);
  const attention = ['reserve','usd','repeat','complete'].includes(code) ? 'flag' : 'review';
  const recovered = ['aligned','refill','rebound'].includes(code);
  return {now,then,code,quotePct,usdDrop,reserveDrop,repeated,recovered,attention,advice};
}

export function signalWords(s,providerName='CoinGecko') {
  switch(s.code) {
    case 'gap': return ['SOL readings differ',providerName+' and the open curve report different SOL quantities. Check again at a newer slot.'];
    case 'repeat': return ['Repeated SOL discrepancy','The gap persisted across two finalized slots. The market reading may be cached. Its timing and the cause remain unverified.'];
    case 'thin': return ['Near-empty SOL reserve','An open curve can start with little or no SOL. Low reserves alone cannot establish a withdrawal.'];
    case 'complete': return ['Curve completed','The curve changed from open to complete. Verify a migration before following a successor pool.'];
    case 'aligned': return ['Readings back within tolerance','The latest pair of SOL readings falls within the comparison threshold.'];
    case 'refill': return ['Reserve above the floor again','The curve now holds more than the low-reserve threshold. Its ability to fill a trade is untested.'];
    case 'rebound': return ['USD liquidity rose after a decline','Reported liquidity has risen since the last alert. This does not establish a full recovery.'];
    case 'reserve': return ['SOL reserve fell','The finalized curve holds less SOL than in the prior scan.'];
    default: return ['USD liquidity fell','The reported USD decline crossed the configured threshold.'];
  }
}

export function evidenceSummary(trace) {
  if (!trace) return '';
  if (!trace.rows.length) return trace.partial?'No transactions verified. Coverage is incomplete.':'No successful transactions found within the checked interval. Cause unresolved.';
  const counts = new Map();
  for (const row of trace.rows) {
    for (const action of new Set(row.action.split(' + '))) counts.set(action,(counts.get(action)??0)+1);
  }
  const labels = [...counts].map(([a,n])=>a+' ×'+n).join(' · ');
  const found = [
    counts.has('LP withdrawal') ? 'A withdrawal instruction was observed.' : '',
    counts.has('Migration') ? 'A migration instruction was observed.' : '',
    counts.has('Sell') ? 'Sale activity was observed.' : '',
    [...counts.keys()].some(k=>k.endsWith('fee sweep')) ? 'Fee movements are separate from sales.' : ''
  ].filter(Boolean).join(' ');
  return [labels,found || 'The inspected transactions do not establish a cause.',
    trace.partial ? 'Partial sample. Other events may be missing.' :
    found ? 'These actions do not explain an exact USD percentage.' : ''].filter(Boolean).join(' ');
}

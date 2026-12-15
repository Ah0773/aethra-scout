import { balanceCheck, reserveFloor } from './signals.mjs';

const validCaseSlot=n=>Number.isSafeInteger(n) && n>=0;
const caseAtoms=n=>typeof n==='string' && /^\d{1,20}$/.test(n) ||
  (Number.isSafeInteger(n) && n>=0);

// This is an independent Solana-only interval. An old market quote cannot
// supply a new paired reading, and account balances include more than reserves.
export function recheckEvent(scan,pool,recheck,rules=scan.rules) {
  if(!validCaseSlot(scan.slot)||!validCaseSlot(recheck?.slot)||recheck.slot<=scan.slot ||
     !pool?.curve||pool.curve.complete||!caseAtoms(pool.curve.quoteLamports)||
     !caseAtoms(recheck.quoteLamports)) return;
  const before=BigInt(pool.curve.quoteLamports),after=BigInt(recheck.quoteLamports);
  const drop=rules?.drop??30;
  let reason;
  if(recheck.complete)reason='Curve completed. Verify whether liquidity migrated.';
  else if(before>reserveFloor && 100*Number(before-after)/Number(before)>=drop)
    reason='The reserve fell by at least '+drop+'% during the recheck.';
  else if(before>reserveFloor && after<=reserveFloor)
    reason='The reserve fell into the near-empty range during the recheck.';
  if(reason)return {from:scan.slot,to:recheck.slot,delta:String(after-before),reason};
}

// Stable means the same on-chain SOL reserve and the same quoted quantity
// (including missing). A changed reserve immediately resets the quiet period.
export const readingKey=now=>now ? now.chain+'/'+(now.market??'?') : null;

export function classifyCase(signal,stableCount) {
  const result=(status,priority,reason,delayMs=0)=>({status,priority,reason,delayMs,stableCount});
  if(signal.code==='complete')return result('Migration under review',4,'Check for a verified successor pool.');
  if(signal.reserveDrop || signal.usdDrop)
    return result('Escalated',3,signal.reserveDrop?'The SOL reserve crossed the drop threshold.':
      'Reported USD liquidity crossed the drop threshold.');
  if(signal.recovered)return result('Recovered',0,'A new reading met the follow-up threshold.');
  if(signal.repeated && stableCount<=2)
    return result('Persistent',3,'A second finalized observation confirms the discrepancy.');
  if(stableCount>=2) {
    const minutes=Math.min(360,30*2**(stableCount-2));
    return result('Persistent',1,'Unchanged SOL readings across '+stableCount+' observations.',minutes*60000);
  }
  return result('New',2,'A fresh signal needs a follow-up.');
}

// The planner receives raw history, newest first. Scope the streak to this
// feed, source, rule set and exact mint pair. Never count duplicate slots.
export function casePolicy(scan,previous,incident,rules=scan.rules) {
  const key=readingKey(incident.signal.now);
  if(!key)return classifyCase(incident.signal,1);
  let slot=-1,count=0;
  for(let i=previous.length-1;i>=0;i--) {
    const s=previous[i];
    if(s.at>=scan.at || s.source!==scan.source || s.feed!==scan.feed ||
       !['age','floor','ratio','drop'].every(k=>s.rules?.[k]===rules?.[k]) ||
       !validCaseSlot(s.slot)||s.slot<=slot)continue;
    const p=s.pools.find(p=>p.id===incident.id);
    if(!p)continue;
    if(!p.mint||!p.quoteMint||p.mint!==incident.mint||p.quoteMint!==incident.quoteMint){
      count=0;continue;
    }
    const item=s.run?.cases?.find(c=>c.id===p.id)??(s.run?.id===p.id?s.run:null);
    const r=item?.recheck;
    const checked=validCaseSlot(r?.slot)&&r.slot>s.slot;
    const changed=checked && (r.complete||r.quoteLamports!==p.curve?.quoteLamports);
    slot=checked?r.slot:s.slot;
    count=!changed && readingKey(balanceCheck(p))===key ? count+1 : 0;
  }
  if(!validCaseSlot(scan.slot)||scan.slot<=slot)
    return {status:'Unresolved',priority:0,reason:'Waiting for a newer finalized slot.',delayMs:0,stableCount:count};
  return classifyCase(incident.signal,count+1);
}

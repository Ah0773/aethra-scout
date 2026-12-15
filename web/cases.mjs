import { classifyCase, readingKey, recheckEvent } from './policy.mjs';
import { reserveFloor } from './signals.mjs';

// Rebuilt from retained observations. Never join records by ticker.
const caseKey=p=>JSON.stringify([p.id,p.mint,p.quoteMint]);
const identifiable=p=>!!(p.id && p.mint && p.quoteMint);

export function tickerGroups(pools) {
  const bins=new Map();
  for(const p of pools) {
    const symbol=String(p.base??'').normalize('NFKC').trim().toUpperCase();
    if(!p.mint || !symbol || ['?','UNKNOWN','N/A','—'].includes(symbol)) continue;
    if(!bins.has(symbol)) bins.set(symbol,[]);
    bins.get(symbol).push(p);
  }
  const groups=[];
  for(const [symbol,members] of bins) {
    const mints=new Set(members.map(p=>p.mint)).size;
    if(mints<2) continue;
    const ids=members.map(p=>p.id);
    groups.push({symbol,mints,ids});
    for(const p of members) {
      p.sameSymbol=mints;
      p.checks.push({name:'Shared ticker',value:mints+' mints',level:'review',
        reason:'Different base mints share this symbol. Compare the full mint before following a pool.'});
      if(p.status==='ok') p.status='review';
    }
  }
  return groups;
}

// Threshold crossings stay open until the original baseline is inside the
// configured band again. A small uptick after a large decline is insufficient.
function trackDeclines(row,p,prior,event,drop) {
  const s=p.signal;
  if(s.usdDrop && prior?.liquidity>0)
    row.usdStart=Math.max(row.usdStart??0,prior.liquidity);
  const anchor=s.reserveDrop ? s.then?.chain : event ? s.now?.chain : null;
  if(anchor!=null && BigInt(anchor)>BigInt(row.reserveStart??0))row.reserveStart=anchor;
  if(row.usdStart!=null && Number.isFinite(p.liquidity) &&
     (row.usdStart-p.liquidity)*100/row.usdStart<drop)delete row.usdStart;
  if(row.reserveStart!=null && s.now && !event &&
     100*Number(BigInt(row.reserveStart)-BigInt(s.now.chain))/Number(row.reserveStart)<drop)
    delete row.reserveStart;
  row.drop=row.reserveStart!=null?'reserve':row.usdStart!=null?'usd':null;
}

function waitingCase(row,state,reason) {
  row.state=state;
  row.status='Unresolved';
  row.reason=reason;
  return row;
}

function observeCase(scan,p,old,prior,seq,rules) {
  const s=p.signal,now=s.now,item=caseFor(scan.run,p.id);
  const event=recheckEvent(scan,p,item?.recheck,rules);
  if(!old && !event && (!s.code || s.recovered))return;
  const row=old??{id:p.id,mint:p.mint,quoteMint:p.quoteMint,pair:p.base+' / '+p.quote,
    first:scan.at,seen:0,last:scan.at,age:0,attempt:0,seq:-1,stableCount:0,delayMs:0};
  const fresh=Number.isSafeInteger(seq)&&seq>=0;
  if(old && (!fresh || seq<=row.seq))
    return waitingCase(row,'Waiting for a newer slot','This reading cannot replace a newer or identical slot.');

  row.seq=fresh?seq:-1;
  row.code=s.code??row.code;
  row.priority=s.advice?.priority??row.priority??0;
  const key=readingKey(now);
  const count=key && key===row.reading ? row.stableCount+1 : 1;
  row.reading=key;
  const policy=classifyCase(s,count);
  row.stableCount=count;
  row.delayMs=policy.delayMs;
  const paired=now?.market!=null;
  const waiting=(row.gap && !paired)||(row.low && !now)||
    (row.reserveStart!=null&&!now)||(row.usdStart!=null&&!Number.isFinite(p.liquidity));
  if(row.gap && !paired && !p.curve?.complete && !p.checks.some(c=>c.name==='SOL comparison')) {
    p.checks.push({name:'SOL comparison',value:'Unknown',level:'missing',
      reason:'An earlier discrepancy remains open until both sources can be compared again.'});
    if(p.status!=='flag')p.status='missing';
  }
  if(paired)row.gap=now.mismatch;
  if(now)row.low=now.low;
  trackDeclines(row,p,prior,event,rules?.drop??30);
  if(!fresh)return waitingCase(row,'Waiting for a newer slot','A finalized slot is required for follow-up.');

  // A Solana-only recheck can open a new interval. It cannot close a gap
  // against a stale market quote or retroactively change an earlier decision.
  if(Number.isSafeInteger(item?.recheck?.slot) && item.recheck.slot>row.seq) {
    row.seq=item.recheck.slot;
    row.checkedAt=scan.at;
    if(now?.chain!==item.recheck.quoteLamports) {
      row.reading=null;
      row.delayMs=0;
      row.stableCount=1;
    }
  }
  if(event) {
    const historical=!!(scan.imported||scan.legacy||scan.v31);
    row.event={...event,historical};
    const action=item.escalation;
    if(!historical && action?.from===event.from && action.to===event.to && action.delta===event.delta)
      row.event.state=action.state;
    row.low=!item.recheck.complete && BigInt(item.recheck.quoteLamports)<=reserveFloor;
  }
  if(!waiting || event || p.curve?.complete) {
    row.seen++;row.last=scan.at;row.age=0;
    delete row.escalatedAt;
  }
  if(row.migration || p.curve?.complete || (event && item.recheck.complete)) {
    row.migration=true;
    row.status='Migration under review';
    row.state='Curve complete · check migration';
    row.reason='Curve completion alone does not verify a successor pool.';
    return row;
  }
  if(event || s.usdDrop || s.reserveDrop) {
    row.status='Escalated';
    row.state=event?'Reserve changed during recheck':old?'New signal':'First observation';
    row.reason=event?.reason??policy.reason;
    row.escalatedAt=scan.at;
    return row;
  }
  if(waiting)return waitingCase(row,'Waiting for evidence','An earlier signal still needs a comparable reading.');
  if(row.gap||row.low||row.drop) {
    row.status=old?'Persistent':'New';
    row.state=old?'Still present':'First observation';
    row.reason=row.drop?'The reading remains below the original threshold.':
      old && policy.status==='New'?'The alert is still present. The readings changed.':policy.reason;
    return row;
  }
  row.status='Recovered';
  row.state='Within thresholds';
  row.delayMs=0;
  row.reason='The tracked signals are within thresholds again. The earlier cause may still be unknown.';
  return row;
}

export function caseMemory(scan,pools,previous,rules=scan.rules) {
  const seq=scan.source==='sample'?scan.step:scan.slot;
  const prior=new Map((previous?.pools??[]).filter(identifiable).map(p=>[caseKey(p),p]));
  const active=new Map(),closed=[];
  const requested=new Set(scan.recalled||[]);
  for(const old of previous?.memory?.open??[]) {
    if(old.age>=47)continue;
    const row={...old,age:old.age+1,attempt:requested.has(old.id)?scan.at:old.attempt};
    delete row.event;
    active.set(caseKey(old),waitingCase(row,'Absent from scan','The exact pool and both mints were absent.'));
  }
  for(const p of pools) {
    if(!identifiable(p))continue;
    const key=caseKey(p);
    const row=observeCase(scan,p,active.get(key),prior.get(key),seq,rules);
    if(!row)continue;
    if(row.status==='Recovered') {
      active.delete(key);
      closed.push(row);
    } else active.set(key,row);
  }
  const rank={'Escalated':5,'Migration under review':4,New:3,Persistent:2,Unresolved:1};
  const open=[...active.values()].sort((a,b)=>rank[b.status]-rank[a.status] ||
    Number(b.gap??false)-Number(a.gap??false) || Number(!!b.drop)-Number(!!a.drop) ||
    b.priority-a.priority || a.first-b.first);
  return {open,closed};
}

// Reserve at least one of four slots for rotation, even during repeated
// bursts. An urgent case gets one priority revisit, then rejoins the queue.
export function followTargets(last,watched,now=last?.at) {
  const seen=new Set(watched), result=[];
  const list=[...(last?.memory?.open??[])].sort((a,b)=>a.attempt-b.attempt||a.first-b.first);
  const urgent=row=>row.status==='Escalated'||row.escalatedAt>row.attempt;
  const freshGap=row=>row.status==='New'&&row.gap;
  const take=row=>{
    if(seen.has(row.id))return;
    result.push(row);seen.add(row.id);
  };
  for(const filter of [urgent,freshGap]) {
    for(const row of list) {
      if(result.length===3)break;
      if(filter(row))take(row);
    }
  }
  for(const row of list) {
    if(result.length===4)break;
    const checked=Math.max(row.attempt,row.checkedAt??0);
    if(urgent(row)||freshGap(row)||(row.delayMs && checked && now-checked<row.delayMs))continue;
    take(row);
  }
  for(const row of list) {
    if(result.length===4)break;
    if(urgent(row)||freshGap(row))take(row);
  }
  return result;
}

export function evidenceLevel(i) {
  const tr=i.trace;
  if(!tr) return i.signal.recovered?'Follow-up reading':'Observation only';
  if(!tr.rows.length) return tr.partial?'Incomplete search':'No successful transactions found';
  const tagged=tr.rows.some(row=>row.action && row.action!=='Unclassified');
  return (tagged?'Decoded activity':'Unclassified activity')+(tr.partial?' · partial sample':'');
}

export function caseFor(run,id) {
  return run?.cases?.find(c=>c.id===id) ?? (run?.id===id?run:undefined);
}

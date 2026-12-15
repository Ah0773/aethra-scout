import { esc, icon } from './art.mjs';
import { recheckEvent } from './policy.mjs';
import { caseFor, evidenceLevel } from './cases.mjs';
import { reconcile } from './evidence.mjs';
import { marketCredit, venueGroups } from './venues.mjs';

export const archiveName=h=>h.v4?'V4':h.imported?'V2':h.v31?'V3.1':h.legacy?'V3':null;
const bfClean=s=>String(s??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,' ');
const bfSigned=v=>{
  if(v==null)return 'Unknown';
  const n=BigInt(v),a=n<0n?-n:n;
  return (n<0n?'−':'')+(a/1000000000n)+'.'+String(a%1000000000n).padStart(9,'0')+' SOL';
};
const bfUsd=v=>!Number.isFinite(v)?'Unknown':v>0&&v<0.01?'<$0.01':'$'+v.toLocaleString('en-US',{minimumFractionDigits:v%1?2:0,maximumFractionDigits:2});
const bfLink=(url,name)=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)} ↗</a>`;
const bfMarket=id=>'https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(id);
const bfExplorer=id=>'https://solscan.io/account/'+encodeURIComponent(id);
const bfTx=sig=>'https://solscan.io/tx/'+encodeURIComponent(sig);
const bfTime=at=>new Date(at).toISOString().replace('T',' ').replace(/\.\d+Z$/,' UTC');
const bfPoolName=p=>bfClean(p.base)+' / '+bfClean(p.quote);
const bfSlotRange=e=>'Slots '+e.from+' (exclusive) → '+e.to+' (inclusive)';
const bfNext=e=>e.item.recheck.complete?'Verify the successor pool and migration instruction.':
  !e.trace?'Check finalized transactions in the recheck interval.':
  e.trace.partial?pendingCount(e.trace)?'Review the missing signatures before attributing this change.':'Confirm signature history back to the earlier slot before attributing this change.':
  e.balance.unexplained==='0'?'Compare the next market reading with the finalized reserve.':
  'Review transaction details and any remaining balance difference.';

// Saved checks and subsequent manual evidence live in different records.
// Never backdate a new transaction search or replace the original agent log.
export function eventFor(scan,pool) {
  if(!pool)return;
  const item=caseFor(scan.run,pool.id);
  if(!item || item.id!==pool.id)return;
  const event=recheckEvent(scan,pool,item.recheck,scan.rules);
  if(!event)return;
  const match=r=>r?.from===event.from && r.to===event.to;
  const later=scan.followUps?.find(r=>r.id===pool.id && match(r));
  const auto=match(item.escalation)?item.escalation:null;
  const trace=later?.trace??auto?.trace;
  const origin=later?'Manual follow-up · '+bfTime(later.checkedAt):
    auto?'Automatic recheck · '+auto.state:archiveName(scan)?'Saved '+archiveName(scan)+' observation · V4.2 reassessment':'Recheck observation';
  const balance=reconcile(pool,{...item,escalation:{...event,trace}});
  const heading=item.recheck.complete?'Curve completed during recheck':'Reserve fell during recheck';
  return {...event,pool,item,auto,later,trace,origin,balance,heading};
}

export function eventList(scan) {
  return scan.pools.map(p=>eventFor(scan,p)).filter(Boolean).sort((a,b)=>
    Number(BigInt(a.delta)-BigInt(b.delta)));
}

export function priorityIncident(scan) {
  const key=eventList(scan)[0]?.pool.id??scan.run?.cases?.[0]?.id??scan.run?.id;
  return scan.incidents.find(i=>i.id===key)??scan.incidents[0];
}

export function priorReconciliation(i) {
  if(!i.balancePair || !i.trace?.rows?.length)return '';
  const {from,to,before,after}=i.balancePair;
  const b=reconcile({id:i.id,mint:i.mint,quoteMint:i.quoteMint,curve:{accountLamports:before}},
    {id:i.id,recheck:{slot:to,accountLamports:after},escalation:{from,to,trace:i.trace}});
  return 'Full account change '+bfSigned(b.accountDelta)+' · Sample net '+amount(b.net)+
    ' · Unexplained '+bfSigned(b.unexplained)+'. '+b.summary;
}

const amount=v=>v!=null && BigInt(v)>0n?'+'+bfSigned(v):bfSigned(v);
const pendingCount=t=>Number.isSafeInteger(t?.found)?Math.max(0,t.found-t.rows.length):null;
function traceNote(t) {
  if(!t)return '';
  const n=pendingCount(t),d=t.diagnostics;
  return [n?n+' unverified':null,d?d.attempted+' reads on last check':null,d?.previouslyVerified?d.previouslyVerified+' retained':null,
    d?.unavailable?d.unavailable+' unavailable':null,d?.rejected?d.rejected+' rejected':null,d?.failed?d.failed+' failed':null,
    d?.conflicts?'Signature history conflict':null,d?.rateLimited?'Rate limit reached':null,
    d?.boundaryReached===false?'Earlier boundary unverified':null].filter(Boolean).join(' · ');
}

// Both bars share one zero and one scale. Reserve amounts never enter this comparison.
function balanceChart(b) {
  if(b.net==null || b.accountDelta==null)return '';
  const size=Math.max(1,Math.abs(Number(b.net)),Math.abs(Number(b.accountDelta)));
  const bar=(label,value)=>{
    const pixels=Math.round(Math.abs(Number(value))/size*500)/10;
    return `<div><span>${label}</span><i aria-hidden="true"><u class="${BigInt(value)<0n?'out':'in'}" style="width:${pixels}%"></u></i><b>${amount(value)}</b></div>`;
  };
  return `<div class="bf-flows">${bar('Verified net',b.net)}${bar('Full account',b.accountDelta)}</div>`;
}

export function eventLines(e) {
  if(!e)return [];
  const {item,balance:b,pool:p}=e;
  return [bfPoolName(p)+' · '+e.heading+' · '+e.origin,
    'Pool '+p.id+' · Mint '+p.mint, bfSlotRange(e),
    'Trading reserve '+bfSigned(p.curve.quoteLamports)+' → '+bfSigned(item.recheck.quoteLamports)+' · Change '+bfSigned(e.delta),
    'Full account change '+bfSigned(b.accountDelta)+' · Sample net '+amount(b.net)+' · Unexplained '+bfSigned(b.unexplained),
    b.coverage+' · '+b.summary,...(traceNote(e.trace)?[traceNote(e.trace)]:[]), 'Next action · '+bfNext(e),
    ...(e.trace?.rows??[]).map(r=>'Slot '+r.slot+' · '+bfClean(r.action)+' · '+bfSigned(r.lamports)+' · '+bfTx(r.signature)),
    ...(e.later&&e.auto?.trace?['Original automatic sample · '+e.auto.trace.coverage,
      ...e.auto.trace.rows.map(r=>'Slot '+r.slot+' · '+bfClean(r.action)+' · '+bfTx(r.signature))]:[])];
}

export function eventPanel(e,busy,checking) {
  if(!e)return '';
  const {pool:p,item,balance:b,trace}=e;
  return `<section class="bf-event">
    <div class="bf-bar"><b>${esc(e.heading)}</b><span>${esc(e.origin)}</span></div>
    <div class="bf-stops">
      <div>Slot ${e.from}<strong>${bfSigned(p.curve.quoteLamports)}</strong></div>
      ${icon('right',18)}<div>Slot ${e.to}<strong>${bfSigned(item.recheck.quoteLamports)}</strong></div>
      <div>Reserve change<strong>${bfSigned(e.delta)}</strong></div>
    </div>
    ${balanceChart(b)}
    <p>${esc(b.summary)} ${esc(bfNext(e))}</p>
    ${traceNote(trace)?`<small>${esc(traceNote(trace))}</small>`:''}
    ${trace?`<details class="bf-ledger"><summary>${esc(b.coverage)} · Account reconciliation</summary>
      <p>Full account change <b>${bfSigned(b.accountDelta)}</b> · Sample net <b>${amount(b.net)}</b> · Unexplained <b>${bfSigned(b.unexplained)}</b></p>
      <p>Includes transfers and fees. Trading reserves are measured separately. No USD change is attributed to individual instructions.</p>
      ${trace.rows.map(r=>`<div class="tx-row">${bfLink(bfTx(r.signature),'Slot '+r.slot+' · '+r.signature.slice(0,7))}<b>${esc(r.action)}</b><span>${bfSigned(r.lamports)}</span></div>`).join('')}
      </details>`:''}
    ${(!trace || trace.partial || !trace.rows.length)?`<button data-recheck-trace="${esc(p.id)}" ${busy||checking?'disabled':''}>${checking===p.id?'Checking…':trace?'Retry missing evidence':'Trace recheck'} on Solana</button>`:''}
    <button data-case-card="${esc(p.id)}">${icon('download',15)} Save evidence card</button>
    <small>${esc(bfSlotRange(e))} · Solana only. The market quote was not refreshed.</small>
  </section>`;
}

export function executiveBrief(scan,selectedId) {
  const chosen=scan.incidents.find(i=>i.id===selectedId);
  const i=chosen??priorityIncident(scan);
  const event=chosen?eventFor(scan,scan.pools.find(p=>p.id===chosen.id)):eventList(scan)[0];
  const groups=venueGroups(scan.pools);
  const venue=groups.find(v=>v.mint===(event?.pool.mint??i?.mint))??groups[0];
  const p=event?.pool??scan.pools.find(p=>p.id===i?.id)??scan.pools.find(p=>p.status==='flag')??venue?.highest;
  const name=p?bfPoolName(p):'Market overview';
  const label=event?.heading??i?.heading??(p?.status==='flag'?'Review pool checks':'No new reserve trigger');
  const note=event?bfSigned(p.curve.quoteLamports)+' → '+bfSigned(event.item.recheck.quoteLamports)+' over '+(event.to-event.from)+' finalized slots.':
    i?.signal.now?'Trading reserve '+bfSigned(i.signal.now.chain)+(i.signal.now.market!==null?' · Quote side '+bfSigned(i.signal.now.market):' · Market amount unavailable'):
    i?bfUsd(i.before)+' → '+bfUsd(i.after)+' in reported liquidity.':
    p?.status==='flag'?p.checks.find(c=>c.level==='flag')?.reason:'No comparable reserve event in this scan.';
  const status=event?[event.balance.coverage,traceNote(event.trace)].filter(Boolean).join(' · ')+'. '+event.balance.summary:i?evidenceLevel(i)+'. '+(i.trace?priorReconciliation(i)||i.trace.coverage:i.detail):scan.unknown?'Some required readings are missing.':'An unflagged pool can still carry risk.';
  const next=event?bfNext(event):i?.trace?i.trace.partial?'Review the unsampled activity before assigning a cause.':'Compare the next reading and review the verified activity.':i?.signal.advice.next??'Review individual pool checks before the next scan.';
  return {event,i,p,venue,name,label,note,status,next};
}

export function briefLines(scan,selectedId) {
  const {event,i,p,venue,name,label,note,status,next}=executiveBrief(scan,selectedId);
  const out=['MARKET INTEGRITY BRIEF', name+' · '+label, note,'Evidence · '+status,'Next action · '+next];
  if(event && BigInt(event.pool.curve.quoteLamports)>0n)out.push('Trading reserve change '+(100*Number(BigInt(event.delta))/Number(BigInt(event.pool.curve.quoteLamports))).toFixed(2).replace('-','−')+'% · '+amount(event.delta));
  if(event && i?.signal.now?.market!=null)out.push('Initial quote balance · '+bfSigned(i.signal.now.market)+(scan.source==='live'?' · CoinGecko snapshot held fixed during the recheck':' · Simulated'));
  if(event?.balance.net!=null)out.push('Verified net '+amount(event.balance.net)+' · Full account change '+amount(event.balance.accountDelta));
  if(event)out.push(event.origin+' · '+bfSlotRange(event));
  if(p)out.push('Pool '+p.id+' · Mint '+(p.mint??'Unknown'));
  if(scan.source==='live' && p)out.push(bfMarket(p.id),bfExplorer(p.id));
  if(!event && i?.trace)out.push(...i.trace.rows.map(r=>bfTx(r.signature)));
  if(event?.trace)out.push(...event.trace.rows.map(r=>bfTx(r.signature)));
  if(venue)out.push((venue.mint===p?.mint?'Same mint':'Separate token')+' · '+venue.symbol+' · '+venue.headline,'Mint '+venue.mint,
    ...venue.pools.map(v=>bfClean(v.dex)+' · '+bfUsd(v.liquidity)+' · '+(scan.source==='live'?bfMarket(v.id):v.id)));
  return out.map(bfClean);
}

export function briefText(scan,selectedId) {
  const {url,label}=marketCredit(scan);
  return ['AETHRA SCOUT V4.2',scan.source==='sample'?'Simulation · Fictional readings':label+' · '+url,
    bfTime(scan.at)+(scan.slot!=null?' · Solana slot '+scan.slot:''),
    ...(scan.hosted?['Shared snapshot · Balances only'+(scan.stale?' · Older reading returned':'')]:[]),
    ...(archiveName(scan)?['Saved '+archiveName(scan)+' scan · reassessed with V4.2']:[]),'',...briefLines(scan,selectedId),
    '', 'Pool observations do not establish safety, trade execution or intent.'].join('\n');
}

export function briefPanel(scan,selectedId) {
  const {event,i,p,venue,name,label,note,status,next}=executiveBrief(scan,selectedId);
  const live=scan.source==='live';
  const credit=marketCredit(scan);
  const scope=live?credit.name+' market snapshot · '+bfTime(scan.at):'Fictional market · Step '+(scan.step+1);
  return `<section class="bf-panel">
    <div class="bf-bar"><b>${icon('shield',16)} Market integrity brief</b>
      <span>${event?esc(event.origin):scan.hosted?'Session snapshot':live?'Saved observations':'Simulation'}</span></div>
    <div class="bf-body"><div><h3>${esc(name)} <span>${esc(label)}</span></h3>
      <strong>${esc(note)}</strong><p>${esc(status)}</p></div>
      <div><b>Next action</b><p>${esc(next)}</p>
        ${venue?`<button class="plain" data-show-venues>${venue.mint===p?.mint?'Same mint':'Separate token'} · ${esc(venue.symbol)} · ${esc(venue.headline)} ${icon('right',14)}</button>`:''}</div></div>
    <details class="bf-sources" data-drawer="sources"><summary>Show source readings</summary>
      <div>${esc(scope)} ${live?bfLink(credit.url,credit.label):''}</div>
      ${p?`<div>${esc(p.dex)} · Reported liquidity ${bfUsd(p.liquidity)} · ${live?bfLink(bfMarket(p.id),'Pool'):''} <code>${esc(p.id)}</code></div>
      <div>Base mint <code>${esc(p.mint??'Unknown')}</code></div>
      ${i?.signal.now?`<div>Quote ${bfSigned(i.signal.now.market)} · Reserve ${bfSigned(i.signal.now.chain)}</div>`:''}
      ${live?`<div>${bfLink(bfExplorer(p.id),'Solana account')} · ${event?bfSlotRange(event):'Slot '+(scan.slot??'unavailable')}</div>`:''}`:''}
      ${(event?event.trace:i?.trace)?.rows?.map(r=>bfLink(bfTx(r.signature),'Slot '+r.slot+' · '+r.action)).join(' ')??''}
    </details>
  </section>`;
}

import { archiveName, briefPanel, eventFor, eventPanel, priorityIncident, priorReconciliation } from './brief.mjs';
import { marketCredit, venuePanel, poolVenueNote } from './venues.mjs';
import { caseFor, evidenceLevel } from './cases.mjs';
import { esc, icon, coin } from './art.mjs';
import { compareRules, shortId, usd, pct, solUnits, txLink, explorer, marketLink } from './insights.mjs';
import { evidenceSummary } from './signals.mjs';

const agDate=at=>new Date(at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const agClock=at=>new Date(at).toLocaleTimeString('en-GB');
const agQuote=v=>v==null?'Unavailable':solUnits(v).split(' ')[0];
const agSources = {
  queued:'Queued',deferred:'Deferred',investigating:'Investigating',complete:'Checks complete',observed:'Observed',limited:'Partial evidence',clear:'Monitoring',
  busy:'Already checking',paused:'Paused',cancelled:'Stopped',interrupted:'Interrupted'
};
export const agentState=run=>agSources[run?.state] || 'Screened locally';
const agLabel=h=>h.source==='sample'?'Simulation · '+(h.step+1):archiveName(h)?archiveName(h)+' archive':h.recheck?'Rule recheck':'Live scan';
const agTone=i=>i.signal.recovered?'ok':i.signal.attention;

export function agentActivity(run) {
  if (!run) return '';
  return `<section class="ag-log">
    <div class="ag-row"><h3>Investigation log</h3>
    <span class="ag-state">${icon('clock',15)}${agentState(run)}</span>
    ${run.state==='investigating'?'<button data-stop>Stop all checks</button>':''}</div>
    <ol>${run.steps.map(s=>`<li><time>${agClock(s.at)}</time>${esc(s.message)}</li>`).join('')}</ol>
  </section>`;
}
function agCompare(i,h) {
  const {now,then}=i.signal;
  const pair = now?.market!=null;
  const chain = !!now && !pair;
  const first=pair ? agQuote(now.market) : chain ? agQuote(then?.chain) : usd(i.before,false);
  const last=pair || chain ? agQuote(now.chain) : usd(i.after,false);
  const diff = pair ? agQuote(now.gap) : chain ? pct(i.signal.quotePct) : pct(i.delta);
  const unit=chain || pair ? '<small>SOL</small>' : '';
  const top = pair ? (h.source==='sample'?'Simulated quote':marketCredit(h).name+' · Quote') : chain ? 'Prior reserve' : 'Prior liquidity';
  const end = pair ? (h.source==='sample'?'Simulated reserve':'Solana · Finalized') : chain ? 'Current reserve' : 'Current liquidity';
  const extra=pair?'Quote minus reserve':chain?'Reserve change':'Liquidity change';
  const a=pair ? Number(now.market) : chain ? (then?Number(then.chain):null) : i.before;
  const b=chain||pair ? Number(now.chain) : i.after;
  const max=Math.max(a||0,b||0,1);
  const meter=(value,color)=>Number.isFinite(value)?`<span class="ag-meter"><i style="width:${Math.min(100,100*value/max)}%;background:var(--${color})"></i></span>`:'';
  return `<div class="ag-compare">
    <div><span>${top}</span><strong>${first} ${first==='Unavailable'?'':unit}</strong>${meter(a,'blue')}</div>
    <div><span>${end}</span><strong>${last} ${unit}</strong>${meter(b,'green')}</div>
    <div><span>${extra}</span><strong class="${i.signal.recovered?'up':'ag-warn'}">${diff} ${pair?unit:''}</strong>
    <small>${h.slot!=null?'Slot '+h.slot:h.source==='sample'?'Simulated interval':'Slot unavailable'}</small></div>
    </div>${now?`<p class="ag-caption">Total reported USD liquidity <b>${usd(i.after,false)}</b> · Both assets contribute to this value. SOL shown above is one side of this pool.</p>`:''}`;
}
function agHistory(i,h,history) {
  if (!i.signal.now) return '';
  const points=history.filter(row=>row.source===h.source && row.feed===h.feed && row.provider===h.provider && compareRules(row.rules,h.rules) && row.at<=h.at && !row.recheck && (row.slot!=null || row.source==='sample'))
    .map(s=>({s,p:s.pools.find(p=>p.id===i.id && p.mint===i.mint && p.quoteMint===i.quoteMint)}))
    .filter(({p})=>p?.signal.now).slice(0,6).reverse();
  if (!points.length) return '';
  return `<div class="ag-observations">
    <h3>Reserve history <small>· SOL</small></h3>
    <div class="ag-scroll"><table aria-label="Observed SOL at each scan">
    <thead><tr><th>Observed</th>${h.source==='sample'?'<th>Step</th><th>Quote</th><th>Reserve</th>':'<th>Slot</th><th>'+marketCredit(h).name+'</th><th>Solana</th>'}<th>Comparison</th></tr></thead>
    <tbody>${points.map(({s,p})=>`<tr><td>${agDate(s.at)}</td><td>${s.slot??(s.source==='sample'?s.step+1:'Unavailable')}</td>
      <td>${agQuote(p.signal.now.market)}</td><td>${agQuote(p.signal.now.chain)}</td>
      <td class="${p.signal.now.mismatch?'ag-warn':''}">${p.signal.now.mismatch?'Gap':p.signal.now.market==null?'One source':'In range'}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="ag-caption">Times refer to the scans. The provider may cache its quote. A gap requires at least 0.01 SOL and 20% of the larger amount.</p>
  </div>`;
}
function agEvidence(i,h,busy,checking) {
  if (h.source!=='live') return '<p class="ag-caption">Fictional simulation. Open Replay to explore a worked example.</p>';
  const manual=!h.hosted && i.canTrace && !h.unsaved && !h.recheck && (!i.trace || i.trace.partial);
  return `<div class="ag-proof">
    <div class="ag-row"><h3>Between scans · Transaction evidence</h3>
      ${manual?`<button data-trace="${esc(i.id)}" ${busy||checking?'disabled':''}>${checking===i.id?'Checking…':i.trace?'Retry on Solana':'Check Solana'}</button>`:''}
    </div>
    ${i.error?`<p class="notice">${esc(i.error)}</p>`:''}
    ${h.hosted?'<p class="ag-caption">This snapshot covers balances only. Open a source below to check transaction activity.</p>':i.trace?`<p>${esc(evidenceSummary(i.trace))}</p>
      <p class="ag-caption">${esc(i.trace.coverage)}</p>${priorReconciliation(i)?`<p class="ag-caption">${esc(priorReconciliation(i))}</p>`:''}${i.trace.rows.map(row=>`<div class="tx-row">
      <a href="${txLink(row.signature)}" target="_blank" rel="noreferrer">${row.slot} · ${shortId(row.signature)} ↗</a>
      <b>${esc(row.action)}</b><span>${row.lamports==null?'—':solUnits(row.lamports)}</span></div>`).join('')}`:
      `<p class="ag-caption">${i.canTrace?'No transaction evidence attached yet. The interval starts after slot '+h.previousSlot+' and ends at '+h.slot+'.':
        i.signal.recovered?'Follow-up observation. No transaction check requested.':'Two matching scans are required for a scan-to-scan trace.'}</p>`}
    <div class="ag-row ag-links"><button class="plain" data-copy="${esc(i.id)}">${shortId(i.id)} ${icon('copy',14)}</button>
    <a href="${explorer(i.id)}" target="_blank" rel="noreferrer">Solscan ↗</a>
    <a href="${marketLink(i.id)}" target="_blank" rel="noreferrer">GeckoTerminal ↗</a></div></div>`;
}


export function casePanels(h,selectedId) {
  const {open,closed}=h.memory;
  const shared=h.collisions;
  const memory=[...open,...closed];
  const absent=open.filter(m=>m.state==='Absent from scan').length;
  const venues=venuePanel(h);
  const allocation=allocationPanel(h,selectedId);
  if(!memory.length&&!shared.length&&!venues&&!allocation)return '';
  const history=memory.length?`<details class="ag-drawer" data-drawer="memory">
    <summary>${icon('clock',16)}<b>Case memory</b><span>${open.length} open · ${closed.length} recovered</span></summary>
    <p>${open.length-absent} open cases present · ${absent} absent from this scan. Only matching feeds and rules count. A follow-up reading cannot establish the cause of a drop.</p>
    <div class="ag-memory">${memory.map(m=>`<div><div><b>${esc(m.pair)}</b> <small>${esc(shortId(m.id))}</small></div>
      <span><b>${esc(m.status)}</b> · ${esc(m.state)}<br>${esc(m.reason)}</span><span>${m.seen} reading${m.seen===1?'':'s'} · since ${agDate(m.first)}${m.delayMs?'<br>Stable check interval · '+m.delayMs/60000+' min':''}</span></div>`).join('')}</div>
    ${h.recalled?.length?`<p>Requested ${h.recalled.length} follow-up pools alongside the watchlist.</p>`:''}
  </details>`:'';
  const compare=shared.length?`<details class="ag-drawer" data-drawer="ticker">
    <summary>${icon('alert',16)}<b>Shared tickers</b><span>${esc(shared.slice(0,2).map(g=>g.symbol).join(' · '))}${shared.length>2?' +'+(shared.length-2):''}</span></summary>
    <p>Verify the base mint before following a token. A shared symbol alone cannot identify an impersonator.</p>
    ${shared.map(g=>`<div class="ag-cross">${h.pools.filter(p=>g.ids.includes(p.id)).map(p=>`<section>
      <strong>${esc(p.base)} / ${esc(p.quote)}</strong> · ${esc(p.dex)}
      <div>Liquidity <b>${usd(p.liquidity,false)}</b></div>
      <div>SOL reserve <b>${p.signal.now?solUnits(p.signal.now.chain):'Unavailable'}</b></div>
      <div>Base mint <button class="plain" data-copy="${esc(p.mint)}" aria-label="Copy base mint">${icon('copy',13)}</button></div>
      <code>${esc(p.mint)}</code>
      <div>Pool <button class="plain" data-copy="${esc(p.id)}" aria-label="Copy pool">${icon('copy',13)}</button></div>
      <code>${esc(p.id)}</code></section>`).join('')}</div>`).join('')}
  </details>`:'';
  return `<div class="ag-panels">${allocation}${venues}${history}${compare}</div>`;
}

function allocationPanel(h,selectedId) {
  const run=h.run;
  if(!run?.cases?.length || run.attempted==null)return '';
  return `<details class="ag-drawer bf-budget" data-drawer="allocation">
    <summary>${icon('radar',16)}<b>Read allocation</b><span>${run.cases.length} cases · ${run.attempted} reads</span></summary>
    <p>A reserve drop can shift the original allocation to new checks. Verification counts cover the original run. Manual retries are separate.</p>
    <div class="bf-allocations">${run.cases.map(c=>{
      const p=h.pools.find(p=>p.id===c.id);
      if(!p)return '';
      const t=c.escalation?.trace;
      const counts=[];
      if(c.found!=null)counts.push('Between scans · '+(c.inspected??0)+' of '+c.found+' verified');
      if(t)counts.push('Recheck · '+t.rows.length+' of '+t.found+' verified');
      return `<button data-review-case="${esc(c.id)}" aria-pressed="${selectedId===c.id}" ${h.incidents.some(i=>i.id===c.id)?'':'disabled'}>
        <b>${esc(p.base)} / ${esc(p.quote)} ${icon('right',14)}</b>
        <small>${esc(shortId(c.id))} · ${c.budget??'–'} planned → ${c.attempted??'–'} attempted</small>
        <span>${counts.join('<br>')||esc(agentState(c))}</span></button>`;
    }).join('')}</div></details>`;
}

function caseProgress(run) {
  if(!run?.cases?.length) return '';
  const done=run.cases.filter(c=>['observed','complete','limited'].includes(c.state)).length;
  const reads=run.cases.reduce((n,c)=>n+(c.inspected||0)+(c.escalation?.trace?.rows.length||0),0);
  return `<div class="ag-batch"><b>${agentState(run)}</b><span>${done} / ${run.cases.length} cases checked</span>
    <span>${reads} transactions inspected${run.attempted==null?'':' · '+run.attempted+' / 8 reads attempted'}</span>
    ${run.state==='investigating'?'<button data-stop>Stop all checks</button>':''}</div>`;
}

function caseLog(i,h) {
  const item=caseFor(h.run,i.id);
  if(!item)return h.run?.id?'<p class="ag-caption">Outside this scan’s selection or still in the recheck interval.</p>':agentActivity(h.run);
  if(!h.run.cases)return agentActivity(h.run);
  return agentActivity(item);
}

export function agentPanel(h,history,selection,busy,checking) {
  const credit=marketCredit(h);
  const selected=h.incidents.find(i=>i.id===selection) || priorityIncident(h);
  const book=new Map(h.pools.map(p=>[p.id,p]));
  const choices=history.map((s,n)=>`<option value="${n}" ${s===h?'selected':''}>${agLabel(s)} · ${agDate(s.at)} · ${s.pools.length} pools</option>`).join('');
  const data=h.pools.filter(p=>p.signal.now?.market!=null);
  const curves=h.pools.filter(p=>p.signal.now).length;
  const gaps=data.filter(p=>p.signal.now.mismatch).length;
  const low=h.pools.filter(p=>p.signal.now?.low).length;
  const menu=`<section class="ag-toolbar"><div class="ag-row">
    <select aria-label="Scan to investigate" id="agent-report">${choices}</select>
    <button data-brief>${icon('download',15)}Export brief</button><button data-full>Full report</button></div>
    <div class="ag-metrics"><span><b>${h.pools.length}</b> scanned</span><span><b>${data.length}/${curves}</b> SOL comparisons</span>
    <span><b>${gaps}</b> ${gaps===1?'gap':'gaps'}</span><span><b>${low}</b> near empty</span>
    ${h.source==='live'?`<a href="${credit.url}" target="_blank" rel="noreferrer">${credit.label} ↗</a>`:''}</div></section>
    ${archiveName(h)?'<p class="ag-archived">Saved '+archiveName(h)+' readings · Reassessed locally with V4.2. Original investigation logs are preserved.</p>':''}
    ${h.source==='sample'?'<p class="ag-archived">Simulated market · All names and readings in this scan are fictional.</p>':''}
    ${caseProgress(h.run)}${selected?briefPanel(h,selected.id):''}${casePanels(h,selected?.id)}`;
  if (!selected) return menu+(h.source==='live'?briefPanel(h):'')+`<section class="panel ag-empty">${icon('radar',38)}<h2>${h.source==='sample'?'Investigate a simulated decline':'No reserve alert for this scan'}</h2>
    <p>${h.source==='sample'?'Run the next simulation step to see how Scout investigates an incident.':h.hosted?'Refresh after 15 minutes to compare pools that reappear. View Reports for authority and missing-data checks.':'Watched pools will be compared on the next scan. Authority and missing-data checks are in Reports.'}</p>
    <div class="ag-row">${h.source==='sample'?'<button class="primary" data-simulate>Advance simulation</button>':''}<a href="#replay">Explore a replay ↗</a></div></section>`+agentActivity(h.run);
  const i=selected, model=i.signal.advice;
  const events=new Map(h.pools.map(p=>[p.id,eventFor(h,p)]));
  const rank=row=>{
    const event=events.get(row.id);
    if(event)return -1;
    const n=h.run?.cases?.findIndex(item=>item.id===row.id);
    return n>=0?n:99;
  };
  const sorted=[...h.incidents].sort((a,b)=>rank(a)-rank(b)||
    Number(BigInt(events.get(a.id)?.delta??0)-BigInt(events.get(b.id)?.delta??0)));
  const memory=h.memory.open.concat(h.memory.closed);
  const marker=row=>memory.find(m=>m.id===row.id&&m.mint===row.mint&&m.quoteMint===row.quoteMint)?.status;
  const lead=events.get(i.id);
  return menu+`<div class="ag-layout">
  <section class="panel ag-list"><div class="ag-row"><h2>Investigation queue</h2><span>${h.incidents.length}</span></div>
    <p>Rechecks, selected cases, then other alerts</p>
    <div class="ag-items">${sorted.map(row=>`<button data-incident="${esc(row.id)}" class="${events.get(row.id)?'flag':agTone(row)}" aria-pressed="${row===i}">
      ${coin(book.get(row.id),32)}
      <span><b>${esc(row.pair)}</b><small>${esc(events.get(row.id)?.heading??row.heading)}</small><small>${shortId(row.id)}${marker(row)?' · '+esc(marker(row)):''}</small>${caseFor(h.run,row.id)?'<small class="ag-task">'+agentState(caseFor(h.run,row.id))+'</small>':''}</span>
      <i class="dot"></i>
    </button>`).join('')}</div>
  </section>
  <article class="panel ag-card">
    <div class="ag-row ag-title">${coin(book.get(i.id),37)}<h2>${esc(i.pair)}</h2>
      <span class="badge ${lead?'flag':agTone(i)}"><i></i>${lead?(lead.item.recheck.complete?'Migration under review':'Escalated'):i.signal.recovered?'Follow-up':i.signal.attention==='flag'?'Flagged':'Review'}</span>
      <span class="ag-when">${agDate(h.at)}</span></div>
    ${eventPanel(lead,busy,checking)}
    ${lead?'<p class="ag-caption">At the initial scan</p>':''}
    <h2 class="ag-lede">${esc(i.heading)}</h2>
    <p>${esc(i.detail)} ${esc(i.turnover)}</p>
    ${i.signal.reserveDrop || i.signal.usdDrop?`<p class="ag-caption"><b>${esc(i.title)}</b> · ${esc(i.evidence)}${i.signal.now?' · USD change '+pct(i.delta):''}</p>`:''}
    <div class="ag-verdict"><strong>${esc(evidenceLevel(i))}</strong>
      ${book.get(i.id)?.sameSymbol?'<span>Shared ticker · verify mint above</span>':''}
      ${i.signal.now?'<span>'+(i.signal.now.market!=null?'Two SOL readings':'On-chain reading only')+'</span>':''}
      ${h.source==='live'?'<span>Cause unverified</span>':''}</div>
    ${agCompare(i,h)}${poolVenueNote(h,book.get(i.id))}
    <div class="ag-advice"><div class="ag-row">${icon('radar',16)}<b>Initial AI triage</b><span>${esc(model.label)}</span></div>
      <p>${esc(model.brief)} ${esc(model.next)}</p>
      <details><summary>How Scout chose this check</summary><p>${esc(model.model)} · Priority ${model.priority}/100 sets queue order within the same alert level. It is not a probability. Numerical readings come directly from the scan.</p>
        <p>Open curves at or below 0.000010000 SOL prompt review. A new curve can start at zero. A material discrepancy must persist in the same direction across two advancing slots to trigger a flag.</p>
      </details></div>
    ${caseLog(i,h)}
    ${agHistory(i,h,history)}
    ${agEvidence(i,h,busy,checking)}
    <div class="ag-id"><span>Pool</span><code>${esc(i.id)}</code><span>Mint</span><code>${esc(i.mint)}</code></div>
  </article></div>`;
}

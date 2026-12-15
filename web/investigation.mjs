import { downloadCard } from './card.mjs';
import { coin, esc, icon } from './art.mjs';
import { initialRules, marketLink, explorer, solUnits, txLink } from './insights.mjs';
import { balanceCheck } from './signals.mjs';
import { recheckEvent } from './policy.mjs';
import { reconcile } from './evidence.mjs';

// The standalone example uses invented data and decoded instructions. Even a
// partial private recording must never be completed with example evidence.
const wtExample = {
  slot:1200,
  pool:{id:'DEMO-WALK-KESTREL',base:'KESTREL',dex:'Pump.fun',quote:'SOL',mint:'DEMO-MINT-KESTREL',
    quoteMint:'DEMO-MINT-SOL',liquidity:3480,composition:{quote:2.1},
    curve:{quoteLamports:'1500000000',accountLamports:'1501000000',complete:false}},
  runCase:{id:'DEMO-WALK-KESTREL',recheck:{slot:1212,quoteLamports:'300000000',accountLamports:'301000000',complete:false},
    escalation:{from:1200,to:1212,delta:'-1200000000',state:'complete',budget:2,
      trace:{partial:false,found:2,rows:[
        {slot:1204,signature:'DEMO-SELL',action:'Sell',lamports:'-1250000000'},
        {slot:1209,signature:'DEMO-BUY',action:'Buy',lamports:'50000000'}
      ]}}},
  venues:[
    {id:'DEMO-P1',base:'EMBER',mint:'DEMO-MINT-EMBER',dex:'PumpSwap',liquidity:18200},
    {id:'DEMO-P2',base:'EMBER',mint:'DEMO-MINT-EMBER',dex:'Meteora DBC',liquidity:0}
  ]
};
const wtSteps=['Discover','Compare','Recheck','Escalate','Trace','Brief'];
const wtTime=ms=>new Date(ms).toLocaleString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})+' UTC';
const wtPublicKey=k=>typeof k==='string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(k);
const wtAmount=x=>typeof x==='string' && /^\d{1,20}$/.test(x);
const wtText=t=>typeof t==='string' && t.length>0 && t.length<=80;
const wtDepth=p=>Number.isFinite(p.liquidity) && p.liquidity>=0;

// A V4 recording is a separate run from either the old observation or the
// simulation. The saved trace has partial coverage, even if its rows sum to
// the observed delta. Recompute the policy and totals from the measurements.
const wtCount=n=>Number.isSafeInteger(n) && n>=0;
const wtTimeSA=ms=>new Date(ms).toLocaleString('en-GB',{timeZone:'Africa/Johannesburg',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})+' SAST';

function wtLiveCase(recording) {
  const {at,slot,pool:p,runCase:item,stats,peers}=recording;
  const later=item?.recheck,e=item?.escalation,tr=e?.trace;
  if(!p || !later || !tr || !stats || !Array.isArray(peers) ||
    !wtCount(slot) || !wtCount(at) || !wtCount(later.at) || later.at<at || later.at>8.64e15 ||
    !wtText(p.base) || !wtText(p.dex) || !wtDepth(p) ||
    ![p.id,p.mint,p.quoteMint].every(wtPublicKey) || p.quoteMint!=='So11111111111111111111111111111111111111112' ||
    p.id!==item.id || p.curve?.complete!==false || later.complete!==false ||
    [p.curve,later].some(c=>!wtAmount(c.quoteLamports) || !wtAmount(c.accountLamports) ||
      BigInt(c.accountLamports)<BigInt(c.quoteLamports)) ||
    item.code!=='gap' || item.budget!==0 || item.canTrace!==false || item.state!=='limited' ||
    ![e.hints,e.attempted,e.budget,tr.found,stats.scanned,stats.selected,stats.eligible,stats.attempted].every(wtCount) ||
    item.attempted!==e.attempted || e.attempted>e.budget || e.budget>8 || tr.partial!==true ||
    !Array.isArray(tr.rows) || !tr.rows.length || tr.found<=tr.rows.length || tr.rows.length>e.attempted ||
    tr.rows.some(row=>!wtText(row?.action) || typeof row.signature!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(row.signature)) ||
    stats.scanned<stats.eligible || stats.eligible<stats.selected || stats.selected>3 || stats.selected!==peers.length ||
    peers.some(r=>!wtText(r?.base) || ![r.attempted,r.verified,r.found].every(wtCount) ||
      r.verified>r.attempted || r.verified>r.found || typeof r.escalated!=='boolean') ||
    !peers.some(r=>r.base===p.base && r.attempted===item.attempted && r.escalated && r.verified===tr.rows.length && r.found===tr.found) ||
    stats.attempted>8 || stats.attempted!==peers.reduce((sum,r)=>sum+r.attempted,0))return null;
  const comparison=balanceCheck(p);
  const event=recheckEvent({slot},p,later,initialRules);
  if(!comparison?.mismatch || !event || event.from!==e.from || event.to!==e.to ||
    event.delta!==e.delta || BigInt(event.delta)>=0n)return null;
  const audit=reconcile(p,item);
  if(audit.accountDelta==null || audit.net==null || audit.unexplained!=null)return null;
  const drop=(100*Number(-BigInt(event.delta))/Number(comparison.chain)).toFixed(2)+'%';
  return {live:true,recorded:true,at,p,item,comparison,event,stats,peers,audit,drop};
}

export function walkthroughCase(payload) {
  if(payload?.recording!=null)return wtLiveCase(payload.recording);
  const recorded=payload!=null;
  const {at,slot,pool:p,runCase:item,venues}=payload??wtExample;
  const later=item?.recheck;
  if(!p || !later || p.id!==item.id || !Number.isSafeInteger(slot) || slot<0 ||
      !Number.isSafeInteger(later.slot) || later.slot<=slot ||
      !wtText(p.base) || !wtText(p.dex) || !wtDepth(p) ||
      !wtAmount(p.curve?.quoteLamports) || !wtAmount(later.quoteLamports) ||
      p.curve.complete!==false || later.complete!==false) return null;
  if(recorded && (!Number.isSafeInteger(at) || at<0 || at>8.64e15 ||
      ![p.id,p.mint,p.quoteMint].every(wtPublicKey) || p.quoteMint!=='So11111111111111111111111111111111111111112' ||
      item.state!=='observed' || item.budget!==0 || item.escalation || item.triedTrace))return null;
  const comparison=balanceCheck(p);
  const event=recheckEvent({slot},p,later,initialRules);
  if(!comparison?.mismatch || !event || BigInt(event.delta)>=0n)return null;
  // A venue panel is optional. Omit it altogether if its identity is ambiguous.
  const peers=Array.isArray(venues) && venues.length>=2 && venues.length<=20 &&
    new Set(venues.map(v=>v?.id)).size===venues.length &&
    venues.every(v=>v && wtText(v.base) && wtText(v.dex) && wtDepth(v) &&
      (!recorded || (wtPublicKey(v.id) && wtPublicKey(v.mint))) &&
      v.mint===venues[0].mint && v.mint!==p.mint) ?
    [...venues].sort((a,b)=>b.liquidity-a.liquidity):[];
  return {recorded,at,p,item,comparison,event,peers,audit:recorded?null:reconcile(p,item)};
}

const wtAmountRow=(label,value)=>`<div class="wt-fact"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const wtLink=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external',12)}</a>`;
const wtFullId=(name,id)=>`<div class="wt-id">${esc(name)}<code>${esc(id)}</code></div>`;
const wtSol=atoms=>solUnits(atoms).replace(/(\.\d*?[1-9])0+ SOL$/,'$1 SOL').replace(/\.0+ SOL$/,' SOL');
const wtShort=id=>id.length>22?id.slice(0,8)+'…'+id.slice(-7):id;
const wtUsd=v=>v>0 && v<0.01?'<$0.01':v.toLocaleString('en-US',{style:'currency',currency:'USD'});

function wtBars(rows) {
  const max=Math.max(...rows.map(r=>Number(r.atoms)),1);
  return `<div class="wt-bars">${rows.map(({label,atoms,tone})=>
    `<div>${wtAmountRow(label,wtSol(atoms))}<div class="wt-track" aria-hidden="true"><i class="wt-${tone}" style="width:${100*Number(atoms)/max}%"></i></div></div>`).join('')}</div>`;
}
function wtWindow(event) {
  return `<div class="wt-window">
    <div>After slot<b>${event.from}</b></div><span>${event.to-event.from} slots</span><div>Through slot<b>${event.to}</b></div>
  </div>`;
}
function wtVenueCard({peers,recorded}) {
  if(!peers.length)return '';
  return `<section class="wt-venue">
    <h3>Another token in this scan · ${esc(peers[0].base)}</h3>
    <p>${peers.some(p=>p.liquidity===0)&&peers[0].liquidity>0?
      'One empty pool can coexist with liquidity elsewhere. These pools share a base mint.':
      'These pools share a base mint. The readings cover only the venues shown here.'}</p>
    <div class="wt-venue-list">${peers.map(p=>wtAmountRow(p.dex,wtUsd(p.liquidity))).join('')}</div>
    <details><summary>Verify venue addresses</summary>${wtFullId('Shared base mint',peers[0].mint)}
      ${peers.map(p=>wtFullId(p.dex+' pool',p.id)).join('')}
      <p>${recorded?'CoinGecko reported pool liquidity rounded to cents.':'Fictional venue readings.'} These figures cannot establish migration.</p>
    </details>
  </section>`;
}
const wtSigned=atoms=>(BigInt(atoms)>0n?'+':'')+solUnits(atoms);
function wtNetChart({audit,item}) {
  const {rows,found}=item.escalation.trace;
  const scale=Math.max(Math.abs(Number(audit.net)),Math.abs(Number(audit.accountDelta)),1);
  const row=(name,value)=>`<div class="wt-net-row ${BigInt(value)<0n?'wt-negative':'wt-positive'}">
    <span>${esc(name)}</span><div aria-hidden="true"><i style="width:${50*Math.abs(Number(value))/scale}%"></i></div>
    <b>${wtSigned(value)}</b></div>`;
  return `<div class="wt-net" data-wt-net>
    ${row('Sample · '+rows.length+' of '+found,audit.net)}
    ${row('Full account',audit.accountDelta)}
    <small>Net account movement · Same interval · Includes fees and other transfers</small>
  </div>`;
}

function wtLiveScene(run,n) {
  const {p,item,stats,peers,event,comparison,audit,drop}=run;
  const e=item.escalation,{rows,found}=e.trace;
  const spans=event.to-event.from;
  const count=rows.length+' of '+found;
  const opposite=BigInt(audit.net)*BigInt(audit.accountDelta)<0n;
  const first={label:'Finalized reserve · slot '+event.from,atoms:comparison.chain,tone:'green'};
  const gap=wtSol(BigInt(comparison.gap)<0n ? -BigInt(comparison.gap):comparison.gap);
  const label='Saved V4 live run';
  switch(n) {
    case 0:return {
      label,title:`Would you trust ${count} transactions?`,
      body:`Scout screened ${stats.scanned} Solana pools and selected ${stats.selected} of ${stats.eligible} eligible cases. ${opposite?'In this case the sample pointed in the opposite direction to the full account change.':'This case shows the limits of a partial sample.'}`,
      graphic:wtNetChart(run),lead:'How the investigation started',
      note:'Scout compared the SOL balance reported by CoinGecko with the finalized trading reserve for the same pool and both mints.'
    };
    case 1:return {
      label,title:`The SOL readings differed by ${gap}`,
      body:'CoinGecko supplied the quote balance. Scout compared it with SOL in the trading reserve. The two sources can update at different times.',
      graphic:wtBars([{label:'CoinGecko · quote balance',atoms:comparison.market,tone:'blue'},first]),
      lead:'Automatic recheck',
      note:'The mismatch triggered a second finalized read of the same curve. The original market quote stayed fixed.'
    };
    case 2:return {
      label,title:`The reserve fell ${drop} in ${spans} slots`,
      body:`Scout measured a decline of ${wtSol(-BigInt(event.delta))} between two finalized readings of the trading reserve. It crossed the ${initialRules.drop}% investigation threshold.`,
      graphic:wtBars([first,{label:'Finalized recheck · slot '+event.to,atoms:item.recheck.quoteLamports,tone:'red'}]),
      lead:'A new interval opened during the scan',
      note:'The agent could investigate this change immediately, even without an earlier scan of the pool.'
    };
    case 3:return {
      label,title:`From ${item.budget} to ${e.budget} transaction reads`,
      body:`Scout escalated ${p.base} and searched after slot ${event.from} through ${event.to}. It shared ${stats.attempted} transaction reads across ${stats.selected} cases.`,
      graphic:`<div class="wt-alloc" data-wt-allocation>${peers.map(r=>`<div>
        <b>${esc(r.base)}</b><div class="wt-track" aria-hidden="true"><i class="${r.escalated?'wt-green':'wt-blue'}" style="width:${100*r.attempted/stats.attempted}%"></i></div>
        <span>${r.attempted} read${r.attempted===1?'':'s'}</span><small>${r.escalated?'Escalated':'Prior interval'}</small></div>`).join('')}</div>`,
      lead:`${e.hints} CoinGecko trade hints · ${found} successful Solana signatures`,
      note:'Trade hints help Scout choose which transactions to inspect. The agent checked finalized activity independently.'
    };
    case 4:return {
      label,title:`Scout inspected ${count} transactions`,
      body:'Each row links to a finalized transaction. The label identifies a decoded instruction. The amount shows the net change to the whole account.',
      graphic:`<div class="wt-txs">${rows.map(r=>`<a data-wt-tx href="${esc(txLink(r.signature))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.action)} at slot ${r.slot} on Solscan">
        <b>${esc(r.action)}</b><span>Slot ${r.slot}</span><strong class="${BigInt(r.lamports)<0n?'wt-negative':'wt-positive'}">${wtSigned(r.lamports)}</strong>${icon('external',14)}</a>`).join('')}</div>`,
      lead:`Partial coverage · ${wtSigned(audit.net)} sampled net`,
      note:`${found-rows.length} successful signatures remain uninspected. The sampled total cannot establish the cause of the reserve decline.`
    };
    default:return {
      label,title:`Reserve down ${drop}. Cause unresolved.`,
      body:opposite?'The sampled transactions and the full account moved in opposite directions. Scout kept the cause open.':'The inspected transactions cover only part of the interval. Scout kept the cause open.',
      graphic:wtNetChart(run),lead:`Next check · ${found-rows.length} remaining signatures`,
      note:'Inspect the remaining activity and reconcile the full account balance. The trading reserve is a separate measurement, and its movement alone cannot identify a withdrawal.'
    };
  }
}

function wtScene(run,n) {
  if(run.live)return wtLiveScene(run,n);
  const {recorded,p,item,comparison,event,audit}=run;
  const {from,to,delta}=event;
  const change=wtSol(delta);
  const initial={label:'First reserve · slot '+from,atoms:comparison.chain,tone:'green'};
  const last={label:'Recheck · slot '+to,atoms:item.recheck.quoteLamports,tone:'red'};
  const market={label:recorded?'CoinGecko · quote balance':'Simulated quote balance',atoms:comparison.market,tone:'blue'};
  const discrepancy=wtSol(BigInt(comparison.gap)<0n ? -BigInt(comparison.gap):comparison.gap);
  const check=recorded?'Saved observation':'Fictional simulation';
  switch(n) {
    case 0:return {
      label:check,
      title:`What changed in ${to-from} slots?`,
      body:recorded?'CoinGecko surfaced this market in the new pools feed. Scout matched the pool and both token mints before checking its reserve.':
        'A fictional pool appears in a simulated CoinGecko feed. Scout matches the pool and both token mints before checking its reserve.',
      graphic:`<div class="wt-overview"><div><span>Reported liquidity</span><strong>${esc(wtUsd(p.liquidity))}</strong></div><div><span>Quote balance</span><strong>${wtSol(comparison.market)}</strong></div></div>`,
      lead:'Compare the SOL side',
      note:'Reported dollar liquidity includes both assets. Scout compares only the SOL quantity with the curve’s trading reserve.'
    };
    case 1:return {
      label:check,title:'The two SOL readings differ',
      body:`The gap is ${discrepancy}. These sources can update at different times. A discrepancy alone cannot explain a change in the reserve.`,
      graphic:wtBars([market,initial]),lead:'Recheck the same curve',
      note:'Scout asks for a newer finalized Solana reading. The original market snapshot stays unchanged.'
    };
    case 2:return {
      label:check,title:`The reserve fell by ${wtSol(-BigInt(delta))}`,
      body:`Only ${item.recheck.quoteLamports==='1'?'one lamport':wtSol(item.recheck.quoteLamports)} remained in the trading reserve at the recheck. Both measurements are from the same curve.`,
      graphic:wtBars([initial,last]),lead:recorded?'Where V3.1 stopped':'A new interval is available',
      note:recorded?'V3.1 saved the change as an observation. It had no earlier matching scan and assigned this case zero transaction reads.':
        'The recheck provides a second observation even though the pool is new. Scout can now inspect the intervening activity.'
    };
    case 3:return {
      label:recorded?'V4 reconstruction':'V4 simulation',title:'Escalate the change',
      body:event.reason+' Scout can use the two finalized readings to define a separate investigation within this scan.',
      graphic:wtWindow(event),lead:recorded?'What V4 would check':'Check the transaction window',
      note:`Search for successful transactions after slot ${from} through slot ${to}. Use only the remaining read budget and keep this evidence separate from earlier scan intervals.`
    };
    case 4:return recorded?{
      label:'V4 reconstruction',title:'The cause is still open',
      body:'The saved run contains no transaction trace for these slots. A reserve decline alone cannot identify a sale, a withdrawal or a migration.',
      graphic:`<div class="wt-ledger">${wtAmountRow('Measured reserve change',change)}${wtAmountRow('Saved transaction trace','Unavailable')}${wtAmountRow('Account reconciliation','Unknown')}</div>`,
      lead:'Missing evidence limits the conclusion',note:'This replay makes no network requests. Switch to Simulation to see how Scout checks a complete example.'
    }:{
      label:'Simulated transaction evidence',title:'Match activity to the interval',
      body:'The fictional trace contains two decoded transactions. Compare their net effect with the change in the whole account balance, which can also include fees.',
      graphic:`<div class="wt-ledger">${item.escalation.trace.rows.map(row=>wtAmountRow(row.action+' · slot '+row.slot,wtSol(row.lamports))).join('')}${wtAmountRow('Account change',wtSol(audit.accountDelta))}${wtAmountRow('Unexplained account change',audit.unexplained==null?'Unknown':wtSol(audit.unexplained))}</div>`,
      lead:'Reconciliation · simulation',note:audit.summary
    };
    default:return {
      label:recorded?'V4 brief · reconstructed':'V4 brief · fictional simulation',
      title:recorded?'Reserve decline confirmed. Cause open.':'Two trades explain the account change',
      body:recorded?`The trading reserve changed by ${change} across ${to-from} slots. Only the reserve was refreshed. The token’s total dollar liquidity at the recheck is unknown.`:
        `The trading reserve changed by ${change}. The simulated account movements reconcile across the two transactions. The effect on total dollar liquidity remains unknown.`,
      graphic:wtVenueCard(run),lead:recorded?'Recommended follow-up':'Keep the supporting evidence',
      note:recorded?`Check the pool’s finalized activity after slot ${from} through ${to} before attributing the movement. No trace was saved for this interval.`:
        'Keep the original measurements and transaction rows together. The full account balance and the trading reserve are separate measures.'
    };
  }
}

function wtLiveSources({p,item,event,audit,stats},n) {
  const e=item.escalation,{rows,found}=e.trace;
  if(n===0)return `<div class="wt-facts"><h4>Account movement · Solana</h4>
    ${wtAmountRow('Slot '+event.from,wtSol(p.curve.accountLamports))}
    ${wtAmountRow('Slot '+event.to,wtSol(item.recheck.accountLamports))}
  </div>`;
  if(n<3)return '';
  return `<div class="wt-facts"><h4>${n===3?'Transaction reads':'Partial coverage · '+rows.length+' of '+found}</h4>
    ${n===3?wtAmountRow('Original budget',item.budget)+wtAmountRow('After escalation',e.budget)+wtAmountRow('Batch attempts',stats.attempted):
      wtAmountRow('Sample net',wtSigned(audit.net))+wtAmountRow('Full account change',wtSigned(audit.accountDelta))}
    ${wtAmountRow('CoinGecko trade hints',e.hints)}
  </div>`;
}

function wtLiveInputs({at,p,item,stats}) {
  const e=item.escalation;
  return wtFullId('Trading reserve · before → after',p.curve.quoteLamports+' → '+item.recheck.quoteLamports+' lamports')+
    wtFullId('Full account · before → after',p.curve.accountLamports+' → '+item.recheck.accountLamports+' lamports')+
    wtFullId('Finalized activity window','('+e.from+', '+e.to+']')+
    wtFullId('Scan → reserve recheck',new Date(at).toISOString()+' → '+new Date(item.recheck.at).toISOString())+
    wtFullId('Screened → eligible → selected',stats.scanned+' → '+stats.eligible+' → '+stats.selected)+
    wtFullId('CoinGecko trade hints',e.hints)+
    e.trace.rows.map(r=>`<div class="wt-id">${wtLink(txLink(r.signature),r.action+' · slot '+r.slot)}
      <code>${esc(r.signature)}</code>${esc(r.lamports)} lamports</div>`).join('');
}

function wtSources(run,n) {
  const {recorded,p,comparison,event,item,at,audit}=run;
  const following=n>=2,decision=n>=3;
  const labels=recorded?['CoinGecko · pool composition','Solana RPC · finalized']:['Simulated pool composition','Simulated finalized slots'];
  return `<aside class="wt-sources" aria-label="Evidence for this step">
    <h3>${icon('file',16)} Source record</h3>
    <div class="wt-facts"><h4>${labels[0]}</h4>
      ${wtAmountRow('Liquidity',wtUsd(p.liquidity))}
      ${wtAmountRow('Quote balance',wtSol(comparison.market))}
      ${recorded?wtLink('https://www.coingecko.com/en/api','Powered by CoinGecko API'):''}
    </div>
    ${n<2?`<div class="wt-facts"><h4>Market identity</h4>
      ${wtAmountRow('Pool',wtShort(p.id))}
      ${wtAmountRow('Base mint',wtShort(p.mint))}
    </div>`:''}
    ${n>0?`<div class="wt-facts"><h4>${labels[1]}</h4>
      ${wtAmountRow('Slot '+event.from,wtSol(comparison.chain))}
      ${following?wtAmountRow('Slot '+event.to,wtSol(item.recheck.quoteLamports))+wtAmountRow('Reserve change',wtSol(event.delta)):''}
    </div>`:''}
    ${run.live?wtLiveSources(run,n):decision?`<div class="wt-facts"><h4>${recorded?'V3.1 archive':'Simulated account'}</h4>
      ${recorded?wtAmountRow('Case allocation','0 reads')+wtAmountRow('Trace','Not recorded'):
        n>3?wtAmountRow('Transaction net',wtSol(audit.net))+wtAmountRow('Inspected',item.escalation.trace.rows.length+' of '+item.escalation.trace.found):
        wtAmountRow('Transaction budget',item.escalation.budget+' reads')}
    </div>`:''}
    <details data-wt-source><summary><b>Inspect source inputs</b>${icon('list',15)}</summary>
      <p>${recorded?'Saved '+wtTime(at)+'. External links open current public pages.':'All identifiers, readings and transactions in this run are fictional.'}</p>
      ${wtFullId('Pool',p.id)}${wtFullId('Base mint',p.mint)}${wtFullId('Quote mint',p.quoteMint)}
      ${wtFullId('Reported liquidity · reserve_in_usd',p.liquidity+' USD')}
      ${wtFullId('Pool balance · quote_token_balance',p.composition.quote+' SOL')}
      ${n>0?wtFullId('getMultipleAccounts · reserve',comparison.chain+' lamports'):''}
      ${following?wtFullId('getAccountInfo · reserve',item.recheck.quoteLamports+' lamports'):''}
      ${decision?wtFullId('V4 reserve drop threshold',initialRules.drop+'%'):''}
      ${run.live?wtLiveInputs(run):''}
      ${!recorded&&n>3?wtFullId('Full account · before → after',p.curve.accountLamports+' → '+item.recheck.accountLamports+' lamports')+
        item.escalation.trace.rows.map(r=>wtFullId(r.signature+' · '+r.action+' · slot '+r.slot,r.lamports+' lamports')).join(''):''}
      ${recorded?`<div class="wt-links">${wtLink(marketLink(p.id),'Pool on GeckoTerminal')}${wtLink(explorer(p.id),'Account on Solscan')}</div>`:''}
    </details>
  </aside>`;
}

export function walkthroughFrame(run,n) {
  const {p,recorded}=run;
  const scene=wtScene(run,n);
  return `<div class="wt-frame${run.live?' wt-live':''}">
    <section class="wt-story">
      <div class="wt-story-head"><div>${coin(p,36)}<b>${esc(p.base)} <span>/ SOL</span></b> <span>${esc(p.dex)}</span></div>
        <span class="wt-badge">${esc(scene.label)}</span></div>
      <div class="wt-copy" aria-live="polite" aria-atomic="true">
        <small>${n+1} of ${wtSteps.length} · ${wtSteps[n]}</small>
        <h2>${esc(scene.title)}</h2><p>${esc(scene.body)}</p>
      </div>
      ${scene.graphic}
      <div class="wt-note">${icon(recorded && n>=4?'info':'radar',19)}<div><b>${esc(scene.lead)}</b><p>${esc(scene.note)}</p></div></div>
    </section>
    ${wtSources(run,n)}
  </div>${n===wtSteps.length-1?`<div class="wt-export"><button data-wt-card>${icon('download',16)} Save evidence card</button><span>One case · Offline HTML · Print from your browser</span></div>`:''}`;
}

const wtMounted=new WeakMap();
export function mountInvestigation(root,payload) {
  wtMounted.get(root)?.();
  const {recording,...previous}=payload??{};
  const live=recording==null?null:walkthroughCase({recording});
  const saved=previous.pool?walkthroughCase(previous):null;
  const sample=walkthroughCase(null);
  let run=live??saved??sample,n=0,timer=null;
  const end=wtSteps.length-1;
  const $wt=selector=>root.querySelector(selector);
  root.innerHTML=`<section class="wt-shell">
    ${payload!=null&&!saved&&!live?'<p class="notice">The saved recording is incomplete. Showing the fictional simulation.</p>':
      recording!=null&&!live?'<p class="notice">The V4 recording could not be verified. Showing the earlier V3.1 case.</p>':''}
    <div class="wt-tools">
      ${saved||live?`<div class="wt-modes" role="group" aria-label="Walkthrough data">
        ${live?'<button data-wt-mode="live">V4 recording</button>':''}
        ${saved?'<button data-wt-mode="recorded">V3.1 archive</button>':''}<button data-wt-mode="sample">Simulation</button>
      </div>`:'<strong class="wt-fiction">Fictional simulation</strong>'}
      <div class="wt-controls">
        <button class="primary" data-wt-play></button>
        <button data-wt-next>Next ${icon('right',14)}</button>
        <button data-wt-reset aria-label="Restart walkthrough" title="Restart walkthrough">${icon('refresh',16)}</button>
        <button class="plain" data-wt-skip>Skip to brief ${icon('right',14)}</button>
      </div>
    </div>
    <p class="wt-context"></p>
    <section class="panel wt-stage">
      <div class="wt-steps" role="group" aria-label="Investigation steps">
        ${wtSteps.map((label,i)=>`<button data-wt-step="${i}" aria-label="${i+1}. ${label}"><i>${i+1}</i><span>${label}</span></button>`).join('')}
      </div>
      <div class="wt-content"></div>
    </section>
  </section>`;
  const playButton=$wt('[data-wt-play]');
  function showState() {
    playButton.innerHTML=timer!==null?'Ⅱ Pause':icon('replay',16)+(n===end?'Replay':'Play');
    $wt('[data-wt-next]').disabled=n===end;
    $wt('[data-wt-skip]').disabled=n===end;
  }
  function draw() {
    for(const btn of root.querySelectorAll('[data-wt-mode]'))
      btn.setAttribute('aria-pressed',String(btn.dataset.wtMode===(run.live?'live':run.recorded?'recorded':'sample')));
    for(const btn of root.querySelectorAll('[data-wt-step]')) {
      const i=Number(btn.dataset.wtStep);
      btn.classList.toggle('wt-done',i<n);
      if(i===n)btn.setAttribute('aria-current','step');
      else btn.removeAttribute('aria-current');
    }
    $wt('.wt-context').textContent=run.live?
      wtTimeSA(run.at)+' · Recorded automatically by Scout V4. No new requests during playback.':run.recorded?
      'Recorded '+wtTime(run.at)+' · V3.1 observations with a reconstructed V4 decision. No live requests.':
      'All readings and transactions are fictional. This simulation runs locally without a key.';
    const opened=$wt('[data-wt-source]')?.open;
    $wt('.wt-content').innerHTML=walkthroughFrame(run,n);
    if(opened)$wt('[data-wt-source]').open=true;
    showState();
  }
  function pause() {
    if(timer!==null){clearInterval(timer);timer=null;showState();}
  }
  function act(e) {
    const button=e.target.closest('button');
    if(!button) {
      if(e.target.closest('details'))pause();
      return;
    }
    const playing=timer!==null;
    pause();
    const a=button.dataset;
    if('wtCard' in a){
      downloadCard({p:run.p,item:run.item,at:run.at,market:run.comparison.market,
        event:{...run.event,trace:run.item.escalation?.trace},simulated:!run.recorded,
        provenance:run.live?'V4 automatic recheck':run.recorded?'V3.1 readings · Reconstructed V4 decision':'Fictional walkthrough'});
      return;
    }
    if('wtPlay' in a) {
      if(playing)return;
      if(n===end)n=0;
      timer=setInterval(()=>{
        n++;
        if(n===end)pause();
        draw();
      },6500);
    } else if('wtStep' in a)n=Number(a.wtStep);
    else if('wtNext' in a)n=Math.min(n+1,end);
    else if('wtSkip' in a)n=end;
    else if('wtReset' in a)n=0;
    else if('wtMode' in a){run=a.wtMode==='live'?live:a.wtMode==='recorded'?saved:sample;n=0;}
    else return;
    draw();
  }
  function hidden(){if(document.hidden)pause();}
  root.addEventListener('click',act);
  document.addEventListener('visibilitychange',hidden);
  function cleanup() {
    if(timer!==null){clearInterval(timer);timer=null;}
    root.removeEventListener('click',act);
    document.removeEventListener('visibilitychange',hidden);
    if(wtMounted.get(root)===cleanup)wtMounted.delete(root);
  }
  wtMounted.set(root,cleanup);
  draw();
  return cleanup;
}

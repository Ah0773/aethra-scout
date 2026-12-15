import { esc, icon } from './art.mjs';

// Only the local, untracked case file carries historical observations. The example
// below is synthetic, has no real addresses and never generates explorer links.
const replayExample = {
  kind:'flow',symbol:'COMET',caption:'Fictional sale',
  first:{at:1735732800000,slot:100,usd:'$5,000'},last:{at:1735732920000,slot:400,usd:'$1,000'},
  dropBps:8000,credits:1,creditLamports:200000000,debits:2,debitLamports:2600000000,
  openingLamports:3000000000,closingLamports:600000000,
  transactions:[
    {at:1735732795000,slot:90,title:'Earlier sell',kind:'sell',lamports:500000000},
    {at:1735732840000,slot:200,title:'Sell',kind:'sell',lamports:2400000000},
    {at:1735732880000,slot:300,title:'Fee sweep',kind:'fee',lamports:200000000}
  ],
  title:'Selling and a separate fee payment',
  note:'This example shows how Scout separates a sale, an earlier trade and a fee transfer. All figures and events are fictional.'
};
const replayActive = new WeakMap();
const replayClock = new Intl.DateTimeFormat('en-GB',{
  hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Africa/Johannesburg'
});
const replayDate = new Intl.DateTimeFormat('en-GB',{
  day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Johannesburg'
});
const replaySol = n => {
  const digits = String(Math.abs(n)).padStart(10,'0');
  return (n < 0 ? '−' : '') + digits.slice(0,-9) + '.' + digits.slice(-9) + ' SOL';
};
const replayDrop = c => '−' + (c.dropBps / 100).toFixed(2) + '%';
const replayInt = n => Number.isSafeInteger(n) && n >= 0;
const replayString = s => typeof s === 'string' && s.length > 0 && s.length <= 750;
const replayKey = id => typeof id === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id);
const replayStamp = s => replayInt(s?.at) && s.at < 8640000000000000 && replayInt(s.slot) && replayString(s.usd);
const replayShort = s => s.slice(0,6)+'…'+s.slice(-5);

// Account deltas and trading reserves are distinct. For flow cases the summary
// comes from the complete recorded totals. The timeline contains selected debits.
export function replayAnalysis(c, example=false) {
  if (!replayStamp(c?.first) || !replayStamp(c.last) || c.first.at>=c.last.at || c.first.slot>=c.last.slot ||
      ![c.symbol,c.caption,c.title,c.note].every(replayString) || c.symbol.length>36 ||
      (c.caveat && !replayString(c.caveat)) || (!example && (!replayKey(c.pool) || !replayKey(c.mint)))) return null;
  const first={...c.first,kind:'first',title:'First scan'}, last={...c.last,kind:'last',title:'Second scan'};
  const finding={kind:'finding',title:'Finding',slot:last.slot,at:last.at};
  if (c.kind==='reserve') {
    if (![first.market,first.chain,last.market,last.chain].every(replayInt)) return null;
    const gaps=[first,last].map(s=>Math.abs(s.market-s.chain));
    return {...c, gaps,steps:[first,last,{...last,kind:'difference',title:'SOL difference'},finding]};
  }
  if (c.kind!=='flow' || !replayInt(c.dropBps) || c.dropBps>10000 ||
      ![c.credits,c.creditLamports,c.debits,c.debitLamports,c.openingLamports,c.closingLamports].every(replayInt) ||
      !Array.isArray(c.transactions) || c.transactions.length>32) return null;
  const net=c.debitLamports-c.creditLamports;
  if (net!==c.openingLamports-c.closingLamports) return null;
  let excluded=0, sales=0, fees=0, inside=0;
  const seen=new Set(), events=[];
  for (const tx of c.transactions) {
    if (!replayInt(tx?.slot) || !replayInt(tx.at) || tx.at>=8640000000000000 || !replayInt(tx.lamports) ||
      !['fee','sell'].includes(tx.kind) || !replayString(tx.title) || (tx.detail && !replayString(tx.detail)) ||
      (!example && (typeof tx.signature!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(tx.signature) ||
       seen.has(tx.signature)))) return null;
    seen.add(tx.signature);
    const outside = tx.slot<=first.slot ? 'before' : tx.slot>last.slot ? 'after' : '';
    events.push({...tx,outside});
    if (outside) excluded+=tx.lamports;
    else {
      inside++;
      if (tx.kind==='fee') fees+=tx.lamports;
      else sales+=tx.lamports;
    }
  }
  if (![excluded,sales,fees,sales+fees].every(replayInt) || sales+fees>c.debitLamports || inside>c.debits) return null;
  // Stable ordering keeps equal-slot debits in their recorded order. The opening
  // boundary is exclusive and the end inclusive, including for equal slots.
  const steps=[...events,first,last].sort((a,b)=>a.slot-b.slot).concat(finding);
  return {...c,net,excluded,sales,fees,inside,steps};
}

function replayCases(data) {
  if (data==null) return [replayAnalysis(replayExample,true)];
  if (data.version!==1 || !Array.isArray(data.cases) || !data.cases.length || data.cases.length>8) return null;
  const list=data.cases.map(c=>replayAnalysis(c));
  return list.every(Boolean)?list:null;
}
function replayLink(path,label,cls='') {
  return `<a class="${cls}" href="https://solscan.io/${path}" rel="noopener noreferrer" target="_blank">${esc(label)} ${icon('external',13)}</a>`;
}
function replayGlyph(name) {
  const glyph={
    play:'<path fill="currentColor" d="M6 3.5v17L21 12Z"/>',
    pause:'<path fill="currentColor" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
    reset:'<path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/>'
  };
  return `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">${glyph[name]}</svg>`;
}

function replayStepDetail(c,s) {
  const flow=c.kind==='flow';
  if (s.kind==='finding') return [c.title,flow ? replayDrop(c)+' reported' : 'Cause unresolved', c.note];
  if (s.kind==='difference') return ['Difference in reported SOL',replaySol(c.gaps[1]),
    'The first scan showed a gap of '+replaySol(c.gaps[0])+'. These figures compare the SOL side of the pool only.'];
  if (!flow) return [s.title+' · SOL quantities',replaySol(s.chain),
    'The curve recorded '+replaySol(s.chain)+' in its trading reserve. CoinGecko reported '+replaySol(s.market)+' on the SOL side.'];
  if (s.kind==='first') return ['First liquidity reading',s.usd,
    'Start the comparison after finalized slot '+s.slot+'. Earlier transactions appear as context and do not count toward the net flow.'];
  if (s.kind==='last') return ['Second liquidity reading',s.usd,
    'The brief recorded a '+(c.dropBps/100).toFixed(2)+'% decline. The USD readings are rounded and the market quote can precede the finalized account check.'];
  const note=s.kind==='fee' ? 'A fee transfer reduced the account balance. Count it separately from sales.' :
    s.detail ? s.detail+'.' : 'A seller returned tokens to the curve in exchange for SOL.';
  const window=s.outside ? 'Excluded from totals. This debit falls '+s.outside+' the scan interval. ' : '';
  return [s.title, replaySol(-s.lamports), window+note];
}
function replayEvent(s,flow,i,example) {
  const tx=['sell','fee'].includes(s.kind);
  const label = s.outside?'Excluded':s.kind==='finding'?'Review':tx?replaySol(-s.lamports):flow?s.usd:'';
  return `<div class="rp-row ${s.outside?'rp-outside':''}">
    <button type="button" data-rp-step="${i}">
      <span class="rp-time">${s.kind==='finding'?icon('shield',15):replayClock.format(s.at)}</span>
      <span class="rp-pin" aria-hidden="true"></span>
      <span class="rp-event-name">${esc(s.title)}</span>
      <span class="rp-row-value">${esc(label)}</span>
    </button>
    ${tx&&!example?replayLink('tx/'+s.signature,'Tx','rp-tx'):''}
  </div>`;
}
function replayLedger(c) {
  const flow=c.kind==='flow';
  const cells = flow ? [
    [c.credits+(c.credits===1?' credit':' credits'),c.creditLamports],
    [c.debits+(c.debits===1?' debit':' debits'),c.debitLamports],
    [c.net<0?'Net in':'Net out',Math.abs(c.net)],
    ['Excluded debits',c.excluded]
  ] : [
    ['CoinGecko · SOL side',c.last.market],
    ['Solana · real reserve',c.last.chain],
    ['First difference',c.gaps[0]],
    ['Second difference',c.gaps[1]]
  ];
  const note = flow ? `${c.credits+c.debits} observed account movements · ${replaySol(c.openingLamports)} → ${replaySol(c.closingLamports)}.
    The timeline shows ${c.inside} selected debits in the interval${c.fees?' including '+replaySol(c.fees)+' in fees':''}. Account balances can include fees and rent.` :
    'Both comparisons use the SOL side only. A low reserve or a mismatch alone cannot establish a withdrawal.';
  return `<section class="panel rp-ledger">
    <div class="rp-heading"><h3>${flow?'Account movement in the scan window':'Compare reserve readings'}</h3>
      <span>${flow?'After slot '+c.first.slot+' · Through slot '+c.last.slot:'Finalized slots '+c.first.slot+' and '+c.last.slot}</span></div>
    <div class="rp-totals">${cells.map(([label,n])=>`<div><span>${esc(label)}</span><strong>${replaySol(n)}</strong></div>`).join('')}</div>
    <p>${note}</p>${c.caveat?`<p class="rp-caveat">${esc(c.caveat)}</p>`:''}
  </section>`;
}

function replayScene(c,example) {
  const flow=c.kind==='flow';
  const range = flow ? [100,100-c.dropBps/100] : [c.last.market,c.last.chain].map(n=>100*n/Math.max(1,c.last.market,c.last.chain));
  const labels = flow ? [[replayClock.format(c.first.at),c.first.usd],[replayClock.format(c.last.at),c.last.usd]]
    : [['CoinGecko',replaySol(c.last.market)],['Solana',replaySol(c.last.chain)]];
  return `<div class="rp-grid">
    <section class="panel rp-player" aria-label="Case playback">
      <div class="rp-heading">
        <h2>${esc(c.symbol)} <span>/ SOL</span></h2>
        <span>${replayDate.format(c.first.at)} · SAST</span>
      </div>
      <div class="rp-chart">
        <div>${flow?'Reported liquidity · rounded USD':'SOL side · second scan'}</div>
        ${labels.map(([label,v],i)=>`<div class="rp-bar">
          <span>${label}</span><span class="rp-track"><i style="width:${range[i]}%"></i></span>
          <b>${esc(v)}</b></div>`).join('')}
      </div>
      <article class="rp-stage" aria-live="polite" aria-atomic="true"></article>
      <div class="rp-controls">
        <button type="button" class="primary" data-rp-play></button>
        <button type="button" class="square" data-rp-reset aria-label="Restart replay" title="Restart replay">${replayGlyph('reset')}</button>
        <button type="button" class="square" data-rp-prev aria-label="Previous event">${icon('left')}</button>
        <input type="range" aria-label="Review event" data-rp-scrub min="0" step="1" max="${c.steps.length-1}" value="0">
        <button type="button" class="square" data-rp-next aria-label="Next event">${icon('right')}</button>
        <span class="rp-index"></span>
      </div>
    </section>
    <section class="panel rp-log">
      <div class="rp-heading"><h3>Evidence timeline</h3><span>${flow?'Selected events':'Saved readings'}</span></div>
      <div class="rp-sequence">${c.steps.map((s,i)=>replayEvent(s,flow,i,example)).join('')}</div>
      <div class="rp-address">${example?'Fictional training data · no real accounts':
        replayLink('account/'+c.pool,'Pool '+replayShort(c.pool)) + replayLink('token/'+c.mint,'Mint '+replayShort(c.mint))}</div>
    </section>
  </div>${replayLedger(c)}`;
}

// A step is one saved observation, not a fixed duration or a price interpolation.
export function renderReplay(node, data) {
  replayActive.get(node)?.();
  const cases=replayCases(data), example=data==null;
  if (!cases) {
    node.innerHTML='<p class="notice">The local replay data could not be verified. No cases were loaded.</p>';
    return;
  }
  node.innerHTML=`<div class="rp-root">
    <div class="rp-source">
      <span>${icon('clock',15)} ${example?'Fictional example · no historical file loaded':
        'Historical replay · manually reviewed observations · no live requests'}</span>
      ${example?'':'<a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data by CoinGecko API ↗</a>'}
    </div>
    <div class="rp-picker" role="group" aria-label="Choose a case">
      ${cases.map((c,i)=>`<button type="button" data-rp-case="${i}">
        <b>${esc(c.symbol)} <span>/ SOL</span></b>
        <strong class="${c.kind==='reserve'?'rp-warn':''}">${c.kind==='flow'?replayDrop(c):'2 scans'}</strong>
        <small>${esc(c.caption)}</small>
      </button>`).join('')}
    </div>
    <div class="rp-case"></div>
  </div>`;
  const root=node.querySelector('.rp-root'), player=root.querySelector('.rp-case');
  const pickers=[...root.querySelectorAll('[data-rp-case]')];
  let timer, running=false, index=0, active, play, slider, rows;
  function stop(){
    clearTimeout(timer);running=false;
    if (play) play.innerHTML=replayGlyph('play')+(index===active.steps.length-1?'Replay':'Play');
  }
  function show(n){
    index=Math.max(0,Math.min(n,active.steps.length-1));
    const step=active.steps[index], end=index===active.steps.length-1;
    const [title,value,detail]=replayStepDetail(active,step);
    if (end) stop();
    const stage=player.querySelector('.rp-stage');
    stage.dataset.state=step.outside?'excluded':step.kind;
    stage.innerHTML=`<div class="rp-heading"><b>${esc(title)}</b>
      <span>${step.kind==='finding'?'Reviewed conclusion':replayClock.format(step.at)+' · Slot '+step.slot}</span></div>
      <strong>${esc(value)}</strong><p>${esc(detail)}</p>
      ${!example && ['fee','sell'].includes(step.kind) ?
        replayLink('tx/'+step.signature,'Inspect transaction '+replayShort(step.signature),'rp-proof'):''}`;
    play.innerHTML=running ? replayGlyph('pause')+'Pause' : replayGlyph('play')+(end?'Replay':'Play');
    player.querySelector('[data-rp-prev]').disabled=index===0;
    player.querySelector('[data-rp-next]').disabled=end;
    slider.value=String(index);
    slider.setAttribute('aria-valuetext', (index+1)+' of '+active.steps.length+' · '+title);
    player.querySelector('.rp-index').textContent=(index+1)+' / '+active.steps.length;
    rows.forEach((r,i)=>r.setAttribute('aria-current',i===index?'step':'false'));
  }
  function advance(){
    if (!running || document.hidden || !root.isConnected || root.closest('[hidden]')) return stop();
    show(index+1);
    if (running) timer=setTimeout(advance,3200);
  }
  function jump(n) {stop();show(n);}
  function select(i){
    stop();active=cases[i];
    pickers.forEach((p,k)=>p.setAttribute('aria-pressed',String(k===i)));
    player.innerHTML=replayScene(active,example);
    play=player.querySelector('[data-rp-play]');
    slider=player.querySelector('[data-rp-scrub]');
    rows=[...player.querySelectorAll('[data-rp-step]')];
    rows.forEach((button,j)=>button.onclick=()=>jump(j));
    play.onclick=()=>{
      if (running) return stop();
      running=true;show(index===active.steps.length-1?0:index);
      timer=setTimeout(advance,3200);
    };
    player.querySelector('[data-rp-reset]').onclick=()=>jump(0);
    player.querySelector('[data-rp-prev]').onclick=()=>jump(index-1);
    player.querySelector('[data-rp-next]').onclick=()=>jump(index+1);
    slider.oninput=()=>jump(slider.valueAsNumber);
    show(0);
  }
  pickers.forEach((p,i)=>p.onclick=()=>select(i));
  select(0);
  replayActive.set(node,stop);
  return stop;
}

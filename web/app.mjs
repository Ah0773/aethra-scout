import { downloadCard } from './card.mjs';
import { archiveName, briefPanel, briefText, eventFor, eventPanel, priorReconciliation } from './brief.mjs';
import { marketCredit, poolVenueNote } from './venues.mjs';
import { mountInvestigation } from './investigation.mjs';
import { caseMemory } from './cases.mjs';
import { casePanels, agentPanel, agentActivity, agentState } from './agent.mjs';
import { renderReplay } from './replay.mjs';
import { evidenceSummary } from './signals.mjs';
import { explorer, marketLink, txLink, solUnits, reserveText, priorFor, compareRules, initialRules, validateRules, summarize, reportText, titles, usd, pct, price, ageLabel, shortId } from './insights.mjs';
import { icon, coin, solana, distribution, esc } from './art.mjs';
import { sampleData } from './sample.mjs';

const $ = selector => document.querySelector(selector);
const offlinePreview = document.documentElement.hasAttribute('data-preview');
const hosted = !offlinePreview && !!$('meta[name="scout-mode"][content="hosted"]');
const guidedDemo=offlinePreview && window.scoutDemo===true;
const formatTime = (ts, sec = false) => new Date(ts).toLocaleTimeString('en-GB', {
  hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {})
});
const pair = p => esc(p.base) + ' <span>/ ' + esc(p.quote) + '</span>';
const badge = level => '<span class="badge ' + level + '"><i></i>' + titles[level] + '</span>';
const elDialog = $('#dialog');
const narrow = window.matchMedia('(max-width: 960px)');
const perPage = 8;
const limit = 20;
const names = { walkthrough:'Investigation walkthrough',agent:'Investigation agent',replay:'Incident replay',scanner:'Pool scanner', watchlist:'Watchlist', reports:'Scan reports' };
const feeds = {top:'Top pools', new:'New pools', simulation:'Sample pools'};
const sourceTag = s => s === 'sample' ? 'Sample data' : hosted ? 'Live snapshot' : 'Live data';
const fieldIcon = {ok:'check', flag:'alert', review:'info', missing:'help'};
const statusOrder = ['flag','review','missing','ok'];
const sampleStart = Math.floor(Date.now() / 300000) * 300000;
const readPref = (key, fallback) => {
  try {return JSON.parse(localStorage.getItem('scout.v1.'+key)) ?? fallback;} catch {return fallback;}
};
function savePref(key, value) {
  try {localStorage.setItem('scout.v1.'+key, JSON.stringify(value));}
  catch { notify('Browser storage unavailable. Settings will last for this tab.'); }
}
const getWatch = source => {
  const ids = readPref(source + '.watch', []);
  return new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && id.length <= 44).slice(0,limit) : []);
};
const watches = {sample:getWatch('sample'), live:getWatch('live')};
const pref = readPref('rules', {});
let rules = !guidedDemo && validateRules(pref) ? pref : {...initialRules};
let current, raw, selected, filtered = [], view, page = 0, sort = '', direction = -1;
let source = 'sample', feed = 'new', configured = false, step = 0, sampleCharts = {};
let hasReview = false, matched = [], sampleSnapshot;
let hostedStarted=false, statusFailed=false;
const exampleView=()=>view==='replay'||view==='walkthrough';
let history = [], reportIndex = 0, timer, nextScan, frequency = 0, inFlight = false, error = '';
let range = 24, toastTimer, currentChart, modal = '', evidenceId;
const watch = () => watches[source];
const getPool = id => current.pools.find(p=>p.id === id);
const stars = () => $('#watch-count').textContent = watch().size || '';
const star = p => {
  const marked = watch().has(p.id);
  return `<button class="square star ${marked?'marked':''}" aria-pressed="${marked}" data-star="${p.id}" title="${marked?'Remove from watchlist':'Add to watchlist'}" aria-label="${marked?'Unwatch':'Watch'} ${esc(p.base)}">${icon('star',17)}</button>`;
};

function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(()=>$('#toast').classList.remove('show'), 3200);
}
async function api(path, data) {
  if (hosted && (data !== undefined || !['status','snapshot'].includes(path)))
    throw new Error('This feature runs only in the local app.');
  let result;
  try {
    result = await fetch('/api/' + path, hosted ? {
      method:'GET', credentials:'omit', redirect:'error', cache:'no-store',
      signal:AbortSignal.timeout(path==='status'?8000:45000)
    } : {
      method: data ? 'POST' : 'GET', headers:{'X-Scout-Local':'1', 'Content-Type':'application/json'},
      body:data ? JSON.stringify(data) : undefined, signal:AbortSignal.timeout(45000)
    });
  } catch {throw new Error(hosted?'Scout could not reach the snapshot service. Try again shortly.':'Local server unreachable. Check that Scout is running.');}
  const json = await result.json().catch(()=>{throw new Error('Scout received an unreadable response. Try again shortly.');});
  if (!result.ok) throw new Error(json.error || 'The request failed.');
  return json;
}
function sample(stepNo) {
  const replay = sampleData(stepNo, sampleStart, Date.now());
  sampleCharts = replay.points;
  step = stepNo;
  return replay.data;
}
let agentIndex=0, chosenIncident='', pollTimer, pollEpoch=0, tracingId='';
// Null selects the built-in fictional examples without loading any operator data.
let caseLimit=3, automatic=true, replayPayload=hosted?null:offlinePreview ? window.scoutReplayData ?? null : undefined;
let story=hosted?null:offlinePreview?window.scoutStory??null:undefined;
let releaseStory=null;
let releaseReplay=null;
const activeCheck=()=>history.find(row=>row.run?.state==='investigating');
const agSelection=()=>history[agentIndex] || current;
const priorLive=()=>Math.max(0,history.findIndex(s=>s.source==='live' && !s.recheck));

function renderAgent() {
  const root=$('#agent');
  const drawers=[...root.querySelectorAll('[data-drawer][open]')].map(el=>el.dataset.drawer);
  const pos=root.querySelector('.ag-items');
  const y=pos?.scrollTop??0, x=pos?.scrollLeft??0;
  root.innerHTML=agentPanel(agSelection(),history,chosenIncident,!!activeCheck(),tracingId);
  for(const el of root.querySelectorAll('[data-drawer]')) el.open=drawers.includes(el.dataset.drawer);
  const queue=root.querySelector('.ag-items');
  if (queue) {queue.scrollTop=y;queue.scrollLeft=x;}
  $('#agent-report').onchange=e=>{
    agentIndex=Number(e.currentTarget.value);chosenIncident='';renderAgent();updateHeader();renderAgentRail();
  };
}
function renderAgentRail() {
  const busy=activeCheck();
  const h=busy || current;
  const el=$('#agent-rail');
  $('#agent-count').textContent=(view==='agent'?agSelection():current).incidents.filter(i=>i.signal.attention==='flag').length || '';
  el.hidden=(view==='agent' && (!busy || busy===agSelection() && (!chosenIncident || chosenIncident===busy.run.id))) ||
    view==='walkthrough' || view==='replay' || !busy && (view==='reports' || !h.incidents.length);
  if (el.hidden) return;
  const currentId=h.run?.cases?.find(c=>c.state==='investigating')?.id??h.run?.id;
  const focus=h.incidents.find(i=>i.id===currentId)??h.incidents[0];
  const title=focus ? esc(focus.pair)+' · '+esc(focus.heading) : 'Checking available evidence';
  el.innerHTML=`<div class="ag-rail"><div class="ag-jump">${icon('shield')}
    <b>${hosted?'Screened in browser':agentState(h.run)}</b><span>${title}</span></div>
    <div class="ag-row">${busy?'<button data-stop>Stop all checks</button>':''}<a href="#agent" data-open-agent>Open agent →</a></div></div>`;
}
function updateRun(result) {
  const row=history.find(s=>s.source==='live' && !s.recheck && s.at===result.run?.at);
  if (!row) return false;
  row.run=result.run;
  row.memory=caseMemory(row,row.pools,history.find(h=>h.at===row.previousAt && !h.recheck),row.rules);
  for(const i of row.incidents) {
    const match=result.traces?.find(t=>t.at===row.at && t.start===row.previousAt && t.id===i.id);
    if(match)i.trace=match.trace;
    else if(i.id===row.run.id && result.trace)i.trace=result.trace;
  }
  if (view==='reports' && history[reportIndex]===row) renderReports();
  if (view==='agent' && agSelection()===row) renderAgent();
  updateHeader();renderAgentRail();
  return row.run.state==='investigating';
}
function followRun() {
  clearTimeout(pollTimer);
  const epoch=++pollEpoch;
  const scan=activeCheck();
  if (!scan || offlinePreview) return;
  let retries=0;
  const tick=async()=>{
    try {
      const result=await api('agent');
      if (epoch!==pollEpoch) return;
      if (result.run?.at!==scan.at) throw new Error('Session changed.');
      const running=updateRun(result);
      retries=0;
      if (!running) return;
    } catch {
      if (epoch!==pollEpoch) return;
      if (++retries>=3) {
        updateRun({run:{...scan.run,state:'interrupted',steps:[...scan.run.steps,
          {at:Date.now(),message:'Status unavailable. Reload to check saved evidence.'}]}});
        return;
      }
    }
    pollTimer=setTimeout(tick,1000);
  };
  pollTimer=setTimeout(tick,500);
}
async function stopInvestigation() {
  if (!activeCheck()) return;
  const result=await api('stop',{});
  pollEpoch++; clearTimeout(pollTimer);
  updateRun(result);
}
function renderReplayPanel() {
  if (releaseReplay) return;
  if (replayPayload===undefined) {
    $('#replay').textContent='Loading local replay…';return;
  }
  releaseReplay=renderReplay($('#replay'),replayPayload) || (()=>{});
}
function exportScan(h,full=false) {
  const focus=!full && view==='agent'?chosenIncident:'';
  const blob=new Blob([full?reportText(h):briefText(h,focus)],{type:'text/plain;charset=utf-8'});
  const a=document.createElement('a');
  a.download=(full?'scout-full-':'scout-brief-')+h.source+'-'+h.at+(focus?'-'+focus.slice(0,8):'')+'.txt';a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

function accept(data) {
  const prior = priorFor(data,history.filter(s=>!s.recheck && !s.unsaved),rules);
  current = summarize(data, prior, rules);
  source = data.source;
  raw = data;
  // Reopening a shared cached response is not a new observation.
  if (hosted && !data.recheck) {
    if (source==='sample') sampleSnapshot=data;
    history=history.filter(h=>h.source!==source || h.provider!==data.provider || h.at!==data.at || !compareRules(h.rules,rules));
  }
  history.unshift(current);
  const counted = {live:0,sample:0,temporary:0};
  history = history.filter(s=>{
    const k = s.recheck || s.unsaved ? 'temporary' : s.source;
    return ++counted[k] <= (k==='live'?48:12);
  });
  agentIndex = reportIndex = 0;chosenIncident='';
  currentChart = null;
  error = '';
}

function setSchedule(value) {
  clearInterval(timer);
  frequency = value;
  nextScan = null;
  if (!value) return;
  nextScan = Date.now() + value * 60000;
  timer = setInterval(() => {
    nextScan = Date.now() + value * 60000;
    if (!inFlight && !activeCheck() && !tracingId) runScan();
  }, value * 60000);
}

async function runScan(settings) {
  if (inFlight) return;
  const target = settings?.source || source;
  const newFeed = hosted ? 'new' : settings?.feed || feed;
  const changed = target !== source || (target === 'live' && newFeed !== feed);
  inFlight = true;
  updateHeader();
  if ($('#settings-submit')) {
    $('#settings-submit').disabled = true;
    $('#settings-submit').textContent = 'Checking…';
  }
  try {
    let data;
    if (target === 'sample') {
      if (activeCheck()) await stopInvestigation();
      data = hosted && changed && sampleSnapshot ? sampleSnapshot :
        sample(changed ? 0 : settings ? step : (step + 1) % 289);
    } else if (hosted) {
      if (!configured) throw new Error('Live snapshots are unavailable.');
      const snapshot=await api('snapshot');
      if (snapshot?.source!=='live' || snapshot.feed!=='new' || !Number.isSafeInteger(snapshot.at)
          || !Array.isArray(snapshot.pools) || !snapshot.pools.length)
        throw new Error('No usable snapshot was returned.');
      const last=history.find(s=>s.source==='live' && !s.recheck);
      if (last && snapshot.at<last.at) throw new Error('The server returned an older snapshot.');
      data={source:'live', feed:'new', at:snapshot.at, slot:snapshot.slot, pools:snapshot.pools,
        provider:snapshot.provider==='geckoterminal'?'geckoterminal':'coingecko',
        hosted:true, stale:snapshot.stale===true, notes:Array.isArray(snapshot.notes)?snapshot.notes:[]};
    } else {
      const watched = new Set(watches.live);
      if (settings?.follow) for (const id of matched) if (watched.size < limit) watched.add(id);
      data = await api('scan', {feed:newFeed, watched:[...watched], rules, investigate:settings?.automatic??automatic, caseLimit:settings?.caseLimit??caseLimit, key:settings?.key || undefined});
      if (settings?.follow) {watches.live = watched; savePref('live.watch',[...watched]);}
      automatic=settings?.automatic??automatic; caseLimit=settings?.caseLimit??caseLimit; configured = true;
    }
    if (changed) {
      resetFilters();
      selected = undefined;
    }
    feed = newFeed;
    if (settings) {
      setSchedule(!hosted && target === 'live' ? settings.frequency : 0);
      if (modal === 'source') elDialog.close();
    }
    const cached=hosted && target==='live' && history.some(s=>s.source==='live' && s.provider===data.provider && s.at===data.at);
    accept(data);
    if (hosted && settings?.leaveExample && exampleView()) {
      historyReplace('scanner');navigate();
    } else render();
    if (!hosted) followRun();
    if (modal === 'pool' && elDialog.open) {
      if (getPool(evidenceId)) openPool(evidenceId); else elDialog.close();
    }
    const n = current.changes.length;
    if (!hosted || !exampleView()) notify((data.stale?'Older snapshot':cached?'Same snapshot':source === 'live' ? 'Live scan' : 'Sample replay') + ' · ' + current.pools.length +
      (current.pools.length===1?' pool':' pools') + (n ? ' · ' + n + (n===1?' change':' changes') : ''));
  } catch(e) {
    const message = e.message;
    if (settings && $('#settings-error')) {
      $('#settings-error').textContent = message + ' No source change was made.';
    } else {
      error = message + (hosted && source==='sample'?' Showing fictional sample data.':' Still showing the last successful scan.');
      if (frequency) {setSchedule(0); error += ' Scheduled scans paused.';}
    }
  } finally {
    inFlight = false;
    updateHeader();
    if ($('#settings-submit')) {
      $('#settings-submit').disabled = false;
      $('#settings-submit').textContent = hosted ? 'Try again' : 'Apply and scan';
    }
  }
}
function updateHostedFeed() {
  const bar=$('#hosted-feed'), toggle=$('#hosted-switch');
  const example=exampleView();
  const shown=example?null:view==='agent'?agSelection():view==='reports'?history[reportIndex]??current:current;
  const live=shown?.source==='live';
  const refreshAt=live ? shown.at + 15*60000 : null;
  const stale=live && (shown.stale || Date.now() >= refreshAt);
  const earlier=shown && shown!==current;
  const label=example?'Simulation':live?stale?'Older snapshot':'Live snapshot':'Sample data';
  $('#source').innerHTML=`<i class="dot ${live&&!stale?'live':'sample'}"></i>${label} ${icon('chevron',14)}`;
  $('#stamp').textContent=example?'Fictional case · No network requests':
    (earlier?'Earlier scan · ':'')+(live?'New pools · '+new Date(shown.at).toLocaleString('en-GB'):
      'Simulated market · Step '+(shown.step+1))+(shown.recheck?' · Rules reapplied':'');
  bar.hidden=example;
  const credit=marketCredit(shown);
  $('#attribution').innerHTML=live?`<a href="${credit.url}" target="_blank" rel="noreferrer">${credit.label}</a> · Market data`:'Fictional simulation';
  $('#notices').innerHTML=[example?'':error,...(shown?.notes??[])].filter(Boolean).map(s=>
    '<p class="notice">'+icon('alert')+esc(s)+'</p>').join('');
  if (example) return;
  bar.classList.toggle('fresh',live&&!stale);
  if (live) $('#hosted-label').innerHTML=shown.provider==='geckoterminal'
    ? '<a href="https://www.geckoterminal.com/" target="_blank" rel="noreferrer">GeckoTerminal by CoinGecko ↗</a> · Solana'
    : '<a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API ↗</a>';
  else $('#hosted-label').textContent='Fictional pools';
  $('#hosted-note').textContent=inFlight?'Loading the latest live snapshot…':live
    ? earlier?'Earlier reading. Refresh to return to the latest snapshot.':
      stale?'This reading may be out of date. Check for a newer snapshot.':
      'Read-only · '+(shown.slot!=null?'Finalized slot '+shown.slot:'Solana slot unavailable')+' · Refresh after '+formatTime(refreshAt,true)+' local time.'
    : view==='watchlist'?'Stars are saved only in this browser.':view==='agent'?'Select an alert to compare its readings.':
      shown.incidents.length?'Open Agent to inspect the simulated alerts.':'Advance the sample to explore a liquidity change.';
  toggle.hidden=!configured && !statusFailed;
  toggle.disabled=inFlight;
  toggle.textContent=live?'Use sample data':error?'Retry live pools':'View live pools';
  $('#scan').innerHTML=icon('refresh',16)+(inFlight?'Loading…':live?'Refresh snapshot':'Advance sample');
  $('#scan').title=live?'Retrieve the latest shared reading':'Advance the simulation by five minutes';
  $('#rules').disabled=inFlight || earlier;
  $('#rules').title=earlier?'Select the latest scan before changing rules.':'';
}
function updateHeader() {
  $('#heading').textContent = names[view];
  const archive=source==='sample' && (view==='agent' && agSelection()?.source==='live' || view==='reports' && history[reportIndex]?.source==='live');
  $('#source').innerHTML = `<i class="dot ${source}"></i>${(view==='replay'&&replayPayload||view==='walkthrough'&&story)&&source==='sample'?'Local replay':archive?'Saved data':sourceTag(source)} ${icon('chevron',14)}`;
  $('#network').innerHTML = solana + ' Solana';
  const historical=archive;
  const stamp = source === 'sample' ? 'Simulated market · Step ' + (step+1) :
    feeds[current.feed] + ' · Last scan ' + formatTime(current.at,true);
  $('#stamp').textContent = (view==='reports' ? 'Scanner · ' : '') + stamp + (nextScan ? ' · Next check ' + formatTime(nextScan) : '') +
    (source === 'live' && Date.now() - current.at > Math.max(30,frequency*2)*60000 ? ' · Stale snapshot' : '');
  if (view==='agent' && agSelection()!==current && !archive) $('#stamp').textContent='Viewing an earlier scan · '+stamp;
  if (historical) $('#stamp').textContent='Viewing saved readings · Live scanning is off';
  if (view==='replay'||view==='walkthrough') $('#stamp').textContent='Step through the evidence'+(nextScan?' · Live scanner scheduled at '+formatTime(nextScan):' · No network access required');
  $('#scan').innerHTML = icon('refresh',16) + (inFlight?'Scanning…':historical?'Connect live':'Run scan');
  $('#scan').title = source === 'sample' ? 'Advance the simulated market five minutes' : 'Request current data';
  if (historical) $('#scan').title='Select live data and start a new scan';
  $('#scan').classList.toggle('busy',inFlight);
  $('.heading .actions').hidden=view==='replay'||view==='walkthrough';
  for (const id of ['#scan','#source','#rules']) $(id).disabled = inFlight;
  $('#scan').disabled=inFlight || !!activeCheck() || !!tracingId;
  $('#rules').disabled=$('#scan').disabled || historical;
  $('#rules').title=historical?'Saved reports keep their original rules. Open Scanner to set future rules.':'';
  stars();
  if (hosted) return updateHostedFeed();
  $('#notices').innerHTML = [error, ...current.notes].filter(Boolean).map(s =>
    '<p class="notice">' + icon('alert') + esc(s) + '</p>').join('');
}
function renderStats() {
  const {counts, pools, liquidity, volume} = view === 'reports' ? history[reportIndex] ?? current : current;
  const tally = (title, sym, color, value, visual='') =>
    `<div class="stat ${color}"><span class="stat-glyph">${icon(sym,20)}</span>
      <div class="stat-val"><span>${title}</span><strong>${value}</strong></div>${visual}</div>`;
  const bar = (field, label) => '<span class="bars" title="' + label + ' per pool, low to high">' +
    distribution(pools.map(p=>p[field])) + '</span>';
  const segments = Object.keys(titles).map(k=>
    `<div class="${k}" style="flex:${counts[k]}" title="${counts[k]} ${titles[k]}"></div>`).join('');
  const count = pools.length, partial = field=>pools.some(p=>p[field] == null) && pools.some(p=>p[field]!=null) ? ' *' : '';
  $('#stats').innerHTML =
    tally('Pools scanned','layers','mint',count) +
    tally('Liquidity'+partial('liquidity'),'water','blue',usd(liquidity),bar('liquidity','Liquidity'))+
    tally('24h volume'+partial('volume'),'bars','purple',usd(volume),bar('volume','Volume'))+
    `<div class="stat status-block"><div class="strip">${segments}</div><div class="counts">${
      Object.keys(titles).filter(k=>k!=='missing'||counts[k]).map(k=>
        `<button class="plain ${k}" data-status="${k}" title="Filter scanner by ${titles[k]}"><i class="dot"></i><b>${counts[k]}</b> ${titles[k]}</button>`
      ).join('')}</div></div>`;
}
function resetFilters() {
  $('#status').value = ''; $('#dex').value = ''; $('#search').value = '';
  sort = ''; direction = -1; page = 0;
}
function render() {
  updateHeader(); renderAgentRail();
  const special=view==='agent'||view==='replay'||view==='walkthrough';
  $('#workspace').hidden = special || view === 'reports';
  $('#reports').hidden = view !== 'reports';
  $('#stats').hidden=special;
  $('#agent').hidden=view!=='agent'; $('#replay').hidden=view!=='replay';
  $('#walkthrough').hidden=view!=='walkthrough';
  if(view==='walkthrough') {
    if(story===undefined)$('#walkthrough').textContent='Loading the saved walkthrough…';
    else if(!releaseStory)releaseStory=mountInvestigation($('#walkthrough'),story);
    return;
  }
  if (view==='agent') return renderAgent();
  if (view==='replay') return renderReplayPanel();
  renderStats();
  if (view === 'reports') return renderReports();
  const dexs = [...new Set(current.pools.map(p=>p.dex))].sort();
  const old = $('#dex').value;
  $('#dex').innerHTML = '<option value="">All DEXs</option>' + dexs.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join('');
  if (dexs.includes(old)) $('#dex').value = old;
  renderList();
}
function renderList() {
  const q = $('#search').value.trim(), dex = $('#dex').value, status = $('#status').value;
  const eligible = current.pools.filter(p=>view !== 'watchlist'||watch().has(p.id));
  filtered = eligible.filter(p => (!dex || dex === p.dex) && (!status || status === p.status) &&
    (!q || (p.base+'/'+p.quote+' '+p.dex).toLowerCase().includes(q.toLowerCase()) ||
      [p.id,p.mint,p.quoteMint].some(id => id?.includes(q))));
  if (sort) filtered.sort((a,b)=>{
    const val = p => sort==='status' ? statusOrder.indexOf(p.status) : p[sort];
    const va = val(a), vb = val(b);
    if (va == null || vb == null) return Number(va==null)-Number(vb==null);
    return direction * (typeof va==='string'?va.localeCompare(vb):va-vb);
  });
  if (!sort && current.incidents.length) {
    const ranks = new Map(current.incidents.map((item,i)=>[item.id,i]));
    filtered.sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
  }
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  page = Math.max(0, Math.min(pages-1,page));
  const rows = filtered.slice(page * perPage, page * perPage + perPage);
  if (!rows.some(p=>p.id === selected)) selected = rows[0]?.id;
  const head = (field,label,cls='') => `<th class="${cls}" aria-sort="${sort===field?(direction>0?'ascending':'descending'):'none'}">
    <button class="plain" data-sort="${field}">${label}${icon(sort===field?(direction>0?'up':'down'):'sort',13)}</button></th>`;
  const tableRows = rows.map(p => `<tr data-id="${p.id}" class="${p.id===selected?'active':''}">
    <td>${star(p)}</td>
    <td><button class="plain pool-btn" data-pool="${p.id}" aria-pressed="${selected===p.id}">${coin(p)}
      <span class="symbol"><b>${pair(p)}</b><small>${p.sameSymbol?'Shared ticker · ':''}${esc(p.dex)} · ${ageLabel(p.age)}</small></span></button></td>
    <td title="${usd(p.liquidity,false)}">${usd(p.liquidity)}<small class="phone ${tone(p.change)}">${pct(p.change)}</small></td>
    <td class="wide" title="${usd(p.volume,false)}">${usd(p.volume)}</td>
    <td class="wide ${tone(p.change)}">${pct(p.change)}</td>
    <td>${badge(p.status)}</td></tr>`).join('');
  const emptyWatch = view==='watchlist' && !eligible.length;
  $('#table').innerHTML = rows.length ? `<table aria-label="Pools"><thead><tr><th aria-label="Watch"></th>
    ${head('base','Pool')}${head('liquidity','Liquidity')}${head('volume','Vol 24h','wide')}${head('change','24h %','wide')}${head('status','Status')}
    </tr></thead><tbody>${tableRows}</tbody></table>` :
    `<div class="empty">${icon(emptyWatch?'star':'search',30)}<h3>${emptyWatch?'No watched pools here':'No matching pools'}</h3>
    <p>${emptyWatch?'Star a pool in this feed to follow it. Sample and live lists are separate.':'Try another symbol, filter, or exact address in this scan.'}</p>
    ${emptyWatch?'<a href="#scanner">Browse scanner</a>':'<button id="clear">Clear filters</button>'}</div>`;
  $('#pages').innerHTML = `<span>${filtered.length?page*perPage+1:0}–${page*perPage+rows.length} of ${filtered.length} pools</span>
    <div><button class="square" id="prev" aria-label="Previous page" ${page===0?'disabled':''}>${icon('left',16)}</button>
    <span>${page+1} / ${pages}</span><button class="square" id="next" aria-label="Next page" ${page+1===pages?'disabled':''}>${icon('right',16)}</button></div>`;
  if (view === 'watchlist' && watch().size > eligible.length) {
    const ids = [...watch()].filter(id=>!eligible.some(p=>p.id===id));
    $('#table').insertAdjacentHTML('beforeend','<div class="unavailable">Absent from latest scan '+ids.map(id=>
      `<button class="plain" data-star="${esc(id)}" title="Remove from watchlist">${esc(shortId(id))} ${icon('close',13)}</button>`).join('')+'</div>');
  }
  if (!narrow.matches && selected) showPanel(getPool(selected), $('#rail'));
  else $('#rail').innerHTML = selected ? '' : '<div class="empty">Choose a pool to see its market data and checks.</div>';
}
function tone(n){return n==null||n===0?'neutral':n>0?'up':'down';}

function showPanel(p, node) {
  const snapshot=hosted && source==='live';
  node.innerHTML = `<div class="pool-heading">
    ${coin(p,42)}<div class="symbol"><h2>${pair(p)}</h2>
    <button class="plain addr" title="Copy pool address" data-copy="${p.id}">${shortId(p.id)} ${icon('copy',13)}</button></div>
    ${badge(p.status)}</div>
    <div class="price-line"><div><b>${price(p.price)}</b> <span class="${tone(p.change)}">${pct(p.change)} <small>24h</small></span></div>
    ${snapshot?`<a class="snapshot-chart" href="${marketLink(p.id)}" target="_blank" rel="noreferrer">GeckoTerminal ${icon('external',14)}</a>`:
      `<div class="switch">${[1,6,24].map(n=>`<button data-range="${n}" aria-pressed="${range===n}">${n}H</button>`).join('')}</div>`}</div>
    ${snapshot?'':`<div class="plot" data-chart="${p.id}"><p>Loading chart…</p></div>`}
    <div class="summary"><div><small>Liquidity</small><b>${usd(p.liquidity)}</b></div>
    <div><small>24h volume</small><b>${usd(p.volume)}</b></div><div><small>24h trades</small><b>${
      p.buys==null||p.sells==null?'—':(p.buys+p.sells).toLocaleString('en-US')}</b></div></div>
    ${p.signal.code?`<a class="jump" ${hosted?`href="#agent" data-open-agent="${esc(p.id)}"`:'href="#reports"'}>${esc(current.incidents.find(i=>i.id===p.id)?.heading)} · View brief ${icon('right',14)}</a>`:''}
    ${poolVenueNote(current,p)}
    <div class="checks-head"><h3>${icon('shield',18)}Scout checks</h3>
      <button class="plain evidence" data-evidence="${p.id}">View details ${icon('right',14)}</button></div>
    <div class="checks">${p.checks.map(c=>`<div class="check ${c.level}" title="${esc(c.reason)}">
      ${icon(fieldIcon[c.level],16)}<span>${c.name}</span><b>${esc(c.value)}</b></div>`).join('')}</div>`;
  if (!snapshot) void loadChart(p, node.querySelector('.plot'));
}
async function loadChart(p,node) {
  const from = current;
  try {
    let points = source === 'sample' ? sampleCharts[p.id] : currentChart?.id === p.id ? currentChart.points :
      (await api('chart',{id:p.id})).points;
    if (!node.isConnected || from !== current) return;
    currentChart = {id:p.id, points};
    drawChart(node, points);
  } catch(e) {
    if (node.isConnected) node.innerHTML = '<p>' + esc(e.message) + '</p>';
  }
}

function drawChart(node, series) {
  const points = series.filter(([t])=>t >= series.at(-1)[0] - range * 3600000);
  if (points.length<2) {
    node.innerHTML = '<p>Waiting for more five-minute candles.</p>'; return;
  }
  const w=430, h=169, plotW=w-78, floor=h-25;
  const prices = points.map(p=>p[1]), min = Math.min(...prices), max=Math.max(...prices);
  const pad = (max-min)*.11 || max*.004 || .00001, low = min-pad, high = max+pad;
  const t0=points[0][0], end=points.at(-1)[0], x=t=>3+(t-t0)/(end-t0)*(plotW-6);
  const y=p=>5+(high-p)/(high-low)*(floor-6);
  const line=points.map(([t,v])=>x(t).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  const coord=v=>v>=100 ? v.toLocaleString('en-US',{maximumFractionDigits:2}) : v>=.0001 ? +v.toPrecision(4) : v.toExponential(2);
  const color = points.at(-1)[1] >= points[0][1] ? '#54e1be' : '#ff7989';
  const grid=[0,1,2,3].map(i=>{
    const v=high-(high-low)*i/3, yy=y(v);
    return `<path d="M2 ${yy}H${plotW}" stroke="#2a3643" stroke-dasharray="3 4"/><text x="${w-1}" y="${yy+4}" text-anchor="end">${coord(v)}</text>
      <text x="${4+(plotW-39)*i/3}" y="${h-2}">${formatTime(t0+(end-t0)*i/3)}</text>`;
  }).join('');
  const center = y(points.at(-1)[1]);
  const name = node.closest('dialog')?'modalFill':'railFill';
  node.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Base token price in USD, last ${range} hours where available. Low ${price(min)}, high ${price(max)}.">
    <defs><linearGradient id="${name}" x1="0%" x2="0%" y1="0%" y2="100%"><stop stop-color="${color}" stop-opacity=".27"/><stop offset="1" stop-color="${color}" stop-opacity=".005"/></linearGradient></defs>
    ${grid}<polygon points="3,${floor} ${line} ${plotW-3},${floor}" fill="url(#${name})"/>
    <polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${plotW-3}" cy="${center}" r="7" fill="${color}" opacity=".16"/><circle cx="${plotW-3}" cy="${center}" r="3.1" fill="${color}"/>
    <g class="cursor" opacity="0"><path stroke="#9fabbc" stroke-dasharray="3 3"/><circle r="4" fill="${color}"/></g></svg><span class="tip" hidden></span>`;
  const overlay=node.querySelector('.cursor'), tip=node.querySelector('.tip'), svg=node.querySelector('svg');
  svg.addEventListener('pointermove',e=>{
    const bounds=svg.getBoundingClientRect(), tx=(e.clientX-bounds.left)*w/bounds.width;
    const [t,v]=points.reduce((a,b)=>Math.abs(x(a[0])-tx)<Math.abs(x(b[0])-tx)?a:b);
    overlay.setAttribute('opacity','1');
    overlay.querySelector('path').setAttribute('d','M'+x(t)+' 4V'+floor);
    const dot=overlay.querySelector('circle');
    dot.setAttribute('cx',x(t)); dot.setAttribute('cy',y(v));
    tip.hidden=false; tip.style.left=Math.min(74,Math.max(23,x(t)*100/w))+'%';
    tip.textContent=formatTime(t)+'  ·  '+price(v);
  });
  svg.addEventListener('pointerleave',()=>{overlay.setAttribute('opacity',0);tip.hidden=true;});
}

function dialog(type, title, body) {
  modal=type;
  elDialog.className='modal-'+type;
  elDialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${title}</h2>
    <button type="button" class="square" data-close aria-label="Close">${icon('close',21)}</button></div>${body}`;
  if (!elDialog.open) elDialog.showModal();
  elDialog.scrollTop=0;
}
function openPool(id) {
  const p = getPool(id);
  if (!p) return;
  evidenceId=id;
  dialog('pool',sourceTag(source)+' · Solana','<div class="mobile-pool"></div>');
  showPanel(p,$('.mobile-pool'));
}
function inspect(id) {
  const p=getPool(id);
  if (!p) return;
  evidenceId=id;
  const address=(name,v)=>`<div class="identifier"><span>${name}</span><div><code>${esc(v || 'Unknown')}</code>
    ${v?`<button class="plain" data-copy="${esc(v)}" aria-label="Copy ${name}">${icon('copy',15)}</button>`:''}</div></div>`;
  dialog('evidence',pair(p),`<p class="muted">${esc(p.dex)} · ${sourceTag(source)} · ${formatTime(current.at,true)}</p>
    ${address('Pool address',p.id)}${address('Base mint',p.mint)}${address('Quote mint',p.quoteMint)}
    <p class="small">${esc(p.authority.program || 'Program unavailable')} · ${
      source==='sample'?'Simulated accounts':current.slot!=null?'Finalized slot '+current.slot:'Slot unavailable'}</p>
    <p class="small">Buys ${p.buys??'—'} · Sells ${p.sells??'—'} in 24h</p>
    ${p.authority.extensions.length?'<p class="small">Reported extensions · '+esc(p.authority.extensions.join(', '))+'</p>':''}
    <p class="small">${esc(reserveText(p))}</p>
    ${p.sameSymbol?'<p class="notice">Different mints share this symbol. Compare full addresses in Agent → Shared tickers.</p>':''}
    <h3>How Scout classified this pool</h3>
    ${p.checks.map(c=>`<div class="reason ${c.level}">${icon(fieldIcon[c.level])}<div><b>${c.name} · ${c.value}</b><p>${esc(c.reason)}</p></div></div>`).join('')}
    <p class="small">Checks focus on the base mint. They do not verify pool ownership, token identity, locked liquidity or the ability to sell.</p>
    <div class="dialog-actions">${source==='live' ? `<a href="https://explorer.solana.com/address/${p.id}" target="_blank" rel="noreferrer">Solana Explorer ${icon('external',14)}</a>` : ''}
      <button data-close class="primary">Done</button></div>`);
}
function ruleDialog() {
  const number = (name, label, min, max, unit) =>
    `<label class="setting"><span>${label}</span><span class="number"><input name="${name}" type="number" min="${min}" max="${max}" step="${name==='ratio'?'.1':'1'}" value="${rules[name]}" required>${unit}</span></label>`;
  dialog('rules','Scan rules',`<p class="muted">Apply thresholds to this snapshot and future scans. Previous reports retain their rules.</p>
    <form id="rule-form">
      <h3 class="flag">Flagged</h3>
      ${number('drop','Liquidity drop of at least',1,100,'%')}
      <p class="small">An active mint or freeze authority also triggers a flag. A drop requires two scans of the same pool with matching settings.</p>
      <h3 class="review">Review</h3>
      ${number('floor','Liquidity below',1,1000000000,'USD')}
      <p class="small">Low liquidity alone triggers review while the pool is young. Once it reaches the age threshold it triggers a flag. Zero liquidity always triggers a flag.</p>
      ${number('ratio','24h volume / liquidity at least',0.1,10000,'×')}
      ${number('age','Pool age under',1,720,'hours')}
      <p class="small">Token-2022 pools also need review. An unknown field prevents a no-flags result. A flag takes priority over incomplete evidence.</p>
      <div class="dialog-actions"><button type="button" class="plain" id="defaults">Restore defaults</button>
      <button class="primary">Apply rules</button></div>
    </form>`);
  $('#defaults').onclick=()=>{for(const [k,v] of Object.entries(initialRules)) $('#rule-form').elements[k].value=v;};
  $('#rule-form').onsubmit = e=>{
    e.preventDefault();
    const next=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)]));
    if (!validateRules(next)) return;
    elDialog.close();
    if (JSON.stringify(rules)===JSON.stringify(next)) return;
    rules=next; savePref('rules',rules);
    accept({...raw,run:undefined,recheck:true}); render(); notify('Rules updated. Snapshot rechecked.');
  };
}
function sourceDialog(preselect=false) {
  if (hosted) {
    const live=hostedSource()==='live';
    dialog('source','Data source',`<h3>Sample data</h3>
      <p class="muted">Try a simulated liquidity decline. Walkthrough and Replay always use fictional examples.</p>
      <h3>Live snapshot</h3>
      <p class="muted">${configured?'Scout checks new pools using market data and public Solana account readings. Snapshots refresh on demand, at most once every 15 minutes. No key or wallet is required.':'Live readings are currently unavailable. You can still use all simulated cases.'}</p>
      <p class="small">Only this tab holds the reports you view. Your scan rules and starred addresses stay in this browser.</p>
      <p id="settings-error" role="alert"></p>
      <div class="dialog-actions"><button data-close>Close</button>
      ${configured?`<button class="primary" id="settings-submit">${live?'Use sample data':'View live pools'}</button>`:''}</div>`);
    if (configured) $('#settings-submit').onclick=()=>runScan({source:live?'sample':'live',leaveExample:exampleView()});
    return;
  }
  if (offlinePreview) {
    dialog('help','Offline preview','<p class="muted">This local file runs the fictional scanner and the labelled Replay examples entirely in your browser. To use real data, close this preview and start <b>Start-Scout.cmd</b> from the project folder. Choose Sample data, then Live data in the new local window.</p><div class="dialog-actions"><button class="primary" data-close>Done</button></div>');
    return;
  }
  dialog('source','Data source',`<form id="source-form">
    <div class="chooser">
    <label><input type="radio" name="mode" value="sample" ${source==='sample'?'checked':''}>Sample data</label>
    <label><input type="radio" name="mode" value="live" ${source==='live'?'checked':''}>Live data</label></div>
    <p class="muted" id="sample-info">Explore 20 fictional pools on this computer. Run a scan to advance the simulation by five minutes. No outside requests are made in sample mode.</p>
    <div id="live-info">
      <p class="muted">CoinGecko provides pool data. Scout reads base mints and supported Pump curves from Solana’s public mainnet RPC. This computer keeps up to 48 live scans. No wallet or trading permissions are needed.</p>
      <label class="form-label">CoinGecko Demo API key
        <input id="demo-key" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" maxlength="180" placeholder="${configured?'Key configured · leave blank to reuse':'Enter your Demo key'}">
      </label>
      <p class="small">Held in local server memory until disconnected or stopped. Sent only to CoinGecko for market reads. <a href="https://www.coingecko.com/en/developers/dashboard#api-keys" target="_blank" rel="noreferrer">Developer Dashboard ↗</a></p>
      ${matched.some(id=>!watches.live.has(id)) && watches.live.size<limit ?
        `<label class="follow"><input type="checkbox" name="follow">Add ${Math.min(limit-watches.live.size,matched.filter(id=>!watches.live.has(id)).length)} matched pools from the local review to my live watchlist</label>`:''}
      <label class="setting">Pool feed<select name="feed"><option value="new">New pools</option><option value="top">Top pools</option></select></label>
      <label class="follow"><input type="checkbox" name="investigate" ${automatic?'checked':''}>Investigate priority cases automatically</label>
      <label class="setting">Cases per scan<select name="caseLimit"><option value="1">Up to 1</option><option value="2">Up to 2</option><option value="3">Up to 3</option></select></label>
      <p class="small" id="case-budget"></p>
      <p class="small">Automatic mode revisits up to four open cases alongside your watchlist. A fresh reserve drop can redirect the eight transaction reads shared by all cases. You can stop the checks at any time.</p>
      <label class="setting">Auto-scan<select name="frequency"><option value="0">Off</option><option value="15">Every 15 min</option><option value="30">Every 30 min</option><option value="60">Hourly</option></select></label>
      <p class="small">Each scan reads one feed page and may request a batch of pool balances. Charts use additional API credits. Timers run in this tab and can pause during sleep. Live watchlist addresses are sent to CoinGecko.</p>
    </div>
    <p id="settings-error" role="alert"></p>
    <div class="dialog-actions">${configured?'<button type="button" class="plain danger" id="forget">Forget key</button>':'<button type="button" class="plain" data-close>Cancel</button>'}
      <button class="primary" id="settings-submit">Apply and scan</button></div>
    </form>`);
  const form=$('#source-form');
  form.elements.feed.value=feed; form.elements.frequency.value=frequency;
  form.elements.caseLimit.value=String(caseLimit);
  const sync=()=>{
    const demo=form.elements.mode.value==='sample';
    $('#sample-info').hidden=!demo; $('#live-info').hidden=demo;
    $('#demo-key').required=!demo&&!configured;
    const enabled=form.elements.investigate.checked;
    form.elements.caseLimit.disabled=!enabled;
    const max=2+(enabled?Number(form.elements.caseLimit.value):0);
    const interval=Number(form.elements.frequency.value);
    $('#case-budget').textContent='Up to '+max+' CoinGecko calls per scan'+(interval?' · up to '+(max*1440/interval)+' per day if continuously open':'')+', excluding charts and manual scans.';
    $('#settings-submit').textContent=demo?'Use sample data':'Apply and scan';
  };
  if (preselect===true) form.elements.mode.value='live';
  form.onchange=sync; sync();
  form.onsubmit = e=>{
    e.preventDefault();
    const key=$('#demo-key').value.trim(); $('#demo-key').value='';
    runScan({source:form.elements.mode.value,automatic:form.elements.investigate.checked,caseLimit:Number(form.elements.caseLimit.value),follow:form.elements.follow?.checked,feed:form.elements.feed.value,frequency:Number(form.elements.frequency.value),key});
  };
  if ($('#forget')) $('#forget').onclick=async()=>{
    if(inFlight) return;
    try {
      if (activeCheck()) await stopInvestigation();
      await api('disconnect',{});
      setSchedule(0); configured=false;
      elDialog.close(); resetFilters(); accept(sample(0)); render(); notify('Key removed from the local server.');
    } catch (e) {$('#settings-error').textContent=e.message;}
  };
}

function how() {
  if (hosted) {
    dialog('help','How Scout works',`<p class="muted">Scout checks Solana pool activity without a wallet or trade permissions.</p>
      <h3>Follow a simulated incident</h3><p class="muted">In Scanner, switch from live to sample data. Open Agent to inspect the simulated ORBIT decline. Walkthrough follows a fictional pool from discovery to a brief. Replay shows how a sale and a fee affect the balance.</p>
      <h3>Check the market</h3><p class="muted">Select a pool in Scanner. For an alert, choose View brief to see that pool in Agent and export its evidence. Market quotes and finalized Solana readings can differ in time. Use the source links to check transactions.</p>
      <h3>Compare like for like</h3><p class="muted">Keep this tab open, refresh after 15 minutes and compare Reports. A pool must reappear with the same address, both mints and the same rules. Missing from the latest feed does not mean closed. Stars filter this feed in your browser.</p>
      <p class="small">The model uses synthetic examples to prioritize checks. An alert alone cannot establish a cause or prove a pool is safe. An asterisk indicates partial totals.</p>
      <div class="dialog-actions"><button data-close class="primary">Got it</button></div>`);
    return;
  }
  dialog('help','How Scout works',`<p class="muted">Scout compares public Solana pools. It never requests a wallet, signs a transaction or places an order.</p>
  <h3>1. Pick a source</h3><p class="muted">Saved readings are labelled in Agent. Scanner starts with fictional data. Advance one step to see ORBIT lose liquidity. For real pools, select Live data and use a CoinGecko Demo key. No sample data fills missing live fields.</p>
  <h3>2. Inspect a pool</h3><p class="muted">Select a row for its base-token price, five-minute closes and base mint checks. The percentage is the provider’s 24h change. Chart buttons change only the chart window. DEX names and symbols are labels. Match the full addresses.</p>
  <h3>3. Watch for changes</h3><p class="muted">Star up to 20 pools per source. Repeat a scan and open Reports for new flags or changes in authority. A pool missing from a response is not presumed closed.</p>
  <h3>4. Follow the agent</h3><p class="muted">On a live scan Scout ranks changes, checks up to three eligible pools and saves an evidence trail. Scan timing is controlled by this tab. A repeated gap requires two finalized slots. Open Case memory to see unresolved readings and Shared tickers to compare different mints. The agent compares SOL quantities directly and treats a nearly empty new curve as a review.</p>
  <h3>5. Review the evidence</h3><p class="muted">Walkthrough follows a single case from discovery to a brief. A sharp drop during a recheck opens its own slot interval. Trace recheck contacts Solana, including for saved scans. It preserves the original log. Liquidity by venue groups pools with the exact same base mint.</p>
  <h3>6. Replay</h3><p class="muted">Replay shows a labelled record of selected events. It does not run new requests. The local model uses synthetic examples for priority only.</p>
  <h3>Local storage</h3><p class="muted">This browser remembers rules and starred addresses. Scout keeps up to 48 live scans and their transaction checks in a local database. Clear them in Reports. Samples and rule rechecks last only in this tab. The server forgets a key entered here on disconnect or shutdown. Anyone using this local server may consume its API credits.</p>
  <p class="small">Overview totals include all returned pools. An asterisk indicates partial coverage. Mini bars show pool values, ordered low to high on a square-root scale. Turnover uses current liquidity. The market and finalized RPC reads can differ in time.</p>
  <div class="dialog-actions"><button data-close class="primary">Got it</button></div>`);
}

function incidentPanel(h) {
  if (!h.incidents.length) return '';
  const label = h.source==='sample' ? 'Simulated data' : hosted ?
    'Market quotes and finalized accounts can differ in time. Use the source links to review transactions.' :
    'Market quotes and finalized accounts can differ in time. Check Solana reads up to eight transactions through the public RPC.';
  return `<h3>Liquidity incidents · ${h.incidents.length}</h3>
    <p class="small">${esc(label)}</p>${h.incidents.map(i=>`<article class="incident">
      <div class="event"><b>${esc(i.pair)} · ${shortId(i.id)}</b><strong>${esc(i.heading)}${i.signal.usdDrop?' · '+pct(i.delta):''}</strong></div>
      ${eventPanel(eventFor(h,h.pools.find(p=>p.id===i.id)),activeCheck(),tracingId)}
      <h4>${usd(i.before,false)} → ${usd(i.after,false)} · ${esc(i.title)}</h4><p>${esc(i.detail)} ${esc(i.turnover)}</p>
      <p class="numbers">${esc(i.evidence)}</p>
      <p class="small">${hosted?'Browser triage':'Local triage'} · ${esc(i.signal.advice.label)} · ${esc(i.signal.advice.next)}</p>
      <details><summary>Compare readings</summary>
      <p>${esc(i.priceNote)}</p>
      <p>${h.previousAt?formatTime(h.previousAt,true):'Baseline'} · ${esc(i.previousReserve)}</p>
      <p>${formatTime(h.at,true)} · ${esc(i.reserve)}</p>
      <code>${esc(i.id)}</code></details>
      ${h.source==='live'?`<div class="proof">
        <a href="${explorer(i.id)}" target="_blank" rel="noreferrer">Solscan ↗</a>
        <a href="${marketLink(i.id)}" target="_blank" rel="noreferrer">GeckoTerminal ↗</a>
        ${hosted?'':i.canTrace && !h.recheck && !h.unsaved ?
          `<span>Slots ${h.previousSlot} → ${h.slot}</span>
          ${!i.trace||i.trace.partial?`<button data-trace="${esc(i.id)}" ${tracingId||activeCheck()?'disabled':''}>${tracingId===i.id?'Checking…':i.trace?'Retry on Solana':'Check Solana'}</button>`:''}` :
          '<span>A scan-to-scan trace needs two comparable scans.</span>'}</div>`:''}
      ${i.error?`<p class="notice">${esc(i.error)}</p>`:''}
      ${i.trace?`<p>${esc(evidenceSummary(i.trace))}</p><p class="small">${esc(i.trace.coverage)}</p>${priorReconciliation(i)?`<p class="small">${esc(priorReconciliation(i))}</p>`:''}
        ${i.trace.rows.map(r=>`<div class="tx-row"><a href="${txLink(r.signature)}" target="_blank" rel="noreferrer">${r.slot} · ${shortId(r.signature)} ↗</a>
        <b>${esc(r.action)}</b><span>${r.lamports==null?'':solUnits(r.lamports)}</span></div>`).join('')}`:''}
    </article>`).join('')}`;
}
async function checkRecheck(id) {
  const h=view==='agent'?agSelection():history[reportIndex];
  const i=h?.incidents.find(row=>row.id===id);
  const e=h&&eventFor(h,h.pools.find(p=>p.id===id));
  if(!e || !i || tracingId || activeCheck() || offlinePreview || inFlight || h.source!=='live')return;
  tracingId=id; i.error=''; render();
  try {
    const result=await api('trace',{id,at:h.at,start:e.from,window:'recheck',refresh:true});
    if(result.retained)notify(result.retryDiagnostics?.rateLimited?'Rate limit reached. Previous evidence retained.':'Retry was inconclusive. Previous evidence retained.');
    else {
      const {checkedAt,...trace}=result;
      h.followUps=[...(h.followUps??[]).filter(f=>f.id!==id),{id,from:e.from,to:e.to,checkedAt,trace}];
      notify('Follow-up saved separately from the original run.');
    }
  } catch(err) {i.error=err.message;}
  finally {tracingId=''; render();}
}
async function inspectTransactions(id) {
  const h = view==='agent'?agSelection():history[reportIndex], i = h?.incidents.find(row=>row.id===id);
  if (!i?.canTrace || tracingId || activeCheck()) return;
  tracingId=id; i.error=''; render();
  try {
    const result=await api('trace',{id,at:h.at,start:h.previousAt,refresh:!!i.trace});
    if(!result.retained)i.trace=result;
    notify(result.retained?result.retryDiagnostics?.rateLimited?'Rate limit reached. Previous evidence retained.':'Retry was inconclusive. Previous evidence retained.':'Transaction check saved in Reports.');
  } catch(e) { i.error=e.message; }
  finally { tracingId=''; render(); }
}
function clearReports() {
  dialog('help','Clear live scan history?',`<p class="muted">This deletes all saved live scans and their transaction checks from Scout in this V4.2 database. Separate replay and walkthrough files stay on disk. Your stars, rules and exported files stay in place. The scanner will switch to sample data.</p>
    <div class="dialog-actions"><button data-close>Cancel</button><button id="confirm-clear" class="danger">Clear live history</button></div>`);
  $('#confirm-clear').onclick=async()=>{
    if (inFlight || tracingId) return notify('Wait for the current request.');
    inFlight=true; updateHeader();
    try {
      await api('clear-history',{confirm:true});
      pollEpoch++;clearTimeout(pollTimer);
      setSchedule(0);history=history.filter(s=>s.source==='sample');resetFilters();
      elDialog.close();accept(sample(0));render();notify('Live history cleared.');
    } catch(e) {notify(e.message);}
    finally {inFlight=false;updateHeader();}
  };
}

function renderReports() {
  const h = history[reportIndex] || current;
  const ranked = [...h.pools].sort((a,b)=>statusOrder.indexOf(a.status)-statusOrder.indexOf(b.status));
  $('#reports').innerHTML=`<section class="panel history">
    <h2>Recent scans</h2><p class="muted">${hosted?'This tab only':'Up to 48 live scans on this computer'}</p>
    ${hasReview?'<a class="case-link" href="/review" target="_blank" rel="noopener">Open local liquidity review ↗</a>':''}
    ${history.map((s,i)=>`<button class="history-item" data-report="${i}" aria-pressed="${i===reportIndex}">
      <b>${archiveName(s)?archiveName(s)+' · ':''}${feeds[s.feed]} · ${s.pools.length}</b><span>${s.source==='live'?new Date(s.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · ':''}${formatTime(s.at,true)} ${s.recheck?'· Recheck':s.step!=null?'· Step '+(s.step+1):''}</span>
      <small>${s.counts.flag} flagged · ${s.incidents.length} ${s.incidents.length===1?'incident':'incidents'}</small></button>`).join('')}
      ${!hosted && history.some(s=>s.source==='live')?'<button class="plain danger" id="clear-history">Clear live history</button>':''}</section>
    <section class="panel report">
      <div class="report-title"><div><h2>Pool brief</h2><p class="muted">${archiveName(h)?archiveName(h)+' archive':sourceTag(h.source)} · ${new Date(h.at).toLocaleString('en-GB')} · ${feeds[h.feed]}</p></div>
      <button data-full>Full report</button><button class="primary" id="export">${icon('download')}Export brief</button></div>
      <p class="small">${h.source==='sample'?'Fictional market simulation':(h.provider==='geckoterminal'?'GeckoTerminal by CoinGecko':'CoinGecko')+' · Solana slot '+(h.slot??'unavailable')} · ${h.unknown} ${h.unknown===1?'pool':'pools'} with missing checks</p>
      ${h.notes.map(n=>'<p class="notice">'+esc(n)+'</p>').join('')}
      ${briefPanel(h)}
      ${casePanels(h)}
      ${h.run?agentActivity(h.run):''}
      ${incidentPanel(h)}
      <h3>Changes since the previous scan</h3>
      <p class="muted">${!h.previousAt?'Run another scan with these settings to compare results.':
        h.compared+(h.compared===1?' pool':' pools')+' matched by address and both mints on '+new Date(h.previousAt).toLocaleString('en-GB')+'. '+(!h.changes.length?'No tracked changes among matching pools.':'')}</p>
      ${h.changes.filter(c=>!h.incidents.some(i=>i.id===c.id) || c.note.includes('authority')).map(c=>`<div class="event"><b>${esc(c.pair)} · ${shortId(c.id)}</b><span>${esc(c.note)}</span></div>`).join('')}
      ${h.incidents.length?'<p class="small">Liquidity incidents appear above.</p>':''}
      <h3>Findings by pool</h3>
      <p class="small">Minimum ${usd(h.rules.floor)} · Turnover ${h.rules.ratio}× · Age ${h.rules.age}h · Drop ${h.rules.drop}%</p>
      ${ranked.map(p=>`<details><summary><b>${pair(p)}</b> ${badge(p.status)}</summary>
        <code>${p.id}</code><p>${esc(reserveText(p))}</p><p>${p.checks.map(c=>esc(c.name)+' · '+esc(c.value)+' — '+esc(c.reason)).join('<br>')}</p></details>`).join('')}
    </section>`;
  $('#export').onclick=()=>exportScan(h);
}

function navigate() {
  const name=location.hash.slice(1) || (guidedDemo||offlinePreview&&story?'walkthrough':offlinePreview && replayPayload ? 'replay':'scanner');
  if(view==='walkthrough' && name!=='walkthrough') {
    releaseStory?.(); releaseStory=null; $('#walkthrough').replaceChildren();
  }
  if (view==='replay' && name!=='replay') {
    releaseReplay?.();releaseReplay=null;$('#replay').replaceChildren();
  }
  view=Object.hasOwn(names,name)?name:'scanner';
  document.querySelectorAll('nav a').forEach(a=>{
    if (a.dataset.view===view) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  document.title = names[view] + ' · Aethra Scout';
  if (elDialog.open) elDialog.close();
  if (!hosted && view==='agent' && source==='sample' && !step && !chosenIncident) agentIndex=priorLive();
  resetFilters(); reportIndex=!hosted && view==='reports' && source==='sample' && !step ? priorLive():0; render();
  if (hosted && !hostedStarted && !exampleView()) void openHosted();
  window.scrollTo(0,0);
}
function toggleWatch(id) {
  const set=watch();
  const marked=set.has(id);
  if (marked) set.delete(id);
  else if (set.size<limit) set.add(id);
  else return notify('Watchlist full. Remove a pool first.');
  savePref(source+'.watch',[...set]); stars(); renderList();
  notify(marked?'Removed from watchlist':'Added to watchlist');
}
function choosePool(id) {
  selected=id;
  if (narrow.matches) return openPool(id);
  renderList();
  const btn=[...document.querySelectorAll('[data-pool]')].find(b=>b.dataset.pool===id);
  btn?.focus({preventScroll:true});
}

document.addEventListener('click',async e=>{
  const agentLink=e.target.closest('[data-open-agent]');
  if (agentLink) {
    agentIndex=activeCheck()?history.indexOf(activeCheck()):0;
    // The scanner links to one pool. The general agent shortcut opens the priority case.
    chosenIncident=agentLink.dataset.openAgent || '';
    if (view==='agent') render();
  }
  const b=e.target.closest('button');
  if (b) {
    const d=b.dataset;
    if ('close' in d) return elDialog.close();
    if (d.star) return toggleWatch(d.star);
    if (d.pool) return choosePool(d.pool);
    if (d.evidence) return inspect(d.evidence);
    if (d.copy) {
      try { await navigator.clipboard.writeText(d.copy); notify('Address copied'); }
      catch { notify('Clipboard access unavailable. Select the address in View details.'); }
      return;
    }
    if (d.range) {
      range=Number(d.range);
      const container=b.closest('.mobile-pool,#rail');
      container.querySelectorAll('[data-range]').forEach(btn=>btn.setAttribute('aria-pressed',btn===b));
      const plot=container.querySelector('.plot');
      if (plot.dataset.chart===currentChart?.id) drawChart(plot,currentChart.points);
      return;
    }
    if (d.sort) {
      direction=sort===d.sort?-direction:['base','status'].includes(d.sort)?1:-1;
      sort=d.sort;page=0;return renderList();
    }
    if (d.status) {
      if (view!=='scanner') {historyReplace('scanner');navigate();}
      $('#status').value=$('#status').value===d.status?'':d.status; page=0;return renderList();
    }
    if ('stop' in d) {
      try {await stopInvestigation();notify('Current check stopped.');} catch (err) {notify(err.message);}
      return;
    }
    if ('simulate' in d) {
      if (inFlight || activeCheck()) return;
      if (source==='sample') return runScan();
      setSchedule(0);resetFilters();accept(sample(0));return runScan();
    }
    if ('showVenues' in d) {
      const details=$(view==='reports'?'#reports [data-drawer=venues]':'#agent [data-drawer=venues]');
      if(details){details.open=true;details.scrollIntoView({block:'center'});}
      return;
    }
    if(d.caseCard){
      const h=view==='agent'?agSelection():history[reportIndex];
      const p=h?.pools.find(p=>p.id===d.caseCard),event=p&&eventFor(h,p);
      if(!event)return notify('This case is no longer available.');
      try{
        downloadCard({p,event,item:event.item,at:h.at,market:p.signal?.now?.market,
          simulated:h.source!=='live',provenance:[archiveName(h),event.origin].filter(Boolean).join(' · ')});
      }catch{return notify('These readings could not be reconciled for export.');}
      return;
    }
    if(d.recheckTrace)return checkRecheck(d.recheckTrace);
    if ('full' in d)return exportScan(view==='reports'?history[reportIndex]:agSelection(),true);
    if ('brief' in d) return exportScan(agSelection());
    if (d.incident || d.reviewCase) {
      chosenIncident=d.incident||d.reviewCase;render();
      if(d.reviewCase)$('#agent .bf-panel')?.scrollIntoView({block:'center'});
      return;
    }
    if (d.trace) return inspectTransactions(d.trace);
    if (b.id==='clear-history') return clearReports();
    if (d.report!=null) {reportIndex=Number(d.report);updateHeader();renderStats();return renderReports();}
    if (b.id==='next'||b.id==='prev') {page+=b.id==='next'?1:-1;return renderList();}
    if (b.id==='clear') {resetFilters();return renderList();}
    return;
  }
  const tr=e.target.closest('tr[data-id]');
  if (tr) choosePool(tr.dataset.id);
});
const historyReplace = path=>window.history.replaceState(null,'','#'+path);
document.addEventListener('keydown',e=>{
  if (e.key==='/' && (view==='scanner'||view==='watchlist') && !elDialog.open && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !e.target.matches('input,select,textarea')) {e.preventDefault();$('#search').focus();}
});
elDialog.addEventListener('close',()=>{
  if (elDialog.open) return;
  modal='';elDialog.replaceChildren();
});
elDialog.addEventListener('cancel',e=>{if (modal==='source' && inFlight) e.preventDefault();});
elDialog.addEventListener('click',e=>{
  if (e.target===elDialog && !inFlight) {
    const r=elDialog.getBoundingClientRect();
    if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) elDialog.close();
  }
});
function hostedSource() {
  if (view==='walkthrough'||view==='replay') return 'sample';
  return view==='agent'?agSelection().source:view==='reports'?history[reportIndex]?.source??source:source;
}
if (hosted) $('#hosted-switch').onclick=()=>statusFailed?openHosted():runScan({source:hostedSource()==='live'?'sample':'live'});
$('#source').onclick = ()=>sourceDialog(view==='agent' && agSelection()?.source==='live');
$('#rules').onclick = ruleDialog;
$('#help').onclick = how;
$('#scan').onclick = ()=>{
  if (hosted) {
    if (hostedSource()==='live') return runScan({source:'live'});
    if (source==='live' && sampleSnapshot) accept(sampleSnapshot);
    return runScan();
  }
  return source==='sample' && (view==='agent' && agSelection()?.source==='live' || view==='reports' && history[reportIndex]?.source==='live')?sourceDialog(true):runScan();
};
for (const id of ['#search','#status','#dex']) $(id).oninput=()=>{page=0;renderList();};
window.addEventListener('hashchange',navigate);
narrow.addEventListener('change',()=>{
  if(modal==='pool')elDialog.close();
  if(view==='scanner'||view==='watchlist')renderList();
});
document.querySelectorAll('[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon));
$('#attribution').innerHTML='<a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API</a> · Market data';
if(guidedDemo || hosted) {
  accept(sampleData(0,sampleStart,Date.now()-300000).data);
  accept(sample(1));
} else accept(sample(0));
navigate();
// Start once on the first market view. The two fictional cases never need a request.
async function openHosted() {
  if (inFlight || exampleView()) return;
  hostedStarted=true;
  statusFailed=false;
  error='';
  inFlight=true;
  updateHeader();
  try { configured=(await api('status')).configured===true; }
  catch {
    statusFailed=true;
    error='Live status unavailable. Showing fictional sample data.';
  }
  finally { inFlight=false; }
  if (configured && !exampleView()) return runScan({source:'live'});
  if (exampleView()) hostedStarted=false;
  updateHeader();
}
async function restore() {
  if (offlinePreview || hosted) return;
  inFlight = true;updateHeader();
  try {
    const [status,saved,cases] = await Promise.all([api('status'),api('history'),api('replay').catch(()=>({replay:null}))]);
    replayPayload=cases.replay;
    story=cases.walkthrough??null;
    configured = status.configured;
    hasReview = saved.hasReview; matched = saved.matched;
    const restored = [];
    for (const scan of saved.scans.reverse()) {
      const h=summarize(scan,priorFor(scan,restored,scan.rules),scan.rules);
      for (const i of h.incidents) {
        i.trace=saved.traces.find(t=>t.at===h.at && t.id===i.id && t.start===h.previousAt)?.trace;
      }
      restored.unshift(h);
    }
    history.push(...restored);
    if (view==='reports' && restored.length) reportIndex=1;
    if (view==='agent' && restored.length) agentIndex=1;
    render();followRun();
  } catch {error='Saved scans unavailable. Sample replay still works.';story=null;replayPayload=null;render();}
  finally {inFlight=false;updateHeader();}
}
void restore();
setInterval(updateHeader,30000);

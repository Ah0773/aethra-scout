import { esc, icon } from './art.mjs';

// Bind each displayed and exported reading to its original feed. Source labels
// and links are constants, never text or URLs supplied by an upstream API.
export const marketCredit=scan=>scan?.provider==='geckoterminal'
  ? {name:'GeckoTerminal',label:'GeckoTerminal by CoinGecko',url:'https://www.geckoterminal.com/'}
  : {name:'CoinGecko',label:'Powered by CoinGecko API',url:'https://www.coingecko.com/en/api'};

// Use only pools returned in this scan. Never infer transfers from amounts at
// different venues, merge by ticker, or add the balances into a token total.
const vnName=(s,fallback='Unknown')=>String(s??'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,' ').trim() || fallback;
const vnId=s=>typeof s==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(s) && !/^(unknown|null|undefined|unavailable)$/i.test(s);
const vnAmount=p=>Number.isFinite(p.liquidity) && p.liquidity>=0?p.liquidity:null;
const vnDollars=n=>n==null?'Unavailable':n===0?'$0':n<0.01?'<$0.01':
  '$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const vnShort=id=>id.length>14?id.slice(0,5)+'…'+id.slice(-5):id;
const vnMarket=id=>'https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(id);
const vnAccount=id=>'https://solscan.io/account/'+encodeURIComponent(id);
const vnLive=(scan,id)=>scan.source==='live' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id);
const vnLink=(url,text)=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(text)} ↗</a>`;

function vnHeadline(g) {
  const {highest,pools,zeroCount,missingCount}=g;
  const firstZero=pools.find(p=>vnAmount(p)===0);
  const name=p=>{
    const dex=vnName(p.dex);
    return pools.filter(x=>vnName(x.dex)===dex).length>1?dex+' '+vnShort(p.id):dex;
  };
  if(!highest) {
    if(!zeroCount)return 'No USD liquidity readings available.';
    if(missingCount)return 'Reported values are $0. Other readings are missing.';
    return 'All observed pools report $0.';
  }
  const top=vnDollars(highest.liquidity)+' on '+name(highest);
  if(firstZero)return '$0 on '+name(firstZero)+' · '+top;
  if(missingCount)return top+' · '+missingCount+' missing '+(missingCount===1?'reading':'readings');
  const last=pools.at(-1);
  if(highest.liquidity===last.liquidity)return 'All observed pools report '+vnDollars(highest.liquidity)+'.';
  return top+' · '+vnDollars(last.liquidity)+' on '+name(last);
}

export function venueGroups(pools=[]) {
  // A pool may appear in both discovery and the watchlist. If duplicate rows
  // disagree about identity, exclude the address from all comparisons.
  const unique=new Map();
  for(const p of pools) {
    if(!vnId(p?.id)||!vnId(p.mint))continue;
    if(!unique.has(p.id)) {unique.set(p.id,p);continue;}
    const seen=unique.get(p.id);
    if(!seen)continue;
    if(seen.mint!==p.mint || seen.quoteMint!==p.quoteMint || seen.dex!==p.dex)unique.set(p.id,null);
    else if(vnAmount(seen)!==vnAmount(p))unique.set(p.id,{...seen,liquidity:null});
  }
  const byMint=new Map();
  for(const p of unique.values()) {
    if(!p)continue;
    if(!byMint.has(p.mint))byMint.set(p.mint,[]);
    byMint.get(p.mint).push(p);
  }
  const groups=[];
  for(const [mint,members] of byMint) {
    if(members.length<2)continue;
    members.sort((a,b)=>(vnAmount(b)??-1)-(vnAmount(a)??-1) || a.id.localeCompare(b.id));
    const highest=vnAmount(members[0])>0?members[0]:null;
    const zeroCount=members.filter(p=>vnAmount(p)===0).length;
    const missingCount=members.filter(p=>vnAmount(p)==null).length;
    const exchanges=[...new Set(members.map(p=>vnName(p.dex)).filter(dex=>dex!=='Unknown'))];
    const symbol=vnName(members[0].base);
    const group={mint,symbol,pools:members,highest,zeroCount,missingCount,exchanges};
    group.headline=vnHeadline(group);
    groups.push(group);
  }
  const contrast=g=>Number(!!g.highest && g.zeroCount>0);
  return groups.sort((a,b)=>contrast(b)-contrast(a) ||
    Number(b.exchanges.length>1)-Number(a.exchanges.length>1) ||
    (b.highest?.liquidity??0)-(a.highest?.liquidity??0) || a.mint.localeCompare(b.mint));
}

const vnScope='Only pools in this scan are shown. Each USD figure belongs to one pool. It cannot establish migration or the size of an executable trade.';
function vnIdentity(scan,name,id,market=false) {
  if(!vnId(id))return `<div class="vn-id">${name} unavailable</div>`;
  const label=vnLive(scan,id)?vnLink(market?vnMarket(id):vnAccount(id),name):name;
  return `<div class="vn-id">${label}<code>${esc(id)}</code>
    <button class="plain" type="button" aria-label="Copy ${name.toLowerCase()}" data-copy="${esc(id)}">${icon('copy',13)}</button></div>`;
}
function vnGroupCard(scan,g) {
  return `<section class="vn-group">
    <div class="vn-title"><b>${esc(g.symbol)}</b><span>${g.pools.length} pools</span>
      <strong>${esc(g.headline)}</strong></div>
    ${vnIdentity(scan,'Base mint',g.mint)}
    <div class="vn-venues">${g.pools.map(p=>{
      const value=vnAmount(p);
      const width=g.highest&&value>0?100*(value/g.highest.liquidity):0;
      return `<section class="vn-row">
        <div class="vn-totals"><b>${esc(vnName(p.dex))}</b>
          <strong class="${value===0?'vn-zero':value==null?'vn-absent':''}">${esc(vnDollars(value))}</strong></div>
        <div class="vn-bar" aria-hidden="true"><i style="width:${width}%"></i></div>
        <div class="vn-label">${esc(vnName(p.base))} / ${esc(vnName(p.quote))} · Reported liquidity</div>
        ${vnIdentity(scan,'Pool',p.id,true)}
        ${vnIdentity(scan,'Quote mint',p.quoteMint)}
      </section>`;
    }).join('')}</div>
  </section>`;
}
export function venuePanel(scan) {
  const groups=venueGroups(scan.pools);
  if(!groups.length)return '';
  const top=groups[0];
  const hint=top.symbol+' · '+top.pools.length+' pools'+(groups.length>1?' +'+(groups.length-1):'');
  const {url,label}=marketCredit(scan);
  const credit=scan.source==='live'?vnLink(url,label):'Simulated liquidity';
  return `<details class="ag-drawer vn-panel" data-drawer="venues">
    <summary>${icon('layers',16)}<b>Liquidity by venue</b><span>${esc(hint)}</span></summary>
    <p>${credit} · Pools are grouped by exact base mint. ${vnScope}</p>
    ${groups.map(g=>vnGroupCard(scan,g)).join('')}
  </details>`;
}
export function venueLines(scan) {
  const groups=venueGroups(scan.pools);
  if(!groups.length)return [];
  const live=scan.source==='live';
  const {url,label}=marketCredit(scan);
  return ['', 'LIQUIDITY BY VENUE  /  EXACT BASE MINT',
    live?label+' · '+url:'Simulated liquidity',vnScope,
    ...groups.flatMap(g=>[
      g.symbol+' · Base mint '+g.mint+' · '+g.headline,
      ...(vnLive(scan,g.mint)?[vnAccount(g.mint)]:[]),
      ...g.pools.flatMap(p=>[
        '  '+vnName(p.dex)+' · '+vnName(p.base)+' / '+vnName(p.quote)+' · '+vnDollars(vnAmount(p))+
        ' · Pool '+p.id+' · Quote mint '+(vnId(p.quoteMint)?p.quoteMint:'unavailable'),
        ...(vnLive(scan,p.id)?['  '+vnMarket(p.id)]:[])
      ])
    ])];
}

export function poolVenueNote(scan,pool) {
  if(!pool?.mint || !pool.id)return '';
  const g=venueGroups(scan.pools).find(row=>row.mint===pool.mint);
  const here=g?.pools.find(p=>p.id===pool.id && (!pool.quoteMint || pool.quoteMint===p.quoteMint));
  if(!here)return '';
  const others=g.pools.filter(p=>p!==here);
  const other=others.find(p=>vnAmount(p)===0 && vnAmount(here)>0)??others[0];
  const label=vnName(other.dex)+' · '+vnShort(other.id);
  const link=vnLive(scan,other.id)?vnLink(vnMarket(other.id),label):esc(label);
  return `<div class="vn-note"><b>Same base mint · ${g.pools.length} pools</b>
    <span>${esc(vnDollars(vnAmount(here)))} here · ${esc(vnDollars(vnAmount(other)))} at ${link}</span></div>`;
}

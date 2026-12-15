// Script-free, one-case export. Only explicit display fields leave the app.
// The archive, raw RPC responses, other pools and credentials are excluded.
import { esc } from './art.mjs';
import { reconcile } from './evidence.mjs';
import { solUnits, marketLink, txLink, explorer } from './insights.mjs';

const cardCss=`*{box-sizing:border-box}
body{margin:0;background:#e9edf0;color:#152734;font:15px/1.47 "Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
main{margin:28px auto;background:white;max-width:960px;padding:40px 48px 30px;border-top:7px solid #14786c;box-shadow:0 12px 38px #1e354216;overflow-wrap:anywhere}
header,footer,.row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header{border-bottom:1px solid #d4dee1;padding-bottom:18px}
header b{font-size:21px;letter-spacing:-.7px}
em,a{color:#086d65;font-style:normal}a{text-underline-offset:3px}
small,footer,.legend{color:#4f646e;font-size:13px}
h1{font-size:34px;letter-spacing:-1px;line-height:1.18;margin:22px 0 10px}
h2{font-size:17px;margin:20px 0 8px}
p{margin:6px 0}
.tag{font-size:11px;text-transform:uppercase;letter-spacing:1.3px;color:#80500c;background:#fff2d9;font-weight:700;padding:5px 9px;border-radius:5px}
.summary{display:grid;grid-template-columns:1fr 1fr 1fr;margin:18px 0 14px;gap:1px;background:#d9e3e4;border:1px solid #d9e3e4;border-radius:10px;overflow:hidden}
.summary div{padding:13px 15px;background:#f4f8f9}
.summary b{display:block;font-size:19px;white-space:nowrap}
table{border-collapse:collapse;width:100%;font-size:14px;table-layout:auto}
th,td{border-bottom:1px solid #dce6e9;text-align:left;padding:7px 10px 7px 0}
th:last-child,td:last-child{text-align:right;padding-right:0}
th{font-size:12px;font-weight:600;color:#566b75}
.positive{color:#04685e}.negative{color:#b13938}
aside{margin:18px 0 12px;border-left:4px solid #158170;padding:12px 18px;background:#eef7f4}
aside p{margin:2px 0}
.key{display:grid;grid-template-columns:6em minmax(0,1fr);gap:4px;font-size:13px}
code{font-size:12px}
footer{margin-top:16px;border-top:1px solid #d4dee1;padding-top:12px}
@media screen and (max-width:750px){body{font-size:14px}main{padding:20px;margin:0}h1{font-size:26px}.summary{grid-template-columns:1fr}.summary div{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}.summary b{font-size:16px}th,td{font-size:12px;padding-right:4px}.key{grid-template-columns:1fr}.key code{margin-bottom:8px}}
@media screen and (max-width:350px){.summary b{font-size:14px}small{font-size:12px}}
@page{size:A4;margin:13mm}
@media print{body{background:white;font-size:10pt}main{padding:14px 0 0;margin:0;box-shadow:none}h1{font-size:21pt}h2{font-size:12pt;margin:13px 0 4px}.summary{margin:12px 0}.summary b{font-size:11pt}.summary div{padding:8px}table,.key,small,th,.legend,footer{font-size:9pt}td,th{padding:4px 6px 4px 0}code{font-size:8pt}aside,tr,.key{break-inside:avoid}h2{break-after:avoid}header{padding-bottom:9px}}`;
const cardClean=x=>esc(String(x??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,' '));
const cardAmount=(n,sign=false)=>n==null?'Unknown':(sign&&BigInt(n)>0n?'+':'')+solUnits(n);
const cardTone=n=>n==null||!BigInt(n)?'':BigInt(n)<0n?'negative':'positive';

export function evidenceCard({p,item,event,at,market,provenance,simulated=false}) {
  const {from,to,trace}=event;
  if(p.id!==item.id || !Number.isSafeInteger(from) || from<0 || !Number.isSafeInteger(to) ||
      to!==item.recheck?.slot || to<=from)throw Error('Invalid case interval');
  const b=reconcile(p,{...item,escalation:{from,to,trace}});
  if(trace && b.coverage==='Unverified')throw Error('Invalid transaction evidence');
  const first=p.curve.quoteLamports,last=item.recheck.quoteLamports;
  const change=BigInt(last)-BigInt(first);
  const delta=BigInt(first)>0n?(100*Number(change)/Number(first)).toFixed(2).replace('-','−')+'%':cardAmount(change,true);
  const pair=cardClean(p.base)+' / '+cardClean(p.quote??'SOL');
  const source=simulated?'Fictional simulation':new Date(at).toISOString().slice(0,19).replace('T',' ')+' UTC';
  const link=(url,label)=>simulated?cardClean(label):`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${cardClean(label)} ↗</a>`;
  const rows=trace?.rows??[];
  const missing=trace && Number.isSafeInteger(trace.found)?Math.max(0,trace.found-rows.length):null;
  const next=item.recheck.complete?'Check the migration instruction and destination pool.':
    !trace?'Obtain finalized transactions in the stated interval.':
    missing?'Check the remaining '+missing+' signature'+(missing===1?'':'s')+' and reconcile the full account balance.':
    trace.partial?'Confirm the earlier slot boundary and the signature history.':
    b.unexplained==='0'?'Review the individual instructions before assigning a cause.':
    'Review the account balances, fees and other transfers for this interval.';
  const measure=(label,n)=>`<div><small>${label}</small><b class="${cardTone(n)}">${cardAmount(n,true)}</b></div>`;
  const reading=(name,slot,reserve,total)=>`<tr><td>${name}</td><td>${slot}</td><td>${cardAmount(reserve)}</td><td>${cardAmount(total)}</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${pair} · Scout evidence card</title><style>${cardCss}</style></head><body><main>
<header><b>Aethra <em>Scout</em></b><small>Solana · Evidence card · V4.2</small><span class="tag">${simulated?'Fictional data':trace?.partial?'Partial evidence':trace?'Checked interval':'Unverified activity'}</span></header>
<h1>${pair} · Trading reserve ${delta}</h1>
<div class="row"><span>${cardClean(p.dex)} · ${source}</span><small>${cardClean(provenance)}</small></div>
<div class="summary">${measure('Trading reserve change',change)}${measure('Full account change',b.accountDelta)}${measure('Verified transaction net',b.net)}</div>
<h2>${simulated?'Simulated':'Finalized'} balance readings</h2>
<table><thead><tr><th>Reading</th><th>Slot</th><th>Trading reserve</th><th>Full account</th></tr></thead><tbody>
${reading('Initial',from,first,p.curve.accountLamports)}${reading('Recheck',to,last,item.recheck.accountLamports)}</tbody></table>
<p class="legend">${simulated?'Simulated':'CoinGecko'} quote balance at the initial scan · ${cardAmount(market)}. Only the on-chain reading was rechecked.</p>
<h2>Transaction coverage</h2>
<p>${cardClean(b.coverage)} · ${to-from} slots after ${from} through ${to}, inclusive of the final slot.</p>
${rows.length?`<table><thead><tr><th>Slot</th><th>Instruction</th><th>Signature</th><th>Account change</th></tr></thead><tbody>
${rows.map(r=>`<tr><td>${r.slot}</td><td>${cardClean(r.action)}</td><td>${link(txLink(r.signature),r.signature.length>14?r.signature.slice(0,7)+'…'+r.signature.slice(-5):r.signature)}</td><td class="${cardTone(r.lamports)}">${cardAmount(r.lamports,true)}</td></tr>`).join('')}</tbody></table>`:''}
<aside><p><strong>${cardClean(b.summary)}</strong></p><p>${next}</p></aside>
<p class="legend">Account changes can include fees and other transfers. A reserve change alone cannot establish a withdrawal, safety or intent.</p>
<h2>Market identity</h2>
<div class="key"><span>${link(marketLink(p.id),'Pool')}</span><code>${cardClean(p.id)}</code><span>${link(explorer(p.mint),'Base mint')}</span><code>${cardClean(p.mint)}</code><span>Quote mint</span><code>${cardClean(p.quoteMint)}</code></div>
<footer><span>${simulated?'Fictional example · No live transactions':link('https://www.coingecko.com/en/api','Powered by CoinGecko API')+' · '+link(explorer(p.id),'Solana account')}</span><span>${simulated?'Simulation export':'Local export · Saved observations'}</span></footer>
</main></body></html>`;
}

export function downloadCard(data) {
  const blob=new Blob([evidenceCard(data)],{type:'text/html;charset=utf-8'});
  const a=document.createElement('a');
  a.download='scout-card-'+(data.simulated?'sample':data.at)+'-'+String(data.p.id).replace(/[^a-z0-9]/gi,'').slice(0,10)+'.html';
  a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

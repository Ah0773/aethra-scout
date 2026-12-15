// A transaction's account delta is NOT a change in its trading reserve.
// Only compare transactions with the full account at both finalized endpoints.
const unsignedAmount=n=>typeof n==='string' && /^\d{1,22}$/.test(n);
const signedAmount=n=>typeof n==='string' && /^-?\d{1,22}$/.test(n);

export function reconcile(pool,item) {
  const first=pool?.curve?.accountLamports, last=item?.recheck?.accountLamports;
  const accountDelta=unsignedAmount(first)&&unsignedAmount(last)?String(BigInt(last)-BigInt(first)):null;
  const e=item?.escalation, tr=e?.trace;
  const absent={accountDelta,net:null,unexplained:null,coverage:'Unverified'};
  if(!tr || !Array.isArray(tr.rows))return {...absent,summary:'No transaction evidence for the recheck interval. Cause unresolved.'};
  const rows=tr.rows;
  const mismatched=(key,value)=>tr[key]!==undefined && tr[key]!==value;
  if(mismatched('poolId',pool.id) || (pool.mint && mismatched('mint',pool.mint)) ||
      (pool.quoteMint && mismatched('quoteMint',pool.quoteMint)) ||
      mismatched('from',e.from) || mismatched('to',e.to) || pool.id!==item.id || !Number.isSafeInteger(e.from) || !Number.isSafeInteger(e.to) ||
      e.from<0 || e.from>=e.to || e.to!==item.recheck?.slot ||
      rows.some(r=>!r?.signature || !Number.isSafeInteger(r.slot) || r.slot<=e.from || r.slot>e.to) ||
      new Set(rows.map(r=>r.signature)).size!==rows.length)
    return {...absent,summary:'Transaction identity, uniqueness or slot range could not be verified.'};
  const full=tr.partial===false && rows.length===tr.found;
  const coverage=(full?'Window searched':'Partial sample')+' · '+rows.length+' of '+(tr.found??'unknown')+' successful signatures';
  if(!rows.length)return {...absent,coverage,summary:'No verified transaction in the sample. Cause unresolved.'};
  if(!rows.every(r=>signedAmount(r.lamports)))
    return {...absent,coverage,summary:'At least one transaction lacks an account balance. Net change is unknown.'};
  const net=String(rows.reduce((sum,r)=>sum+BigInt(r.lamports),0n));
  const unexplained=full && accountDelta!==null?String(BigInt(accountDelta)-BigInt(net)):null;
  const labels=[...new Set(rows.map(r=>r.action).filter(a=>a && a!=='Unclassified'))];
  const lead=labels.length?'Decoded instructions include '+labels.map(label=>label.toLowerCase()).join(' and ')+'. ':'No supported action decoded. ';
  const opposite=accountDelta!=null && BigInt(accountDelta)*BigInt(net)<0n;
  const warning=opposite?'The sample and the full account moved in opposite directions. ':'';
  const summary=warning+lead+(!full?'Cause unresolved.':
    accountDelta==null?'Both account balances are needed for reconciliation.':
    unexplained==='0'?'The transaction deltas match the full account change. Fees and other transfers can contribute.':
    'The observed account change is only partly explained. Check the remaining balance difference.');
  return {accountDelta,net,unexplained,coverage,summary,opposite};
}

// Local triage only. These hand-labelled synthetic examples encode an investigation
// policy, not historical outcomes. Neither the rank nor the vote is a probability.
// A k-nearest-neighbours model learns by retaining the labelled feature vectors.
const analystModel = 'Local k-NN · synthetic training · triage only';
const analystExamples = [
  // observation, class, then [base %, quote %, USD %, turnover, minutes old, queue rank]
  ['trend', 'Monitor',
    [0,0,0, 0,1,2], [2,-3,1, 2,90,9], [-2,4,1, 3,3,7],
    [-2,-2,-2, 2,30,12], [7,9,8, 4,720,5], [35,47,58, 1,90,8],
    [0,0,-3, 1,120,10], [0,0,5, 12,240,12], [1,1,1, 18,30,14]],
  ['trend', 'Opposing flows',
    [1,-19,-11, 4,20,47], [8,-35,-22, 13,180,65], [18,-65,-48, 8,3,77],
    [0.06,-76,-8, 8,20,82], [4,-95,-85, 20,60,92], [68,-80,-61, 3,60,84],
    [-1,20,9, 6,50,25], [-28,40,26, 4,15,28], [-65,92,73, 14,90,42],
    [-5,35,-48, 4,30,68], [-42,87,-85, 20,480,86]],
  ['trend', 'Both reserves lower',
    [-10,-12,-10, 1,10,45], [-25,-32,-27, 4,40,65], [-48,-45,-51, 3,240,78],
    [-90,-92,-92, 9,50,95], [-7,-88,-46, 14,12,86], [-52,-9,-33, 3,150,71],
    [-7,-48,-5, 2,360,69], [-35,-55,3, 8,15,73]],
  ['trend', 'USD repricing check',
    [0,0,-12, 1,300,41], [-0.1,0.1,-25, 3,60,57], [0.2,0.2,-30, 6,90,59],
    [0,0,-54, 1,180,72], [0,0,-80, 9,2,80], [0.4,-0.4,-91, 15,120,82]],
  ['low', 'Low reserve',
    [null,null,null, 0,0,19], [null,null,null, 3,4,32], [null,null,null, 2,60,48],
    [null,null,null, 19,190,58], [0,0,0, 1,2,36], [0,0,-0.5, 5,70,54],
    [0,0,-61, 14,20,72], [1,-15,-7, 3,20,61], [-1,15,2, 3,270,46]],
  ['low', 'Quote drawdown',
    [0.2,-50,-22, 2,60,79], [6,-64,-3, 12,20,83], [23,-89,-71, 4,90,92],
    [0,-97,-92, 21,10,97], [-41,-96,-80, 2,600,95], [null,-98,null, 1,10,93]],
  ['gap', 'Reserve discrepancy',
    [null,null,null, 0,0,60], [null,null,null, 7,50,74], [0,0,-1, 1,50,68],
    [2,-50,-34, 5,120,83], [-34,-68,-72, 10,80,89]],
  ['repeat', 'Repeated discrepancy',
    [0,0,0, 1,15,88], [0.01,-2,-1, 8,45,91], [0,0,-46, 5,45,96],
    [3,-90,-82, 14,100,99], [-39,-80,-67, 5,65,98]],
  ['complete', 'Curve complete',
    [null,null,null, 1,2,52], [0,0,0, 1,200,44], [-100,40,21, 4,30,64],
    [-100,-100,-100, 8,20,90], [0,0,-70, 6,100,84]]
];

function analystVector(base, quote, usd, turnover, minutes) {
  // Signed square roots retain the direction of small reserve changes. Bound
  // outliers so a single price spike cannot dominate all the other evidence.
  const change = v => v == null ? null : Math.sign(v) * Math.sqrt(Math.min(Math.abs(v),100)/100);
  const level = (v,cap) => v == null ? null : Math.log1p(Math.min(v,cap))/Math.log1p(cap);
  return [change(base),change(quote),change(usd),level(turnover,25),level(minutes,360)];
}

const analystTraining = analystExamples.flatMap(([observation,category,...cases]) =>
  cases.map(([base,quote,usd,turnover,minutes,priority]) => ({
    observation,category,priority,vector:analystVector(base,quote,usd,turnover,minutes)
  })));

function analystPredict(observation, query) {
  // Compare only like-for-like evidence, such as a repeated source discrepancy
  // or a low balance. Never impute a missing measurement as a zero change.
  const scales = [1,1,0.85,0.08,0.12];
  const near = [];
  for (const item of analystTraining) {
    if (item.observation !== observation) continue;
    let distance2 = 0;
    for (let i=0;i<query.length;i++) {
      const a=query[i], b=item.vector[i];
      const error = a===null || b===null ? (a===b ? 0 : 0.18) : (a-b)**2;
      distance2 += scales[i]*error;
    }
    near.push({item,distance2});
  }
  const votes = new Map();
  let weightSum=0, priority=0;
  for (const {item,distance2} of near.sort((a,b)=>a.distance2-b.distance2).slice(0,3)) {
    const weight=1/(distance2+0.005);
    votes.set(item.category,(votes.get(item.category)??0)+weight);
    weightSum+=weight;
    priority+=weight*item.priority;
  }
  const [winner,vote]=[...votes].sort((a,b)=>b[1]-a[1])[0];
  // Abstain on a split vote or on large extrapolations in the trend model.
  const supported = vote/weightSum >= 0.6 && (observation!=='trend' || near[0].distance2<0.72);
  return {winner:supported ? winner : null, priority:Math.round(priority/weightSum)};
}

// Only verified inputs and fixed text reach the brief. No symbol, identifier,
// transaction result or market figure can be fabricated by a model prediction.
export function advise(features) {
  const f=features??{};
  const prior=f.hasPrior===true;
  const pctValue=v=>prior && Number.isFinite(v) && v>=-100 ? v : null;
  const nonnegative=v=>Number.isFinite(v) && v>=0 ? v : null;
  const base=pctValue(f.basePct), quote=pctValue(f.quotePct), usd=pctValue(f.usdPct);
  const age=nonnegative(f.ageMinutes);
  const observation=f.complete===true ? 'complete' : f.mismatch===true ?
    (prior && f.repeatMismatch===true ? 'repeat' : 'gap') : f.lowReserve===true ? 'low' : 'trend';
  const result=(label,priority,brief,next)=>({label,priority,brief,next,model:analystModel});
  const missing=(rank=0)=>result('Insufficient evidence',rank,
    prior ? 'The available readings do not support a clear pattern.' : 'This scan establishes a baseline.',
    'Collect another reading for this exact pool and both mints before inferring a change.');
  if (observation==='trend' && base===null && quote===null && usd===null) return missing();
  const vector=analystVector(base,quote,usd,nonnegative(f.turnover),age);
  const {winner,priority}=analystPredict(observation,vector);
  const report=(brief,next)=>result(winner,priority,brief,next);

  // The caller verifies state flags against raw observations. Require those
  // predicates again before any matching text can be emitted. Similarity cannot
  // establish a state, a cause or a pool's safety.
  const both=base!==null && quote!==null;
  switch (winner) {
    case 'Curve complete':
      if (f.complete!==true) break;
      return report('The curve reports completion. Its reserves may no longer describe the active market.',
        'Check for a migration instruction and verify the destination pool and mint.');
    case 'Repeated discrepancy':
      if (!prior || f.mismatch!==true || f.repeatMismatch!==true) break;
      return report('The two quote reserve readings disagree again. Their observation times can differ.',
        'Refresh both sources and compare intervening transactions at finalized slots.');
    case 'Reserve discrepancy':
      if (f.mismatch!==true) break;
      return report('The two quote reserve readings differ. The cause is unresolved.',
        'Recheck the same pool at a later slot and compare the source times.');
    case 'Opposing flows':
      if (both && base*quote<0 && Math.max(Math.abs(base),Math.abs(quote))>=1)
        return report(quote<0 ? 'Quote reserves fell while base inventory rose.' : 'Base inventory fell while quote reserves rose.',
          'Inspect swaps in the interval and separate fees from reserve changes.');
      break;
    case 'Both reserves lower':
      if (both && base<0 && quote<0 && Math.min(base,quote)<=-1)
        return report('Both reserve quantities fell. The balance changes alone cannot identify the cause.',
          'Check for withdrawals, swaps or a migration involving this pool.');
      break;
    case 'USD repricing check':
      if (both && Math.abs(base)<1 && Math.abs(quote)<1 && usd!==null && usd<0)
        return report('Reported USD liquidity fell while both reserve quantities moved less than 1%.',
          'Compare asset prices and observation times before assigning a cause.');
      break;
    case 'Quote drawdown':
      if (f.lowReserve===true && quote!==null && quote<0)
        return report('The quote reserve fell and is now low. The reason is unresolved.',
          'Check transactions for swaps, fee movements and migration in this interval.');
      break;
    case 'Monitor':
      if (both && usd!==null && Math.min(base,quote,usd)>-10)
        return report('The readings resemble routine movement. Other checks still apply.',
          'Compare the next scan with the current baseline.');
      break;
  }
  if (observation==='low' && f.lowReserve===true) {
    return result('Low reserve',priority,age!==null && age<5 ?
      'A recently opened pool has a low quote reserve. New curves can start near zero.' :
      'The quote reserve is low. This reading alone cannot explain how it reached this level.',
      'Track the next finalized reserve and compare it with recent trading activity.');
  }
  return missing(priority);
}

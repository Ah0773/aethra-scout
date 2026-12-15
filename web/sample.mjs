// Fictional pairs. These IDs are deliberately invalid Solana addresses.
// Every replay advances the made-up price series one five-minute interval.
const rows = [
  // symbol, quote, venue, liquidity, volume, price, daily %, age in hours, mint, freeze
  ['ORBIT','SOL','Raydium',486200,1240000,0.04286,18.72,142,false,false],
  ['KITE','SOL','Meteora',18430,198500,0.000713,-9.34,8.4,true,false],
  ['MOSS','USDC','Orca',328400,892300,1.274,5.61,46,false,false],
  ['NOVA','SOL','Pump.fun',1600,24000,0.08652,32.08,18,false,false],
  ['EMBER','SOL','Meteora',245700,518300,0.003629,-3.42,240,false,false],
  ['TIDAL','USDC','Orca',123000,265400,0.2614,7.18,12.4,false,false],
  ['PRISM','SOL','Raydium',29700,84520,0.0944,-14.88,29,false,true],
  ['WISP','SOL','Meteora',65400,228100,0.0195,2.86,91,false,false],
  ['LYRA','USDC','Raydium',110200,1314200,0.738,9.87,80,false,false],
  ['ION','SOL','Orca',415700,765000,2.75,1.59,368,false,false],
  ['CLOVE','SOL','Pump.fun',870,1210,0.0011,-29.62,0.18,false,false],
  ['GLINT','USDC','Raydium',85100,268700,0.5836,11.8,77,null,null],
  ['RIFT','SOL','Meteora',247000,1142000,0.04255,2.75,44,false,false],
  ['PEAK','SOL','Orca',73000,450300,0.000046,-1.02,11.8,false,false],
  ['MISTRAL','USDC','Raydium',24100,95320,0.2048,7.83,0.4,true,false],
  ['DUNE','SOL','Orca',375000,721300,0.8864,-5.38,164,false,false],
  ['NOVA','SOL','Meteora',43200,651300,0.032,8.94,50,false,false],
  ['ORBIT','SOL','Meteora DBC',0,0,0.04286,18.72,142,false,false],
  ['ECHO','SOL','Orca',8150,94300,0.000418,-13.42,2,false,true],
  ['HALO','SOL','Raydium',197400,213500,0.6144,0.61,330,false,false]
];
function random(seed) {
  let n = seed;
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function series(i, n, start) {
  const r = random(487 + i * 71);
  const [, , , , , end, change, age] = rows[i];
  const width = Math.min(288, Math.floor(age * 12));
  const base = end / (1 + change / 100);
  let v = 0;
  const path = Array.from({length: width + 1}, (_, j) => {
    v = v * 0.97 + (r() - 0.5) * 0.022;
    const t = j / width;
    const wave = (0.037 * Math.sin(13 * t + i) + 0.024 * Math.sin(t * 31 + 1) + v) * Math.sin(Math.PI * t);
    return [start - (width - j) * 300000, base + (end - base) * t + wave * end];
  });
  // Replay is bounded to a day even when left running.
  for (let j = 1; j <= n; j++)
    path.push([start + j * 300000, end * (1 + Math.sin(j * .62 + i) * .035 + (r() - .5) * .025)]);
  return path.slice(-289);
}

export function sampleData(step, start, now) {
  const points = {};
  const pools = rows.map(([base, quote, dex, l, v, , c, hours, mint, freeze], i) => {
    const id = 'DEMO-POOL-' + String(i + 1).padStart(3, '0');
    const chart = series(i, step, start);
    points[id] = chart;
    const price = chart.at(-1)[1];
    const liquidity = Math.round(l * (step && step % 4 === 1 && i === 0 ? .57 :
      1 + Math.sin(step * 1.53) * Math.cos(i * 4) * .07));
    const volume = Math.round(v * (1 + Math.sin(step * 0.96) * .08));
    // Four steps: baseline, first discrepancy, persistence, alignment.
    // No real slots or real addresses are assigned to these observations.
    const phase=step%4;
    const curveDemo=i===3 || (i===10 && phase!==0);
    const amount=i===3?420000000:phase===3?20000000:1000;
    const quoteSide=i===3 && (phase===1 || phase===2) ? 0.61 : amount/1e9;
    const curve=curveDemo?{simulated:true,quoteLamports:String(amount),complete:false,
      baseRaw:'490000000000000',accountLamports:String(amount+860050)}:null;
    return {id, base, quote, dex, liquidity, volume, price, mint:'DEMO-MINT-'+base+(i===16?'-ALT':''),
      quoteMint:'DEMO-MINT-'+quote, created: now - (hours + step / 12) * 3600000,
      change: step ? (price / chart[0][1] - 1) * 100 : c,
      curve,composition:curveDemo?{base:490000000,quote:quoteSide}:i===0?{base:liquidity/(2*price),quote:liquidity/300}:null,
      buys: Math.round(volume / 91), sells: Math.round(volume / 125),
      authority: {program: mint == null ? null : 'SPL Token', mint, freeze, extensions: []} };
  });
  return { points, data: { source: 'sample', at: now, step, feed: 'simulation', pools, notes: [], slot: null } };
}

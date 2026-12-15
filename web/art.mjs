const shapes = {
  play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
  replay:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"/><path d="m10 8 6 4-6 4Z"/>',
  radar:'<circle cx="12" cy="12" r="9"/><path d="M17 12a5 5 0 1 1-5-5m0 5 8-8"/><circle cx="12" cy="12" r="1"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h6"/>',
  star:'<path d="m12 2 3.12 6.39 7.05 1.02-5.08 4.95 1.2 6.99L12 18.04l-6.29 3.31 1.2-6.99-5.08-4.95 7.05-1.02Z"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.7 2.7 0 1 1 4.1 2.34c-.95.55-1.4 1-1.4 2M12 17h.01"/>',
  info:'<circle cx="12" cy="12" r="9.4"/><path d="M12 11v5m0-9h.01"/>',
  refresh:'<path d="M3 11a9 9 0 0 1 15.6-5.1L21 8m0-5v5h-5m5 5a9 9 0 0 1-15.6 5.1L3 16m0 5v-5h5"/>',
  sliders:'<path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>', left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
  sort:'<path d="m8 8 4-4 4 4M8 16l4 4 4-4"/>',down:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
  up:'<path d="M12 20V4m-6 6 6-6 6 6"/>', trend:'<path d="m3 17 6-6 4 4 8-9m-6 0h6v6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  check:'<circle cx="12" cy="12" r="9.3"/><path d="m8 12 2.6 2.7 5.4-5.5"/>',
  alert:'<path d="M10.4 4.4a1.85 1.85 0 0 1 3.2 0l8.1 14a1.78 1.78 0 0 1-1.55 2.6H3.85a1.78 1.78 0 0 1-1.55-2.6ZM12 9v5m0 3h.01"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
  layers:'<path d="m12 2 10 5-10 5L2 7ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  water:'<path d="M12 2c-1.6 4-7.2 8.8-7.2 12a7.2 7.2 0 1 0 14.4 0C19.2 10.8 13.6 6 12 2Zm-3 12a3.5 3.5 0 0 0 3 3.4"/>',
  bars:'<path d="M4 19v-5M9 19V6m5 13V9m5 10V3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  shield:'<path d="M12 2c2 2 6 3 8 3v7c0 5-6 9-8 10-2-1-8-5-8-10V5c2 0 6-1 8-3Z"/><path d="m9 12 2 2 4-4"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  key:'<circle cx="8" cy="15" r="5"/><path d="m12 11 8-8m-4 4 3 3m-1-5 3 3"/>',
  external:'<path d="M9 5H5v14h14v-4M11 13 21 3m-8 0h8v8"/>',
  bookmark:'<path d="M5 4v17l7-4 7 4V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1Z"/>'
};
export const icon = (name, size = 17) => '<svg class="icon" aria-hidden="true" width="' + size +
  '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + shapes[name] + '</svg>';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

export const solana = '<svg aria-hidden="true" viewBox="0 0 24 20" width="16" height="14"><path d="M4 0h20l-4 4H0Z" fill="#57f0c2"/><path d="M0 8h20l4 4H4Z" fill="#75aaff"/><path d="M4 16h20l-4 4H0Z" fill="#ae70ff"/></svg>';

const designs = [
 ['#93baff','#3430a0','<circle cx="16" cy="16" r="6" fill="white"/><ellipse cx="16" cy="16" rx="14" ry="4.5" transform="rotate(-32 16 16)" stroke="white" fill="none" stroke-width="1.6"/>'],
 ['#f9ba79','#d64333','<path d="M16 4 26 13 16 28 6 13Z" fill="#fff7dd"/><path d="m16 4 10 9-10 15Z" fill="#ffae72"/><path d="M6 13h20L16 4Z" fill="#fff"/>'],
 ['#82d496','#224e38','<path d="M8 22Q2 10 25 6q0 20-15 18l10-12Z" fill="#e0ffad"/>'],
 ['#c295ff','#7435be','<path d="m16 3 2.7 9.9L29 16l-10.3 2.5L16 29l-3-10.5L3 16l10-3.1Z"/><path d="m6 7 10 7 9-7-7 9 7 9-9-7-9 7 7-9Z" opacity=".6"/>'],
 ['#ff9b38','#a92c07','<path d="M15 4q6 7 4 13l4-5c7 16-18 21-15 5l4-6 1 5q4-7 2-12Z" fill="#ffe197"/><path d="M16 15q6 9 0 11-6-3 0-11" fill="white"/>'],
 ['#5cdefa','#0564bf','<path d="M4 13q5 4 12-2 6-4 12 0M4 19q5 4 12-2 6-4 12 0" stroke="white" stroke-width="3" fill="none"/>'],
 ['#fb95d7','#953c86','<path d="m5 24 11-19L27 24Z" fill="none" stroke="white" stroke-width="2.4"/><path d="M10 24 18 11l8 13Z" opacity=".6"/>'],
 ['#52dfc9','#17645e','<path d="M4 19c12 7 10-15 23-10-9 4-7 21-23 10ZM7 16Q14 4 19 7Z"/>']
];
export function coin(pool, size = 34) {
  const demoIndex = pool.id.startsWith('DEMO-POOL-') ? Number(pool.id.slice(-3)) - 1 : -1;
  const n = [...pool.id].reduce((v,c) => v * 31 + c.charCodeAt(0) | 0, 0);
  const [a,b,path] = designs[demoIndex < 0 ? Math.abs(n) % designs.length : demoIndex % designs.length];
  const design = demoIndex >= 0 && demoIndex < designs.length ? '<svg viewBox="0 0 32 32" fill="white">' + path + '</svg>' :
    esc([...pool.base].slice(0,2).join('').toUpperCase());
  return '<span aria-hidden="true" class="coin" style="--size:' + size + 'px;background:linear-gradient(145deg,' + a + ',' + b + ')">' + design + '</span>';
}

export function distribution(values) {
  const nums = values.filter(v=>v!=null).sort((a,b)=>a-b), high = Math.max(1,...nums);
  return '<span aria-hidden="true" class="distribution">' + nums.map(n =>
    '<i style="height:' + Math.max(4,100*Math.sqrt(n/high)) + '%"></i>').join('') + '</span>';
}

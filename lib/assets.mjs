// Shared public assets. Both servers use exact route matches only.
export const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']], ['/insights.mjs', ['insights.mjs', 'text/javascript']],
  ['/art.mjs', ['art.mjs', 'text/javascript']], ['/sample.mjs', ['sample.mjs', 'text/javascript']],
  ['/lib/analyst.mjs', ['../lib/analyst.mjs','text/javascript']],
  ...['policy','evidence','card','brief','venues','investigation'].map(name=>['/'+name+'.mjs',[name+'.mjs','text/javascript']]),
  ...['venues','brief','investigation'].map(name=>['/'+name+'.css',[name+'.css','text/css']]),
  ['/cases.mjs', ['cases.mjs','text/javascript']],
  ['/signals.mjs', ['signals.mjs','text/javascript']], ['/agent.mjs', ['agent.mjs','text/javascript']],
  ['/replay.mjs', ['replay.mjs','text/javascript']], ['/replay.css', ['replay.css','text/css']],
  ['/agent.css', ['agent.css','text/css']],
  ['/scout.svg', ['scout.svg', 'image/svg+xml']]
]);
export const headers = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; connect-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};

// Public, read-only entry point. No operator server, secrets file, database or archive.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assets, headers } from './lib/assets.mjs';
import { createSnapshot } from './lib/hosted-snapshot.mjs';
import { SourceError } from './lib/market.mjs';

const protection = {
  ...headers,
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=86400'
};
const hostPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function hostedConfig(env) {
  const port = Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Set a valid PORT.');
  const hostname = (env.SCOUT_PUBLIC_HOST || env.RAILWAY_PUBLIC_DOMAIN || '').toLowerCase();
  if (hostname && (hostname.length > 253 || !hostPattern.test(hostname)))
    throw Error('Set a public hostname without a scheme, path or port.');
  return { port, hostname, key: env.SCOUT_HOSTED_DEMO_KEY || '',
    publicFeed: env.SCOUT_PUBLIC_FEED === 'geckoterminal' };
}

async function loadAssets() {
  const files = new Map();
  for (const [route,[file,type]] of assets) {
    let data = await readFile(new URL('./web/' + file, import.meta.url));
    if (route === '/') {
      const html = data.toString('utf8');
      if (!html.includes('<head>')) throw Error('Missing page header.');
      data = Buffer.from(html.replace('<head>', '<head>\n<meta name="scout-mode" content="hosted">'));
    }
    files.set(route, {data,type});
  }
  return files;
}

export async function createHosted({hostname, key='', publicFeed=false, fetcher=globalThis.fetch, now=Date.now}={}) {
  const files = await loadAssets();
  const snapshot = createSnapshot({key,publicFeed,fetcher,now});
  // Railway terminates TLS. The only origin accepted is fixed by the service,
  // never taken from client-provided Forwarded or X-Forwarded-Host headers.
  const origin = 'https://' + hostname;
  let activeReads = 0;
  const server = createServer({maxHeaderSize: 8192, headersTimeout: 10000,
    requestTimeout: 15000, keepAliveTimeout: 5000, connectionsCheckingInterval: 5000}, async (req,res)=>{
    const send = (status,value,type='application/json',extra={}) => {
      if (res.destroyed || res.headersSent) return;
      const data = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
      res.writeHead(status,{...protection, 'Content-Type': type+'; charset=utf-8',
        'Content-Length': data.length, ...extra});
      res.end(req.method==='HEAD' ? undefined : data);
    };
    const fail = (status,error,more) => send(status,{error},'application/json',more);
    const h = req.headers;
    if (!['GET','HEAD'].includes(req.method)) return fail(405,'Read-only service.',{Allow:'GET, HEAD',Connection:'close'});
    if (h['transfer-encoding'] || (h['content-length'] && h['content-length']!=='0'))
      return fail(400,'Request body not supported.',{Connection:'close'});
    if (req.url==='/healthz') return send(200,{ok:true});
    if (!hostname || h.host?.toLowerCase()!==hostname || h['x-forwarded-proto']!=='https'
        || (h.origin!==undefined && h.origin!==origin)) return fail(403,'Invalid origin.');
    // Allow links from the competition page, including tracking parameters,
    // without forwarding any query, header or cookie to the data providers.
    const file = files.get(req.url.startsWith('/?') ? '/' : req.url);
    if (file) return send(200,file.data,file.type);
    if (req.method!=='GET') return fail(405,'GET required.',{Allow:'GET'});
    if (h['sec-fetch-site'] && h['sec-fetch-site']!=='same-origin') return fail(403,'Same-origin requests only.');
    if (req.url==='/api/status') return send(200,{configured:snapshot.configured});
    if (req.url!=='/api/snapshot') return fail(404,'Not found.');
    if (activeReads>=32) return fail(429,'Snapshot busy. Try again shortly.',{'Retry-After':'30'});
    activeReads++;
    try {
      send(200,await snapshot.read());
    } catch (error) {
      const status = error instanceof SourceError && error.status===429 ? 429 : 503;
      fail(status, snapshot.configured ? 'Live data unavailable. Try again later.' : 'Live snapshots are disabled.',
        {'Retry-After':'300'});
    } finally { activeReads--; }
  });
  server.maxRequestsPerSocket=200;
  server.maxConnections=256;
  return server;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {port,...options}=hostedConfig(process.env);
  const app=await createHosted(options);
  const {hostname}=options;
  if (!hostname) console.warn('Health checks only until a public domain is configured and service restarted.');
  app.listen(port,'0.0.0.0',()=>console.log('Scout V4.2 read-only service listening on port '+port));
  const stop=()=>{app.close();setTimeout(()=>app.closeAllConnections(),5000).unref();};
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}

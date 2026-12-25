/* Snöspurtens server: levererar spelet och ett litet API. Inga externa beroenden. */
import { createServer } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { X509Certificate } from 'node:crypto';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, ApiError } from './db.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const VERSION = JSON.parse(await readFile(new URL('../package.json', import.meta.url))).version;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
// Sidan får bara hämta saker från den här servern. Kameran tillåts bara för sidan själv.
const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
};
const MAX_BODY = 1024 * 1024;

async function readJson(req) {
  // Kravet på JSON gör att andra webbplatser inte kan posta hit från ett vanligt formulär
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new ApiError(415, 'Skicka JSON.');
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw new ApiError(413, 'För mycket data.'); chunks.push(c); }
  let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new ApiError(400, 'Trasig JSON.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Trasig JSON.');
  return body;
}

/* tls = { cert, key } ger HTTPS, annars vanlig HTTP */
export function createApp(db, tls) {
  const routes = [
    ['GET', /^\/api\/health$/, () => { db.raw.prepare('SELECT 1').get(); return { ok: true, version: VERSION }; }],
    ['GET', /^\/api\/profiles$/, () => db.profiles()],
    ['POST', /^\/api\/profiles$/, async req => db.addProfile(await readJson(req))],
    ['PATCH', /^\/api\/profiles\/(\d+)$/, async (req, [id]) => db.changeProfile(+id, await readJson(req))],
    ['DELETE', /^\/api\/profiles\/(\d+)$/, (req, [id]) => db.removeProfile(+id)],
    ['POST', /^\/api\/rounds$/, async req => db.addRound(await readJson(req))],
    ['GET', /^\/api\/toplist$/, (req, m, p) => db.toplist(p.get('mode'), p.get('scope') ?? 'alla')],
    ['GET', /^\/api\/stats\/(\d+)$/, (req, [id], p) => db.stats(+id, +(p.get('days') ?? 30))],
    ['GET', /^\/api\/export$/, (req, m, p, res) => { res.setHeader('content-disposition', `attachment; filename="snospurten-${new Date().toISOString().slice(0, 10)}.json"`); return db.exportAll(); }],
  ];

  const handle = async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    const json = (status, data) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
    try {
      const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
      if (path.startsWith('/api/')) {
        const same = routes.filter(r => r[1].test(path)), route = same.find(r => r[0] === req.method);
        if (!route) throw new ApiError(same.length ? 405 : 404, 'Finns inte.');
        return json(200, await route[2](req, route[1].exec(path).slice(1), url.searchParams, res));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new ApiError(405, 'Finns inte.');
      await sendFile(req, res, path === '/' ? '/index.html' : path === '/foralder' ? '/foralder.html' : path);
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (!(e instanceof ApiError) && !(e instanceof URIError)) console.error(e);
      json(e instanceof URIError ? 400 : e.status ?? 500, { error: e instanceof ApiError ? e.message : 'Något gick fel på servern.' });
    }
  };
  return tls ? createSecure(tls, handle) : createServer(handle);
}

async function sendFile(req, res, path) {
  const file = normalize(join(PUBLIC, path));
  if (!file.startsWith(PUBLIC + sep) || path.includes('\0')) throw new ApiError(404, 'Finns inte.');
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new ApiError(404, 'Finns inte.');
  const etag = `"${VERSION}-${info.size}-${Math.floor(info.mtimeMs)}"`;
  res.setHeader('etag', etag);
  // Biblioteken har låsta versioner och kan sparas länge. Resten kontrolleras vid varje besök.
  res.setHeader('cache-control', path.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache');
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

/* Skickar vidare från http till https. Kameran fungerar bara över https. */
export const createRedirect = httpsPort => createServer((req, res) => {
  const host = /^[a-z0-9.-]+/i.exec(req.headers.host ?? '')?.[0];
  if (!host) { res.writeHead(400); return res.end(); }
  res.writeHead(302, { location: `https://${host}${httpsPort === 443 ? '' : ':' + httpsPort}/` }); res.end();
});

function main() {
  const env = process.env, db = openDatabase(env.DATA_DIR ?? './data'), certFile = env.TLS_CERT, keyFile = env.TLS_KEY;
  const readTls = () => ({ cert: readFileSync(certFile), key: readFileSync(keyFile) });
  const servers = [];
  if (certFile) {
    if (!existsSync(certFile) || !existsSync(keyFile)) { console.error(`Certifikatet saknas (${certFile}). Kör ./skapa-certifikat.sh först.`); process.exit(1); }
    const app = createApp(db, readTls()).listen(8443, () => console.log(`Snöspurten ${VERSION} lyssnar med HTTPS på port 8443`));
    servers.push(app, createRedirect(+(env.HTTPS_PORT ?? 443)).listen(8080));
    // Ett förnyat certifikat börjar gälla utan omstart
    setInterval(() => { try { app.setSecureContext(readTls()); } catch (e) { console.error('Certifikatet gick inte att läsa:', e.message); } }, 3600e3).unref();
  } else servers.push(createApp(db).listen(+(env.PORT ?? 8080), () => console.log(`Snöspurten ${VERSION} lyssnar på port ${env.PORT ?? 8080}`)));

  const backup = () => { try { db.backup(); return true; } catch (e) { console.error('Backupen misslyckades:', e.message); return false; } };
  // Puls till Healthchecks.io var femte minut. Rapporterar fel om backupen eller certifikatet behöver ses över.
  const beat = async () => {
    const days = certFile ? (new X509Certificate(readFileSync(certFile)).validToDate - Date.now()) / 864e5 : 999, ok = backup() && days > 21;
    if (days <= 21) console.error(`Certifikatet går ut om ${Math.floor(days)} dagar. Kör ./skapa-certifikat.sh igen.`);
    if (env.HC_PING_URL) await fetch(env.HC_PING_URL + (ok ? '' : '/fail'), { signal: AbortSignal.timeout(10000) });
  };
  const safeBeat = () => beat().catch(e => console.error('Pulsen misslyckades:', e.message));
  safeBeat(); setInterval(safeBeat, 5 * 60e3).unref();

  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { for (const s of servers) { s.close(); s.closeAllConnections(); } db.close(); process.exit(0); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();

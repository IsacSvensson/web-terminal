/* Hjälp för webbtesterna: startar servern med en tom databas, en webbläsare och en
   påhittad spelare vars kroppspunkter går genom hela kedjan från tolkning till poäng.
   Kräver Playwright (npm i -g playwright) och att "npm run vendor" har körts. */
import { createRequire } from 'node:module';
import { openDatabase } from '../../server/db.js';
import { createApp } from '../../server/server.js';
const { chromium } = createRequire(import.meta.url)('playwright');

export async function start({ w = 480, h = 360, body = true, url, args = [] } = {}) {
  let db, app;
  if (!url) { db = openDatabase(':memory:'); app = createApp(db); await new Promise(r => app.listen(0, r)); url = `http://localhost:${app.address().port}`; }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...args] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, permissions: ['camera'], ignoreHTTPSErrors: true }), page = await ctx.newPage(), log = [], outside = [];
  page.on('console', m => { if (!/GPU stall|GL_CLOSE|Automatic fallback|gl_context|OpenGL|XNNPACK|inference_feedback|landmark_projection|Feedback manager/i.test(m.text())) log.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => log.push('FEL ' + String(e.stack ?? e).slice(0, 500)));
  page.on('request', r => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  if (body) await page.addInitScript(fakePlayer);
  await page.goto(url);
  return { page, db, url, log, outside, close: async () => { await browser.close(); app?.close(); app?.closeAllConnections(); } };
}

/* Körs i webbläsaren. P styr kroppen: P.act = 'jump' | 'duck', P.goal = sidläge, P.up = händerna uppe */
function fakePlayer() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); setInterval(() => { g.fillStyle = `hsl(${Date.now() / 50 % 360} 40% 60%)`; g.fillRect(0, 0, 640, 480); }, 33);
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => c.captureStream(30) } });
  const P = window.P = { x: 0, goal: 0, act: null, t0: 0, up: false, scale: 0.6, jump: 0.2, duck: 0.3, on: true, play: false, pose: null, power: null, hand: 0 }, now = () => performance.now() / 1000;
  P.do = act => { P.act = act; P.t0 = now(); };
  const noise = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.006 * P.scale;
  const landmarker = { close() {}, detectForVideo() {
    if (!P.on) return { landmarks: [], worldLandmarks: [] };
    let sh = 0, hp = 0; const u = now() - P.t0;
    if (P.act === 'jump') { if (u < 0.15) { sh = 0.09 * Math.sin(u / 0.15 * Math.PI); hp = sh * 0.8; } else if (u < 0.6) { const k = (u - 0.15) / 0.45; sh = hp = -P.jump * 4 * k * (1 - k); } else if (u < 0.85) { sh = 0.16 * Math.sin((u - 0.6) / 0.25 * Math.PI); hp = sh * 0.8; } else P.act = null; }
    if (P.act === 'duck') { const k = u < 0.2 ? u / 0.2 : u < 0.6 ? 1 : u < 0.8 ? 1 - (u - 0.6) / 0.2 : (P.act = null, 0); sh = P.duck * k; hp = P.duck * 0.73 * k; }
    P.x += (P.goal - P.x) * 0.2;
    const a = 640 / 480, H = 0.55 * P.scale, cx = 0.5 - P.x * H / a, pt = (dx, y) => ({ x: cx + dx * H / a + noise(), y: 0.35 + y * H + noise(), z: 0, visibility: 0.95 }), lm = Array.from({ length: 33 }, () => pt(0, -0.2 + sh));
    const run = P.pose === 'snoboll' ? Math.sin(now() * 10) : 0, k = (s, y) => y - (run * s > 0.2 ? 0.2 : 0), W = { flyga: [0.45, 0.02, 0.3, 0.01], skold: [0.07, -0.27, 0.22, -0.1] }[P.pose];
    const ay = P.up ? -0.25 : 0.22, wy = P.up ? -0.5 : 0.4, air = P.act === 'jump' ? Math.min(hp, 0) : 0;
    for (const [i, dx, y] of [[7, 0.06, -0.22 + sh], [8, -0.06, -0.22 + sh], [11, 0.13, sh], [12, -0.13, sh], [13, 0.2, ay + sh], [14, -0.2, ay + sh], [15, 0.2, wy + sh], [16, -0.2, wy + sh], [23, 0.08, 0.38 + hp], [24, -0.08, 0.38 + hp], [25, 0.08, k(1, 0.69 + (hp + air) / 2)], [26, -0.08, k(-1, 0.69 + (hp + air) / 2)], [27, 0.08, 1 + air], [28, -0.08, 1 + air]]) lm[i] = pt(dx, y);
    if (W) { lm[15] = pt(W[0], W[1] + sh); lm[16] = pt(-W[0], W[1] + sh); lm[13] = pt(W[2], W[3] + sh); lm[14] = pt(-W[2], W[3] + sh); } else if (P.hand) { lm[P.hand < 0 ? 15 : 16] = pt(-0.2 * P.hand, -0.45 + sh); lm[P.hand < 0 ? 13 : 14] = pt(-0.2 * P.hand, -0.2 + sh); }
    return { landmarks: [lm], worldLandmarks: [lm.map(q => ({ x: (q.x - cx) * 2, y: (q.y - 0.35) * 2, z: 0, visibility: q.visibility }))] };
  } };
  addEventListener('load', () => { const t = setInterval(() => { if (window.snospurten) { snospurten.tracker.landmarker = landmarker; clearInterval(t); } }, 20); });
  // Spelaren följer övningens och spelets signaler med mänsklig fördröjning
  let step = null;
  setInterval(() => {
    const S = window.snospurten; if (!S || !P.play) return;
    const pr = S.calibration.practice;
    if (pr) { if (step !== pr.i) { step = pr.i; setTimeout(() => { const s = pr.step; if (/hoppa/.test(s)) P.do('jump'); else if (s === 'ducka') P.do('duck'); else P.goal = { vanster: -0.35, hoger: 0.35, mitten: 0 }[s]; }, 700); } return; }
    step = null; if (S.ui.mode !== 'spel') return;
    const star = S.game.stars.find(s => !s.done && s.side); P.hand = star && -star.z / S.game.speed < 0.8 ? star.side : 0;
    P.pose = P.power && S.powerReady() ? P.power : null;
    const r = S.game.rows.find(r => !r.done); if (!r || r.acted || (S.game.power && S.game.power.name !== 'skold')) return; const eta = -r.z / S.game.speed;
    if (r.type !== 'block' && eta < 0.45 + Math.random() * 0.1) { r.acted = true; P.do(r.type === 'low' ? 'jump' : 'duck'); }
    if (r.type === 'block' && eta < 1.1) { r.acted = true; const l = S.player.lane; if (r.blocked.includes(l)) P.goal = ([0, 1, 2].filter(x => !r.blocked.includes(x)).sort((a, b) => Math.abs(a - l) - Math.abs(b - l))[0] - 1) * 0.38; }
  }, 16);
}
export const mode = (page, m, timeout = 20000) => page.waitForFunction(m => document.body.dataset.lage === m, m, { timeout });
export async function newPlayer(page, name) { await page.click('#nySpelare'); await page.fill('#nyNamn', name); await page.click('#nySpara'); await mode(page, 'meny'); }
export const hands = async (page, m) => { await page.waitForTimeout(1300); await page.evaluate(() => { P.up = true; }); await page.waitForFunction(m => m === 'räknar' ? snospurten.calibration.running : document.body.dataset.lage === m, m, { timeout: 8000 }); await page.evaluate(() => { P.up = false; }); };

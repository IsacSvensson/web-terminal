/* Spelets gång: figurens fysik, hinder, poäng, hjärtan och nivåer. Ritar inget gränssnitt självt. */
import { CONFIG } from './config.js';
import { clamp, damp, pick } from './util.js';
import { modeFrom, Planner, freeLane } from './rules.js';
import { Recorder } from './recorder.js';
import { sound } from './sound.js';
import { burst, moveWorld, setTheme, updateTheme, kinds, byType, takeObstacle, giveBack } from './world.js';
import { updateAvatar } from './avatar.js';

export const player = { lane: 1, x: 0, vx: 0, airT: -1, y: 0, duck: 0, duckKey: false, duckCam: false, duckUntil: 0, stumble: 0, lastAir: -9, lastDuck: -9 };
export const game = { mode: null, planner: null, recorder: null, auto: true, byCamera: false, rows: [], time: 0, left: 0, speed: 12, nextZ: 0, level: 1,
  score: 0, streak: 0, best: 0, cleared: 0, total: 0, hearts: 0, heartCount: 0, safeUntil: 0, waiting: false, shake: 0 };
// Kopplas till gränssnittet i main.js
export const on = { score() {}, clear() {}, crash() {}, level() {}, heart() {}, end() {} };

export function jump() { if (player.airT < 0) { player.airT = 0; if (!game.auto) sound.jump(); } }
export function setLane(l) { l = clamp(l, 0, 2); if (l !== player.lane) { player.lane = l; if (!game.auto) sound.step(); } }

/* auto = figuren springer själv bakom menyn */
export function resetRound({ key = 'tid-90-lagom', auto = false, lane = 1, limits = CONFIG.pose.limits } = {}) {
  const g = game;
  g.rows.forEach(r => r.items.forEach(giveBack));
  const mode = modeFrom(key), d = mode.at(0);
  Object.assign(g, { mode, auto, planner: new Planner(), recorder: auto ? null : new Recorder(limits), rows: [], time: 0, left: mode.seconds, speed: d.speed, nextZ: -d.speed * 3.4, level: 1,
    score: 0, streak: 0, best: 0, cleared: 0, total: 0, hearts: mode.hearts, heartCount: 0, safeUntil: 0, waiting: false, shake: 0 });
  Object.assign(player, { lane, airT: -1, duckKey: false, duckCam: false, duckUntil: 0, stumble: 0, lastAir: -9, lastDuck: -9 });
  g.planner.lane = lane;
  setTheme(mode.climb && !auto ? CONFIG.climb.themes[0] : 'skymning');
  on.score();
}

function addRow() {
  const g = game, z = g.nextZ, d = g.mode.at(g.time - z / g.speed);           // svårigheten när hindret når fram
  const row = Object.assign(g.planner.next(d, g.auto), { z, items: [], done: false });
  row.kind = pick(byType(row.type));
  for (const x of row.type === 'block' ? row.blocked.map(l => CONFIG.laneX[l]) : [0]) { const o = takeObstacle(row.kind); o.position.set(x, 0, z); row.items.push(o); }
  g.rows.push(row);
  g.nextZ -= d.speed * row.gapAfter;
}

/* Avgör om spelaren klarade hindret, med tidsmarginal före och efter */
function judge(row) {
  const g = game, passed = row.z / g.speed, { EARLY, LATE } = CONFIG.hit;      // sekunder sedan hindret nådde figuren
  const ok = row.type === 'low' ? g.time - player.lastAir <= EARLY + passed
    : row.type === 'high' ? g.time - player.lastDuck <= EARLY + passed : !row.blocked.includes(player.lane);
  if (!ok && passed < LATE) return;                                           // ge spelaren en liten chans till
  row.done = true;
  if (g.auto) return;
  g.total++;
  g.recorder.judged(row, ok, g.time - passed, g.speed);
  ok ? cleared() : crashed(row);
}
function cleared() {
  const g = game;
  g.cleared++; g.streak++; g.best = Math.max(g.best, g.streak);
  const points = CONFIG.points * (g.streak >= 10 ? 3 : g.streak >= 5 ? 2 : 1); // svit ger mer
  g.score += points;
  sound.score(g.streak); burst(player.x, 0.4, 0.2, 14, ['#ffffff', '#bfe0f5', '#ffd166'], 5);
  on.clear(points);
  if (g.mode.climb && ++g.heartCount >= CONFIG.climb.heartEvery) {
    g.heartCount = 0;
    if (g.hearts < g.mode.hearts) { g.hearts++; sound.heart(); on.heart(); }
  }
  on.score();
}
function crashed(row) {
  const g = game;
  g.streak = 0; g.heartCount = 0; player.stumble = 1; g.shake = 1;
  sound.crash(); burst(player.x, row.type === 'high' ? 1.6 : 0.6, 0, 46, ['#ffffff', '#d9ecf8', '#a9cbe4'], 8);
  // Hindret går sönder i ett snömoln i stället för att glida genom figuren
  (row.type === 'block' ? row.items.filter(o => Math.abs(o.position.x - CONFIG.laneX[player.lane]) < 0.1) : row.items).forEach(o => { o.visible = false; });
  // Direkt efter en krock är man skyddad en stund, så att en miss aldrig kostar två hjärtan
  if (g.mode.climb && g.time > g.safeUntil) { g.hearts--; g.safeUntil = g.time + 1.8; }
  on.crash(); on.score();
}

/* Ett steg i simuleringen */
export function step(dt) {
  const g = game, p = player;
  g.time += dt;
  const d = g.mode.at(g.time); g.speed += (d.speed - g.speed) * damp(1.5, dt);
  if (d.level !== g.level) { g.level = d.level; if (!g.auto) { const t = CONFIG.climb.themes; setTheme(t[Math.floor((d.level - 1) / 2) % t.length]); sound.level(); on.level(d.level); } }
  const dist = g.speed * dt;
  moveWorld(dist, dt); updateTheme(dt);

  for (const r of g.rows) {
    r.z += dist;
    for (const o of r.items) { o.position.z = r.z; if (kinds[o.userData.kind].roll) o.children.forEach(m => { m.rotation.x += dt * (g.speed * 0.25 + 4); }); }
  }
  g.nextZ += dist;
  while (g.nextZ > -CONFIG.viewDistance && (g.auto || -g.nextZ / g.speed < g.left - 0.6)) addRow(); // inget hinder efter att tiden är slut
  if (g.auto) autopilot();

  // Figurens fysik
  if (p.airT >= 0) { p.airT += dt / CONFIG.jump.TIME; p.lastAir = g.time; if (p.airT >= 1) { p.airT = -1; burst(p.x, 0, 0.1, 6, ['#ffffff'], 2.4); } }
  p.y = p.airT >= 0 ? 4 * CONFIG.jump.HEIGHT * p.airT * (1 - p.airT) : 0;
  const ducking = (p.duckKey || p.duckCam || g.time < p.duckUntil) && p.airT < 0; if (ducking) p.lastDuck = g.time;
  p.duck += ((ducking ? 1 : 0) - p.duck) * damp(16, dt);
  const before = p.x; p.x += (CONFIG.laneX[p.lane] - p.x) * damp(11, dt); p.vx = (p.x - before) / dt;
  p.stumble = Math.max(0, p.stumble - dt * 1.5); g.shake = Math.max(0, g.shake - dt * 2.6);

  for (const r of g.rows) if (!r.done && r.z >= 0) judge(r);
  g.recorder?.tick(g.time);
  const cut = g.auto ? 5 : 13;
  while (g.rows[0]?.z > cut) g.rows.shift().items.forEach(giveBack);

  updateAvatar(dt, { x: p.x, y: p.y, vx: p.vx, air: p.airT >= 0 ? Math.sin(Math.PI * p.airT) : 0, duck: p.duck, stumble: p.stumble, cadence: 6.5 + g.speed * 0.42, auto: g.auto || !g.byCamera });

  if (!g.auto) { g.left -= dt; if (g.left <= 0 || (g.mode.climb && g.hearts <= 0)) on.end(); }
}
function autopilot() {
  const r = game.rows.find(r => !r.done); if (!r) return;
  const eta = -r.z / game.speed;
  if (r.type === 'low' && eta < 0.36) jump();
  if (r.type === 'high' && eta < 0.3) player.duckUntil = game.time + 0.45;
}

/* Vad spelaren ska göra härnäst: { cue, left } där left går från 1 till 0, eller null */
export function nextCue() {
  const r = game.rows.find(r => !r.done), eta = r ? -r.z / game.speed : 99;
  if (!r || eta > r.cue) return null;
  let cue = r.type === 'low' ? 'hoppa' : r.type === 'high' ? 'ducka' : 'bra';
  if (r.type === 'block' && r.blocked.includes(player.lane)) cue = freeLane(r.blocked, player.lane) < player.lane ? 'vanster' : 'hoger';
  return { cue, left: clamp(eta / r.cue, 0, 1), now: eta < 0.55 && cue !== 'bra' };
}

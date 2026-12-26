/* Spelets gång: figurens fysik, hinder, poäng, hjärtan och nivåer. Ritar inget gränssnitt självt. */
import { CONFIG } from './config.js';
import { clamp, damp, pick, smooth } from './util.js';
import { modeFrom, Planner, freeLane, withRide, rideBoost } from './rules.js';
import { Recorder } from './recorder.js';
import { sound } from './sound.js';
import { env, burst, moveWorld, setTheme, updateTheme, kinds, byType, takeObstacle, giveBack, setFade } from './world.js';
import { updateAvatar } from './avatar.js';
import { takeStar, giveStar, drawPowers, BALL_Z } from './krafter.js';

export const player = { lane: 1, x: 0, vx: 0, airT: -1, y: 0, duck: 0, duckKey: false, duckCam: false, duckUntil: 0, stumble: 0, lastAir: -9, lastDuck: -9, fly: 0, handAt: [-9, -9] };
export const game = { mode: null, planner: null, recorder: null, auto: true, byCamera: false, rows: [], time: 0, left: 0, speed: 12, nextZ: 0, level: 1,
  score: 0, streak: 0, best: 0, cleared: 0, total: 0, hearts: 0, heartCount: 0, safeUntil: 0, waiting: false, shake: 0, demo: false, stars: [], energy: 0, power: null, ride: null, tally: null };
// Kopplas till gränssnittet i main.js
export const on = { score() {}, clear() {}, crash() {}, level() {}, heart() {}, end() {}, star() {}, ready() {}, power() {}, ride() {} };

export function jump() { if (player.airT < 0 && game.power?.name !== 'flyga') { player.airT = 0; if (!game.auto) sound.jump(); } }
export function setLane(l) { l = clamp(l, 0, 2); if (l !== player.lane) { player.lane = l; if (!game.auto) sound.step(); } }

/* auto = figuren springer själv bakom menyn */
export function resetRound({ key = 'tid-90-lagom', auto = false, demo = false, lane = 1, limits = CONFIG.pose.limits } = {}) {
  const g = game;
  g.rows.forEach(r => r.items.forEach(giveBack));
  g.stars.forEach(s => giveStar(s.mesh));
  const mode = modeFrom(key), d = mode.at(0);
  Object.assign(g, { mode, auto, planner: new Planner(), recorder: auto ? null : new Recorder(limits), rows: [], time: 0, left: mode.seconds, speed: d.speed, nextZ: -d.speed * 3.4, level: 1,
    score: 0, streak: 0, best: 0, cleared: 0, total: 0, hearts: mode.hearts, heartCount: 0, safeUntil: 0, waiting: false, shake: 0, demo, stars: [], energy: 0, power: null, ride: null, tally: { stars: 0, starsTotal: 0, hands: 0, handsTotal: 0, flyga: 0, snoboll: 0, aka: 0, waits: [], rides: [], tries: [], handMiss: [] }, readyAt: 0, calmAt: 0 });
  Object.assign(player, { lane, airT: -1, duckKey: false, duckCam: false, duckUntil: 0, stumble: 0, lastAir: -9, lastDuck: -9, fly: 0, handAt: [-9, -9] });
  g.planner.lane = lane; g.planner.maybe = [lane];
  setTheme(mode.climb && !auto ? env.themes[0] : env.start);
  on.score();
}

function addRow() {
  const g = game, z = g.nextZ, eta = -z / g.speed, base = g.mode.at(g.time + eta), d = g.ride ? withRide(base, rideBoost(g.ride.boost, base.speed, eta)) : base;           // svårigheten när hindret når fram
  const row = Object.assign(g.planner.next(d, g.auto), { z, items: [], done: false });
  row.kind = pick(byType(row.type));
  for (const x of row.type === 'block' ? row.blocked.map(l => CONFIG.laneX[l]) : [0]) { const o = takeObstacle(row.kind); o.position.set(x, 0, z); row.items.push(o); }
  g.rows.push(row);
  if (row.star) for (const i of row.star.side ? [0] : [-1, 0, 1]) {
    const s = { ...row.star, mesh: takeStar(!!row.star.side), z: z - d.speed * (row.gapAfter * 0.45 + i * 0.13), done: false, n: i + 1 };
    g.stars.push(s); g.tally[s.side ? 'handsTotal' : 'starsTotal']++;
  }
  g.nextZ -= d.speed * row.gapAfter;
}

/* Stjärnor tas genom att stå i rätt fil, eller med handen uppsträckt på rätt sida */
function moveStars(dist) {
  const g = game, p = player;
  for (const s of g.stars) {
    s.z += dist;
    const x = CONFIG.laneX[s.lane] + s.side * 0.75; s.mesh.position.set(x, (s.side ? 2.45 : 1.05) + p.fly * 3.4, s.z); s.mesh.rotation.y += dist * 0.25;
    if (s.done || s.z < -0.3) continue;
    const inLane = Math.abs(p.x - CONFIG.laneX[s.lane]) < 1.1, hand = !g.byCamera || g.time - Math.max(...p.handAt) < CONFIG.stars.handTime;   // vilken hand som helst duger
    if (inLane && (!s.side || hand)) {
      s.done = true; s.mesh.visible = false; g.tally[s.side ? 'hands' : 'stars']++;
      const c = CONFIG.stars; g.score += s.side ? c.handPoints : c.points; sound.star(s.side ? 7 : s.n * 2); burst(x, s.mesh.position.y, 0, s.side ? 16 : 6, ['#ffd166', '#fff3c4'], 3);
      if (!g.power && g.energy < c.full) { g.energy = Math.min(c.full, g.energy + (s.side ? c.handEnergy : 1)); if (g.energy >= c.full) { g.readyAt = g.time; g.calmAt = 0; sound.ready(); on.ready(); } }
      on.star(s); on.score();
    } else if (s.z > g.speed * 0.15) { s.done = true; if (s.side && g.byCamera && g.tally.handMiss.length < 20) g.tally.handMiss.push([inLane ? 1 : 0, +Math.min(9, g.time - Math.max(...p.handAt)).toFixed(1)]); }                    // passerad
  }
  while (g.stars[0]?.z > 8) giveStar(g.stars.shift().mesh);
}

/* ---------- Superkrafter ---------- */
export const powerReady = () => !game.auto && !game.power && game.energy >= CONFIG.stars.full;
export function usePower(name) {
  const g = game; if (!powerReady() || (name === 'aka' && g.ride)) return false;
  g.energy = 0; if (name !== 'aka') g.power = { name, t: 0, time: CONFIG.powers[name].time }; g.tally[name]++; g.tally.waits.push(+(g.time - g.readyAt).toFixed(1));
  if (name === 'flyga') player.airT = -1;
  if (name === 'aka') { g.ride = { name: pick(CONFIG.ride.kinds.filter(k => k !== lastRide)), boost: 0, t: 0, top: g.speed }; lastRide = g.ride.name; }
  clearAhead(1.2, 2.2);                                                      // efter den fria banan ska det hända något igen
  sound.power(); burst(player.x, 1, 0, 40, ['#ffd166', '#ffffff', '#8fd0ff'], 7); name === 'aka' ? on.ride(g.ride.name) : on.power(name); on.score();
  return true;
}
/* Tar bort hinder och stjärnor längre bort än from sekunder. Nästa hinder kommer om next sekunder. */
function clearAhead(from, next) {
  const g = game, ahead = x => !x.done && x.z < -g.speed * from;
  g.rows.filter(ahead).forEach(x => x.items.forEach(giveBack)); g.rows = g.rows.filter(x => !ahead(x));
  g.stars.filter(ahead).forEach(x => giveStar(x.mesh)); g.stars = g.stars.filter(x => !ahead(x));
  Object.assign(g.planner, { lane: player.lane, maybe: [player.lane], force: null }); g.nextZ = -g.speed * next;
}

/* Färdmedel: åks tills man kör in i ett hinder. Farten ökar hela tiden och går sedan tillbaka till den vanliga. */
let lastRide = '';
function moveRide(dt, base) {
  const r = game.ride; if (!r) return base;
  r.t += dt; r.boost = rideBoost(r.boost, base.speed, dt); r.top = Math.max(r.top, game.speed);
  return withRide(base, r.boost);
}
function endRide() {
  const g = game, r = g.ride; g.ride = null;
  clearAhead(0.06, Math.max(24, g.speed) / g.speed);   // hindren framför var utplacerade för den höga farten
  game.tally.rides.push([r.name, +r.t.toFixed(1), +r.top.toFixed(1)]); on.ride(null);
}

function runPower(dt) {
  const g = game, w = g.power; if (!w) return;
  w.t += dt;
  for (const r of g.rows) if (!r.done && r.z >= (w.name === 'snoboll' ? BALL_Z : 0)) {
    r.done = true; g.total++;                                          // räknas som klarat men loggas inte som en rörelse
    if (w.name === 'snoboll') { for (const o of r.items) { o.visible = false; burst(o.position.x || player.x, 1, r.z, 26, env.dust, 8); } sound.noise(0.25, 0.6, 1200); }
    cleared();
  }
  if (w.t < w.time) return;
  // Kraften tar slut först när det finns tid att hinna med nästa hinder
  const r = g.rows.find(r => !r.done), eta = r ? -r.z / g.speed : 99;
  if (eta > Math.min(2, withRide(g.mode.at(g.time), g.ride?.boost ?? 0).gap * 0.8)) { g.power = null; on.power(null); }
}

/* Avgör om spelaren klarade hindret, med tidsmarginal före och efter */
function judge(row) {
  const g = game, passed = row.z / g.speed, { EARLY, LATE } = CONFIG.hit;      // sekunder sedan hindret nådde figuren
  const ok = row.type === 'low' ? g.time - player.lastAir <= EARLY + passed
    : row.type === 'high' ? g.time - player.lastDuck <= EARLY + passed : !row.blocked.includes(player.lane);
  if (!ok && passed < LATE) return;                                           // ge spelaren en liten chans till
  row.done = true;
  if (g.auto) return;
  if (!ok && g.ride) {                                                        // färdmedlet tar smällen, sviten och hjärtat är kvar
    g.total++; g.recorder.judged(row, ok, g.time - passed, g.speed); g.safeUntil = g.time + 1.8; g.shake = 0.7; player.stumble = 0.7;
    row.items.forEach(o => { o.visible = false; }); burst(player.x, 0.8, 0, 50, [...env.dust, '#ffd166'], 8); endRide(); sound.lost(); on.score(); return;
  }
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
  sound.crash(); burst(player.x, row.type === 'high' ? 1.6 : 0.6, 0, 46, env.dust, 8);
  // Hindret går sönder i ett moln av snö eller damm i stället för att glida genom figuren
  (row.type === 'block' ? row.items.filter(o => Math.abs(o.position.x - CONFIG.laneX[player.lane]) < 0.1) : row.items).forEach(o => { o.visible = false; });
  // Direkt efter en krock är man skyddad en stund, så att en miss aldrig kostar två hjärtan
  if (g.mode.climb && g.time > g.safeUntil) { g.hearts--; g.safeUntil = g.time + 1.8; }
  on.crash(); on.score();
}

/* Ett steg i simuleringen */
export function step(dt) {
  const g = game, p = player;
  g.time += dt;
  const d = moveRide(dt, g.mode.at(g.time)); g.speed += (d.speed - g.speed) * damp(g.speed > d.speed ? 3 : 1.5, dt);
  if (d.level !== g.level) { g.level = d.level; if (!g.auto) { const t = env.themes; setTheme(t[Math.floor((d.level - 1) / 2) % t.length]); sound.level(); on.level(d.level); } }
  const dist = g.speed * dt;
  moveWorld(dist, dt); updateTheme(dt);

  for (const r of g.rows) {
    r.z += dist;
    for (const o of r.items) { o.position.z = r.z; if (r.type === 'high' && r.z > 0.2 && o.visible) setFade(o, 1 - smooth(0.2, 2.6, r.z)); if (kinds[o.userData.kind].roll) o.children.forEach(m => { m.rotation.x += dt * (g.speed * 0.25 + 4); }); }
  }
  g.nextZ += dist;
  // Fri bana medan barnet gör superkraftens rörelse
  if (powerReady() && g.byCamera && g.time >= g.calmAt) { g.calmAt = g.time + CONFIG.powers.calmEvery; clearAhead(1.2, CONFIG.powers.calm); }
  moveStars(dist);
  while (!g.demo && g.nextZ > -CONFIG.viewDistance && (g.auto || -g.nextZ / g.speed < g.left - 0.6)) addRow(); // inget hinder efter att tiden är slut
  if (g.auto) autopilot();

  // Figurens fysik
  if (p.airT >= 0) { p.airT += dt / CONFIG.jump.TIME; p.lastAir = g.time; if (p.airT >= 1) { p.airT = -1; burst(p.x, 0, 0.1, 6, [env.dust[0]], 2.4); } }
  p.fly += ((g.power?.name === 'flyga' ? 1 : 0) - p.fly) * damp(5, dt); if (p.fly < 0.002) p.fly = 0;
  p.y = (p.airT >= 0 ? 4 * CONFIG.jump.HEIGHT * p.airT * (1 - p.airT) : 0) + p.fly * 3.9;
  const ducking = (p.duckKey || p.duckCam || g.time < p.duckUntil) && p.airT < 0 && p.fly < 0.3; if (ducking) p.lastDuck = g.time;
  p.duck += ((ducking ? 1 : 0) - p.duck) * damp(16, dt);
  const before = p.x; p.x += (CONFIG.laneX[p.lane] - p.x) * damp(11, dt); p.vx = (p.x - before) / dt;
  p.stumble = Math.max(0, p.stumble - dt * 1.5); g.shake = Math.max(0, g.shake - dt * 2.6);

  runPower(dt);
  for (const r of g.rows) if (!r.done && r.z >= 0) judge(r);
  drawPowers(dt, g, p);
  g.recorder?.tick(g.time);
  const cut = g.auto ? 5 : 13;
  while (g.rows[0]?.z > cut) g.rows.shift().items.forEach(giveBack);

  updateAvatar(dt, { x: p.x, y: p.y, vx: p.vx, air: p.airT >= 0 ? Math.sin(Math.PI * p.airT) : 0, duck: p.duck, stumble: p.stumble, fly: p.fly, ride: g.ride?.name, cadence: 6.5 + g.speed * 0.42, auto: g.auto || !g.byCamera });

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
  const s = game.byCamera && game.stars.find(s => !s.done && s.side), se = s ? -s.z / game.speed : 99;
  if (s && se < 1.3 && se < eta) return { id: s, cue: s.side < 0 ? 'handV' : 'handH', left: clamp(se / 1.3, 0, 1), now: se < 0.5 };
  if (game.power) return null;                 // kraften sköter hindren
  if (!r || eta > r.cue) return null;
  let cue = r.type === 'low' ? 'hoppa' : r.type === 'high' ? 'ducka' : 'bra';
  if (r.type === 'block' && r.blocked.includes(player.lane)) cue = freeLane(r.blocked, player.lane, r.prefer) < player.lane ? 'vanster' : 'hoger';
  return { id: r, cue, left: clamp(eta / r.cue, 0, 1), now: eta < 0.55 && cue !== 'bra' };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../public/js/config.js';
import { measure, PoseReader, StandStill, Practice } from '../public/js/reader.js';
import { modeFrom, Planner } from '../public/js/rules.js';
import { Recorder } from '../public/js/recorder.js';

/* En påhittad kropp. up = hur högt kroppen är (i kroppslängder), down = hur djup duckningen är */
function person({ scale = 1, x = 0, up = 0, down = 0, arms = false, noise = 0 } = {}) {
  const H = 0.55 * scale, top = 0.35, a = 4 / 3, r = () => (Math.random() - 0.5) * 2 * noise * H;
  const p = (dx, y) => ({ x: 0.5 - (x - dx) * H / a * 1 + r(), y: top + (y - up) * H + r(), z: 0, visibility: 0.95 });
  const l = Array.from({ length: 33 }, () => p(0, -0.2 + down)), sh = down, hip = 0.38 + down * 0.75, foot = 1;
  Object.assign(l, { 7: p(0.06, -0.22 + sh), 8: p(-0.06, -0.22 + sh), 11: p(0.13, sh), 12: p(-0.13, sh), 15: p(0.2, (arms ? -0.5 : 0.4) + sh), 16: p(-0.2, (arms ? -0.5 : 0.4) + sh),
    23: p(0.08, hip), 24: p(-0.08, hip), 27: p(0.08, foot), 28: p(-0.08, foot) });
  return measure(l, a);
}
const FPS = 30;
function calibrated(scale, limits) {
  const s = new StandStill(); let base; for (let i = 0; i < 200 && !base; i++) base = s.add(person({ scale, noise: 0.003 }), 1 / FPS).base;
  const r = new PoseReader(); r.setBase(base); if (limits) r.setLimits(limits); return r;
}
/* Kör en rörelse över tid och samlar händelser. fn(t) ger kroppens läge. */
function run(r, seconds, fn, scale) {
  const out = { jumps: [], ducks: 0, lanes: [] }; let wasDuck = false;
  for (let i = 0; i < seconds * FPS; i++) { const t = i / FPS, e = r.update(person({ scale, noise: 0.003, ...fn(t) }), 10 + t, 1 / FPS);
    if (e.jumped) out.jumps.push(t); if (e.ducking && !wasDuck) out.ducks++; wasDuck = e.ducking; if (e.laneChanged) out.lanes.push(e.lane); }
  return out;
}
// Riktigt hopp: svikt, luftfärd som en kastbana, svikt vid landningen
const hop = (peak, start = 0.5) => t => { const u = t - start, T = 2 * Math.sqrt(2 * peak / CONFIG.pose.GRAVITY);
  if (u > 0 && u < 0.2) return { down: 0.09 * Math.sin(u / 0.2 * Math.PI) }; if (u >= 0.2 && u < 0.2 + T) { const k = (u - 0.2) / T; return { up: peak * 4 * k * (1 - k) }; }
  if (u >= 0.2 + T && u < 0.45 + T) return { down: 0.14 * Math.sin((u - 0.2 - T) / 0.25 * Math.PI) }; return {}; };

for (const [who, scale] of [['vuxen', 1], ['barn', 0.55]]) {
  test(`${who}: hopp ger precis ett hopp och ingen duckning, även med svikt`, () => {
    for (let i = 0; i < 40; i++) { const o = run(calibrated(scale), 2, hop(0.2), scale); assert.equal(o.jumps.length, 1); assert.equal(o.ducks, 0); }
  });
  test(`${who}: duckning och snabb resning ger inget hopp`, () => {
    for (let i = 0; i < 40; i++) { const o = run(calibrated(scale), 2, t => ({ down: t < 0.4 ? 0 : t < 0.6 ? (t - 0.4) * 1.5 : t < 1 ? 0.3 : Math.max(0, 0.3 - (t - 1) * 2.2) }), scale); assert.equal(o.ducks, 1); assert.equal(o.jumps.length, 0); }
  });
  test(`${who}: steg i sidled byter fil en gång, ett litet steg gör det inte`, () => {
    assert.deepEqual(run(calibrated(scale), 2, t => ({ x: Math.min(0, -(t - 0.5) * 1.2) < -0.38 ? -0.38 : Math.min(0, -(t - 0.5) * 1.2) }), scale).lanes, [0]);
    assert.deepEqual(run(calibrated(scale), 2, () => ({ x: 0.12 }), scale).lanes, []);
  });
  test(`${who}: att lyfta armarna eller ställa sig på tå är inget hopp`, () => {
    assert.equal(run(calibrated(scale), 2, t => ({ arms: t > 0.5 }), scale).jumps.length, 0);
    assert.equal(run(calibrated(scale), 2, t => ({ up: t > 0.5 ? Math.min(0.06, (t - 0.5) * 0.3) : 0 }), scale).jumps.length, 0);
  });
}
test('hoppet känns igen tidigare än när gränsen passeras', () => {
  const at = g => { let s = 0; for (let i = 0; i < 60; i++) { const r = calibrated(1); s += run(r, 2, hop(0.2, 0.5 + i / 60 / FPS)).jumps[0] - i / 60 / FPS; } return s / 60; };
  const fast = at(); const keep = CONFIG.pose.EARLY_SPEED; CONFIG.pose.EARLY_SPEED = 99; const slow = at(); CONFIG.pose.EARLY_SPEED = keep;
  console.log(`   tidigare igenkänning: ${Math.round((slow - fast) * 1000)} ms`); assert.ok(slow - fast > 0.025);
});
test('övningen sätter gränser som barnet klarar', () => {
  const r = calibrated(0.55), p = new Practice(r.base); let t = 0, done; const feed = (sec, fn) => { for (let i = 0; i < sec * FPS && !done; i++, t += 1 / FPS) done = p.add(person({ scale: 0.55, noise: 0.003, ...fn(i / FPS) }), 1 / FPS).done; };
  feed(1.6, hop(0.11)); feed(1.6, hop(0.10)); feed(1.5, u => ({ down: u < 0.8 ? Math.min(0.24, u) : Math.max(0, 0.24 - (u - 0.8)) })); feed(1.2, u => ({ x: Math.max(-0.3, -u) })); feed(1.5, u => ({ x: Math.min(0.32, -0.3 + u) })); feed(1.5, u => ({ x: Math.max(0, 0.32 - u) }));
  assert.ok(done, 'övningen blev inte klar, steg ' + p.step); const l = p.limits();
  assert.ok(l.jump < 0.07 && l.jump >= 0.05, `hopp ${l.jump}`); assert.ok(l.duck > 0.09 && l.duck < 0.16); assert.ok(l.lane < 0.2);
  const low = calibrated(0.55, l), std = calibrated(0.55);
  assert.equal(run(low, 2, hop(0.10), 0.55).jumps.length, 1); assert.equal(run(std, 2, hop(0.08), 0.55).jumps.length, 0);
});
test('övningen fastnar aldrig', () => { const r = calibrated(1), p = new Practice(r.base); let n = 0; while (!p.add(person(), 0.1).done) if (n++ > 2000) assert.fail(); assert.deepEqual(p.limits(), CONFIG.pose.limits); });

test('Fjälltoppen blir svårare men aldrig omöjlig', () => {
  const m = modeFrom('fjall'); let last = m.at(0); assert.equal(last.level, 1);
  for (let t = 0; t < 1800; t += 30) { const d = m.at(t); assert.ok(d.speed >= last.speed && d.gap <= last.gap && d.cue <= last.cue); assert.ok(d.gap >= 1.45 && d.speed <= 16 && d.cue >= 1.2 && (!d.combo || d.comboGap >= 1.15)); last = d; }
  assert.equal(m.at(59).combo, 0); assert.ok(m.at(61).combo > 0);
});
test('banan är alltid möjlig att klara', () => {
  for (const key of ['fjall', 'tid-90-snabbt']) { const m = modeFrom(key), p = new Planner(); let lane = 1, a, b;
    for (let i = 0; i < 20000; i++) { const forced = p.force, r = p.next(m.at(i / 20)), free = [0, 1, 2].filter(l => !r.blocked.includes(l));
      assert.ok(free.length >= 1 && new Set(r.blocked).size === r.blocked.length); assert.ok(free.some(l => Math.abs(l - lane) <= 1)); if (r.type === 'block') lane = p.lane;
      if (!forced) assert.ok(!(r.type === a && a === b)); b = a; a = r.type; } }
});
test('loggen förklarar varför ett hinder missades', () => {
  const lim = CONFIG.pose.limits, make = (type, fn, ok = false, blocked = []) => { const r = new Recorder(lim); for (let i = 0; i < 90; i++) { const t = i / FPS, s = fn(t - 1.5); r.sample(t, s.rise ?? 0, s.offset ?? 0, s.lane ?? 1); } r.judged({ type, kind: 'log', level: 1, blocked }, ok, 1.5, 12); return r.finish()[0]; };
  const bump = (at, h) => t => ({ rise: Math.abs(t - at) < 0.2 ? h * (1 - Math.abs(t - at) / 0.2) : 0 });
  assert.equal(make('low', bump(-0.1, 0.09)).why, 'lag'); assert.equal(make('low', bump(0.3, 0.2)).why, 'sen'); assert.equal(make('low', bump(-0.8, 0.2)).why, 'tidig'); assert.equal(make('low', () => ({})).why, 'ingen');
  assert.equal(make('high', bump(0.3, -0.25)).why, 'sen'); assert.equal(make('block', () => ({}), false, [1]).why, 'ingen'); assert.equal(make('block', t => ({ lane: t > 0.2 ? 2 : 1 }), false, [1]).why, 'sen');
  const good = make('low', bump(-0.1, 0.2), true); assert.equal(good.why, null); assert.equal(good.curve, null); assert.ok(Math.abs(good.actionMs + 100) < 40);
  assert.ok(JSON.stringify(make('low', bump(0.3, 0.2)).curve).length < 1200);
});

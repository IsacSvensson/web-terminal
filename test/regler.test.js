import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../public/js/config.js';
import { measure, PoseReader, PowerReader, StandStill, Practice } from '../public/js/reader.js';
import { modeFrom, Planner, freeLane, withRide, rideBoost } from '../public/js/rules.js';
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

test('banan drar inte åt något håll', () => {
  for (const key of ['fjall', 'tid-90-lagom', 'tid-90-snabbt']) { const m = modeFrom(key), p = new Planner(), n = [0, 0, 0]; let lane = 1, total = 0;
    for (let i = 0; i < 30000; i++) { const r = p.next(m.at(i % 400)); if (r.type === 'block') { if (r.blocked.includes(lane)) lane = freeLane(r.blocked, lane, r.prefer); n[lane]++; total++; } if (r.star && !r.star.side) lane = r.star.lane; }
    const share = n.map(v => v / total); console.log(`   ${key}: vänster ${Math.round(share[0] * 100)} %, höger ${Math.round(share[2] * 100)} %`); assert.ok(Math.abs(share[0] - share[2]) < 0.03); assert.ok(share[2] > 0.2); }
});
test('nästa hinder går att klara i ett steg, med eller utan stjärnorna', () => {
  for (const key of ['fjall', 'tid-90-lugnt']) { const m = modeFrom(key), p = new Planner(); let stars = 0, hands = 0;
    for (let i = 0; i < 20000; i++) { const from = [...p.maybe], forced = p.force, r = p.next(m.at(i % 500)); const free = [0, 1, 2].filter(l => !r.blocked.includes(l)); for (const l of from) assert.ok(free.some(f => Math.abs(f - l) <= 1), `${from} ${r.blocked}`);
      if (r.star) { r.star.side ? hands++ : stars++; if (r.star.side) assert.ok(r.gapAfter >= 2); assert.equal(p.force, null); } } assert.ok(stars > 1000 && hands > 200); }
});
/* Kropp med armar och knän */
function figure({ scale = 1, arms = 'ner', knee = 0, up = 0, down = 0, lift = 0.2, legs = true, swing = 0 } = {}) {
  const H = 0.55 * scale, a = 4 / 3, r = () => (Math.random() - 0.5) * 0.008 * H, p = (dx, y) => ({ x: 0.5 + dx * H / a + r(), y: 0.35 + (y - up) * H + r(), visibility: 0.95 }), d = down, l = Array.from({ length: 33 }, () => p(0, -0.2 + d));
  const w = { ner: [0.2, 0.4], flyga: [0.45, 0.02], aka: [0.07, -0.27], uppe: [0.18, -0.45], vh: null }[arms], hip = 0.38 + d * 0.75;
  Object.assign(l, { 7: p(0.06, -0.22 + d), 8: p(-0.06, -0.22 + d), 11: p(0.13, d), 12: p(-0.13, d), 15: w ? p(w[0], w[1] + d) : p(0.2, -0.4), 16: w ? p(-w[0], w[1] + d) : p(-0.2, 0.4), 23: p(0.08, hip), 24: p(-0.08, hip), 25: p(0.08, 0.68 + d * 0.3 - (knee < 0 ? lift : 0)), 26: p(-0.08, 0.68 + d * 0.3 - (knee > 0 ? lift : 0)), 27: p(0.08, 1), 28: p(-0.08, 1) });
  if (!legs) for (const i of [25, 26, 27, 28]) l[i].visibility = 0.1; if (swing) { l[15].y -= swing * H; l[16].y += swing * H; }
  return measure(l, a);
}
for (const scale of [1, 0.5]) test(`superkrafter känns igen, kroppsstorlek ${scale}`, () => {
  const go = (fn, sec = 2) => { const r = new PowerReader(); for (let t = 0; t < sec; t += 1 / 30) { const f = r.update(figure({ scale, ...fn(t) }), 1 / 30); if (f) return f; } return null; };
  assert.equal(go(() => ({ arms: 'flyga' })), 'flyga'); assert.equal(go(() => ({ arms: 'aka' })), 'aka'); assert.equal(go(t => ({ knee: Math.sin(t * 9) > 0.2 ? 1 : Math.sin(t * 9) < -0.2 ? -1 : 0 })), 'snoboll');
  assert.equal(go(() => ({})), null); assert.equal(go(() => ({ arms: 'uppe' })), null); assert.equal(go(() => ({ arms: 'vh' })), null); assert.equal(go(t => ({ down: t < 1 ? 0.3 : 0 })), null); assert.equal(go(t => ({ up: Math.max(0, 0.2 * Math.sin(t * 6)) })), null);
  assert.equal(go(t => ({ arms: t % 0.8 < 0.4 ? 'flyga' : 'ner' })), null, 'kort svep med armarna'); assert.deepEqual(figure({ scale, arms: 'vh' }).hands, [true, false]); assert.deepEqual(figure({ scale }).hands, [false, false]);
});

test('färdmedel: farten ökar snabbare än vanligt men banan går alltid att klara', () => {
  const m = modeFrom('fjall'), c = CONFIG.ride;
  assert.ok(c.accel > 4 * CONFIG.climb.speed.step / CONFIG.climb.levelTime);
  for (const t of [0, 100, 600]) { const base = m.at(t); let b = 0, last = base.speed; for (let s = 0; s < 200; s++) { b = rideBoost(b, base.speed, 1); const d = withRide(base, b); assert.ok(d.speed >= last && d.speed <= c.maxSpeed + 1e-9); assert.ok(d.gap >= c.minGap - 1e-9 && d.gap <= base.gap); assert.ok(!base.combo || d.comboGap >= c.minCombo - 1e-9); last = d.speed; } assert.equal(last, c.maxSpeed); }
  assert.equal(withRide(m.at(50), 0).speed, m.at(50).speed);
});

test('superkrafter: små steg, dolda knän och otydliga bilder räcker, men inte vanliga rörelser', () => {
  const go = (fn, sec = 3) => { const r = new PowerReader(); let n = 0; for (let t = 0; t < sec; t += 1 / 20) { const f = r.update(figure({ scale: 0.6, ...fn(t, n++) }), 1 / 20); if (f) return f; } return null; }, run = t => (Math.sin(t * 9) > 0 ? 1 : -1);
  assert.equal(go(t => ({ knee: run(t), lift: 0.07 })), 'snoboll', 'låga knän');
  assert.equal(go(t => ({ legs: false, swing: 0.1 * run(t) })), 'snoboll', 'armarna pendlar när knäna inte syns');
  for (const arms of ['flyga', 'aka']) assert.equal(go((t, n) => ({ arms: n % 5 === 4 ? 'ner' : arms })), arms, 'var femte bild otydlig');
  assert.equal(go(t => ({ knee: t < 0.3 ? 1 : t < 0.6 ? -1 : 0, lift: 0.1 })), null, 'ett kliv åt sidan');
  assert.equal(go(() => ({ legs: false })), null); assert.equal(go(t => ({ knee: run(t), lift: 0.015 })), null, 'stå och gunga');
  const r = new PowerReader(); for (let i = 0; i < 400; i++) r.update(figure({}), 1 / 30); const s = r.summary(null); assert.equal(s.used, null); assert.equal(s.legs, 1); assert.ok(JSON.stringify(s).length < 3000);
});

test('normalläget rättas när barnet har flyttat sig efter kalibreringen', () => {
  const run = (off, plan) => { const r = new PoseReader(); r.setBase({ x: 0.5, y: 0.35, hipY: 0.55, body: 0.6, hips: true, feet: true, aspect: 4 / 3 }); const out = []; let t = 0;
    for (const [sec, fn] of plan) for (let s = 0; s < sec; s += 1 / 14, t += 1 / 14) { const h = off + fn(s); const m = { x: 0.5, y: 0.35 - h * 0.6, hipY: 0.55 - h * 0.6, body: 0.6, hips: true, feet: true, aspect: 4 / 3 }; const x = r.update(m, t, 1 / 14); out.push({ t, ...x }); } return { r, out }; };
  const still = () => 0, hop = s => Math.max(0, 0.2 * Math.sin(s * 7)), n = o => o.filter(x => x.jumped).length;
  for (const off of [-0.14, 0.16, -0.2, 0.285]) { const { r, out } = run(off, [[2.5, still], [0.45, hop], [0.6, still]]); assert.ok(Math.abs(r.rise) < 0.03, `${off}: ${r.rise}`); assert.equal(n(out.filter(x => x.t > 2.4)), 1, 'hoppet räknas'); assert.equal(r.rebased, 1); }
  const deep = run(0, [[2, still], [2.5, () => -0.4], [0.5, still]]); assert.ok(deep.out.filter(x => x.t > 2.3 && x.t < 4.4).every(x => x.ducking), 'djup duckning hålls'); assert.equal(deep.r.rebased, 0); assert.equal(n(deep.out), 0);
});

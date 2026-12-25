/* Färdmedel: startas med händerna på huvudet, farten ökar, krocken tar färdmedlet och farten går tillbaka. */
import assert from 'node:assert/strict';
import { start, mode } from './lib.mjs';
const t = await start(), { page } = t, ev = f => page.evaluate(f), dir = process.env.BILDER, shot = n => dir && page.screenshot({ path: `${dir}/${n}.png` });
if (dir) await page.setViewportSize({ width: 1100, height: 700 });
try {
  await page.click('#gast'); await page.click('#startKamera'); await mode(page, 'kalibrering'); await page.click('#kalibrera'); await mode(page, 'spel'); await ev(() => { P.play = true; });
  const load = () => ev(() => { const g = snospurten.game; g.energy = 15; g.readyAt = g.time; P.power = 'aka'; }), gaps = ev(() => new Promise(r => { const seen = []; let last = null; const i = setInterval(() => { const g = snospurten.game, d = g.rows.filter(x => x.done).at(-1); if (d && d !== last) { if (last) seen.push(+(g.time - window.at).toFixed(2)); last = d; window.at = g.time; } if (window.stopp) { clearInterval(i); r(seen); } }, 5); }));
  await load(); await page.waitForFunction(() => snospurten.game.ride, null, { timeout: 8000 }); const v0 = await ev(() => snospurten.game.speed); assert.equal(await ev(() => snospurten.game.energy), 0);
  await ev(() => { snospurten.game.ride.boost = 8; }); await page.waitForTimeout(14000); const mid = await ev(() => ({ ride: snospurten.game.ride?.name, speed: snospurten.game.speed, bas: snospurten.game.mode.at(snospurten.game.time).speed, klarade: snospurten.game.cleared, av: snospurten.game.total })); console.log('efter 14 s', v0, mid); assert.ok(mid.ride && mid.speed > v0 + 8.5);
  // Flyga på färdmedlet: kraften ska ta slut och färdmedlet vara kvar
  await ev(() => { snospurten.game.energy = 15; P.power = 'flyga'; }); await page.waitForFunction(() => snospurten.game.power); await page.waitForTimeout(600); await shot('flyg-pa-fard'); await page.waitForFunction(() => !snospurten.game.power, null, { timeout: 12000 }); assert.ok(await ev(() => !!snospurten.game.ride));
  await ev(() => { window.stopp = true; }); const g = await gaps; console.log('sekunder mellan hindren', g.join(' ')); assert.ok(Math.min(...g) > 0.75);
  const h = await ev(() => { P.play = false; P.power = null; return { hearts: snospurten.game.hearts, streak: snospurten.game.streak }; }); await page.waitForFunction(() => !snospurten.game.ride, null, { timeout: 15000 }); assert.equal(await ev(() => snospurten.game.hearts), h.hearts); await page.waitForTimeout(150); await shot('tappad');
  const next = await ev(() => -snospurten.game.rows.find(r => !r.done).z / snospurten.game.speed); console.log('nästa hinder efter krock, s', next); assert.ok(next > 0.8 && next < 5);
  await page.waitForTimeout(2300); const end = await ev(() => [snospurten.game.speed, snospurten.game.mode.at(snospurten.game.time).speed]); console.log('fart efter krock', end); assert.ok(Math.abs(end[0] - end[1]) < 0.8);
  console.log('logg', await ev(() => JSON.stringify(snospurten.game.tally.rides)));
  if (dir) { await ev(() => { snospurten.game.safeUntil = 1e9; }); for (const k of ['skateboard', 'hoverboard', 'kickbike', 'cykel', 'inlines']) { await page.evaluate(k => { snospurten.game.ride = { name: k, boost: 2, t: 0, top: 0 }; snospurten.CONFIG.hit.LATE = 99; }, k); await page.waitForTimeout(1300); await shot(k); } }
  assert.deepEqual(t.log, []); console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; await shot('fel'); } finally { await t.close(); }

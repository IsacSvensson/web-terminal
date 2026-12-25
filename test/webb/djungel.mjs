/* Djungelmiljön: väljs i menyn, sparas, har bara egna hinder och går att spela med kameran. */
import assert from 'node:assert/strict';
import { start, mode } from './lib.mjs';
const t = await start(), { page } = t, ev = f => page.evaluate(f), dir = process.env.BILDER, shot = n => dir && page.screenshot({ path: `${dir}/${n}.png` });
if (dir) await page.setViewportSize({ width: 1100, height: 700 });
const own = ['rot', 'bumlingar', 'pelare', 'portal', 'lianer', 'totem', 'stenhuvud', 'tempelmur'], kinds = () => ev(() => snospurten.game.rows.map(r => r.kind));
try {
  await page.click('#gast'); assert.ok(!(await kinds()).some(k => own.includes(k))); await page.click('label:has(> [value=djungel])'); await page.waitForTimeout(700); assert.ok((await kinds()).every(k => own.includes(k))); await shot('meny');
  await page.reload(); await page.click('#gast'); assert.equal(await ev(() => snospurten.env.name), 'djungel'); console.log('valet är sparat');
  await page.click('#startKamera'); await mode(page, 'kalibrering'); await page.click('#kalibrera'); await mode(page, 'spel'); await ev(() => { P.play = true; window.seen = new Set(); setInterval(() => snospurten.game.rows.forEach(r => seen.add(r.kind)), 100); });
  await page.waitForFunction(() => snospurten.game.total >= 5, null, { timeout: 40000 }); console.log('klarade', await ev(() => [snospurten.game.cleared, snospurten.game.total])); assert.ok(await ev(() => snospurten.game.cleared >= 4));
  await ev(() => { snospurten.game.energy = 15; snospurten.game.readyAt = snospurten.game.time; P.power = 'snoboll'; }); await page.waitForFunction(() => snospurten.game.power, null, { timeout: 8000 }); assert.equal(await page.textContent('#aktiv span'), 'Jättebumling'); await page.waitForTimeout(900); await shot('bumling');
  for (const [i, n] of ['djungel', 'solnedgang', 'djungelnatt', 'guldstaden'].entries()) { if (!dir && i > 1) break; await page.evaluate(i => { snospurten.game.time = i * 60 + 1; snospurten.game.hearts = 3; snospurten.game.safeUntil = 1e9; }, i); await page.waitForTimeout(5200); await shot(n); }
  const seen = await ev(() => [...window.seen]); console.log('hinder', seen.join(' ')); assert.ok(seen.every(k => own.includes(k)));
  if (dir) for (const k of own) { await page.waitForFunction(k => snospurten.game.rows.some(r => r.kind === k && r.z > -9 && r.z < -4), k, { timeout: 9000, polling: 15 }).then(() => shot('h-' + k), () => console.log('ingen bild av', k)); }
  await page.keyboard.press('Escape'); await page.click('#pausMeny'); await page.click('label:has(> [value=vinter])'); assert.ok(!(await kinds()).some(k => own.includes(k))); await page.waitForTimeout(600); await shot('vinter');
  assert.deepEqual(t.outside, []); assert.deepEqual(t.log, []); console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; await shot('fel'); } finally { await t.close(); }

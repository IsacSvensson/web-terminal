/* Riktig kameraöppning med två låtsaskameror, skärmlåset och portarna som tonas bort. Kräver posemodellen. */
import assert from 'node:assert/strict';
import { start, mode } from './lib.mjs';
const t = await start({ body: false, args: ['--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream'] }), { page } = t, ev = f => page.evaluate(f);
try {
  await page.waitForSelector('#gast:not([hidden])'); await ev(() => { window.lås = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { lås++; return { released: false, release: async () => { lås--; } }; } } }); });
  await page.click('#gast'); await page.click('#startKamera'); await mode(page, 'kalibrering', 50000); await page.waitForSelector('#kameraRad:not([hidden])'); assert.equal(await page.locator('#kameraVal option').count(), 2); assert.equal(await ev(() => lås), 1);
  const id = () => ev(() => snospurten.tracker.stream?.getVideoTracks()[0].getSettings().deviceId), first = await id(); await page.selectOption('#kameraVal', { index: await ev(() => 1 - document.querySelector('#kameraVal').selectedIndex) }); await page.waitForFunction(f => { const s = snospurten.tracker.stream; return s && s.getVideoTracks()[0].getSettings().deviceId !== f; }, first); assert.equal(await page.inputValue('#kameraVal'), await id()); console.log('kameran byttes');
  await ev(() => localStorage.setItem('snospurten.kameraId', 'finns-inte')); await page.click('#kalTillbaka'); await page.click('#startKamera'); await mode(page, 'kalibrering'); assert.ok(await id()); console.log('urkopplad kamera ger standardkameran');
  await page.click('#kalTillbaka'); await page.waitForFunction(() => lås === 0); console.log('skärmen får släckas i menyn');
  await page.click('#startTangent'); await mode(page, 'spel'); await ev(() => { snospurten.game.safeUntil = 1e9; });
  const seen = await page.waitForFunction(() => { const r = snospurten.game.rows.find(r => r.type === 'high' && r.z > 1.2 && r.z < 6); if (r) { window.gate ??= r.items[0].userData.fade.map(m => m.opacity); return r.z > 2.7 ? { mitt: gate, synlig: r.items[0].visible, z: r.z } : null; } }, null, { timeout: 40000, polling: 10 }); console.log('port', JSON.stringify(await seen.jsonValue())); assert.equal((await seen.jsonValue()).synlig, false);
  console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; } finally { await t.close(); }

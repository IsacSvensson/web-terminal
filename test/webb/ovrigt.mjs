/* Tangentbord, server som är nere, paus, gäst, omkalibrering, felmeddelanden och föräldrasidan. */
import assert from 'node:assert/strict';
import { start, mode, newPlayer, hands } from './lib.mjs';
const t = await start({ w: 1000, h: 700 }), { page } = t; const dir = process.env.BILDER, shot = n => dir && page.screenshot({ path: `${dir}/${n}.png` });
try {
  await page.waitForSelector('#nySpelare'); await newPlayer(page, '<b>Uggla</b>'); assert.equal(await page.textContent('#menyNamn'), 'Hej <b>Uggla</b>!'); await shot('meny');
  await page.click('input[value=tid]'); await page.click('input[name=tid][value="60"]'); await page.click('input[value=snabbt]'); await page.click('#startTangent'); await mode(page, 'spel');
  await page.waitForFunction(() => snospurten.game.total >= 1, null, { timeout: 15000 }); await page.keyboard.press('Escape'); await mode(page, 'paus'); const a = await page.evaluate(() => snospurten.game.time); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => snospurten.game.time), a);
  // Servern försvinner: rundan hamnar i kön och skickas senare
  await page.route('**/api/rounds', r => r.abort()); await page.click('#fortsatt'); await page.evaluate(() => { snospurten.game.left = 0.2; }); await mode(page, 'slut'); await page.waitForSelector('#placering:not([hidden])'); assert.match(await page.textContent('#placering'), /så fort den är tillbaka/);
  assert.equal(t.db.raw.prepare('SELECT count(*) n FROM rounds').get().n, 0); await page.unroute('**/api/rounds'); await page.reload(); await page.waitForFunction(() => localStorage.getItem('snospurten.ko') === null); assert.equal(t.db.raw.prepare('SELECT count(*) n FROM rounds').get().n, 1); console.log('kön skickades när servern kom tillbaka');
  // Gäst med kamera: ingen övning, inget sparas. Kalibrera om mitt i rundan.
  await page.click('#gast'); await page.click('#startKamera'); await mode(page, 'kalibrering'); await page.click('#kalibrera'); await mode(page, 'spel'); await page.waitForTimeout(2500);
  const before = await page.evaluate(() => snospurten.game.time); await page.keyboard.press('c'); await mode(page, 'kalibrering'); await mode(page, 'spel'); assert.ok(await page.evaluate(() => snospurten.game.time) - before < 1.5); console.log('omkalibrering fortsätter samma runda');
  await page.evaluate(() => { P.on = false; }); await page.waitForFunction(() => snospurten.game.waiting); assert.equal(await page.textContent('#stort'), 'Kliv in i bild'); await page.evaluate(() => { P.on = true; }); await page.waitForFunction(() => !snospurten.game.waiting);
  await page.keyboard.press('Escape'); await page.click('#pausMeny'); await mode(page, 'meny'); assert.equal(await page.evaluate(() => snospurten.tracker.stream), null); assert.equal(t.db.raw.prepare('SELECT count(*) n FROM rounds').get().n, 1);
  // Nekad kamera
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotAllowedError'); }; }); await page.click('#startKamera'); await page.waitForSelector('#menyFel:not([hidden])'); assert.match(await page.textContent('#menyFel'), /inte tillåten/);
  // Föräldrasidan med påhittade rundor
  const id = t.db.profiles()[0].id, now = Date.now(), R = Math.random;
  for (let i = 0; i < 14; i++) { const obstacles = Array.from({ length: 24 }, (_, n) => { const type = ['low', 'high', 'block'][n % 3], ok = R() < 0.55 + i * 0.03, need = type === 'low' ? 0.12 : type === 'high' ? 0.15 : 0.25, peak = ok ? need * (1.05 + R()) : need * (0.4 + R() * 0.55); return { at: n * 2.5, type, kind: 'log', speed: 9, level: 1 + (n >> 3), ok, why: ok ? null : type === 'block' ? 'sen' : 'lag', actionMs: 0, peak, need, curve: null }; }), cleared = obstacles.filter(o => o.ok).length;
    t.db.addRound({ id: crypto.randomUUID(), profileId: id, startedAt: now - i * 5e7, mode: 'fjall', input: 'kamera', score: cleared * 10, cleared, total: 24, streak: 5, level: 3, seconds: 65, finished: true, meta: { trackFps: 27.4, renderFps: 59.8 }, obstacles }); }
  await page.goto(t.url + '/foralder'); await page.waitForSelector('#prickar circle'); assert.match(await page.textContent('#rad'), /sänka gränsen/); await page.evaluate(() => scrollTo(0, 0)); dir && await page.screenshot({ path: `${dir}/foralder.png`, fullPage: true });
  await page.fill('#gJump', '7.5'); await page.click('text=Spara gränser'); await page.waitForSelector('#besked:not([hidden])'); assert.equal(t.db.profiles()[0].limits.jump, 0.075); await page.click('text=Gör övningen igen'); await page.waitForFunction(() => /Övningen/.test(document.querySelector('#besked').textContent)); assert.equal(t.db.profiles()[0].limits, null);
  await page.setViewportSize({ width: 390, height: 800 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sidan går att rulla i sidled'); dir && await page.screenshot({ path: `${dir}/foralder-smal.png`, fullPage: true });
  await page.click('#tabort'); await page.click('#dialogJa'); await page.waitForFunction(() => /inga spelare/.test(document.querySelector('#besked').textContent)); assert.equal(t.db.profiles().length, 0);
  assert.deepEqual(t.outside, []); console.log('logg:', t.log); console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; await shot('fel'); } finally { await t.close(); }

/* Stjärnor, superkrafter med riktiga ställningar, nedräkning efter paus och att turas om. */
import assert from 'node:assert/strict';
import { start, mode, newPlayer, hands } from './lib.mjs';
const t = await start(), { page } = t, ev = f => page.evaluate(f), dir = process.env.BILDER, shot = n => dir && page.screenshot({ path: `${dir}/${n}.png` });
if (dir) await page.setViewportSize({ width: 1100, height: 700 });
try {
  await page.waitForSelector('#nySpelare'); await newPlayer(page, 'Räven'); await page.click('#byt'); await newPlayer(page, 'Ugglan');
  await page.click('#turval label:has-text("Räven")'); await ev(() => { P.play = true; }); await page.click('#startKamera'); await mode(page, 'kalibrering'); await page.click('#kalibrera');
  await page.waitForFunction(() => snospurten.calibration.practice); await page.waitForTimeout(900); await shot('ovning'); await mode(page, 'spel', 30000);
  // Flyg och snöboll
  const load = () => ev(() => { const g = snospurten.game; g.energy = 15; g.readyAt = g.time; P.power = null; window.before = { hearts: g.hearts, total: g.total }; });
  for (const name of ['flyga', 'snoboll']) {
    await load(); await page.waitForTimeout(400); await shot('redo'); await page.evaluate(n => { P.power = n; }, name); await page.waitForFunction(n => snospurten.game.power?.name === n, name, { timeout: 8000 }); await page.waitForTimeout(1800); await shot(name);
    await page.waitForFunction(() => !snospurten.game.power, null, { timeout: 12000 }); const s = await ev(() => ({ hearts: snospurten.game.hearts, plus: snospurten.game.total - before.total, eta: -snospurten.game.rows.find(r => !r.done).z / snospurten.game.speed })); console.log(name, s); assert.ok(s.plus >= 1 && s.eta > 1); assert.equal(s.hearts, 3);
  }
  // Kraften är redo men barnet gör ingenting: fri bana, och försöket hamnar i loggen
  await load(); await page.waitForTimeout(300); const free = await ev(() => { const z = snospurten.game.rows.filter(r => !r.done).map(r => -r.z / snospurten.game.speed).filter(s => s > 1.3); return Math.min(...z); }); console.log('fri bana, s', free); assert.ok(free > 3.5);
  assert.deepEqual(await ev(() => snospurten.game.tally.tries.map(x => x.used)), ['flyga', 'snoboll']);
  console.log('logg', await ev(() => JSON.stringify(snospurten.game.tally)));
  // Paus i vänster fil, tillbaka i mitten: figuren ska stå i mitten och tiden vänta på 3-2-1
  await ev(() => { P.play = false; P.goal = -0.38; snospurten.game.hearts = 3; snospurten.game.safeUntil = 1e9; }); await page.waitForFunction(() => snospurten.player.lane === 0); await page.keyboard.press('Escape'); await ev(() => { P.goal = 0; }); await page.waitForFunction(() => snospurten.reader.lane === 1);
  const a = await ev(() => snospurten.game.time); await page.click('#fortsatt'); await page.waitForTimeout(1500); assert.equal(await ev(() => snospurten.game.time), a); assert.equal(await ev(() => snospurten.player.lane), 1); assert.match(await page.textContent('#stort'), /^[123]$/); await page.waitForFunction(a => snospurten.game.time > a, a); console.log('nedräkning och rätt fil efter paus');
  await ev(() => { P.on = false; }); await page.waitForFunction(() => snospurten.game.waiting); await ev(() => { P.on = true; }); await page.waitForFunction(() => snospurten.counting > 0);
  await page.waitForFunction(() => snospurten.counting === 0);
  // Turas om
  await ev(() => { snospurten.game.hearts = 0; }); await mode(page, 'slut'); assert.equal(await page.textContent('#igen'), 'Nästa: Räven'); await shot('slut'); await hands(page, 'kalibrering'); assert.equal(await ev(() => snospurten.who.name), 'Räven'); assert.ok(await ev(() => !!snospurten.tracker.stream)); await ev(() => { P.play = true; }); await mode(page, 'spel', 30000); console.log('nästa spelare utan att röra datorn');
  assert.deepEqual(t.outside, []); assert.deepEqual(t.log, []); console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; await shot('fel'); } finally { await t.close(); }

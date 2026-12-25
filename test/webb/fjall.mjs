/* Hela vägen: ny spelare, övning, Fjälltoppen till hög nivå, miss tills hjärtana är slut, topplista och logg. */
import assert from 'node:assert/strict';
import { start, mode, newPlayer, hands } from './lib.mjs';
const t = await start({ url: process.env.URL }), { page } = t;
try {
  await page.waitForSelector('#nySpelare'); await newPlayer(page, 'Räven');
  await page.evaluate(() => { P.jump = 0.12; P.play = true; snospurten.CONFIG.climb.levelTime = 7; });  // ett barn som hoppar lågt, snabba nivåer
  await page.click('#startKamera'); await mode(page, 'kalibrering'); await hands(page, 'räknar'); await mode(page, 'spel', 40000);
  const limits = await page.evaluate(() => snospurten.who.limits); console.log('gränser efter övningen', limits); assert.ok(limits.jump < 0.09 && limits.duck > 0.12 && limits.duck < 0.2 && limits.lane < 0.25);
  await page.waitForFunction(() => snospurten.game.level >= 6 || document.body.dataset.lage === 'slut', null, { timeout: 60000 });
  const mid = await page.evaluate(() => ({ level: snospurten.game.level, cleared: snospurten.game.cleared, total: snospurten.game.total, hearts: snospurten.game.hearts, jumps: snospurten.reader.jumps, early: snospurten.reader.earlyJumps, fel: snospurten.reader.falseStarts, fps: Math.round(snospurten.tracker.fps) })); console.log('mitt i', mid);
  assert.ok(mid.level >= 6 && mid.cleared / mid.total > 0.9, 'spelaren klarade inte banan');
  await page.evaluate(() => { P.play = false; }); await mode(page, 'slut', 40000); await page.waitForSelector('#placering:not([hidden])'); console.log(await page.textContent('#slutRubrik'), '|', await page.textContent('#placering'));
  await page.click('#slutLista'); await page.waitForSelector('#lista li.nyss'); console.log('listan:', await page.textContent('#lista'));
  const id = await page.evaluate(() => snospurten.who.id), s = await page.evaluate(id => fetch(`/api/stats/${id}`).then(r => r.json()), id); assert.equal(s.rounds.length, 1); assert.ok(s.why.length); console.log('orsaker', s.why.map(w => `${w.type} ${w.why} ${w.n}`).join(', '), '| meta', JSON.stringify(s.rounds[0].meta));
  if (t.db) { const size = t.db.raw.prepare("SELECT sum(length(coalesce(curve,'')) + 60) s FROM obstacles").get().s; console.log('loggens storlek', Math.round(size / 1024 * 10) / 10, 'kB'); assert.ok(size < 30000); }
  await page.click('#listTillbaka'); await hands(page, 'spel'); assert.equal(await page.evaluate(() => snospurten.game.hearts), 3); console.log('händer upp startade ny runda');
  assert.deepEqual(t.outside, [], 'anrop utanför servern'); assert.deepEqual(t.log, []); console.log('KLART');
} catch (e) { console.log('FEL', e.message, t.log.slice(-5)); process.exitCode = 1; } finally { await t.close(); }

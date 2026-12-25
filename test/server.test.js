import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/server.js';

const db = openDatabase(':memory:'), app = createApp(db); await new Promise(r => app.listen(0, r)); const url = `http://localhost:${app.address().port}`;
test.after(() => { app.close(); app.closeAllConnections(); });
const call = async (method, path, body, headers = { 'content-type': 'application/json' }) => { const r = await fetch(url + path, { method, headers: body ? headers : {}, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }); return { status: r.status, headers: r.headers, data: await r.json().catch(() => null) }; };
const look = { jacket: '#d62839', hat: '#2f7fb5' };
const round = (profileId, score, extra = {}) => ({ id: randomUUID(), profileId, startedAt: Date.now(), mode: 'fjall', input: 'kamera', score, cleared: 1, total: 2, streak: 1, level: 2, seconds: 40, finished: true, meta: { trackFps: 28 },
  obstacles: [{ at: 3, type: 'low', kind: 'log', speed: 8, level: 1, ok: true, why: null, actionMs: -80, peak: 0.2, need: 0.12, curve: null }, { at: 6, type: 'low', kind: 'log', speed: 8, level: 1, ok: false, why: 'lag', actionMs: 10, peak: 0.09, need: 0.12, curve: [[0, 90, 0]] }], ...extra });

let a, b;
test('spelare kan skapas, ändras och valideras', async () => {
  a = (await call('POST', '/api/profiles', { name: '  Räven ', ...look })).data; b = (await call('POST', '/api/profiles', { name: 'Ugglan 🦉', ...look })).data;
  assert.equal(a.name, 'Räven'); assert.equal((await call('POST', '/api/profiles', { name: 'räven', ...look })).status, 409);
  for (const bad of [{ name: '', ...look }, { name: 'x'.repeat(15), ...look }, { name: 'ok', jacket: 'red;}', hat: '#000000' }]) assert.equal((await call('POST', '/api/profiles', bad)).status, 400);
  assert.deepEqual((await call('PATCH', '/api/profiles/' + a.id, { limits: { jump: 0.06, duck: 0.12, lane: 0.2 } })).data.limits, { jump: 0.06, duck: 0.12, lane: 0.2 });
  assert.equal((await call('PATCH', '/api/profiles/' + a.id, { limits: { jump: 9, duck: 0.1, lane: 0.2 } })).status, 400); assert.equal((await call('PATCH', '/api/profiles/999', { name: 'x' })).status, 404);
});
test('rundor sparas en gång, placeras och hamnar på rätt lista', async () => {
  const r = round(a.id, 100); assert.deepEqual((await call('POST', '/api/rounds', r)).data, { counts: true, place: 1, record: true, before: null });
  assert.equal((await call('POST', '/api/rounds', r)).data.repeated, true);
  const second = (await call('POST', '/api/rounds', round(b.id, 250))).data; assert.equal(second.place, 1);
  const third = (await call('POST', '/api/rounds', round(a.id, 180))).data; assert.deepEqual([third.place, third.record, third.before], [2, true, 100]);
  assert.equal((await call('POST', '/api/rounds', round(a.id, 9999, { input: 'tangent' }))).data.counts, false); await call('POST', '/api/rounds', round(a.id, 8888, { finished: false }));
  await call('POST', '/api/rounds', round(b.id, 700, { startedAt: Date.now() - 9 * 864e5 })); await call('POST', '/api/rounds', round(b.id, 70, { mode: 'tid-90-lagom' }));
  assert.deepEqual((await call('GET', '/api/toplist?mode=fjall&scope=alla')).data.map(x => x.score), [700, 250, 180, 100]);
  assert.deepEqual((await call('GET', '/api/toplist?mode=fjall&scope=vecka')).data.map(x => x.score), [250, 180, 100]); assert.equal((await call('GET', '/api/toplist?mode=x')).status, 400);
});
test('veckan börjar på måndag', () => { const sunday = new Date(2027, 0, 10, 12), monday = new Date(2027, 0, 11, 0, 1); const t = new Date(2027, 0, 10, 9).getTime(); db.raw.prepare('UPDATE rounds SET started_at = ? WHERE score = 180').run(t);
  assert.ok(db.toplist('fjall', 'vecka', sunday).some(r => r.score === 180)); assert.ok(!db.toplist('fjall', 'vecka', monday).some(r => r.score === 180)); });
test('trasiga rundor avvisas helt', async () => {
  const n = () => db.raw.prepare('SELECT count(*) n FROM rounds').get().n, before = n();
  for (const x of [{ score: -1 }, { cleared: 5 }, { mode: "fjall' OR 1" }, { profileId: 999 }, { obstacles: [{ at: 1, type: 'x' }] }, { id: 'nej' }]) assert.ok([400, 404].includes((await call('POST', '/api/rounds', round(a.id, 5, x))).status), JSON.stringify(x));
  assert.equal(n(), before); assert.equal((await call('POST', '/api/rounds', '{trasig')).status, 400); assert.equal((await call('POST', '/api/rounds', '{}', { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await call('POST', '/api/rounds', JSON.stringify({ x: 'a'.repeat(1.1e6) }))).status, 413);
});
test('statistik och export: exporten saknar smeknamn', async () => {
  const s = (await call('GET', `/api/stats/${a.id}?days=3650`)).data; assert.equal(s.hits[0].type, 'low'); assert.ok(s.why.some(w => w.why === 'lag'));
  const e = await call('GET', '/api/export'); assert.match(e.headers.get('content-disposition'), /attachment/); assert.ok(e.data.obstacles.length > 4); assert.ok(!JSON.stringify(e.data).includes('Räven'));
});
test('filer: säkerhetsregler finns och inget utanför public går att läsa', async () => {
  const r = await fetch(url + '/js/config.js'); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), /default-src 'self'/); assert.equal((await fetch(url + '/js/config.js', { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  for (const p of ['/..%2fpackage.json', '/%2e%2e/server/db.js', '/js/..%2f..%2fpackage.json', '/js', '/%00', '/finns-inte']) assert.equal((await fetch(url + p)).status, 404, p); assert.equal((await fetch(url + '/%zz')).status, 400);
});
test('att ta bort en spelare tar bort rundorna', async () => { await call('DELETE', '/api/profiles/' + a.id); assert.equal(db.raw.prepare('SELECT count(*) n FROM rounds WHERE profile_id = ?').get(a.id).n, 0); assert.equal(db.raw.prepare('SELECT count(*) n FROM obstacles o LEFT JOIN rounds r ON r.id = o.round_id WHERE r.id IS NULL').get().n, 0); });
test('en backup per dag, sju sparas', () => { const dir = mkdtempSync(join(tmpdir(), 'spurt-')), d = openDatabase(dir); d.addProfile({ name: 'Test', ...look }); for (let i = 1; i < 12; i++) d.backup(new Date(2027, 0, i)); d.backup(new Date(2027, 0, 11)); d.close();
  const files = readdirSync(join(dir, 'backup')).sort(); assert.equal(files.length, 7); assert.equal(files.at(-1), 'snospurten-2027-01-11.sqlite'); });

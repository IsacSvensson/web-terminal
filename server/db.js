/* Databasen: SQLite via Nodes inbyggda modul. Allt ligger i en enda fil. */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, jacket TEXT NOT NULL, hat TEXT NOT NULL,
  limits TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL, mode TEXT NOT NULL, input TEXT NOT NULL,
  score INTEGER NOT NULL, cleared INTEGER NOT NULL, total INTEGER NOT NULL, streak INTEGER NOT NULL,
  level INTEGER NOT NULL, seconds REAL NOT NULL, finished INTEGER NOT NULL, meta TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS rounds_list ON rounds(mode, input, score DESC);
CREATE INDEX IF NOT EXISTS rounds_profile ON rounds(profile_id, started_at);
CREATE TABLE IF NOT EXISTS obstacles (
  round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE, n INTEGER NOT NULL,
  at REAL NOT NULL, type TEXT NOT NULL, kind TEXT NOT NULL, speed REAL NOT NULL, level INTEGER NOT NULL,
  ok INTEGER NOT NULL, why TEXT, action_ms INTEGER, peak REAL, need REAL, curve TEXT,
  PRIMARY KEY (round_id, n)) WITHOUT ROWID;
`;

export class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

/* ---------- Kontroll av indata ---------- */
const fail = what => { throw new ApiError(400, `Ogiltigt värde: ${what}`); };
const num = (v, lo, hi, what) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : fail(what));
const int = (v, lo, hi, what) => (Number.isInteger(num(v, lo, hi, what)) ? v : fail(what));
const orNull = (v, fn) => (v === null || v === undefined ? null : fn(v));
const oneOf = (v, list, what) => (list.includes(v) ? v : fail(what));
const match = (v, re, what) => (typeof v === 'string' && re.test(v) ? v : fail(what));
const COLOR = /^#[0-9a-f]{6}$/i;
export const MODE = /^(fjall|tid-(60|90|180)-(lugnt|lagom|snabbt))$/;
export const WHY = ['ingen', 'lag', 'sen', 'tidig', 'fil'];

function cleanName(v) {
  const name = typeof v === 'string' ? v.normalize('NFC').replace(/[\p{C}]/gu, '').trim().replace(/\s+/g, ' ') : '';
  if (!name || [...name].length > 14) throw new ApiError(400, 'Namnet ska ha 1 till 14 tecken.');
  return name;
}
/* Barnets egna gränsvärden, som andelar av kroppslängden */
function cleanLimits(v) {
  if (v === null || v === undefined) return null;
  return JSON.stringify({ jump: num(v.jump, 0.03, 0.3, 'jump'), duck: num(v.duck, 0.05, 0.4, 'duck'), lane: num(v.lane, 0.08, 0.5, 'lane') });
}

export function openDatabase(dir) {
  if (dir !== ':memory:') mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir === ':memory:' ? ':memory:' : join(dir, 'snospurten.sqlite'));
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = DELETE; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);
  const q = {}; // förberedda frågor återanvänds
  const sql = text => (q[text] ??= db.prepare(text));
  const profileRow = r => ({ id: r.id, name: r.name, jacket: r.jacket, hat: r.hat, limits: r.limits ? JSON.parse(r.limits) : null });
  const needProfile = id => sql('SELECT * FROM profiles WHERE id = ?').get(id) ?? (() => { throw new ApiError(404, 'Spelaren finns inte.'); })();

  return {
    raw: db,
    close: () => db.close(),

    /* ---------- Spelare ---------- */
    profiles: () => sql('SELECT * FROM profiles ORDER BY id').all().map(profileRow),
    addProfile(b) {
      const name = cleanName(b.name);
      if (sql('SELECT count(*) n FROM profiles').get().n >= 24) throw new ApiError(400, 'Det finns redan 24 spelare.');
      if (this.profiles().some(p => p.name.toLowerCase() === name.toLowerCase())) throw new ApiError(409, 'Det finns redan en spelare med det namnet.');
      const r = sql('INSERT INTO profiles (name, jacket, hat, created_at) VALUES (?, ?, ?, ?)')
        .run(name, match(b.jacket, COLOR, 'jacka'), match(b.hat, COLOR, 'mössa'), Date.now());
      return profileRow(needProfile(Number(r.lastInsertRowid)));
    },
    changeProfile(id, b) {
      const old = needProfile(id), name = 'name' in b ? cleanName(b.name) : old.name;
      if (this.profiles().some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw new ApiError(409, 'Det finns redan en spelare med det namnet.');
      sql('UPDATE profiles SET name = ?, jacket = ?, hat = ?, limits = ? WHERE id = ?').run(name,
        'jacket' in b ? match(b.jacket, COLOR, 'jacka') : old.jacket, 'hat' in b ? match(b.hat, COLOR, 'mössa') : old.hat,
        'limits' in b ? cleanLimits(b.limits) : old.limits, id);
      return profileRow(needProfile(id));
    },
    removeProfile(id) { needProfile(id); sql('DELETE FROM profiles WHERE id = ?').run(id); return { ok: true }; },

    /* ---------- Rundor ---------- */
    addRound(b) {
      const id = match(b.id, /^[0-9a-f-]{36}$/i, 'id');
      needProfile(int(b.profileId, 1, 1e9, 'profileId'));
      // Samma runda kan komma två gånger om nätet hackade. Då räknas den en gång.
      if (sql('SELECT 1 FROM rounds WHERE id = ?').get(id)) return { ...this.placing(id), repeated: true };
      if (!Array.isArray(b.obstacles) || b.obstacles.length > 3000) fail('obstacles');
      const total = int(b.total, 0, 3000, 'total');
      const round = [id, b.profileId, int(b.startedAt, 1.6e12, Date.now() + 864e5, 'startedAt'), match(b.mode, MODE, 'mode'), oneOf(b.input, ['kamera', 'tangent'], 'input'),
        int(b.score, 0, 1e6, 'score'), int(b.cleared, 0, total, 'cleared'), total, int(b.streak, 0, total, 'streak'), int(b.level, 1, 99, 'level'),
        num(b.seconds, 0, 7200, 'seconds'), b.finished ? 1 : 0, JSON.stringify(typeof b.meta === 'object' && b.meta ? b.meta : {})];
      const rows = b.obstacles.map((o, n) => [id, n, num(o.at, 0, 7200, 'at'), oneOf(o.type, ['low', 'high', 'block'], 'type'), match(o.kind, /^[a-zA-Z]{1,20}$/, 'kind'),
        num(o.speed, 0, 60, 'speed'), int(o.level, 1, 99, 'level'), o.ok ? 1 : 0, orNull(o.why, v => oneOf(v, WHY, 'why')), orNull(o.actionMs, v => int(v, -5000, 5000, 'actionMs')),
        orNull(o.peak, v => num(v, -5, 5, 'peak')), orNull(o.need, v => num(v, -5, 5, 'need')),
        orNull(o.curve, v => (Array.isArray(v) && v.length <= 200 ? JSON.stringify(v) : fail('curve')))]);
      db.exec('BEGIN');
      try {
        sql('INSERT INTO rounds VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...round);
        const add = sql('INSERT INTO obstacles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
        for (const r of rows) add.run(...r);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return this.placing(id);
    },
    /* Hur gick det? Placering bland alla rundor i samma läge, och om det var personligt rekord */
    placing(id) {
      const r = sql('SELECT * FROM rounds WHERE id = ?').get(id);
      const counts = r.input === 'kamera' && r.finished === 1;
      const better = sql("SELECT count(*) n FROM rounds WHERE mode = ? AND input = 'kamera' AND finished = 1 AND score > ?").get(r.mode, r.score).n;
      const before = sql("SELECT max(score) s FROM rounds WHERE mode = ? AND input = 'kamera' AND finished = 1 AND profile_id = ? AND id <> ?").get(r.mode, r.profile_id, id).s;
      return { counts, place: counts ? better + 1 : null, record: counts && r.score > 0 && (before === null || r.score > before), before };
    },
    /* Topplista. scope: alla = genom tiderna, vecka = sedan måndag. Bara färdiga rundor med kamera räknas. */
    toplist(mode, scope, now = new Date()) {
      match(mode, MODE, 'mode'); oneOf(scope, ['alla', 'vecka'], 'scope');
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
      return sql(`SELECT r.id, r.score, r.level, r.streak, r.started_at startedAt, p.id profileId, p.name, p.jacket, p.hat FROM rounds r JOIN profiles p ON p.id = r.profile_id
        WHERE r.mode = ? AND r.input = 'kamera' AND r.finished = 1 AND r.score > 0 AND r.started_at >= ? ORDER BY r.score DESC, r.started_at LIMIT 10`).all(mode, scope === 'vecka' ? monday : 0);
    },

    /* ---------- Föräldrasidan ---------- */
    stats(id, days) {
      const profile = profileRow(needProfile(id)), since = Date.now() - int(days, 1, 3650, 'days') * 864e5;
      const rounds = sql(`SELECT id, started_at startedAt, mode, input, score, cleared, total, streak, level, seconds, finished, meta FROM rounds
        WHERE profile_id = ? AND started_at >= ? ORDER BY started_at DESC LIMIT 200`).all(id, since).map(r => ({ ...r, meta: JSON.parse(r.meta) }));
      const base = "FROM obstacles o JOIN rounds r ON r.id = o.round_id WHERE r.profile_id = ? AND r.started_at >= ? AND r.input = 'kamera'";
      return {
        profile, rounds,
        hits: sql(`SELECT o.type, count(*) total, sum(o.ok) ok ${base} GROUP BY o.type`).all(id, since),
        why: sql(`SELECT o.type, o.why, count(*) n ${base} AND o.ok = 0 AND o.why IS NOT NULL GROUP BY o.type, o.why`).all(id, since),
        peaks: sql(`SELECT o.type, o.ok, o.peak, o.need ${base} AND o.peak IS NOT NULL AND o.type IN ('low','high') ORDER BY r.started_at DESC, o.n DESC LIMIT 400`).all(id, since),
      };
    },
    /* Allt i en fil, med smeknamn utbytta mot nummer, för analys */
    exportAll() {
      return {
        exportedAt: new Date().toISOString(), format: 1,
        profiles: this.profiles().map(({ id, limits }) => ({ id, limits })),
        rounds: sql('SELECT * FROM rounds ORDER BY started_at').all().map(r => ({ ...r, meta: JSON.parse(r.meta) })),
        obstacles: sql('SELECT * FROM obstacles ORDER BY round_id, n').all().map(o => ({ ...o, curve: o.curve ? JSON.parse(o.curve) : null })),
      };
    },

    /* En kopia per dag i mappen backup. De sju senaste sparas. */
    backup(now = new Date()) {
      if (dir === ':memory:') return null;
      const folder = join(dir, 'backup'), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      const file = join(folder, `snospurten-${day}.sqlite`);
      mkdirSync(folder, { recursive: true });
      if (!existsSync(file)) sql('VACUUM INTO ?').run(file);
      readdirSync(folder).filter(f => /^snospurten-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort().slice(0, -7).forEach(f => rmSync(join(folder, f)));
      return file;
    },
  };
}

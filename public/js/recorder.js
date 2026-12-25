/* Loggar en runda: ett resultat per hinder, och hur kroppen rörde sig runt varje miss.
   Inga bilder och inga kroppspunkter sparas, bara höjd och sidläge. Testas i Node. */
const BEFORE = 1.2, AFTER = 0.5;

export class Recorder {
  constructor(limits) { this.limits = limits; this.samples = []; this.waiting = []; this.obstacles = []; }

  // Varje tolkad videobild: tid i spelet, höjd över normalläget, sidläge och fil
  sample(t, rise, offset, lane) {
    this.samples.push({ t, rise, offset, lane });
    while (this.samples[0].t < t - 4) this.samples.shift();
  }
  judged(row, ok, passT, speed) { this.waiting.push({ row, ok, passT, speed }); }

  // Hindret skrivs ned en halv sekund senare, så att även sena rörelser kommer med
  tick(t, all = false) {
    while (this.waiting.length && (all || t > this.waiting[0].passT + AFTER)) this.obstacles.push(this.describe(this.waiting.shift()));
  }

  describe({ row, ok, passT, speed }) {
    const o = { at: +Math.max(0, passT).toFixed(2), type: row.type, kind: row.kind, speed: +speed.toFixed(1), level: row.level, ok, why: null, actionMs: null, peak: null, need: null, curve: null };
    const s = this.samples.filter(p => p.t >= passT - BEFORE && p.t <= passT + AFTER);
    if (s.length < 4) return o;                                    // tangentbord, eller spelaren var ur bild
    if (row.type === 'block') {
      o.need = this.limits.lane;
      const start = s[0].lane, move = s.find(p => p.lane !== start), late = s.find(p => p.t > passT && !row.blocked.includes(p.lane));
      if (move) o.actionMs = Math.round((move.t - passT) * 1000);
      o.peak = +Math.max(...s.map(p => Math.abs(p.offset - s[0].offset))).toFixed(3);
      if (!ok) o.why = late ? 'sen' : move ? 'fil' : 'ingen';
    } else {
      const sign = row.type === 'low' ? 1 : -1, need = row.type === 'low' ? this.limits.jump : this.limits.duck;
      const best = s.reduce((a, p) => (p.rise * sign > a.rise * sign ? p : a));
      o.need = need; o.peak = +(best.rise * sign).toFixed(3); o.actionMs = Math.round((best.t - passT) * 1000);
      if (o.peak < need * 0.35) { o.actionMs = null; if (!ok) o.why = 'ingen'; }
      else if (!ok) o.why = o.peak < need ? 'lag' : best.t > passT ? 'sen' : 'tidig';
    }
    if (!ok) o.curve = s.map(p => [Math.round((p.t - passT) * 1000), Math.round(p.rise * 1000), Math.round(p.offset * 1000)]);
    return o;
  }
  finish() { this.tick(0, true); return this.obstacles; }
}

/* Rörelsetolkning: gör om kroppspunkter till hopp, duckning och fil.
   Filen använder ingen webbläsarfunktion, så den kan testas direkt i Node. */
import { CONFIG } from './config.js';
import { clamp, median } from './util.js';

/* Räknar om MediaPipes 33 punkter till de mått spelet behöver.
   y och body är andelar av bildens höjd. x är spegelvänt, så att ett steg åt
   vänster i rummet också är ett steg åt vänster på skärmen. */
export function measure(p, aspect) {
  const V = CONFIG.pose.MIN_VISIBILITY, mid = (a, b, k) => (p[a][k] + p[b][k]) / 2;
  const y = mid(11, 12, 'y'), hipY = mid(23, 24, 'y'), ankleY = mid(27, 28, 'y');
  const hips = Math.min(p[23].visibility, p[24].visibility) > V && hipY < 1.02;
  const feet = Math.min(p[27].visibility, p[28].visibility) > V && ankleY < 1.0;
  return {
    x: 1 - mid(11, 12, 'x'), y, hipY, hips, feet, aspect,
    body: feet ? ankleY - y : (hipY - y) * CONFIG.pose.TORSO_TO_BODY,
    ...gestures(p, aspect, feet ? ankleY - y : (hipY - y) * CONFIG.pose.TORSO_TO_BODY, V),
    handsUp: p[15].visibility > V && p[16].visibility > V && Math.max(p[15].y, p[16].y) < Math.min(p[7].y, p[8].y),
  };
}

/* Ställningar för stjärnor och superkrafter. Avstånd är andelar av kroppslängden.
   hands = [vänster, höger] hand uppsträckt, arms = 'flyga' | 'skold' | null, knee = -1 vänster, 1 höger, 0 inget */
function gestures(p, aspect, body, V) {
  const seen = (...i) => i.every(n => p[n].visibility > V), dx = (a, b) => (p[a].x - p[b].x) * aspect / body, dy = (a, b) => (p[a].y - p[b].y) / body;
  const hands = [[15, 11], [16, 12]].map(([w, s]) => seen(w, s) && dy(w, s) < -0.14);
  let arms = null;
  if (seen(15, 16)) {
    // Vänster arm pekar åt höger i kamerabilden, som inte är spegelvänd
    if (Math.abs(dy(15, 11)) < 0.13 && Math.abs(dy(16, 12)) < 0.13 && dx(15, 11) > 0.2 && dx(16, 12) < -0.2) arms = 'flyga';
    const ear = { x: (p[7].x + p[8].x) / 2, y: (p[7].y + p[8].y) / 2 }, near = w => Math.abs(p[w].x - ear.x) * aspect / body < 0.17 && (p[w].y - ear.y) / body < 0.05 && (p[w].y - ear.y) / body > -0.17;
    if (near(15) && near(16)) arms = 'skold';
  }
  let knee = 0;
  if (seen(23, 24, 25, 26)) { const l = dy(25, 23), r = dy(26, 24); if (l < 0.19 && r - l > 0.08) knee = -1; else if (r < 0.19 && l - r > 0.08) knee = 1; }
  return { hands, arms, knee };
}

/* Känner igen superkrafternas ställningar: 'flyga' och 'skold' hålls en stund, 'snoboll' är att springa på stället */
export class PowerReader {
  constructor() { this.reset(); }
  reset() { this.arms = null; this.held = 0; this.side = 0; this.steps = []; this.t = 0; }
  get progress() { const c = CONFIG.powers; return this.arms ? { name: this.arms, value: Math.min(1, this.held / c.hold) } : this.steps.length > 1 ? { name: 'snoboll', value: Math.min(1, this.steps.length / c.steps) } : null; }
  update(m, dt) {
    const c = CONFIG.powers; this.t += dt;
    if (m.arms !== this.arms) { this.arms = m.arms; this.held = 0; } else if (m.arms) this.held += dt;
    this.steps = this.steps.filter(t => this.t - t < c.stepWindow);
    if (m.knee && m.knee !== this.side) { this.side = m.knee; this.steps.push(this.t); }  // bara vartannat ben räknas
    const found = this.arms && this.held >= c.hold ? this.arms : this.steps.length >= c.steps ? 'snoboll' : null;
    if (found) this.reset();
    return found;
  }
}

export class PoseReader {
  constructor() { this.base = null; this.limits = { ...CONFIG.pose.limits }; this.reset(); }
  reset() {
    Object.assign(this, { lane: 1, jumping: false, ducking: false, duckFrames: 0, landedAt: -9, rise: 0, hipRise: 0, offset: 0,
      past: [], early: false, peak: 0, falseStarts: 0, jumps: 0, earlyJumps: 0, ducks: 0 });
  }
  setBase(b) { this.base = { ...b }; this.reset(); }
  setLimits(l) { this.limits = { ...CONFIG.pose.limits, ...l }; }

  // Avståndet från mitten till filgränsen, i kroppslängder. Gränsen ska alltid synas i bild.
  get edge() { return Math.min(this.limits.lane, CONFIG.pose.LANE_MAX * this.base.aspect / this.base.body); }

  update(m, t, dt) {
    const c = CONFIG.pose, b = this.base, { jump, duck } = this.limits, was = { lane: this.lane, jumping: this.jumping, ducking: this.ducking };
    this.rise = (b.y - m.y) / b.body;                                   // + = högre än normalt, − = lägre
    this.hipRise = m.hips && b.hips ? (b.hipY - m.hipY) / b.body : this.rise;
    this.offset = (m.x - b.x) * m.aspect / b.body;                      // + = åt höger

    // Farten uppåt, mätt över de senaste två bilderna
    this.past = this.past.filter(p => t - p.t < 0.4);
    const ref = this.past.at(-2) ?? this.past.at(-1), v = ref && t - ref.t < 0.2 ? (this.rise - ref.rise) / (t - ref.t) : 0;
    const lowest = Math.min(0, ...this.past.map(p => p.rise));
    this.past.push({ t, rise: this.rise });

    /* HOPP, på två sätt:
       1. Axlarna har passerat gränsen och höfterna är med upp.
       2. Tidigt: kroppen är på väg upp så fort att den kommer att passera gränsen.
          Höjden förutses som i ett kast: h + v² / 2g. Det sparar några hundradelar.
          Efter en djup duckning används bara det första, så att man kan resa sig snabbt. */
    if (!this.jumping) {
      const reached = this.rise > jump && this.hipRise > jump * c.HIP_SHARE;
      const early = lowest > -duck && v > c.EARLY_SPEED && this.rise > Math.max(0.03, jump * 0.3) && this.hipRise > 0.02
        && this.rise + v * v / (2 * c.GRAVITY) > jump * 1.15;
      if (reached || early) { this.jumping = true; this.early = !reached; this.peak = 0; this.jumps++; if (!reached) this.earlyJumps++; }
    } else if (this.rise < jump * c.JUMP_END && !(this.early && v > 0)) {
      if (this.peak < jump * 0.8) this.falseStarts++;                   // förutsägelsen stämde inte, loggas
      this.jumping = false; this.landedAt = t;
    }
    if (this.jumping) this.peak = Math.max(this.peak, this.rise);

    // DUCKNING: under gränsen i två bilder i rad. Svikten precis efter ett hopp räknas inte.
    if (this.rise < -duck && !this.jumping && t - this.landedAt > 0.25) this.duckFrames++;
    else if (this.rise > -duck * c.DUCK_END) { this.duckFrames = 0; this.ducking = false; }
    if (this.duckFrames >= 2 && !this.ducking) { this.ducking = true; this.ducks++; }

    // FIL: en dödzon runt gränsen hindrar att filen fladdrar
    const e = this.edge, h = e * c.LANE_DEAD, o = this.offset;
    if (o < -(e + h)) this.lane = 0; else if (o > e + h) this.lane = 2; else if (Math.abs(o) < e - h) this.lane = 1;

    // Följ långsamt med om barnet glider framåt eller bakåt medan det står normalt
    if (!this.jumping && !this.ducking && Math.abs(this.rise) < Math.min(0.05, jump * 0.45) && Math.abs(v) < 0.3) {
      b.y += (m.y - b.y) * dt / 4;
      if (m.hips) b.hipY += (m.hipY - b.hipY) * dt / 4;
      if (m.feet === b.feet && Math.abs(m.body / b.body - 1) < 0.2) b.body += (m.body - b.body) * dt / 8;
    }
    return { jumped: this.jumping && !was.jumping, laneChanged: this.lane !== was.lane, lane: this.lane, ducking: this.ducking };
  }
}

/* Mäter normalpositionen: spelaren står still i tre sekunder, sista sekunden räknas. */
export class StandStill {
  constructor() { this.restart(); }
  restart() { this.left = CONFIG.calibration.SECONDS; this.samples = []; }
  // Svarar med { problem }, { count }, { wobble: true } eller { base }
  add(m, dt) {
    const problem = !m.hips ? 'Backa lite, så att höfter och knän också syns.' : m.y < 0.08 ? 'Backa lite, ditt huvud är utanför bilden.'
      : m.body < 0.22 ? 'Kom lite närmare kameran.' : m.x < 0.3 || m.x > 0.7 ? 'Ställ dig mitt i bilden.' : '';
    if (problem) { this.restart(); return { problem }; }
    if (this.left <= CONFIG.calibration.SAMPLE_LAST) this.samples.push(m);
    const count = Math.max(1, Math.ceil(this.left)); this.left -= dt;
    if (this.left > 0 || this.samples.length < 5) return { count };
    const of = k => median(this.samples.map(s => s[k]));
    const base = { x: of('x'), y: of('y'), hipY: of('hipY'), body: of('body'), hips: true, feet: m.feet, aspect: m.aspect };
    if (Math.max(...this.samples.map(s => Math.abs(s.y - base.y))) / base.body > CONFIG.calibration.MAX_WOBBLE) { this.restart(); return { wobble: true }; }
    return { base };
  }
}

/* Övningen: barnet hoppar, duckar och kliver åt sidan. Gränserna sätts efter vad det visar. */
export const PRACTICE_STEPS = ['hoppa', 'hoppa2', 'ducka', 'vanster', 'hoger', 'mitten'];
export class Practice {
  constructor(base) { this.base = base; this.i = 0; this.found = { jump: [], duck: [], lane: [] }; this.next(); }
  get step() { return PRACTICE_STEPS[this.i]; }
  next() { this.peak = 0; this.held = 0; this.waited = 0; this.calm = 0; }
  // Svarar med { done: true } när hela övningen är klar, { stepped: true, ok } när ett steg är klart
  add(m, dt) {
    const b = this.base, rise = (b.y - m.y) / b.body, hip = (b.hipY - m.hipY) / b.body, off = (m.x - b.x) * m.aspect / b.body;
    this.waited += dt;
    let ok = false;
    // Vänta tills kroppen är stilla igen, annars räknas svikten efter ett hopp som en duckning
    if (this.calm < 0.25 && this.waited < CONFIG.practice.TIMEOUT) { this.calm = Math.abs(rise) < 0.04 ? this.calm + dt : 0; return {}; }
    const peak = (v, min) => { this.peak = Math.max(this.peak, v); return this.peak > min && v < this.peak * 0.4; }; // upp och tillbaka igen
    switch (this.step) {
      case 'hoppa': case 'hoppa2': ok = peak(Math.min(rise, hip * 1.6), 0.045); if (ok) this.found.jump.push(this.peak); break;
      case 'ducka': ok = peak(-rise, 0.09); if (ok) this.found.duck.push(this.peak); break;
      case 'vanster': case 'hoger': {
        const d = this.step === 'vanster' ? -off : off;
        this.peak = Math.max(this.peak, d); this.held = d > 0.13 ? this.held + dt : 0;
        ok = this.held > 0.5; if (ok) this.found.lane.push(this.peak); break;
      }
      case 'mitten': this.held = Math.abs(off) < 0.1 ? this.held + dt : 0; ok = this.held > 0.4; break;
    }
    if (!ok && this.waited < CONFIG.practice.TIMEOUT) return {};
    this.i++; this.next();
    return this.i >= PRACTICE_STEPS.length ? { stepped: true, ok, done: true } : { stepped: true, ok };
  }
  // Minsta uppmätta värdet räknas, så att gränsen är nåbar även när barnet blir trött
  limits() {
    const c = CONFIG.practice, d = CONFIG.pose.limits, of = k => (this.found[k].length ? +clamp(Math.min(...this.found[k]) * c.SHARE, ...c[k]).toFixed(3) : d[k]);
    return { jump: of('jump'), duck: of('duck'), lane: of('lane') };
  }
}

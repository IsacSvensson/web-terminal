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
   hands = [vänster, höger] hand uppsträckt, arms = 'flyga' | 'aka' | null, knee = -1 vänster, 1 höger, 0 inget */
function gestures(p, aspect, body, V) {
  const seen = (...i) => i.every(n => p[n].visibility > V), dx = (a, b) => (p[a].x - p[b].x) * aspect / body, dy = (a, b) => (p[a].y - p[b].y) / body;
  const hands = [[15, 11], [16, 12]].map(([w, s]) => p[w].visibility > 0.3 && p[s].visibility > V && dy(w, s) < -0.08);
  let arms = null; const LOW = 0.3;                                    // händer framför huvudet syns sämre, så kravet är lägre
  const armsSeen = Math.min(p[15].visibility, p[16].visibility) > LOW;
  const ear = { x: (p[7].x + p[8].x) / 2, y: (p[7].y + p[8].y) / 2 }, wrists = [15, 16].map(w => [(p[w].x - ear.x) * aspect / body, (p[w].y - ear.y) / body]);
  if (armsSeen) {
    // Vänster arm pekar åt höger i kamerabilden, som inte är spegelvänd
    if (Math.abs(dy(15, 11)) < 0.19 && Math.abs(dy(16, 12)) < 0.19 && dx(15, 11) > 0.18 && dx(16, 12) < -0.18) arms = 'flyga';
    else if (wrists.every(([x, y]) => Math.abs(x) < 0.23 && y < 0.09 && y > -0.2)) arms = 'aka';
  }
  /* Steg på stället: vilket ben är högst just nu? Skillnaden mellan benen räcker, knäna behöver inte upp i höfthöjd.
     Syns inte benen räknas armarna, som pendlar när man springer. */
  const c = CONFIG.powers, legs = seen(25, 26), feet = seen(27, 28), diff = (a, b) => (p[a].y - p[b].y) / body;   // + = höger högst
  const raw = { knee: legs ? diff(25, 26) : 0, foot: feet ? diff(27, 28) : 0, wrist: armsSeen ? diff(15, 16) : 0 };
  const step = legs ? [raw.knee / c.knee, raw.foot / c.foot].reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : raw.wrist / c.wrist;
  const knee = Math.abs(step) > 1 ? Math.sign(step) : 0;
  return { hands, arms, knee, legs, armsSeen, raw, wrists };
}

/* Känner igen superkrafternas ställningar: 'flyga' och 'aka' hålls en stund, 'snoboll' är att springa på stället.
   Samlar också mått från försöket till loggen, så att gränserna kan justeras. Inga bilder sparas. */
export class PowerReader {
  constructor() { this.reset(); }
  reset() { this.arms = null; this.held = 0; this.side = 0; this.steps = []; this.t = 0; this.legs = 1; this.log = { frames: 0, legs: 0, arms: 0, steps: 0, knee: 0, foot: 0, wrist: 0, flyga: 0, aka: 0, curve: [] }; }
  get progress() { const c = CONFIG.powers; return this.held > 0.05 ? { name: this.arms, value: Math.min(1, this.held / c.hold) } : this.steps.length > 1 ? { name: 'snoboll', value: Math.min(1, this.steps.length / c.steps) } : null; }
  update(m, dt) {
    const c = CONFIG.powers; this.t += dt;
    // Enstaka otydliga bilder drar bara ned mätaren lite i stället för att nollställa den
    if (m.arms && (m.arms === this.arms || this.held <= 0)) { this.held = this.arms === m.arms ? this.held + dt : 0; this.arms = m.arms; } else this.held = Math.max(0, this.held - dt * 2);
    this.steps = this.steps.filter(t => this.t - t < c.stepWindow);
    if (m.knee && m.knee !== this.side) { this.side = m.knee; this.steps.push(this.t); }  // bara vartannat ben räknas
    this.legs += ((m.legs ? 1 : 0) - this.legs) * Math.min(1, dt * 3);
    this.note(m);
    return this.held >= c.hold ? this.arms : this.steps.length >= c.steps ? 'snoboll' : null;
  }
  note(m) {
    const l = this.log; l.frames++; l.legs += m.legs ? 1 : 0; l.arms += m.armsSeen ? 1 : 0; l.steps = Math.max(l.steps, this.steps.length);
    for (const k of ['knee', 'foot', 'wrist']) l[k] = Math.max(l[k], Math.abs(m.raw[k]));
    if (this.arms) l[this.arms] = Math.max(l[this.arms], this.held);
    if (l.curve.length < 60 && this.t >= l.curve.length / 6) l.curve.push([this.t, m.raw.knee, m.raw.foot, ...m.wrists.flat()].map(v => Math.round(v * 100)));
  }
  /* Ett försök: sekunder, vilken kraft det blev, andel bilder där ben och händer syntes, störst rörelse och en gles kurva */
  summary(used) {
    const l = this.log, r = v => +v.toFixed(3), n = Math.max(1, l.frames);
    return { sec: r(this.t), used, fps: r(l.frames / Math.max(0.1, this.t)), legs: r(l.legs / n), arms: r(l.arms / n), steps: l.steps, knee: r(l.knee), foot: r(l.foot), wrist: r(l.wrist), flyga: r(l.flyga), aka: r(l.aka), curve: l.curve };
  }
}

export class PoseReader {
  constructor() { this.base = null; this.limits = { ...CONFIG.pose.limits }; this.reset(); }
  reset() {
    Object.assign(this, { lane: 1, jumping: false, ducking: false, duckFrames: 0, landedAt: -9, rise: 0, hipRise: 0, offset: 0,
      past: [], restY: null, restSince: 0, rebased: 0, resting: false, early: false, peak: 0, falseStarts: 0, jumps: 0, earlyJumps: 0, ducks: 0 });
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
    /* Har barnet flyttat sig efter kalibreringen står det stilla på fel höjd. Då räknas varken hopp eller duckningar rätt,
       så normalläget flyttas dit. En djup duckning som hålls kvar ligger utanför REST_MAX.
       Uppåt är gränsen högre, för ingen kan sväva stilla i luften. Kroppslängden följer med om barnet gått närmare eller längre bort. */
    if (this.restY === null || Math.abs(m.y - this.restY) > c.REST_RANGE * b.body) { this.restY = m.y; this.restSince = t; this.resting = false; }
    else if (t - this.restSince > c.REST_AFTER && this.rise > -c.REST_MAX && this.rise < c.REST_UP && (this.resting || Math.abs(this.rise) > 0.045)) {
      if (!this.resting) { this.resting = true; this.rebased++; }
      const k = Math.min(1, dt / 0.25); b.y += (m.y - b.y) * k; if (m.hips) b.hipY += (m.hipY - b.hipY) * k;
      if (m.feet === b.feet && m.body > b.body * 0.6 && m.body < b.body * 1.7) b.body += (m.body - b.body) * k;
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

/* Banans regler: hur svårt det är vid varje tidpunkt och vilka hinder som kommer. Testas i Node. */
import { CONFIG } from './config.js';

/* Ett värde som ökar eller minskar per nivå och stannar vid sin gräns */
export const ramp = ({ start, step, limit }, level) => (step > 0 ? Math.min : Math.max)(limit, start + step * (level - 1));

/* Läget beskrivs av en nyckel, till exempel "fjall" eller "tid-90-lagom" */
export function modeFrom(key) {
  if (key === 'fjall') {
    const c = CONFIG.climb;
    return { key, climb: true, hearts: c.hearts, seconds: Infinity, name: 'Fjälltoppen',
      at(t) {
        const level = Math.floor(Math.max(0, t) / c.levelTime) + 1;
        return { level, speed: ramp(c.speed, level), gap: ramp(c.gap, level), cue: ramp(c.cue, level), twoLanes: ramp(c.twoLanes, level),
          combo: level < c.comboFrom ? 0 : ramp(c.combo, level - c.comboFrom + 2), comboGap: ramp(c.comboGap, level) };
      } };
  }
  const [, seconds, tempo] = /^tid-(\d+)-(\w+)$/.exec(key), { speed, gap } = CONFIG.tempo[tempo];
  const same = { level: 1, speed, gap, cue: 2.1, twoLanes: 0.5, combo: 0, comboGap: 0 };
  return { key, climb: false, hearts: 0, seconds: +seconds, name: `Tidsrunda, ${seconds} s, ${tempo}`, at: () => same };
}

/* Väljer hinder. Aldrig samma typ tre gånger i rad, och en fri fil ligger alltid
   högst ett steg från där spelaren väntas stå. */
export class Planner {
  constructor(random = Math.random) { this.random = random; this.history = []; this.maybe = [1]; this.lane = 1; this.force = null; }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  /* Stjärnor efter hindret: tre i en fil, eller en högt upp som tas med handen. Bara när det finns tid. */
  addStar(row) {
    const c = CONFIG.stars, gap = row.gapAfter, here = this.lane;
    if (this.random() > c.chance) return;
    if (gap >= c.handFrom && this.random() < c.handShare) { row.star = { lane: here, side: this.random() < 0.5 ? -1 : 1 }; return; }
    const lane = gap >= c.moveFrom ? this.pick([0, 1, 2].filter(l => Math.abs(l - here) === 1 && this.maybe.every(m => Math.abs(l - m) <= 1))) : here;
    row.star = { lane, side: 0 };
    // maybe = filer där spelaren kan stå, beroende på om stjärnorna togs. Nästa hinder ska gå att klara från alla.
    this.lane = lane; this.maybe = [...new Set([...this.maybe, lane])];
  }

  next(d, simple = false) {
    const h = this.history, forced = this.force; this.force = null;
    const type = forced ?? this.pick(simple ? ['low', 'high'] : ['low', 'high', 'block', 'block'].filter(t => !(h.at(-1) === t && h.at(-2) === t)));
    h.push(type); if (h.length > 4) h.shift();
    const row = { type, blocked: [], prefer: this.random() < 0.5 ? 0 : 2, star: null, gapAfter: d.gap, level: d.level, cue: d.cue };
    if (type === 'block') {
      const here = this.lane, reach = f => this.maybe.every(l => Math.abs(f - l) <= 1), other = l => [0, 1, 2].filter(x => x !== l);
      row.blocked.push(this.random() < 0.85 ? here : this.pick(other(here)));
      if (this.random() < d.twoLanes) {
        const extra = [0, 1, 2].filter(l => !row.blocked.includes(l) && [0, 1, 2].some(f => f !== l && !row.blocked.includes(f) && reach(f)));
        if (extra.length) row.blocked.push(this.pick(extra));
      }
      this.lane = freeLane(row.blocked, here, row.prefer, this.maybe.find(l => l !== here)); this.maybe = [this.lane];
    } else if (!forced && this.random() < d.combo) {  // hoppa och ducka direkt efter varandra
      this.force = type === 'low' ? 'high' : 'low';
      row.gapAfter = d.comboGap;
    }
    if (!simple && !this.force) this.addStar(row);
    return row;
  }
}

/* Den fria fil som ligger närmast. Är båda sidorna lika nära avgör prefer (0 = vänster, 2 = höger),
   som slumpas per hinder. Annars skulle banan alltid dra åt samma håll. */
export function freeLane(blocked, lane, prefer = 0, also = lane) {
  const cost = l => Math.abs(l - lane) + Math.abs(l - also) + (l === prefer ? 0 : 0.1);
  return [0, 1, 2].filter(l => !blocked.includes(l)).sort((a, b) => cost(a) - cost(b))[0];
}

/* Extra fart på ett färdmedel. Den växer med tiden, men den totala farten stannar vid maxSpeed. */
export const rideBoost = (boost, base, seconds) => Math.max(0, Math.min(CONFIG.ride.maxSpeed - base, boost + CONFIG.ride.accel * seconds));
/* Svårigheten med extra fart: samma avstånd mellan hindren, alltså kortare tid, ner till minsta tillåtna */
export function withRide(d, boost) {
  if (boost <= 0) return d;
  const c = CONFIG.ride, speed = d.speed + boost, k = d.speed / speed;
  return { ...d, speed, gap: Math.max(Math.min(d.gap, c.minGap), d.gap * k), comboGap: Math.max(Math.min(d.comboGap, c.minCombo), d.comboGap * k) };
}

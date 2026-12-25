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
  constructor(random = Math.random) { this.random = random; this.history = []; this.lane = 1; this.force = null; }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  next(d, simple = false) {
    const h = this.history, forced = this.force; this.force = null;
    const type = forced ?? this.pick(simple ? ['low', 'high'] : ['low', 'high', 'block', 'block'].filter(t => !(h.at(-1) === t && h.at(-2) === t)));
    h.push(type); if (h.length > 4) h.shift();
    const row = { type, blocked: [], gapAfter: d.gap, level: d.level, cue: d.cue };
    if (type === 'block') {
      const here = this.lane, other = l => [0, 1, 2].filter(x => x !== l);
      row.blocked.push(this.random() < 0.85 ? here : this.pick(other(here)));
      if (this.random() < d.twoLanes) {
        const extra = [0, 1, 2].filter(l => !row.blocked.includes(l) && [0, 1, 2].some(f => f !== l && !row.blocked.includes(f) && Math.abs(f - here) <= 1));
        if (extra.length) row.blocked.push(this.pick(extra));
      }
      this.lane = [0, 1, 2].filter(l => !row.blocked.includes(l)).sort((a, b) => Math.abs(a - here) - Math.abs(b - here))[0];
    } else if (!forced && this.random() < d.combo) {  // hoppa och ducka direkt efter varandra
      this.force = type === 'low' ? 'high' : 'low';
      row.gapAfter = d.comboGap;
    }
    return row;
  }
}

/* Den fria fil som ligger närmast */
export const freeLane = (blocked, lane) => [0, 1, 2].filter(l => !blocked.includes(l)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0];

export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);   // mjuk utjämning som inte beror på bildfrekvens
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const median = list => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
/* Lagring kan vara avstängd i webbläsaren, därför try/catch */
export const store = {
  get(key) { try { return localStorage.getItem('snospurten.' + key); } catch { return null; } },
  set(key, v) { try { v === null ? localStorage.removeItem('snospurten.' + key) : localStorage.setItem('snospurten.' + key, v); } catch {} },
};
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const calmMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

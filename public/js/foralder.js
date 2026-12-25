/* Föräldrasidan: statistik per barn, gränser och export. */
import { api } from './api.js';
import { $, clamp } from './util.js';
import { CONFIG } from './config.js';
import { modeFrom } from './rules.js';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const svg = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
const say = text => { $('besked').textContent = text; $('besked').hidden = !text; };
const percent = v => (v * 100).toLocaleString('sv-SE', { maximumFractionDigits: 1 });
const MOVES = { low: 'Hoppa', high: 'Ducka', block: 'Åt sidan' };
const WHY = { ingen: 'Ingen rörelse', lag: 'För liten', sen: 'För sen', tidig: 'För tidig', fil: 'Fel fil' };
let data = null;

async function load() {
  say(''); const id = $('spelare').value;
  if (!id) { $('innehall').hidden = true; return say('Här finns inga spelare ännu. Skapa en i spelet.'); }
  data = await api('GET', `stats/${id}?days=${$('dagar').value}`);
  $('innehall').hidden = false; draw();
}
const run = fn => async (...a) => { try { await fn(...a); } catch (e) { say(e.status ? e.message : 'Servern svarar inte. Försök igen.'); } };

function table(node, head, rows) {
  const h = el('tr'); head.forEach(t => h.append(el('th', t)));
  node.replaceChildren(h, ...rows.map(r => { const tr = el('tr'); r.forEach(c => tr.append(el('td', String(c)))); return tr; }));
}

function draw() {
  const { rounds, hits, why, peaks, profile } = data, limits = profile.limits ?? CONFIG.pose.limits;
  const total = hits.reduce((s, h) => s + h.total, 0), ok = hits.reduce((s, h) => s + h.ok, 0), climbs = rounds.filter(r => r.mode === 'fjall' && r.input === 'kamera' && r.finished);
  $('tal').replaceChildren(...[['Rundor', rounds.length === 200 ? '200+' : rounds.length], ['Speltid', Math.round(rounds.reduce((s, r) => s + r.seconds, 0) / 60) + ' min'],
    ['Klarade hinder', total ? Math.round(ok / total * 100) + ' %' : '–'], ['Högsta nivå', climbs.length ? Math.max(...climbs.map(r => r.level)) : '–']].map(([t, v]) => { const d = el('div'); d.append(el('dt', t), el('dd', v)); return d; }));

  $('traffar').replaceChildren(...Object.entries(MOVES).map(([type, name]) => {
    const h = hits.find(x => x.type === type) ?? { total: 0, ok: 0 }, share = h.total ? h.ok / h.total : 0, row = el('div', '', 'stapelrad'), track = el('div', '', 'bana'), bar = el('i');
    bar.style.width = share * 100 + '%'; bar.hidden = !h.total; track.append(bar); row.append(el('span', name), track, el('span', h.total ? `${Math.round(share * 100)} %, ${h.ok} av ${h.total}` : 'Inga försök')); return row;
  }));
  const n = (type, w) => why.find(x => x.type === type && x.why === w)?.n ?? 0;
  table($('orsaker'), ['Rörelse', ...Object.values(WHY)], Object.keys(MOVES).map(t => [MOVES[t], ...Object.keys(WHY).map(w => n(t, w) || '–')]));
  $('rad').textContent = advice(n);

  $('prickar').replaceChildren(strip('Hoppa', 'low', limits.jump, peaks), strip('Ducka', 'high', limits.duck, peaks));
  $('gJump').value = +(limits.jump * 100).toFixed(1); $('gDuck').value = +(limits.duck * 100).toFixed(1); $('gLane').value = +(limits.lane * 100).toFixed(1);
  table($('rundor'), ['Tid', 'Läge', 'Poäng', 'Klarade', 'Nivå', 'Styrning', 'Spårning, b/s', 'Grafik, b/s'], rounds.slice(0, 40).map(r => [new Date(r.startedAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }), modeFrom(r.mode).name + (r.finished ? '' : ' (avbruten)'),
    r.score, `${r.cleared} av ${r.total}`, r.level, r.input === 'kamera' ? 'Kamera' : 'Tangenter', r.meta.trackFps ?? '–', r.meta.renderFps ?? '–']));
  $('namn').value = profile.name;
}

/* Ett förslag när en orsak sticker ut */
function advice(n) {
  const sum = t => Object.keys(WHY).reduce((s, w) => s + n(t, w), 0);
  for (const [t, name] of [['low', 'Hoppa'], ['high', 'Ducka']]) if (sum(t) >= 5) {
    if (n(t, 'lag') / sum(t) > 0.4) return `Många missar på ${name} beror på att rörelsen är för liten. Prova att sänka gränsen nedan.`;
    if (n(t, 'sen') / sum(t) > 0.5) return `Många missar på ${name} kommer för sent. Ett lugnare tempo kan hjälpa.`;
  }
  return '';
}

/* Prickdiagram: klarade och missade försök på var sin rad, med gränsen som ett streck */
function strip(name, type, limit, all) {
  const list = all.filter(p => p.type === type), W = 880, L = 92, R = 20, top = Math.max(0.3, limit * 1.6, ...list.map(p => p.peak)), max = Math.min(0.6, Math.ceil(top * 10) / 10), x = v => L + clamp(v / max, 0, 1) * (W - L - R);
  const s = svg('svg', { viewBox: `0 0 ${W} 150`, role: 'img', 'aria-label': `${name}: ${list.filter(p => p.ok).length} klarade och ${list.filter(p => !p.ok).length} missade försök, gräns ${percent(limit)} procent` });
  s.append(svg('text', { x: 0, y: 16, class: 'namn' }, name));
  for (let v = 0; v <= max + 1e-6; v += 0.1) s.append(svg('line', { x1: x(v), x2: x(v), y1: 28, y2: 118, stroke: 'var(--linje)' }), svg('text', { x: x(v), y: 137, 'text-anchor': 'middle' }, Math.round(v * 100) + ' %'));
  for (const [ok, y, label, color] of [[1, 52, 'Klarade', 'var(--serie1)'], [0, 94, 'Missade', 'var(--serie2)']]) {
    s.append(svg('text', { x: 0, y: y + 5 }, label));
    list.filter(p => p.ok === ok).forEach((p, i) => {
      const c = svg('circle', { cx: x(p.peak), cy: y + ((i * 7) % 5 - 2) * 5, r: 4.5, fill: color, 'fill-opacity': 0.75, stroke: 'var(--yta)' }), hit = svg('circle', { cx: c.getAttribute('cx'), cy: c.getAttribute('cy'), r: 11, fill: 'transparent' });
      hit.addEventListener('pointerenter', e => { $('tips').textContent = `${label}, ${percent(p.peak)} %. Gränsen var ${percent(p.need)} %.`; $('tips').hidden = false; $('tips').style.left = Math.min(e.clientX + 12, innerWidth - 260) + 'px'; $('tips').style.top = e.clientY - 44 + 'px'; });
      hit.addEventListener('pointerleave', () => { $('tips').hidden = true; });
      s.append(c, hit);
    });
  }
  s.append(svg('line', { x1: x(limit), x2: x(limit), y1: 24, y2: 118, stroke: 'var(--text)', 'stroke-width': 2 }), svg('text', { x: x(limit) + 6, y: 20, class: 'namn' }, `Gräns ${percent(limit)} %`));
  if (!list.length) s.append(svg('text', { x: x(limit) + 14, y: 77 }, 'Inga försök med kamera ännu'));
  return s;
}

async function players(keep) {
  const list = await api('GET', 'profiles');
  $('spelare').replaceChildren(...list.map(p => new Option(p.name, p.id)));
  if (list.some(p => String(p.id) === String(keep))) $('spelare').value = keep;
  await load();
}
const change = body => api('PATCH', 'profiles/' + data.profile.id, body);
$('spelare').onchange = $('dagar').onchange = run(load);
$('granser').onsubmit = e => { e.preventDefault(); run(async () => { await change({ limits: { jump: $('gJump').value / 100, duck: $('gDuck').value / 100, lane: $('gLane').value / 100 } }); await load(); say('Gränserna är sparade och gäller från nästa runda.'); })(); };
$('nollstall').onclick = run(async () => { await change({ limits: null }); await load(); say('Övningen kommer nästa gång spelaren startar kameran.'); });
$('byt').onsubmit = e => { e.preventDefault(); run(async () => { await change({ name: $('namn').value }); await players(data.profile.id); say('Namnet är bytt.'); })(); };
$('tabort').onclick = () => { $('dialogText').textContent = `Ta bort ${data.profile.name} och alla sparade rundor? Det går inte att ångra.`; $('dialog').showModal(); };
$('dialogNej').onclick = () => $('dialog').close();
$('dialogJa').onclick = run(async () => { $('dialog').close(); await api('DELETE', 'profiles/' + data.profile.id); await players(); });
run(() => players(new URLSearchParams(location.search).get('id')))();

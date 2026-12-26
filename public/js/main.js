/* Gränssnittet: menyer, kalibrering, tangentbord och spelloopen som knyter ihop allt. */
import { CONFIG } from './config.js';
import { $, clamp, mix, damp, store, calmMotion } from './util.js';
import { sound, voice } from './sound.js';
import { api, saveRound, sendQueue } from './api.js';
import { figur } from './figur.js';
import { modeFrom } from './rules.js';
import { StandStill, PowerReader, Practice, PRACTICE_STEPS } from './reader.js';
import { tracker, reader, on as camera_, loadTracker, openCamera, closeCamera, track, listCameras, currentCamera } from './tracker.js';
import { env, setMiljo, V3, renderer, scene, camera, sun } from './world.js';
import { dress, setAvatarPose } from './avatar.js';
import { player, game, on, jump, setLane, resetRound, step, nextCue, powerReady, usePower } from './game.js';

const ui = { mode: 'vem', since: 0 };
const GUEST = { id: null, name: 'Gäst', jacket: '#d62839', hat: '#2f7fb5', limits: null };
let who = GUEST, players = [];
const powers = new PowerReader();
const choice = name => document.querySelector(`input[name=${name}]:checked`).value;
const chosenMode = () => (choice('lage') === 'fjall' ? 'fjall' : `tid-${choice('tid')}-${choice('tempo')}`);
const show = (id, visible) => { $(id).hidden = !visible; };
const showError = (id, text) => { $(id).textContent = text; show(id, !!text); };

function setMode(mode) {
  ui.mode = mode; ui.since = performance.now();
  document.body.dataset.lage = mode;
  document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== mode; });
  // Kamerabilden är stor under kalibreringen och liten i hörnet annars
  if (mode === 'kalibrering') $('kalPlats').append($('kamera'), $('stort')); else { $('pip').prepend($('kamera')); document.body.append($('stort')); }
  $('kalibreraOm').hidden = $('pausKalibrera').hidden = !game.byCamera;
  document.activeElement?.blur();
  bigText('');
}

/* ---------- Spelare ---------- */
async function showPlayers() {
  setMode('vem'); showError('vemFel', '');
  let list = [];
  try { list = players = await api('GET', 'profiles'); sendQueue(); }
  catch { showError('vemFel', 'Servern svarar inte, så poäng kan inte sparas just nu. Det går att spela som gäst.'); }
  const buttons = list.map(p => { const b = document.createElement('button'); b.append(figur(p), p.name); b.onclick = () => choosePlayer(p); return b; });
  const add = document.createElement('button'); add.id = 'nySpelare'; add.append(figur({ jacket: '#b9d9ef', hat: '#b9d9ef' }), 'Ny spelare');
  add.onclick = () => { $('nyNamn').value = ''; showError('nyFel', ''); setMode('ny'); preview(); $('nyNamn').focus(); };
  if ($('vemFel').hidden) buttons.push(add);
  $('spelare').replaceChildren(...buttons);
  show('gast', true);                    // först nu fungerar knappen
}
function choosePlayer(p) {
  if (p.id !== null && !players.some(x => x.id === p.id)) players = [...players, p];
  setPlayer(p); showTurns(); goMenu();
}
function setPlayer(p) {
  who = p; dress(p); store.set('spelare', p.id === null ? null : String(p.id));
  $('menyNamn').textContent = p.id === null ? 'Hej!' : `Hej ${p.name}!`; $('menyFigur').replaceChildren(figur(p));
}

/* Turas om: de valda spelarna spelar en runda var, utan att kameran stängs */
let turns = new Set();
function showTurns() {
  if (!turns.has(who.id)) turns = new Set([who.id]);
  show('turas', who.id !== null && players.length > 1);
  $('turval').replaceChildren(...players.map(p => {
    const l = document.createElement('label'), box = document.createElement('input'); box.type = 'checkbox'; box.checked = turns.has(p.id); box.disabled = p.id === who.id;
    box.onchange = () => { box.checked ? turns.add(p.id) : turns.delete(p.id); }; l.append(box, figur(p), p.name); return l;
  }));
}
function nextPlayer() {
  const list = players.filter(p => turns.has(p.id)), i = list.findIndex(p => p.id === who.id);
  return game.byCamera && who.id !== null && list.length > 1 ? list[(i + 1) % list.length] : null;
}
function playAgain() {
  const next = nextPlayer(); if (!next) return startRound();
  setPlayer(next); reader.setLimits(next.limits ?? {});
  calibration.open(!next.limits); calibration.start(); $('kalRubrik').textContent = `${next.name}s tur!`;
}
const preview = () => { const look = { jacket: choice('jacket'), hat: choice('hat') }; $('nyFigur').replaceChildren(figur(look)); dress(look); };
$('nyPanel').addEventListener('change', preview);
$('nyPanel').onsubmit = async e => {
  e.preventDefault();
  try { choosePlayer(await api('POST', 'profiles', { name: $('nyNamn').value, jacket: choice('jacket'), hat: choice('hat') })); }
  catch (err) { showError('nyFel', err.status ? err.message : 'Servern svarar inte. Försök igen.'); }
};
$('nyAvbryt').onclick = () => { dress(who); showPlayers(); };
$('gast').onclick = () => choosePlayer(GUEST);
$('byt').onclick = () => { leaveCamera(); showPlayers(); };

/* ---------- Meny och topplista ---------- */
function leaveCamera() { calibration.stop(); game.byCamera = false; closeCamera(); reader.base = null; keepAwake(false); }
function goMenu() { leaveCamera(); showError('menyFel', ''); show('ovaIgen', !!who.limits); setMode('meny'); resetRound({ auto: true }); }
document.querySelectorAll('input[name=lage]').forEach(r => { r.onchange = () => show('tidVal', choice('lage') === 'tid'); });

for (const key of ['fjall', ...[60, 90, 180].flatMap(s => ['lugnt', 'lagom', 'snabbt'].map(t => `tid-${s}-${t}`))]) $('listLage').add(new Option(modeFrom(key).name, key));
let listFrom = 'meny', newest = null, listId = 0;
function openList(from) { listFrom = from; $('listLage').value = from === 'slut' ? lastKey : chosenMode(); setMode('topplista'); fillList(); }
async function fillList() {
  const id = ++listId; let rows = [];
  $('lista').replaceChildren(); show('listText', false);
  try { rows = await api('GET', `toplist?mode=${$('listLage').value}&scope=${choice('scope')}`); if (id !== listId) return; if (!rows.length) { $('listText').textContent = 'Ingen har spelat med kamera här ännu. Bli först!'; show('listText', true); } }
  catch { if (id !== listId) return; $('listText').textContent = 'Servern svarar inte. Försök igen om en stund.'; show('listText', true); }
  $('lista').replaceChildren(...rows.map((r, i) => {
    const li = document.createElement('li'), name = document.createElement('span'), small = document.createElement('small'), score = document.createElement('b');
    li.classList.toggle('nyss', r.id === newest);
    small.textContent = (r.level > 1 ? `Nivå ${r.level}, ` : '') + new Date(r.startedAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
    name.append(r.name, small); score.textContent = r.score; li.append(String(i + 1), figur(r), name, score); return li;
  }));
}
$('visaLista').onclick = () => openList('meny'); $('slutLista').onclick = () => openList('slut');
$('listTillbaka').onclick = () => setMode(listFrom);
$('listLage').onchange = fillList; document.querySelectorAll('input[name=scope]').forEach(r => { r.onchange = fillList; });

/* ---------- Kamera, kalibrering och övning ---------- */
let redo = false;
let startId = 0; // gör att Avbryt under laddningen verkligen avbryter
async function startWithCamera() {
  const id = ++startId, say = t => { $('laddText').textContent = t; }; let cameraOk = false;
  showError('menyFel', ''); setMode('laddar'); say('Väntar på att du godkänner kameran …'); $('laddStapel').style.width = '0';
  try {
    const model = loadTracker(f => { $('laddStapel').style.width = f * 100 + '%'; if (cameraOk) say(f < 1 ? `Laddar kroppsspårningen, ${Math.round(f * 100)} %` : 'Startar kroppsspårningen …'); });
    model.catch(() => {}); // felet hanteras nedan
    await openCamera(); cameraOk = true;
    say('Laddar kroppsspårningen …'); await model;
    if (id !== startId) return closeCamera();
    game.byCamera = true; keepAwake(true); showCameras(); reader.setLimits(who.limits ?? {});
    calibration.open(redo || (!who.limits && who.id !== null)); redo = false;
  } catch (e) {
    if (id !== startId) return;
    console.warn(e); goMenu();
    showError('menyFel', cameraOk ? 'Kroppsspårningen gick inte att ladda. Försök igen.' : e.message);
  }
}

/* Hindrar skärmen från att släckas medan kameran är igång */
let wake = null, wantWake = false;
async function keepAwake(yes) {
  wantWake = yes;
  try { if (!yes) { const w = wake; wake = null; await w?.release(); } else if (!wake || wake.released) { const w = await navigator.wakeLock?.request('screen'); if (wantWake) wake = w; else await w?.release(); } } catch { /* stöds inte, eller batterisparläge */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && wantWake) keepAwake(true); });

async function showCameras() {
  const list = await listCameras(), now = currentCamera(); show('kameraRad', list.length > 1);
  $('kameraVal').replaceChildren(...list.map((d, i) => new Option(d.label || `Kamera ${i + 1}`, d.deviceId, false, d.deviceId === now)));
}
$('kameraVal').onchange = async () => {
  store.set('kameraId', $('kameraVal').value); reader.base = null; calibration.stop(); calibration.view(); closeCamera();
  try { await openCamera(); keepAwake(true); showCameras(); } catch (e) { goMenu(); showError('menyFel', e.message); }
};

const TASKS = { hoppa: ['hoppa', 'Hoppa högt!'], hoppa2: ['hoppa', 'Ett hopp till!'], ducka: ['ducka', 'Ducka djupt och res dig igen!'], vanster: ['vanster', 'Ta ett steg åt vänster och stanna'],
  hoger: ['hoger', 'Ta ett steg åt höger och stanna'], mitten: ['mitten', 'Gå tillbaka till mitten'] };
/* Två delar: först står man still i tre sekunder, sedan kommer övningen om den behövs */
const calibration = {
  running: false, practice: null, wants: false, resume: false, still: new StandStill(), shown: 0,
  open(wants, resume = false) { this.stop(); Object.assign(this, { wants, resume }); this.view(); setMode('kalibrering'); this.say('Letar efter dig …'); },
  view() {
    const p = this.practice;
    $('kalRubrik').textContent = p ? 'Visa vad du kan!' : 'Ställ dig framför kameran';
    $('kalPanel').classList.toggle('ovar', !!p); document.body.classList.toggle('ovar', !!p); $('kalIkon').toggleAttribute('hidden', !p); if (p) show('kameraRad', false);
    show('kalibrera', !p); show('hoppaOver', !!p); show('ovStapel', !!p); show('kalTips', !p);
  },
  start() { this.running = true; this.shown = 0; this.still.restart(); $('kalibrera').disabled = true; },
  stop() { this.running = false; this.practice = null; $('kalibrera').disabled = false; bigText(''); },
  say(text) { if ($('kalStatus').textContent !== text) $('kalStatus').textContent = text; },
  seen(m, dt) {
    if (this.practice) return this.train(m, dt);
    const r = this.running ? this.still.add(m, dt) : new StandStill().add(m, 0);
    if (r.problem) { this.say(r.problem); this.shown = 0; if (this.running) bigText(''); return; }
    if (!this.running) return this.say('Vi ser dig! Tryck på Jag är redo och stå rakt och stilla.');
    if (r.wobble) { this.shown = 0; return this.say('Du rörde dig lite. Vi räknar ned igen.'); }
    if (r.count) { if (r.count !== this.shown) { this.shown = r.count; bigText(String(r.count)); sound.tick(); this.say('Stå rakt och stilla …'); } return; }
    reader.setBase(r.base); sound.go();
    if (!this.wants) return this.done();
    this.stop(); this.practice = new Practice(r.base); this.view(); resetRound({ auto: true, demo: true }); this.task();
  },
  task() { const [icon, text] = TASKS[this.practice.step]; this.say(text); $('kalIkon').firstElementChild.setAttribute('href', '#i-' + icon); this.demoAt = 0; voice.say(text); $('ovStapel').firstElementChild.style.width = this.practice.i / PRACTICE_STEPS.length * 100 + '%'; },
  train(m, dt) {
    if ((this.demoAt -= dt) < 0) { this.demoAt = 2.2; this.demo(); }
    const r = this.practice.add(m, dt);
    if (!r.stepped) return;
    if (r.ok) { sound.score(this.practice.i); flashText('Bra!'); }
    if (!r.done) return this.task();
    who.limits = this.practice.limits(); reader.setLimits(who.limits); saveLimits(who); this.done();
  },
  // Figuren visar rörelsen om och om igen
  demo() {
    const s = this.practice.step;
    if (s.startsWith('hoppa')) jump(); else if (s === 'ducka') player.duckUntil = game.time + 0.9; else player.lane = { vanster: 0, hoger: 2, mitten: 1 }[s];
  },
  done() { const { resume } = this; this.stop(); this.view(); if (!resume) return startRound(); setMode('spel'); countIn(); },
  lost() { if (this.practice) return this.say('Kliv in i bild, så fortsätter vi.'); this.say('Letar efter dig … Ställ dig så att hela överkroppen syns.'); if (this.running) { this.shown = 0; this.still.restart(); bigText(''); } },
};
async function saveLimits(p) { if (p.id !== null) try { await api('PATCH', 'profiles/' + p.id, { limits: p.limits }); } catch (e) { console.warn('Gränserna sparades inte:', e.message); } }

const endTry = used => { if (game.tally.tries.length < 8) game.tally.tries.push(powers.summary(used)); powers.reset(); };
camera_.seen = (m, dt, move, world) => {
  if (ui.mode === 'kalibrering') calibration.seen(m, dt);
  if (move && ui.mode === 'spel' && game.byCamera && (counting > 0 || game.waiting)) syncBody();
  else if (move && ui.mode === 'spel' && game.byCamera) {
    m.hands.forEach((up, i) => { if (up) player.handAt[i] = game.time; });
    if (powerReady()) { const name = powers.update(m, dt); if (name && usePower(name)) endTry(name); else if (name) { powers.held = 0; powers.steps = []; } }
    if (move.jumped) jump();
    if (move.laneChanged) setLane(move.lane);
    player.duckCam = move.ducking;
    game.recorder?.sample(game.time, reader.rise, reader.offset, move.lane);
  }
  setAvatarPose(world); updateHandsUp(m.handsUp, dt);
};
camera_.lost = dt => { if (ui.mode === 'kalibrering') calibration.lost(); updateHandsUp(false, dt); };
camera_.unplugged = () => { if (['spel', 'paus', 'kalibrering'].includes(ui.mode)) { goMenu(); showError('menyFel', 'Kameran kopplades ifrån. Anslut den och starta igen.'); } };

/* Båda händerna över huvudet i en sekund "trycker" på den röda knappen, så att man slipper gå fram till datorn */
let handsHeld = 0, handsBlocked = false;
function updateHandsUp(up, dt) {
  const btn = { kalibrering: calibration.practice ? null : $('kalibrera'), slut: $('igen'), paus: $('fortsatt') }[ui.mode];
  if (!up) handsBlocked = false;
  handsHeld = btn && up && !btn.disabled && !handsBlocked && performance.now() - ui.since > 1200 ? handsHeld + dt : 0;
  btn?.style.setProperty('--hold', clamp(handsHeld, 0, 1).toFixed(2));
  if (handsHeld >= 1) { handsHeld = 0; handsBlocked = true; btn.style.setProperty('--hold', 0); btn.click(); }
}

/* ---------- Runda ---------- */
/* 3-2-1 innan spelet fortsätter efter paus, omkalibrering eller när spelaren kommer tillbaka i bild */
let counting = 0, countShown = 0;
function syncBody() { if (game.byCamera) { player.lane = reader.lane; player.duckCam = reader.ducking; } }
function countIn() { counting = CONFIG.countIn; countShown = 0; player.duckKey = false; syncBody(); }
function countDown(dt) {
  const n = Math.ceil(counting); if (n !== countShown) { countShown = n; bigText(String(n)); sound.tick(); }
  counting -= dt; if (counting > 0) return;
  counting = 0; syncBody(); flashText('Kör!'); sound.go();
}

let lastKey = 'fjall', startedAt = 0, frames = 0, playTime = 0;
function startRound() {
  lastKey = chosenMode(); startedAt = Date.now(); frames = playTime = 0; newest = null; counting = 0; powers.reset();
  if (game.byCamera) { const b = reader.base; reader.setBase(b); }
  resetRound({ key: lastKey, lane: game.byCamera ? reader.lane : 1, limits: reader.limits });
  $('hjartan').replaceChildren(...Array.from({ length: game.mode.hearts }, () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 48 48'); s.innerHTML = '<use href="#i-hjarta"/>'; return s; }));
  show('hjartan', game.mode.climb); show('niva', game.mode.climb); show('tid', !game.mode.climb); $('niva').textContent = 'Nivå 1';
  on.score(); setMode('spel'); flashText('Kör!'); sound.go();
}
function pause(text = 'Spelet väntar på dig.') { if (ui.mode !== 'spel') return; $('pausText').textContent = text; setMode('paus'); }
function resume() { if (ui.mode === 'paus') { setMode('spel'); countIn(); } }

/* Packar ihop rundan och skickar den till servern */
function report(finished) {
  const g = game, r = reader;
  if (who.id === null || !g.total) return Promise.resolve(null);
  if (g.byCamera && powerReady() && powers.t > 1) endTry(null);   // redo, men aldrig använd
  const id = newest = crypto.randomUUID(), round1 = v => Math.round(v * 10) / 10;
  return saveRound({ id, profileId: who.id, startedAt, mode: g.mode.key, input: g.byCamera ? 'kamera' : 'tangent', score: g.score, cleared: g.cleared, total: g.total, streak: g.best, level: g.level,
    seconds: round1(g.time), finished, obstacles: g.recorder.finish(),
    meta: { version: CONFIG.version, renderFps: playTime ? round1(frames / playTime) : null, screen: `${innerWidth}x${innerHeight}`, miljo: env.name, ...g.tally,
      ...(g.byCamera && { trackFps: round1(tracker.fps), trackMs: round1(tracker.cost), delegate: tracker.delegate, limits: r.limits, body: +r.base.body.toFixed(3), jumps: r.jumps, earlyJumps: r.earlyJumps, falseStarts: r.falseStarts, ducks: r.ducks, rebased: r.rebased }) } });
}
async function endRound() {
  const g = game, saved = report(true), climb = g.mode.climb;
  $('slutPoang').textContent = g.score; $('slutKlarade').textContent = `${g.cleared} av ${g.total}`; $('slutSvit').textContent = g.best;
  $('slutTredjeNamn').textContent = climb ? 'Nivå' : 'Sekunder'; $('slutTredje').textContent = climb ? g.level : g.mode.seconds;
  $('slutRubrik').textContent = g.cleared === g.total && g.total ? 'Helt felfritt!' : climb ? `Du nådde nivå ${g.level}!` : 'Bra spurtat!';
  const next = nextPlayer(); $('igen').textContent = next ? `Nästa: ${next.name}` : 'Spela igen'; $('slutTips').textContent = next ? `${next.name}: håll upp båda händerna över huvudet när du står på plats.` : 'Håll upp båda händerna över huvudet för att spela igen.';
  show('slutTips', g.byCamera); show('placering', false);
  setMode('slut'); sound.end(); resetRound({ auto: true });      // banan rullar vidare bakom resultatet
  const id = newest, res = await saved;
  if (id !== newest || ui.mode !== 'slut' || who.id === null) return;
  $('placering').textContent = !res ? 'Servern svarar inte. Rundan sparas så fort den är tillbaka.' : !res.counts ? 'Rundor utan kamera räknas inte på topplistan.'
    : res.record && res.before !== null ? `Nytt personligt rekord! Plats ${res.place} på listan.` : `Plats ${res.place} på listan.`;
  show('placering', true); if (res?.record && res.before !== null) sound.streak();
}
// Fjälltoppen räknas även när man slutar i förtid. En avbruten tidsrunda loggas men räknas inte.
function quit() { if (ui.mode === 'paus' && !game.auto) report(game.mode.climb); goMenu(); }

on.end = endRound;
on.clear = points => { floatText('+' + points); if (game.streak === 5 || game.streak === 10) { sound.streak(); flashText(game.streak === 5 ? 'Dubbla poäng!' : 'Tredubbla poäng!'); } };
on.crash = () => { floatText('Oj!', 'krock'); if (!calmMotion.matches) $('blixt').animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }); };
on.level = level => { $('niva').textContent = 'Nivå ' + level; flashText('Nivå ' + level); };
const POWERS = { flyga: 'Flyg!', get snoboll() { return env.ball + '!'; } }, RIDE_NAMES = { skateboard: 'Skateboard', hoverboard: 'Hoverboard', kickbike: 'Kickbike', cykel: 'Cykel', inlines: 'Inlines' };
on.star = s => { if (s.side) floatText('+' + CONFIG.stars.handPoints, 'stjarna'); };
on.ready = () => { powers.reset(); flashText('Superkraft!'); };
on.power = name => { if (name) { flashText(POWERS[name]); $('aktiv').firstElementChild.textContent = POWERS[name].replace('!', ''); } };
on.ride = name => { if (name) { flashText(RIDE_NAMES[name] + '!'); $('fard').firstElementChild.textContent = RIDE_NAMES[name]; } else floatText('Hoppsan!', 'krock'); };
function updatePower() {
  const ready = powerReady() && !game.waiting, w = game.power; if ($('kraft').hidden === ready) show('kraft', ready); if ($('aktiv').hidden === !!w) show('aktiv', !!w);
  if (ready) { const t = game.byCamera && powers.legs < 0.4 ? 'Spring och sväng med armarna' : 'Spring på stället', b = $('bollTips'); if (b.textContent !== t) b.textContent = t; }
  if (ready) { const p = powers.progress; document.querySelectorAll('[data-kraft]').forEach(d => d.style.setProperty('--hold', p?.name === d.dataset.kraft ? p.value.toFixed(2) : 0)); }
  const ride = game.ride; if ($('fard').hidden === !!ride) { show('fard', !!ride); document.querySelector('[data-kraft=aka]').hidden = !!ride; }
  if (ride) { const kmh = Math.round(game.speed * 3.6) + ' km/h', b = $('fard').lastElementChild; if (b.textContent !== kmh) b.textContent = kmh; }
  if (w) $('aktiv').querySelector('i').style.transform = `scaleX(${clamp(1 - w.t / w.time, 0, 1)})`;
}
on.heart = () => floatText('Ett hjärta!');
on.score = () => {
  const g = game;
  $('poang').textContent = g.score;
  $('svit').textContent = g.streak >= 2 ? `${g.streak} i rad${g.streak >= 10 ? ', ×3' : g.streak >= 5 ? ', ×2' : ''}` : '';
  $('energi').querySelector('i').style.width = g.energy / CONFIG.stars.full * 100 + '%';
  [...$('hjartan').children].forEach((s, i) => s.classList.toggle('tom', i >= g.hearts)); $('hjartan').setAttribute('aria-label', `${g.hearts} hjärtan kvar`);
};

/* ---------- Feedback på skärmen ---------- */
const CUES = { hoppa: 'Hoppa', ducka: 'Ducka', vanster: 'Kliv åt vänster', hoger: 'Kliv åt höger', bra: 'Stå kvar', handV: 'Ta stjärnan!', handH: 'Ta stjärnan!' };
let cueShown = '', cueFor = null;
function updateCue() {
  const c = game.waiting ? null : nextCue(), el = $('signal');
  if (el.hidden === !!c) el.hidden = !c;
  if (!c) return;
  if (c.id !== cueFor && counting <= 0) { cueFor = c.id; sound.cue(c.cue); }   // en gång per hinder
  if (c.cue !== cueShown) { cueShown = c.cue; el.querySelector('use').setAttribute('href', '#i-' + c.cue); el.querySelector('span').textContent = CUES[c.cue]; }
  el.style.setProperty('--kvar', c.left.toFixed(3)); el.classList.toggle('nu', c.now);
}
function floatText(text, cls = '') {
  const at = V3(player.x, player.y + 2.3, 0).project(camera), b = document.createElement('b');
  b.textContent = text; b.className = cls;
  b.style.left = (at.x + 1) * 50 + '%'; b.style.top = (1 - at.y) * 50 + '%';
  b.addEventListener('animationend', () => b.remove()); $('fx').append(b);
}
let bigTimer;
function bigText(text, words = false) { clearTimeout(bigTimer); const el = $('stort'); el.textContent = text; el.hidden = !text; el.classList.toggle('text', words); }
function flashText(text) { bigText(text, true); bigTimer = setTimeout(() => bigText(''), 1100); }

/* ---------- Knappar, tangentbord och svep ---------- */
$('startKamera').onclick = () => { sound.unlock(); redo = false; startWithCamera(); };
$('startTangent').onclick = () => { sound.unlock(); game.byCamera = false; startRound(); };
$('ovaIgen').onclick = () => { sound.unlock(); redo = true; startWithCamera(); };
$('laddAvbryt').onclick = () => { startId++; goMenu(); };
$('kalibrera').onclick = () => { sound.unlock(); calibration.start(); };
$('hoppaOver').onclick = () => calibration.done();
$('kalTillbaka').onclick = $('slutMeny').onclick = goMenu;
$('pausMeny').onclick = quit;
const recalibrate = () => { calibration.open(false, true); calibration.start(); };
$('kalibreraOm').onclick = $('pausKalibrera').onclick = recalibrate;
$('pausknapp').onclick = () => pause(); $('fortsatt').onclick = resume; $('igen').onclick = playAgain;
function toggleSound() { sound.on = !sound.on; store.set('ljud', sound.on ? 'på' : 'av'); showSound(); }
function showSound() { const b = $('ljud'); b.setAttribute('aria-pressed', sound.on); b.setAttribute('aria-label', sound.on ? 'Ljud på' : 'Ljud av'); $('ljudVag').setAttribute('d', sound.on ? 'M33 17c4 4 4 10 0 14M39 11c8 7 8 19 0 26' : 'M33 18l12 12M45 18L33 30'); }
$('ljud').onclick = () => { sound.unlock(); toggleSound(); }; showSound();
$('rost').checked = voice.on; $('rost').onchange = () => { voice.on = $('rost').checked; store.set('rost', voice.on ? 'på' : 'av'); };
const findVoice = () => show('rostRad', !!voice.find()); findVoice(); globalThis.speechSynthesis?.addEventListener?.('voiceschanged', findVoice);

/* Pilar eller WASD, mellanslag = hoppa, P/Esc = paus, C = kalibrera, M = ljud */
addEventListener('keydown', e => {
  sound.unlock();
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input[type=text],select')) return;
  const k = e.key.toLowerCase();
  if (k === 'm') return toggleSound();
  if (k === 'escape' || k === 'p') return ui.mode === 'spel' ? pause() : resume();
  if (ui.mode !== 'spel') return;
  if (k === 'c' && game.byCamera) return recalibrate();
  if (counting > 0 && !['arrowleft', 'a', 'arrowright', 'd'].includes(k)) return;
  const left = () => setLane(player.lane - 1), right = () => setLane(player.lane + 1), down = () => { player.duckKey = true; };
  const act = { arrowleft: left, a: left, arrowright: right, d: right, arrowup: jump, w: jump, ' ': jump, arrowdown: down, s: down }[k];
  if (act) { e.preventDefault(); if (!e.repeat) act(); }
});
// 1, 2 och 3 startar superkrafterna när man spelar utan kamera
addEventListener('keydown', e => { const name = { 1: 'flyga', 2: 'snoboll', 3: 'aka' }[e.key]; if (name && ui.mode === 'spel' && counting <= 0) usePower(name); });
addEventListener('keyup', e => { if (['arrowdown', 's'].includes(e.key.toLowerCase())) player.duckKey = false; });
addEventListener('blur', () => { player.duckKey = false; });
let swipe = null;
$('scen').addEventListener('pointerdown', e => { sound.unlock(); swipe = { x: e.clientX, y: e.clientY }; });
$('scen').addEventListener('pointermove', e => {
  if (!swipe || ui.mode !== 'spel' || counting > 0) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 34) return;
  if (Math.abs(dx) > Math.abs(dy)) setLane(player.lane + Math.sign(dx)); else if (dy < 0) jump(); else player.duckUntil = game.time + 0.75;
  swipe = null;
});
addEventListener('pointerup', () => { swipe = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- Kameran i 3D-världen ---------- */
const view = { pos: V3(-5.4, 1.9, -5.2), look: V3(0, 1.15, 0), sx: 0, sy: 0, ratio: Math.min(devicePixelRatio || 1, 1.75), w: 0, h: 0 }, aim = V3();
let fovExtra = 0;
function updateCamera(dt) {
  const w = innerWidth, h = innerHeight, narrow = w <= 760, playing = ui.mode === 'spel' || ui.mode === 'paus' || (ui.mode === 'kalibrering' && calibration.resume), demo = ui.mode === 'kalibrering' && !!calibration.practice;
  if (w !== view.w || h !== view.h) { view.w = w; view.h = h; renderer.setPixelRatio(view.ratio); renderer.setSize(w, h, false); }
  const aspect = w / h, k = damp(3.2, dt), far = clamp(1.15 / aspect, 1, 1.7);   // i stående format backar kameran så att alla filer får plats
  view.pos.lerp(playing ? aim.set(player.x * 0.32, 3.7 * mix(1, far, 0.6), 6.4 * far) : demo ? aim.set(0, 2.9, 6.8) : aim.set(-5.4, 1.9, -5.2), k);
  view.look.lerp(playing ? aim.set(player.x * 0.32, 1.15, -7) : demo ? aim.set(0, 1.4, 0) : aim.set(0, 1.15, 0), k);
  // Skjuter bilden åt sidan så att panelen inte täcker figuren
  view.sx += ((playing || narrow ? 0 : 0.19) - view.sx) * k; view.sy += ((playing || !narrow ? 0 : 0.27) - view.sy) * k;
  camera.position.copy(view.pos); camera.position.y += player.fly * 2.2;   // följer med upp när figuren flyger
  if (game.shake > 0 && !calmMotion.matches) { const a = game.shake ** 2 * 0.22; camera.position.x += (Math.random() - 0.5) * a * 2; camera.position.y += (Math.random() - 0.5) * a * 2; }
  camera.lookAt(view.look.x, view.look.y + player.fly * 1.6, view.look.z); camera.aspect = aspect; camera.fov = (aspect < 1 ? 66 : 55) + fovExtra; fovExtra += ((calmMotion.matches ? 0 : Math.min(10, game.ride?.boost ?? 0)) - fovExtra) * k;   // vidare bild ger fartkänsla
  camera.setViewOffset(w, h, -view.sx * w, view.sy * h, w, h);   // uppdaterar även projektionen
}
/* Sänker upplösningen, och till sist skuggorna, om datorn inte hinner med */
const perf = { sum: 0, n: 0 };
function adaptQuality(dt) {
  if (dt > 0.2) return;
  perf.sum += dt; if (++perf.n < 90) return;
  const avg = perf.sum / perf.n; perf.sum = perf.n = 0;
  if (avg < 0.026) return;
  if (view.ratio > 0.8) { view.ratio *= 0.8; view.w = 0; } else if (sun.castShadow) sun.castShadow = false;
}

/* ---------- Spelloopen ---------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0.001, 0.25); last = now;
  try { track(performance.now()); } catch (e) { console.error(e); goMenu(); showError('menyFel', 'Kroppsspårningen stannade. Starta kameran igen.'); }
  // Vänta om spelaren har gått ur bild
  const lost = ui.mode === 'spel' && game.byCamera && performance.now() - tracker.seenAt > CONFIG.pose.LOST_AFTER * 1000;
  if (lost !== game.waiting) { game.waiting = lost; bigText(lost ? 'Kliv in i bild' : '', true); if (!lost && ui.mode === 'spel') countIn(); }
  if (ui.mode === 'spel' && !lost && counting > 0) countDown(dt);
  const running = () => (ui.mode === 'spel' && !game.waiting && counting <= 0) || (game.auto && ui.mode !== 'paus');
  if (ui.mode === 'spel' && running()) { frames++; playTime += dt; }
  if (running()) for (let n = Math.ceil(dt / 0.02), i = 0; i < n && running(); i++) step(dt / n);
  if (ui.mode === 'spel') { updateCue(); updatePower(); if (!game.mode.climb) $('tid').firstElementChild.style.transform = `scaleX(${clamp(game.left / game.mode.seconds, 0, 1)})`; }
  updateCamera(dt); renderer.render(scene, camera); adaptQuality(dt);
}
/* Miljön sparas på datorn och gäller alla spelare */
function chooseMiljo(name) {
  setMiljo(name); $('bollNamn').textContent = env.ball; dress(who); resetRound({ auto: true });
  document.querySelector(`input[name=miljo][value=${env.name}]`).checked = true;
}
document.querySelectorAll('input[name=miljo]').forEach(r => { r.onchange = () => { store.set('miljo', r.value); chooseMiljo(r.value); }; });
chooseMiljo(store.get('miljo') ?? 'vinter');
showPlayers();
requestAnimationFrame(frame);

// Handtag för felsökning och tester, till exempel snospurten.reader.rise i konsolen
window.snospurten = { env, CONFIG, game, player, reader, tracker, calibration, ui, view, step, jump, setLane, nextCue, powers, usePower, powerReady, get counting() { return counting; }, get who() { return who; } };

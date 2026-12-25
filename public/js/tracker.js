/* Webbkameran och MediaPipe. Bilden tolkas här i webbläsaren och lämnar aldrig datorn. */
import { CONFIG } from './config.js';
import { $, clamp, mix, store } from './util.js';
import { PoseReader, measure } from './reader.js';

export const video = $('video'), pipCanvas = $('kamera'), pip = pipCanvas.getContext('2d');

export const on = { seen() {}, lost() {}, unplugged() {} };   // kopplas ihop med spelet i main.js

export const tracker = {
  landmarker: null, stream: null, wasmBytes: null, modelBytes: null,
  lastVideoTime: -1, lastRun: 0, cost: 15, fps: 0, delegate: '',
  landmarks: null,   // 33 punkter i bildkoordinater (0–1)
  world: null,       // samma punkter i meter, med djup
  seenAt: -1e9,      // när spelaren senast syntes (ms)
};

/* Hämtar en fil och rapporterar hur många byte som har kommit */
async function fetchBytes(url, report) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} för ${url}`);
  const total = +res.headers.get('content-length') || 0, chunks = []; let size = 0;
  for (const r = res.body.getReader(); ;) {
    const { done, value } = await r.read();
    if (done) break;
    chunks.push(value); size += value.length; report(size, total);
  }
  const out = new Uint8Array(size); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/* Laddar MediaPipe PoseLandmarker. Grafikkortet provas först, sedan processorn. */
export async function loadTracker(onProgress) {
  if (tracker.landmarker) return;
  const { bundle, loader, wasm, model } = CONFIG.mediapipe, got = [[0, 1], [0, 1]];
  const report = i => (n, total) => { got[i] = [n, total || n]; onProgress(clamp((got[0][0] + got[1][0]) / (got[0][1] + got[1][1]), 0, 1)); };
  const [lib, wasmBytes, modelBytes] = await Promise.all([
    import(bundle), tracker.wasmBytes ?? fetchBytes(wasm, report(0)), tracker.modelBytes ?? fetchBytes(model, report(1))]);
  tracker.wasmBytes = wasmBytes; tracker.modelBytes = modelBytes;
  onProgress(1);

  for (const delegate of ['GPU', 'CPU']) {
    let lm;
    try {
      // MediaPipes laddare läser self.Module. Där får den WASM-koden vi redan har hämtat.
      self.Module = { wasmBinary: wasmBytes };
      lm = await lib.PoseLandmarker.createFromOptions(
        { wasmLoaderPath: loader, wasmBinaryPath: wasm },
        { baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1,
          minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      // Provkörning på en tom bild: vissa grafikkort säger ja först men klarar inte modellen
      const blank = document.createElement('canvas'); blank.width = blank.height = 64; blank.getContext('2d').fillRect(0, 0, 64, 64);
      lm.detectForVideo(blank, performance.now());
      tracker.landmarker = lm; tracker.delegate = delegate;
      return;
    } catch (e) {
      try { lm?.close(); } catch {}
      if (delegate === 'CPU') throw e;
      console.info('GPU-läget gick inte att använda, provar processorn.', e);
    }
  }
}

/* Ber om kameran och översätter webbläsarens felkoder till begriplig svenska. */
export async function openCamera() {
  if (tracker.stream?.active) return;
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error('Den här webbläsaren släpper inte fram kameran. Kontrollera att adressen börjar med https:// och att certifikatet är installerat på datorn.');
  try {
    const size = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, chosen = store.get('kameraId');
    const open = extra => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, ...extra } });
    // Är den valda kameran urkopplad används standardkameran
    tracker.stream = chosen ? await open({ deviceId: { exact: chosen } }).catch(e => { if (['OverconstrainedError', 'NotFoundError'].includes(e.name)) return open({ facingMode: 'user' }); throw e; }) : await open({ facingMode: 'user' });
  } catch (e) {
    const text = {
      NotAllowedError: 'Kameran är inte tillåten. Godkänn kameran för sidan i webbläsarens adressfält och försök igen, eller spela utan kamera.',
      NotFoundError: 'Hittar ingen kamera. Anslut en webbkamera och försök igen, eller spela utan kamera.',
      NotReadableError: 'Kameran används av ett annat program. Stäng det och försök igen.',
    }[e.name] ?? `Kameran gick inte att starta (${e.name}).`;
    throw Object.assign(new Error(text), { cause: e });
  }
  video.srcObject = tracker.stream;
  // Om kameran dras ur mitt i spelet
  tracker.stream.getVideoTracks()[0].addEventListener('ended', () => {
    closeCamera();
    on.unplugged();
  });
  await video.play().catch(e => { throw new Error('Kamerabilden gick inte att visa. Försök igen.', { cause: e }); });
  pipCanvas.height = Math.round(pipCanvas.width * video.videoHeight / video.videoWidth) || 360;
  document.body.classList.add('harKamera');
}

export function closeCamera() {
  tracker.stream?.getTracks().forEach(t => t.stop());
  tracker.stream = null; video.srcObject = null;
  tracker.landmarks = tracker.world = null;
  document.body.classList.remove('harKamera');
}

/* Körs varje bildruta, men analyserar bara nya videobilder. */
export function track(now) {
  if (!tracker.landmarker || !tracker.stream || video.readyState < 2 || video.currentTime === tracker.lastVideoTime) return;
  if (now - tracker.lastRun < Math.max(28, tracker.cost * 1.25)) return; // låt 3D-grafiken få tid på svaga datorer
  const since = now - tracker.lastRun;
  tracker.lastRun = now; tracker.lastVideoTime = video.currentTime;

  const t0 = performance.now();
  const res = tracker.landmarker.detectForVideo(video, now);
  tracker.cost = mix(tracker.cost, performance.now() - t0, 0.1);
  if (since < 2000) tracker.fps = mix(tracker.fps || 1000 / since, 1000 / since, 0.1);

  const lm = res.landmarks[0], { MIN_VISIBILITY: V } = CONFIG.pose;
  const seen = lm && lm[11].visibility > V && lm[12].visibility > V;
  tracker.landmarks = lm ?? null;
  tracker.world = seen ? res.worldLandmarks[0] : null;
  const dt = Math.min(since / 1000, 0.25);
  if (seen) {
    tracker.seenAt = now;
    const m = measure(lm, video.videoWidth / video.videoHeight);
    on.seen(m, dt, reader.base ? reader.update(m, now / 1000, dt) : null, tracker.world);
  } else on.lost(dt);
  drawPip(lm);
}

export const reader = new PoseReader();

/* Ritar kamerabilden spegelvänd med skelett, filgränser och linjer för hopp och duckning. */
const BONES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[15,19],[16,20]];
function drawPip(lm) {
  const w = pipCanvas.width, h = pipCanvas.height, c = pip;
  c.save(); c.scale(-1, 1); c.drawImage(video, -w, 0, w, h); c.restore();

  if (reader.base) {
    const b = reader.base, dx = reader.edge * b.body / b.aspect * w, x = b.x * w;
    const lanes = [[0, x - dx], [x - dx, x + dx], [x + dx, w]][reader.lane];
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(lanes[0], 0, lanes[1] - lanes[0], h);
    const line = (x1, y1, x2, y2, color, dash) => { c.strokeStyle = color; c.setLineDash(dash); c.lineWidth = 3; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
    line(x - dx, 0, x - dx, h, '#fff', []); line(x + dx, 0, x + dx, h, '#fff', []);
    const up = (b.y - reader.limits.jump * b.body) * h, down = (b.y + reader.limits.duck * b.body) * h;
    line(0, up, w, up, reader.jumping ? '#fff' : '#ff8791', [12, 8]); line(0, down, w, down, reader.ducking ? '#fff' : '#8fd0ff', [12, 8]);
    c.setLineDash([]); c.font = '800 27px Nunito, sans-serif'; c.lineWidth = 6; c.strokeStyle = '#12304f';
    for (const [text, y] of [['Hoppa', up - 7], ['Ducka', down + 27]]) { c.strokeText(text, 8, y); c.fillStyle = '#fff'; c.fillText(text, 8, y); }
  }
  if (lm) {
    const V = 0.4, X = p => (1 - p.x) * w, Y = p => p.y * h;
    c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = '#fff';
    c.beginPath();
    for (const [a, b] of BONES) if (lm[a].visibility > V && lm[b].visibility > V) { c.moveTo(X(lm[a]), Y(lm[a])); c.lineTo(X(lm[b]), Y(lm[b])); }
    c.stroke();
    c.fillStyle = '#d62839';
    for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) if (lm[i].visibility > V) { c.beginPath(); c.arc(X(lm[i]), Y(lm[i]), 6, 0, 7); c.fill(); }
  }
  const pose = !lm ? 'Ser ingen' : reader.jumping ? 'Hoppar' : reader.ducking ? 'Duckar' : 'Står';
  $('lageText').textContent = lm && reader.base ? `${['Vänster', 'Mitten', 'Höger'][reader.lane]}, ${pose.toLowerCase()}` : pose;
  $('lageFps').textContent = `${Math.round(tracker.fps)} b/s`;
}

/* Alla kameror. Namnen syns först när en kamera är godkänd. */
export async function listCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); } catch { return []; }
}
export const currentCamera = () => tracker.stream?.getVideoTracks()[0]?.getSettings?.().deviceId;

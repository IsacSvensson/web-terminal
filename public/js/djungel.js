/* Djungelmiljön: tempelruiner, lianer, stenbumlingar och fyra himlar. Reglerna är desamma som i vintern.
   Allt byggs av samma enkla former, som skickas in från world.js. */
export const JUNGLE_THEMES = {
  djungel: { jungle: true, sky: ['#3f9fc4', '#8accd2', '#cfe9cf', '#dcebc0', '#c3dba6'], ridge: ['#6d9c6b', '#3f7550'], stars: 0, hemi: ['#f0ffe8', '#7f9a5c', 1.9], sun: ['#fff0c2', 2.9] },
  solnedgang: { jungle: true, sky: ['#3b4f86', '#b8708a', '#f4a26b', '#fcc57f', '#eebd84'], ridge: ['#8c6a5a', '#54503f'], stars: 0.2, hemi: ['#ffe3c4', '#8a7a4c', 1.8], sun: ['#ffc27a', 2.9] },
  djungelnatt: { jungle: true, sky: ['#06131f', '#0c2a36', '#17463f', '#2a6152', '#2c5f50'], ridge: ['#1c4a40', '#0e2f2b'], stars: 1, moon: true, hemi: ['#a5dcd2', '#4d6f55', 1.6], sun: ['#c5e8ff', 1.5] },
  guldstaden: { jungle: true, sky: ['#2a1f4a', '#5a3a6e', '#b06a5c', '#e8ac4e', '#d9a550'], ridge: ['#a8763a', '#5d4638'], stars: 0.7, gold: true, hemi: ['#ffe7b0', '#87703c', 1.8], sun: ['#ffd36b', 2.5] },
};
const STONE = '#a7a187', DARK = '#7f7a62', LIGHT = '#c4bd9e', MOSS = '#5f9139', LEAF = '#3d8a3c', VINE = '#3f7a2c', BARK = '#6e4c31', TEAL = '#2fa79b', RED = '#c8442f', GOLD = '#f0b93a', INK = '#2c2a22';

/* Trädkronor och trappstegspyramider vid horisonten */
export function paintJungle(c, w, h, t) {
  if (t.moon) { c.fillStyle = '#eef6dc'; c.beginPath(); c.ellipse(w * 0.56, h * 0.36, 17, 39, 0, 0, 7); c.fill(); }
  const pyramid = (x, base, width, height, color) => {
    c.fillStyle = color; const n = 6;
    for (let i = 0; i < n; i++) { const s = width * (1 - i / n * 0.8); c.fillRect(x - s / 2, base - height * (i + 1) / n * 0.8, s, height); }
    c.fillRect(x - width * 0.11, base - height, width * 0.22, height * 0.3); c.fillStyle = t.gold ? '#ffe39a' : 'rgba(0,0,0,.35)'; c.fillRect(x - width * 0.025, base - height * 0.92, width * 0.05, height * 0.12);
  };
  const canopy = (base, amp, seed, color) => {
    const f = c.createLinearGradient(0, h * (base - amp), 0, h); f.addColorStop(0, color); f.addColorStop(0.6, color); f.addColorStop(1, t.sky[4]);   // tonar över i dimman vid marken
    c.fillStyle = f; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) { const a = x / w * Math.PI * 2; c.lineTo(x, h * (base - amp * (0.4 + 0.25 * Math.sin(4 * a + seed) + 0.2 * Math.abs(Math.sin(37 * a + seed)) + 0.15 * Math.abs(Math.sin(83 * a + seed * 2))))); }
    c.lineTo(w, h); c.fill();
  };
  canopy(0.96, 0.3, 1.1, t.ridge[0]);
  for (const [x, s] of [[0.08, 0.8], [0.31, 1], [0.505, 1.25], [0.7, 0.7], [0.9, 1]]) pyramid(x * w, h * 0.94, 120 * s, 170 * s, t.gold ? '#d99a3c' : t.ridge[1]);
  canopy(0.99, 0.17, 3.7, t.ridge[1]);
}

/* Banan: stenplattor med mossa i fogarna och tydliga linjer mellan filerna */
export function paintPath(c, w, h, laneX) {
  const R = Math.random, unit = w / 7.6, X = x => (x + 3.8) * unit;
  c.fillStyle = '#6f7a4a'; c.fillRect(0, 0, w, h);
  laneX.forEach((l, lane) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
    const sw = 2.2 * unit / 2, sh = h / 4, x = X(l - 1.1) + i * sw, y = (j * sh + (i + lane) % 2 * sh / 2) % h;
    c.fillStyle = ['#c9b98d', '#bfae82', '#d2c49b', '#b8a87f'][Math.floor(R() * 4)];
    for (const yy of [y, y - h]) { c.beginPath(); c.roundRect(x + 3, yy + 3, sw - 6, sh - 6, 9); c.fill(); }
  } });
  for (let i = 0; i < 500; i++) { c.fillStyle = R() < 0.5 ? 'rgba(255,245,210,.25)' : 'rgba(95,120,60,.3)'; c.fillRect(R() * w, R() * h, 2 + R() * 7, 2 + R() * 6); }
  for (const x of [-1.2, 1.2]) { c.fillStyle = '#4c7434'; c.fillRect(X(x) - 9, 0, 18, h); c.fillStyle = '#ffe08a'; for (const y of [0, h / 2]) c.fillRect(X(x) - 4, y, 8, h * 0.3); }
}
export function paintSign(c, w, h) {
  c.fillStyle = '#b9b192'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6d6850'; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, h - 28);
  c.font = '400 104px "Lilita One", "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#f1ead0'; c.fillText('DUCKA!', w / 2 + 3, h / 2 + 10); c.fillStyle = '#a52f1f'; c.fillText('DUCKA!', w / 2, h / 2 + 6);
  // Inhuggna trappmönster på båda sidor
  for (const s of [-1, 1]) for (const d of [260, 370]) { c.fillStyle = d === 260 ? '#1f8379' : '#a52f1f'; for (let i = 0; i < 3; i++) c.fillRect(w / 2 + s * d - 42 + i * 14, 50 + i * 20, 84 - i * 28, 20); }
}

export function makeJungle({ THREE, build, matte, box, ball, blob, cyl, cone }) {
  const R = Math.random, P = Math.PI, side = n => (n % 2 ? 1 : -1);
  const thin = new THREE.CylinderGeometry(1, 1, 1, 5), petal = new THREE.ConeGeometry(1, 1, 5), pebble = new THREE.IcosahedronGeometry(1, 0);   // få ytor, eftersom de ritas många gånger
  const band = (y, w, d, color) => [box, color, [0, y, 0], [0, 0, 0], [w, 0.14, d]];
  // Rep eller lian mellan två punkter
  const vine = (x1, y1, x2, y2, r = 0.05, z = 0, color = VINE) => [thin, color, [(x1 + x2) / 2, (y1 + y2) / 2, z], [0, 0, Math.atan2(x1 - x2, y2 - y1)], [r, Math.hypot(x2 - x1, y2 - y1), r]];
  const leaf = (x, y, z, rz, s = 0.3, color = LEAF) => [petal, color, [x, y, z], [0, 0, rz], [s * 0.42, s * 1.3, s * 0.12]];
  // Ansikte i sten, mot spelaren (+z)
  const face = (y, z, s, eye = TEAL) => [...[-1, 1].flatMap(a => [[box, INK, [a * 0.3 * s, y + 0.14 * s, z], [0, 0, 0], [0.32 * s, 0.22 * s, 0.1]], [box, eye, [a * 0.3 * s, y + 0.14 * s, z + 0.04], [0, 0, 0], [0.15 * s, 0.14 * s, 0.08], 1.5]]),
    [box, LIGHT, [0, y - 0.02 * s, z + 0.06], [0, 0, 0], [0.2 * s, 0.4 * s, 0.22]], [box, INK, [0, y - 0.35 * s, z], [0, 0, 0], [0.75 * s, 0.17 * s, 0.1]], ...[-0.22, 0, 0.22].map(x => [box, '#f4eedb', [x * s, y - 0.33 * s, z + 0.03], [0, 0, 0], [0.13 * s, 0.12 * s, 0.1]])];
  const pillar = a => [[box, DARK, [a * 4.05, 0.2, 0], [0, 0, 0], [0.95, 0.4, 0.95]], ...[0.8, 1.6, 2.4].map((y, i) => [box, i % 2 ? LIGHT : STONE, [a * 4.05, y, 0], [0, i * 0.08, 0], [0.7, 0.78, 0.7]]), [box, TEAL, [a * 4.05, 2.86, 0], [0, 0, 0], [0.76, 0.14, 0.76]], [box, MOSS, [a * 4.05, 3.35, 0], [0, 0.2, 0], [0.9, 0.12, 0.8]]];
  const kinds = {
    rot: { type: 'low', geo: build([[cyl, BARK, [0, 0.4, 0], [0, 0, P / 2], [0.4, 7.3, 0.4]], ...[-1, 1].flatMap(s => [[cyl, '#d9b483', [s * 3.66, 0.4, 0], [0, 0, P / 2], [0.34, 0.04, 0.34]], [cyl, '#a97c50', [s * 3.69, 0.4, 0], [0, 0, P / 2], [0.18, 0.04, 0.18]]]),
      ...[[-2.2, 1.3], [0.4, 1], [2.4, 0.9]].map(([x, l]) => [ball, MOSS, [x, 0.68, 0], [0, 0, 0], [l, 0.17, 0.33]]), ...[-3, -1, 1.5, 3.1].flatMap((x, i) => [leaf(x, 0.88, 0.1, 0.5), leaf(x + 0.14, 0.88, 0.1, -0.5, 0.26, i % 2 ? '#58a945' : LEAF)]), [cyl, '#5a3c26', [-1.1, 0.78, 0.2], [0.7, 0, 0.4], [0.1, 0.55, 0.1]]]) },
    bumlingar: { type: 'low', roll: true, geo: build([[blob, '#a39c86'], ...[[0.6, 0.7, 0.3], [-0.5, 0.2, 0.8], [0.1, -0.8, 0.5], [-0.7, -0.4, -0.5], [0.5, 0.1, -0.85], [-0.1, 0.8, -0.55]].map((p, i) => [blob, i % 2 ? '#6d8f45' : '#807a66', p.map(v => v * 0.8), [0, 0, 0], [0.34, 0.34, 0.34]])]) },
    pelare: { type: 'low', geo: build([...[-3, -1.5, 0, 1.5, 3].flatMap((x, i) => [[cyl, i % 2 ? STONE : LIGHT, [x, 0.42, (i % 2) * 0.06], [i, 0, P / 2], [0.42, 1.42, 0.42]], [cyl, i % 2 ? RED : TEAL, [x, 0.42, (i % 2) * 0.06], [0, 0, P / 2], [0.435, 0.2, 0.435]]]), ...[-2.2, 1.9].map(x => [ball, MOSS, [x, 0.78, 0], [0, 0, 0], [0.8, 0.11, 0.26]])]) },
    portal: { type: 'high', sign: 'djungel', geo: build([...pillar(-1), ...pillar(1), [box, DARK, [0, 1.98, 0], [0, 0, 0], [7.4, 1.1, 0.5]], [box, STONE, [0, 3.05, 0], [0, 0, 0], [8.9, 0.42, 0.75]], [box, MOSS, [0.6, 3.29, 0], [0, 0, 0], [6.6, 0.1, 0.8]], [box, STONE, [0, 3.62, 0], [0, 0, 0], [1.9, 0.72, 0.6]], ...face(3.66, 0.32, 0.8, GOLD),
      ...[-3.2, -1.7, 1.6, 3].flatMap((x, i) => [[cyl, LIGHT, [x, 2.7, 0], [0, 0, 0], [0.16, 0.4, 0.16]], leaf(x + 0.3, 2.85, 0.4, P + (i % 2 ? 0.2 : -0.2), 0.36)])]) },
    lianer: { type: 'high', geo: build([...[-1, 1].flatMap(a => [[cyl, BARK, [a * 4.1, 1.7, 0], [0, 0, a * 0.05], [0.26, 3.6, 0.26]], [blob, MOSS, [a * 4.1, 0.05, 0], [0, 0, 0], [0.7, 0.35, 0.6]], [blob, LEAF, [a * 4.1, 3.5, 0], [0, 0, 0], [0.8, 0.5, 0.7]]]), [cyl, BARK, [0, 3.25, 0], [0, 0, P / 2], [0.19, 8.3, 0.19]],
      ...Array.from({ length: 15 }, (_, i) => { const x = -3.5 + i * 0.5, low = 1.5 + (i * 7 % 4) * 0.1; return [vine(x, 3.25, x + (i % 2 ? 0.07 : -0.07), low, 0.055, (i % 3 - 1) * 0.07, i % 3 ? VINE : '#6a9a35'), ...[2.9, 2.45, 2, low + 0.05].map((y, j) => leaf(x + (j % 2 ? 0.13 : -0.13), y, 0.1, P + (j % 2 ? 0.75 : -0.75), 0.36, ['#3d8a3c', '#58a945', '#2e7434'][(i + j) % 3]))]; }).flat(),
      // En vänlig orm ringlar sig över grenen
      ...Array.from({ length: 13 }, (_, i) => [ball, i % 2 ? '#f2a541' : RED, [-1.5 + i * 0.25, 3.45 + 0.13 * Math.sin(i * 1.2), 0.16], [0, 0, 0], [0.19, 0.15, 0.15]]), [ball, RED, [1.78, 3.2, 0.3], [0, 0, -0.6], [0.3, 0.2, 0.22]], ...[1.75, 1.95].map(x => [ball, '#ffffff', [x, 3.34, 0.46], [0, 0, 0], [0.07, 0.07, 0.05]]), ...[1.75, 1.95].map(x => [ball, INK, [x, 3.34, 0.51], [0, 0, 0], [0.035, 0.04, 0.03]])]) },
    totem: { type: 'block', geo: build([[box, DARK, [0, 0.14, 0], [0, 0, 0], [1.7, 0.28, 1.3]], [box, STONE, [0, 0.85, 0], [0, 0, 0], [1.35, 1.14, 1]], ...face(0.88, 0.51, 1, GOLD), band(1.48, 1.5, 1.14, RED), [box, LIGHT, [0, 2.05, 0], [0, 0, 0], [1.2, 1, 0.9]], ...face(2.06, 0.46, 0.9), band(2.6, 1.36, 1.02, TEAL),
      ...[-1, 1].map(a => [box, RED, [a * 0.86, 2.15, 0], [0, 0, a * -0.35], [0.7, 0.32, 0.2]]), ...[-0.4, 0, 0.4].map((x, i) => [box, [TEAL, GOLD, TEAL][i], [x, 2.98, 0], [0, 0, -x * 0.7], [0.26, 0.72, 0.16]]), [ball, MOSS, [-0.4, 0.3, 0.55], [0, 0, 0], [0.5, 0.14, 0.2]]]) },
    stenhuvud: { type: 'block', geo: build([[blob, STONE, [0, 1.15, 0], [0, 0.3, 0], [1.02, 1.3, 0.85]], [box, STONE, [0, 1.05, 0.35], [0, 0, 0], [1.45, 1.75, 0.8]], ...face(1.2, 0.77, 1.25, GOLD), [box, DARK, [0, 2.02, 0.32], [0, 0, 0], [1.62, 0.3, 0.98]], [box, GOLD, [0, 2.02, 0.83], [0, 0, 0], [0.34, 0.34, 0.08], 1.3], ...[-1, 1].map(a => [cyl, TEAL, [a * 0.86, 1, 0.35], [0, 0, P / 2], [0.27, 0.2, 0.27]]), [ball, MOSS, [0.1, 2.4, 0], [0, 0, 0], [0.85, 0.2, 0.7]], [ball, MOSS, [-0.6, 0.1, 0.5], [0, 0, 0], [0.6, 0.2, 0.5]]]) },
    tempelmur: { type: 'block', geo: build([...[0, 1, 2].flatMap(j => [0, 1].map(i => [box, [STONE, LIGHT, DARK][(i + j * 2) % 3], [-0.5 + i + (j % 2 ? 0.09 : -0.06), 0.42 + j * 0.84, 0], [0, (i - 0.5) * 0.06, 0], [0.97, 0.81, 0.95]])), [cyl, RED, [0, 1.28, 0.5], [P / 2, 0, 0], [0.62, 0.1, 0.62]], [cyl, GOLD, [0, 1.28, 0.54], [P / 2, 0, 0], [0.46, 0.12, 0.46], 1.2], [cyl, RED, [0, 1.28, 0.58], [P / 2, 0, 0], [0.18, 0.12, 0.18]],
      [box, MOSS, [-0.1, 2.57, 0], [0, 0, 0], [1.9, 0.14, 1]], ...[-0.85, -0.6, 0.7, 0.92].flatMap((x, i) => [vine(x, 2.6, x, 1.7 - i * 0.12, 0.04, 0.53), leaf(x + 0.1, 1.9 - i * 0.1, 0.56, P - 0.6, 0.3), leaf(x - 0.1, 2.25, 0.56, P + 0.6, 0.3)])]) },
  };

  const crown = (x, y, z, s, i) => [blob, ['#2f7a37', '#3d8a3c', '#4f9a41', '#2a6c39'][i % 4], [x, y, z], [i, i * 2, 0], [s, s * 0.62, s]];
  let geos;
  const make = () => ({
    tree: build([[cyl, BARK, [0, 3.2, 0], [0, 0, 0], [0.34, 6.6, 0.34]], ...[0, 1, 2, 3].map(i => [cone, '#5f4029', [Math.cos(i * 1.6) * 0.42, 0.6, Math.sin(i * 1.6) * 0.42], [Math.sin(i * 1.6) * -0.35, 0, Math.cos(i * 1.6) * 0.35], [0.28, 1.6, 0.28]]),
      crown(0, 7, 0, 2.6, 0), crown(1.7, 6.3, 0.5, 1.8, 1), crown(-1.6, 6.5, -0.4, 1.9, 2), crown(0.2, 6.2, 1.5, 1.7, 3), crown(0, 8, -0.5, 1.7, 2), ...[[-2, 1.1], [-1, 1.4], [1.3, 1.2], [2.1, 1.6], [0.6, 2]].map(([x, l], i) => vine(x, 6, x + 0.1, 6 - l * 1.9, 0.045, i % 2 ? 0.9 : -0.5))]),
    palm: build([...[0, 1, 2, 3, 4].map(i => [cyl, i % 2 ? '#8a6a45' : '#7a5c3a', [0.05 * i * i, 0.55 + i * 1.05, 0], [0, 0, -0.09 * i], [0.2 - i * 0.018, 1.12, 0.2 - i * 0.018]]),
      ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * P * 2, c = Math.cos(a), s = Math.sin(a), col = i % 2 ? '#4f9a41' : '#3d8a3c'; return [[petal, col, [0.95 + c * 0.85, 5.5, s * 0.85], [P / 2 * s, 0, -P / 2 * c].map(v => v * 0.86), [0.28, 1.9, 0.28]], [petal, col, [0.95 + c * 1.9, 5.05, s * 1.9], [P / 2 * s, 0, -P / 2 * c].map(v => v * 1.35), [0.27, 1.6, 0.27]]]; }).flat(), ...[0, 1, 2].map(i => [pebble, '#6b4a2c', [0.95 + Math.cos(i * 2) * 0.25, 5.1, Math.sin(i * 2) * 0.25], [0, 0, 0], [0.17, 0.19, 0.17]])]),
    fern: build(Array.from({ length: 9 }, (_, i) => { const a = i * 0.7, t = 0.55 + (i % 3) * 0.2; return [petal, i % 2 ? '#4f9a41' : '#69ad46', [Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42], [Math.sin(a) * t, 0, -Math.cos(a) * t], [0.13, 1.15, 0.13]]; }).concat([[pebble, '#e0567a', [0.1, 0.75, 0], [0, 0, 0], [0.13, 0.13, 0.13]]])),
    rubble: build([[box, STONE, [0, 0.28, 0], [0, 0.1, 0], [0.75, 0.62, 1.25]], [box, LIGHT, [0.04, 0.78, -0.2], [0, -0.12, 0], [0.62, 0.42, 0.75]], [box, MOSS, [0, 0.62, 0.35], [0, 0.1, 0], [0.7, 0.1, 0.55]], [blob, '#4f8537', [0.42, 0.05, 0.3], [0, 0, 0], [0.55, 0.32, 0.7]]]),
    torch: build([[cyl, DARK, [0, 0.55, 0], [0, 0, 0], [0.13, 1.1, 0.13]], [cyl, GOLD, [0, 1.15, 0], [0, 0, 0], [0.22, 0.16, 0.22]], [cone, '#ff8a2a', [0, 1.46, 0], [0, 0, 0], [0.17, 0.5, 0.17], 2.4], [cone, '#ffd45a', [0, 1.4, 0], [0, 1, 0], [0.1, 0.36, 0.2], 2.6]]),
    temple: build([...[0, 1, 2, 3, 4].flatMap(i => { const s = 11 - i * 1.9; return [[box, i % 2 ? LIGHT : STONE, [0, 0.65 + i * 1.3, 0], [0, 0, 0], [s, 1.3, s]], [box, i % 2 ? MOSS : DARK, [0, 1.27 + i * 1.3, 0], [0, 0, 0], [s + 0.16, 0.13, s + 0.16]]]; }),
      ...Array.from({ length: 13 }, (_, i) => [box, i % 2 ? '#d6cfae' : LIGHT, [0, 0.25 + i * 0.5, 6.35 - i * 0.37], [0, 0, 0], [2.3, 0.5, 0.75]]), ...[-1, 1].map(a => [box, DARK, [a * 1.32, 3.35, 4.1], [-0.935, 0, 0], [0.34, 0.6, 8.1]]),
      [box, STONE, [0, 7.4, 0], [0, 0, 0], [2.7, 1.9, 2.5]], [box, INK, [0, 7.2, 1.26], [0, 0, 0], [0.9, 1.4, 0.06]], [box, '#ffc861', [0, 7, 1.28], [0, 0, 0], [0.62, 1, 0.06], 1.8], [box, RED, [0, 8.4, 0], [0, 0, 0], [3.2, 0.26, 3]], [box, TEAL, [0, 8.75, 0], [0, 0, 0], [2.2, 0.5, 1.2]], [box, GOLD, [0, 8.8, 0.63], [0, 0, 0], [0.5, 0.5, 0.1], 1.4],
      ...[[-4.6, 1.3, 4.6], [3.6, 2.7, 3.7], [-3, 4, -2]].map(([x, y, z], i) => crown(x, y, z, 1.1, i))]),
    statue: build([[box, DARK, [0, 0.4, 0], [0, 0, 0], [4.2, 0.8, 3.6]], [box, STONE, [0, 2.9, 0], [0, 0, 0], [3, 4.2, 2.4]], ...face(3.1, 1.23, 2.5, TEAL), [box, RED, [0, 5.15, 0], [0, 0, 0], [3.5, 0.4, 2.9]], ...[-1.2, -0.6, 0, 0.6, 1.2].map((x, i) => [box, i % 2 ? GOLD : TEAL, [x, 5.9 - Math.abs(x) * 0.25, 0], [0, 0, -x * 0.25], [0.45, 1.4, 0.4]]), ...[-1, 1].map(a => [cyl, GOLD, [a * 1.65, 2.7, 0], [0, 0, P / 2], [0.55, 0.3, 0.55]]), crown(1.3, 0.9, 1.4, 0.9, 1), crown(-1.7, 0.8, 1.2, 0.8, 2)]),
    // Hänger högt över banan, långt ovanför både figuren och kameran
    garland: build(Array.from({ length: 14 }, (_, i) => { const x = i - 7, y = x => 8.6 + (x / 7) ** 2 * 2.4; return [vine(x, y(x), x + 1, y(x + 1), 0.09), leaf(x + 0.5, y(x + 0.5) - 0.3, 0, P + (i % 2 ? 0.4 : -0.4), 0.6, i % 2 ? LEAF : '#58a945')]; }).flat()),
  });
  function chunk(i, length, scatter) {
    geos ??= make(); const g = new THREE.Group(), q = geos;
    const near = (lo, hi) => lo + R() ** 1.4 * (hi - lo);
    g.add(scatter(q.tree, 20, (o, n) => { const s = 0.85 + R() * 0.6; o.position.set(side(n) * near(9.5, 36), -0.1, (n / 20) * length + R() * 2); o.rotation.y = R() * 6; o.scale.set(s, s * (0.9 + R() * 0.4), s); }));
    g.add(scatter(q.palm, 8, (o, n) => { const s = 0.8 + R() * 0.45; o.position.set(side(n) * near(7.4, 15), -0.05, (n / 8) * length + R() * 3); o.rotation.y = R() * 6; o.scale.set(s, s, s); }));
    g.add(scatter(q.fern, 40, (o, n) => { const s = 0.8 + R() * 0.9; o.position.set(side(n) * near(5.7, 13), -0.05, (n / 40) * length + R()); o.rotation.y = R() * 6; o.scale.set(s, s, s); }));
    g.add(scatter(q.rubble, 22, (o, n) => { const s = 0.75 + R() * 0.45; o.position.set(side(n) * (4.85 + R() * 0.5), -0.06, (n / 22) * length + R()); o.rotation.y = (R() - 0.5) * 0.5 + (n % 2 ? P : 0); o.scale.set(s, s * (0.6 + R() * 0.8), s); }));
    g.add(scatter(q.torch, 6, (o, n) => { o.position.set(side(n) * 4.15, 0, Math.floor(n / 2) * 13.3 + 3); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); }));
    g.add(scatter(q.garland, 1, o => { o.position.set(0, 0, 30); o.rotation.set(0, 0, 0); o.scale.set(1.2, 1, 1); }));
    const left = i % 2 ? 1 : -1, big = new THREE.Mesh(i % 2 ? q.statue : q.temple, matte);
    big.position.set(left * (i % 2 ? 10 : 15.5), -0.05, 18); big.rotation.y = -left * (i % 2 ? 0.7 : 0.85); g.add(big);
    return g;
  }
  return { kinds, chunk };
}

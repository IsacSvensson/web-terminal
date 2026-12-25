/* Hur stjärnorna och superkrafterna ser ut. */
import { damp } from './util.js';
import { env, THREE, Mesh, Group, scene, build, matte, box, cyl, ball, blob, burst } from './world.js';

const shape = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.46 : 1; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }); starGeo.center();
const gold = new THREE.MeshStandardMaterial({ color: '#ffc93c', emissive: '#c07800', emissiveIntensity: 0.55, roughness: 0.35 }), halo = new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.75 });
const ringGeo = new THREE.TorusGeometry(0.62, 0.045, 8, 28), pool = { true: [], false: [] };

/* big = stjärnan som tas med handen. Den har en ring runt sig. */
export function takeStar(big) {
  let g = pool[big].pop();
  if (!g) { g = new Group(); const m = new Mesh(starGeo, gold); m.scale.setScalar(big ? 0.38 : 0.24); g.add(m); if (big) g.add(new Mesh(ringGeo, halo)); g.userData.big = big; scene.add(g); }
  g.visible = true; return g;
}
export const giveStar = g => { g.visible = false; pool[g.userData.big].push(g); };

export const BALL_Z = -3.4;
const snowball = new Mesh(build([[ball, '#ffffff'], ...[[0.6, 0.7, 0.3], [-0.5, 0.2, 0.8], [0.1, -0.8, 0.5], [-0.7, -0.4, -0.5], [0.5, 0.1, -0.85], [-0.1, 0.8, -0.55]].map(p => [ball, '#8fbfe0', p.map(v => v * 0.92), [0, 0, 0], [0.2, 0.2, 0.2]])]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
const boulder = new Mesh(build([[blob, '#a39c86'], ...[[0.6, 0.7, 0.3], [-0.5, 0.2, 0.8], [0.1, -0.8, 0.5], [-0.7, -0.4, -0.5], [0.5, 0.1, -0.85], [-0.1, 0.8, -0.55]].map((p, i) => [blob, i % 2 ? '#6d8f45' : '#7d7763', p.map(v => v * 0.82), [0, 0, 0], [0.3, 0.3, 0.3]])]), matte);   // djungelns rullande sten
boulder.visible = false; boulder.castShadow = true; scene.add(boulder);
snowball.castShadow = true; snowball.visible = false;
scene.add(snowball);

/* ---------- Färdmedel ---------- */
// Rör mellan två punkter i sidled-fri led (y, z), och hjul som står i åkriktningen
const tube = (y1, z1, y2, z2, r, color, x = 0) => [cyl, color, [x, (y1 + y2) / 2, (z1 + z2) / 2], [Math.atan2(z2 - z1, y2 - y1), 0, 0], [r, Math.hypot(y2 - y1, z2 - z1), r]];
const wheel = (z, r, tyre = '#22303c') => [[new THREE.TorusGeometry(r - 0.04, 0.045, 8, 26), tyre, [0, r, z], [0, Math.PI / 2, 0]], [cyl, '#dfe7ee', [0, r, z], [0, 0, Math.PI / 2], [0.05, 0.12, 0.05]], ...[0, 1, 2].map(i => [cyl, '#dfe7ee', [0, r, z], [i * Math.PI / 3, 0, 0], [0.012, (r - 0.05) * 2, 0.012]])];
const bar = (y, z) => [[cyl, '#22303c', [0, y, z], [0, 0, Math.PI / 2], [0.028, 0.66, 0.028]], ...[-0.3, 0.3].map(x => [cyl, '#d62839', [x, y, z], [0, 0, Math.PI / 2], [0.045, 0.14, 0.045]])];
const deckParts = (y, color) => [[box, color, [0, y, 0], [0, 0, 0], [0.42, 0.06, 1.1]], ...[-1, 1].flatMap(s => [[box, color, [0, y + 0.05, s * 0.62], [s * -0.4, 0, 0], [0.42, 0.06, 0.3]]])];
const models = {
  skateboard: [...deckParts(0.21, '#f2a541'), ...[-0.36, 0.36].flatMap(z => [[cyl, '#dfe7ee', [0, 0.12, z], [0, 0, Math.PI / 2], [0.03, 0.4, 0.03]], ...[-0.18, 0.18].map(x => [cyl, '#d62839', [x, 0.09, z], [0, 0, Math.PI / 2], [0.09, 0.09, 0.09]])])],
  hoverboard: [...deckParts(0.42, '#7a4fb0'), [box, '#ffffff', [0, 0.455, 0], [0, 0, 0], [0.1, 0.01, 1.05]], ...[-0.38, 0.38].flatMap(z => [[cyl, '#22303c', [0, 0.35, z], [0, 0, 0], [0.18, 0.1, 0.18]], [cyl, '#5ff0ff', [0, 0.29, z], [0, 0, 0], [0.15, 0.04, 0.15], 2.4]])],
  kickbike: [...wheel(-0.78, 0.32), ...wheel(0.62, 0.2), [box, '#2e8b57', [0, 0.18, 0], [0, 0, 0], [0.22, 0.06, 0.85]], tube(0.2, 0.4, 0.22, 0.6, 0.035, '#2e8b57'), tube(0.2, -0.4, 0.62, -0.62, 0.04, '#2e8b57'), tube(0.32, -0.78, 1.12, -0.55, 0.035, '#dfe7ee'), ...bar(1.12, -0.55)],
  cykel: [...wheel(-0.72, 0.38), ...wheel(0.62, 0.38), tube(0.38, 0.62, 0.34, 0.02, 0.03, '#2f7fb5'), tube(0.34, 0.02, 0.86, 0.2, 0.035, '#2f7fb5'), tube(0.38, 0.62, 0.8, 0.18, 0.025, '#2f7fb5'), tube(0.34, 0.02, 0.84, -0.5, 0.04, '#2f7fb5'), tube(0.78, 0.17, 0.86, -0.5, 0.035, '#2f7fb5'), tube(0.38, -0.72, 1.12, -0.48, 0.035, '#dfe7ee'), ...bar(1.12, -0.5),
    [ball, '#22303c', [0, 0.9, 0.2], [0, 0, 0], [0.13, 0.06, 0.2]], [cyl, '#dfe7ee', [0, 0.34, 0.02], [0, 0, Math.PI / 2], [0.1, 0.1, 0.1]]],
};
const vehicles = {}; let shown = null, size = 0, tumble = null;
const vehicle = name => (vehicles[name] ??= (() => { const m = new Mesh(build(models[name]), matte); m.castShadow = true; m.visible = false; scene.add(m); return m; })());
function drawRide(dt, game, player) {
  const name = game.ride?.name ?? null;
  if (name !== shown) {
    if (tumble) { tumble.mesh.visible = false; tumble = null; }
    if (shown && models[shown]) game.auto ? (vehicle(shown).visible = false) : (tumble = { mesh: vehicle(shown), t: 0, side: Math.random() < 0.5 ? -1 : 1 }); // färdmedlet studsar iväg
    shown = name; size = 0;
  }
  if (name && models[name]) {
    const m = vehicle(name); size += (1 - size) * damp(10, dt); m.visible = true; m.scale.setScalar(Math.max(0.01, size));
    m.position.set(player.x, player.y + (name === 'hoverboard' ? 0.03 * Math.sin(game.time * 5) : 0), 0); m.rotation.set(player.airT >= 0 ? 0.25 * Math.cos(Math.PI * player.airT) : 0, 0, Math.max(-0.3, Math.min(0.3, -player.vx * 0.045)));
  }
  if (tumble) { const q = tumble; q.t += dt; q.mesh.position.set(q.mesh.position.x + q.side * 4 * dt, Math.max(0, 6 * q.t - 8 * q.t * q.t), q.t * 3); q.mesh.rotation.x += dt * 7; q.mesh.rotation.z += dt * 5 * q.side; if (q.t > 0.9) { q.mesh.visible = false; tumble = null; } }
}
let ballSize = 0, trail = 0;

export function drawPowers(dt, game, player) {
  const name = game.power?.name;
  ballSize += ((name === 'snoboll' ? 1.45 : 0) - ballSize) * damp(6, dt);
  const b = env.name === 'djungel' ? boulder : snowball; snowball.visible = boulder.visible = false; b.visible = ballSize > 0.05;
  b.scale.setScalar(Math.max(0.01, ballSize)); b.position.set(player.x, ballSize, BALL_Z); b.rotation.x -= dt * game.speed / 1.4;
  drawRide(dt, game, player);
  if (name === 'flyga' && (trail -= dt) < 0) { trail = 0.07; burst(player.x, player.y + 0.6, 0.6, 2, ['#ffd166', '#ffffff', '#ff8791'], 1.6); }
}

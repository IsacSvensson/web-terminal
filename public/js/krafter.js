/* Hur stjärnorna och superkrafterna ser ut. */
import { damp } from './util.js';
import { THREE, Mesh, Group, scene, build, ball, burst } from './world.js';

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
snowball.castShadow = true; snowball.visible = false;
const bubble = new Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshStandardMaterial({ color: '#8fd0ff', emissive: '#3f9fe0', emissiveIntensity: 0.5, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false }));
bubble.visible = false; scene.add(snowball, bubble);
let ballSize = 0, bubbleSize = 0, trail = 0;

export function drawPowers(dt, game, player) {
  const name = game.power?.name;
  ballSize += ((name === 'snoboll' ? 1.45 : 0) - ballSize) * damp(6, dt); snowball.visible = ballSize > 0.05;
  snowball.scale.setScalar(Math.max(0.01, ballSize)); snowball.position.set(player.x, ballSize, BALL_Z); snowball.rotation.x -= dt * game.speed / 1.4;
  bubbleSize += ((name === 'skold' ? 1.35 : 0) - bubbleSize) * damp(7, dt); bubble.visible = bubbleSize > 0.05;
  // Skölden blinkar de sista sekunderna
  bubble.material.opacity = name === 'skold' && game.power.time - game.power.t < 3 ? 0.18 + 0.16 * Math.sin(game.time * 12) : 0.3;
  bubble.scale.setScalar(Math.max(0.01, bubbleSize)); bubble.position.set(player.x, player.y + 1.05, 0);
  if (name === 'flyga' && (trail -= dt) < 0) { trail = 0.07; burst(player.x, player.y + 0.6, 0.6, 2, ['#ffd166', '#ffffff', '#ff8791'], 1.6); }
}

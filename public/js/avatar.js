import { CONFIG } from './config.js';
import { clamp, mix, damp, smooth } from './util.js';
import { env, THREE, V3, Color, Matrix4, Mesh, Group, scene, build, matte, box, ball, blob, cyl } from './world.js';

/* ---------- 8. Figuren som speglar spelaren ----------------------------------------------------- */
/* Varje kroppsdel beskrivs av en riktning (enhetsvektor). Riktningarna kommer från
   spelarens riktiga leder, men längderna är figurens egna. Därför ser rörelsen
   likadan ut för korta och långa spelare. */
const LIMBS = { // namn: [från-punkt, till-punkt] i MediaPipes numrering (L = spelarens vänstra)
  uarmL: [11, 13], farmL: [13, 15], uarmR: [12, 14], farmR: [14, 16],
  thighL: [23, 25], shinL: [25, 27], thighR: [24, 26], shinR: [26, 28] };
const LEN = { uarm: 0.33, farm: 0.31, thigh: 0.36, shin: 0.37, torso: 0.56, shoulder: 0.29, hip: 0.13 };
const avatar = new Group(), parts = {}, pose = { limbs: {}, torso: null, shoulders: null, head: null, at: -1e9 };

/* Bygger figuren i spelarens färger */
export function dress({ jacket, hat }) {
  const skin = '#f0b48c', dark = '#' + new Color(jacket).multiplyScalar(0.6).getHexString(), j = env.name === 'djungel', pants = j ? '#a98c5b' : '#1f4e79', white = j ? '#e9dcb8' : '#ffffff', boot = j ? '#6b4423' : '#4a3328', hand = j ? skin : '#ffffff', leather = '#7a4d2a';
  const make = (name, list) => { if (parts[name]) { parts[name].geometry.dispose(); parts[name].geometry = build(list); return; } const m = new Mesh(build(list), matte); m.castShadow = true; avatar.add(m); parts[name] = m; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
  // Lemmar byggs hängande nedåt från origo, så att de kan vridas runt leden
  for (const s of ['L', 'R']) {
    make('uarm' + s, [[cap(0.105, LEN.uarm), jacket, [0, -LEN.uarm / 2, 0]]]);
    make('farm' + s, [[cap(0.095, LEN.farm - 0.05), jacket, [0, -LEN.farm / 2 + 0.03, 0]], [cyl, white, [0, -LEN.farm + 0.03, 0], [0, 0, 0], [0.115, 0.08, 0.115]], [ball, hand, [0, -LEN.farm - 0.09, 0], [0, 0, 0], [0.12, 0.14, 0.12]], [ball, hand, [s === 'L' ? 0.1 : -0.1, -LEN.farm - 0.04, 0], [0, 0, 0], [0.05, 0.08, 0.05]]]);
    make('thigh' + s, [[cap(0.13, LEN.thigh - 0.06), pants, [0, -LEN.thigh / 2, 0]]]);
    make('shin' + s, [[cap(0.11, LEN.shin - 0.1), pants, [0, -LEN.shin / 2 + 0.03, 0]], [cyl, boot, [0, -LEN.shin + 0.03, 0], [0, 0, 0], [0.135, 0.22, 0.135]], [ball, boot, [0, -LEN.shin - 0.05, -0.08], [0, 0, 0], [0.135, 0.1, 0.23]], [cyl, white, [0, -LEN.shin + 0.14, 0], [0, 0, 0], [0.15, 0.06, 0.15]]]);
  }
  // Bål med ryggsäck (figuren ses mest bakifrån). Framåt är −z.
  make('torso', [[cap(0.25, 0.3), jacket, [0, 0.3, 0], [0, 0, 0], [1.08, 1, 0.86]], [cyl, dark, [0, 0.05, 0], [0, 0, 0], [0.275, 0.1, 0.225]], [box, '#ffffff', [0, 0.3, -0.215], [0, 0, 0], [0.035, 0.44, 0.02]],
    [cap(0.15, 0.16), j ? leather : '#2f7fb5', [0, 0.32, 0.24], [0, 0, 0], [1.15, 1.05, 0.8]], [box, j ? '#d9a441' : '#ffffff', [0, 0.27, 0.36], [0, 0, 0], [0.22, 0.15, 0.03]], [cyl, white, [0, 0.6, 0], [0, 0, 0], [0.2, 0.13, 0.2]]]);
  make('head', [[ball, skin, [0, 0.2, 0], [0, 0, 0], [0.27, 0.27, 0.26]], [ball, '#5b3a26', [0, 0.2, 0.035], [0, 0, 0], [0.275, 0.25, 0.25]],
    // Äventyrarhatt med brätte i djungeln, toppluva i vintern. Båda i spelarens färg.
    ...(j ? [[cyl, hat, [0, 0.32, 0.01], [0.08, 0, 0], [0.5, 0.035, 0.48]], [new THREE.CylinderGeometry(0.8, 1, 1, 16), hat, [0, 0.45, 0.01], [0.08, 0, 0], [0.29, 0.27, 0.3]], [cyl, '#3d2a1c', [0, 0.36, 0.01], [0.08, 0, 0], [0.297, 0.07, 0.307]]] : [
    [new THREE.SphereGeometry(1, 20, 10, 0, 7, 0, Math.PI / 2), hat, [0, 0.25, 0.01], [0.12, 0, 0], [0.3, 0.32, 0.3]], [new THREE.TorusGeometry(0.285, 0.055, 8, 22), white, [0, 0.27, 0.01], [Math.PI / 2 + 0.12, 0, 0]], [blob, white, [0, 0.62, 0.05], [0, 0, 0], [0.12, 0.12, 0.12]]]),
    ...[-1, 1].flatMap(s => [[ball, '#12304f', [s * 0.1, 0.2, -0.245], [0, 0, 0], [0.034, 0.045, 0.02]], [ball, '#ee8f7a', [s * 0.16, 0.12, -0.215], [0, 0, 0], [0.045, 0.03, 0.02]], [ball, skin, [s * 0.265, 0.17, 0], [0, 0, 0], [0.04, 0.06, 0.04]]]),
    [ball, '#e39a72', [0, 0.14, -0.265], [0, 0, 0], [0.035, 0.03, 0.03]], [new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), '#7a1220', [0, 0.1, -0.245], [0, 0, Math.PI]]]);
  make('scarf', [[box, white, [0, -0.16, 0], [0, 0, 0], [0.13, 0.34, 0.035]], [box, jacket, [0, -0.12, 0], [0, 0, 0], [0.132, 0.05, 0.037]], [box, jacket, [0, -0.24, 0], [0, 0, 0], [0.132, 0.05, 0.037]]]);
}
scene.add(avatar);
dress({ jacket: '#d62839', hat: '#2f7fb5' });

/* Omvandlar MediaPipes världspunkter (meter, y nedåt, z bort från kameran) till riktningar i spelet.
   Spelaren tittar mot kameran och figuren springer inåt i bilden. x och y byter tecken, vilket
   gör att spelarens vänsterarm blir armen till vänster på skärmen, som i en spegel. */
export function setAvatarPose(w) {
  if (!w) return;
  const V = CONFIG.pose.MIN_VISIBILITY, dir = (a, b, zk = 0.7) => V3(a.x - b.x, a.y - b.y, (b.z - a.z) * zk).normalize();
  const mid = (a, b) => ({ x: (w[a].x + w[b].x) / 2, y: (w[a].y + w[b].y) / 2, z: (w[a].z + w[b].z) / 2 });
  for (const [name, [a, b]] of Object.entries(LIMBS)) pose.limbs[name] = Math.min(w[a].visibility, w[b].visibility) > V ? dir(w[a], w[b]) : null;
  pose.torso = w[23].visibility > V && w[24].visibility > V ? dir(mid(23, 24), mid(11, 12), 0.5) : null;
  pose.shoulders = dir(w[11], w[12], 0.5);                                   // vänster → höger axel
  pose.head = w[7].visibility > V && w[8].visibility > V ? dir(w[7], w[8], 0.6) : null; // vänster → höger öra
  pose.at = performance.now();
}

const body = { dirs: {}, torso: V3(0, 1, 0), shoulders: V3(1, 0, 0), head: V3(1, 0, 0), phase: 0, weights: {}, spin: 0 };
for (const n in LIMBS) { body.dirs[n] = V3(0, -1, 0); body.weights[n] = 0; }
const DOWN = V3(0, -1, 0), UP = V3(0, 1, 0), tmp = V3(), tmp2 = V3(), basis = new Matrix4();
// Riktning för en lem som svänger framåt (+) eller bakåt (−), med lite utåtvinkel
const swing = (a, out = 0) => tmp.set(out, -Math.cos(a), -Math.sin(a)).normalize();

/* Hur figuren står på varje färdmedel. deck = höjd över marken, bar = händerna håller i ett styre */
const RIDES = {
  skateboard: { deck: 0.24, cadence: 1.6, lean: 0.22, legs: (sg, sn) => [sg * 0.42 + 0.12, 0.42 + 0.06 * sn, 0.1] },
  hoverboard: { deck: 0.46, cadence: 1.2, lean: 0.2, legs: (sg, sn) => [sg * 0.38 + 0.12, 0.4 + 0.08 * sn, 0.12] },
  kickbike: { deck: 0.24, cadence: 5, lean: 0.22, bar: true, legs: (sg, sn) => (sg < 0 ? [0.2, 0.35, 0] : [0.1 + 0.65 * sn, 0.3 + 0.35 * Math.max(0, sn), 0.12]) },
  cykel: { deck: 0.2, cadence: 7, lean: 0.42, bar: true, legs: (sg, sn, cs) => [1.0 + 0.36 * sn, 1.12 + 0.36 * cs, 0.04] },
  inlines: { deck: 0.13, cadence: 4.2, lean: 0.42, legs: (sg, sn) => [0.45 - 0.55 * Math.max(0, sn), 0.75 - 0.4 * Math.max(0, sn), 0.12 + 0.35 * Math.max(0, sn)] },
};
let riding = 0, rideKind = 'skateboard', deck = 0;
const skates = ['L', 'R'].map(side => {
  const m = new Mesh(build([[box, '#2f7fb5', [0, 0.02, -0.06], [0, 0, 0], [0.2, 0.12, 0.42]], [box, '#dfe7ee', [0, -0.07, -0.06], [0, 0, 0], [0.06, 0.07, 0.46]], ...[-0.24, -0.12, 0, 0.12].map(z => [cyl, '#ffb627', [0, -0.12, z], [0, 0, Math.PI / 2], [0.055, 0.06, 0.055]])]), matte);
  m.position.y = -LEN.shin - 0.08; m.visible = false; m.castShadow = true; parts['shin' + side].add(m); return m;
});

export function updateAvatar(dt, p) {
  if (p.ride) rideKind = p.ride;
  riding += ((p.ride ? 1 : 0) - riding) * damp(9, dt); const w = riding < 0.01 ? 0 : riding, R = RIDES[rideKind];
  deck = R.deck * w; for (const m of skates) m.visible = p.ride === 'inlines';
  const s = body, k = damp(20, dt), live = performance.now() - pose.at < 500 && !p.auto;
  s.phase += dt * mix(p.cadence, R.cadence, w);
  const air = p.air, duck = p.duck;

  // 1. Grundrörelsen (springa, hoppa, ducka) blandas med spelarens riktiga leder
  for (const side of ['L', 'R']) {
    const sgn = side === 'L' ? -1 : 1, ph = s.phase + (side === 'L' ? 0 : Math.PI), sn = Math.sin(ph);
    let th = 0.72 * sn + 0.18, kn = 0.25 + 1.0 * Math.max(0, Math.cos(ph)), ua = -0.65 * sn, el = 1.35, out = 0.2, legOut = 0.05;
    if (w) { const [a, b, c] = R.legs(sgn, sn, Math.cos(ph)); th = mix(th, a, w); kn = mix(kn, b, w); legOut = mix(legOut, c, w); if (R.bar) { ua = mix(ua, 0.75, w); el = mix(el, 0.55, w); out = mix(out, 0.02, w); } else { ua = mix(ua, 0.25 * sn, w); el = mix(el, 0.5, w); out = mix(out, 0.75, w); } }
    const airLeg = air * (1 - 0.8 * w); th = mix(th, side === 'L' ? 1.0 : 0.35, airLeg); kn = mix(kn, side === 'L' ? 1.5 : 1.1, airLeg); ua = mix(ua, 2.5, air); el = mix(el, 0.2, air); out = mix(out, 0.55, air);
    th = mix(th, 1.32, duck); kn = mix(kn, 2.05, duck); ua = mix(ua, 0.75, duck); el = mix(el, 1.1, duck);
    const fly = p.fly ?? 0; let fo = sgn * -0.08; th = mix(th, -0.2, fly); kn = mix(kn, 0.25, fly); ua = mix(ua, 0.2, fly); el = mix(el, 0, fly); out = mix(out, 5, fly); fo = mix(fo, sgn * 5, fly);
    const base = { ['thigh' + side]: [th, sgn * legOut], ['shin' + side]: [th - kn, 0], ['uarm' + side]: [ua, sgn * out], ['farm' + side]: [ua + el, fo] };
    // Benen följer spelaren först när hen faktiskt lyfter eller flyttar benet, annars springer de
    const thighDir = pose.limbs['thigh' + side];
    const lift = live && thighDir ? smooth(0.3, 0.65, Math.acos(clamp(-thighDir.y, -1, 1))) * (1 - 0.8 * duck) : 0;
    for (const n in base) {
      const target = swing(...base[n]), real = live ? pose.limbs[n] : null, isLeg = n[0] === 't' || n[0] === 's';
      s.weights[n] += ((real ? (isLeg ? lift * (1 - w) : R.bar && real.y < 0.1 ? 1 - w : 1) * (1 - fly) : 0) - s.weights[n]) * damp(8, dt);
      if (real) target.lerp(real, s.weights[n]);
      s.dirs[n].lerp(target, k).normalize();
    }
  }
  const lean = mix(mix(mix(0.14, R.lean, w), 0.75, duck) - 0.1 * air, 0.85, p.fly ?? 0);
  tmp.set(0, Math.cos(lean), -Math.sin(lean)); if (live && pose.torso) tmp.lerp(pose.torso, (0.75 - 0.35 * duck) * (1 - 0.6 * w) * (1 - (p.fly ?? 0)));
  s.torso.lerp(tmp, k).normalize();
  s.shoulders.lerp(live && pose.shoulders ? pose.shoulders : tmp.set(1, 0, 0.13 * Math.sin(s.phase)), k).normalize();
  s.head.lerp(live && pose.head ? pose.head : tmp.set(1, 0, 0), damp(12, dt)).normalize();

  // 2. Placera delarna från höften och utåt. Höften läggs så att den lägsta foten når marken.
  const foot = side => s.dirs['thigh' + side].y * LEN.thigh + s.dirs['shin' + side].y * LEN.shin;
  const hipY = -Math.min(foot('L'), foot('R')) + 0.15;
  const orient = (mesh, right, up) => { // bygger en vridning av "höger" och "uppåt"
    const z = tmp.crossVectors(right, up).normalize(), x = tmp2.crossVectors(up, z).normalize();
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, up, z));
  };
  parts.torso.position.set(0, hipY, 0); orient(parts.torso, s.shoulders, s.torso);
  const chest = V3().copy(s.torso).multiplyScalar(LEN.torso - 0.08).add(parts.torso.position);
  for (const [side, sgn] of [['L', -1], ['R', 1]]) {
    const chain = (upper, lower, len, start) => {
      parts[upper].position.copy(start); parts[upper].quaternion.setFromUnitVectors(DOWN, s.dirs[upper]);
      parts[lower].position.copy(start).addScaledVector(s.dirs[upper], len); parts[lower].quaternion.setFromUnitVectors(DOWN, s.dirs[lower]);
    };
    chain('uarm' + side, 'farm' + side, LEN.uarm, V3().copy(chest).addScaledVector(s.shoulders, sgn * LEN.shoulder));
    chain('thigh' + side, 'shin' + side, LEN.thigh, V3(sgn * LEN.hip, hipY, 0));
  }
  const neck = V3().copy(s.torso).lerp(UP, 0.65).normalize();
  parts.head.position.copy(chest).addScaledVector(s.torso, 0.17); orient(parts.head, s.head, neck);
  parts.scarf.position.copy(chest).addScaledVector(s.torso, 0.1); parts.scarf.position.x += 0.13; parts.scarf.position.z += 0.17;
  parts.scarf.rotation.set(-0.9 - 0.25 * Math.sin(s.phase * 2) - air * 0.8, 0, 0.15 + 0.1 * Math.sin(s.phase));

  // 3. Hela figuren: fil, hopphöjd, lutning i sidled och ett litet snubbel vid krock
  avatar.position.set(p.x, p.y + deck, 0);
  avatar.rotation.set(-0.35 * p.stumble * Math.sin(p.stumble * 9), 0, clamp(-p.vx * 0.045, -0.3, 0.3) + 0.25 * p.stumble * Math.sin(p.stumble * 14));
}

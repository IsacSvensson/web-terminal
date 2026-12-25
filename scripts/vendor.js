/* Samlar biblioteken i public/vendor, så att spelet aldrig behöver hämta något från internet.
   Körs när Docker-imagen byggs, eller med "npm run vendor" vid utveckling. */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const OUT = new URL('../public/vendor/', import.meta.url), NM = new URL('../node_modules/', import.meta.url);
const FILES = {
  'three/build/three.module.js': 'three/three.module.js', 'three/build/three.core.js': 'three/three.core.js', 'three/LICENSE': 'three/LICENSE',
  '@mediapipe/tasks-vision/vision_bundle.mjs': 'mediapipe/vision_bundle.mjs',
  '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js': 'mediapipe/vision_wasm_internal.js',
  '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm': 'mediapipe/vision_wasm_internal.wasm',
  '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2': 'fonts/lilita-one.woff2',
  '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2': 'fonts/nunito.woff2',
};
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const MODEL_SHA256 = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';

for (const d of ['three', 'mediapipe', 'fonts']) await mkdir(new URL(d, OUT), { recursive: true });
for (const [from, to] of Object.entries(FILES)) await cp(new URL(from, NM), new URL(to, OUT));

const target = new URL('mediapipe/pose_landmarker_lite.task', OUT), sha = b => createHash('sha256').update(b).digest('hex');
let model = await readFile(target).catch(() => null);
if (!model || sha(model) !== MODEL_SHA256) {
  const res = await fetch(MODEL);
  if (!res.ok) throw new Error(`Modellen gick inte att hämta: ${res.status}`);
  model = Buffer.from(await res.arrayBuffer());
  if (sha(model) !== MODEL_SHA256) throw new Error('Modellfilen har fel kontrollsumma.');
  await writeFile(target, model);
}
console.log('Biblioteken ligger i public/vendor.');

import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const SIMPLIFIER = 'https://cdn.jsdelivr.net/npm/meshoptimizer@0.21.0/meshopt_simplifier.module.js';
let MeshoptSimplifier, loading;
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { scene, moon, setFlakes, snowMat, snowFine, skyU } from './world.js';
import { shadowMat } from './player.js';
import { S } from './ui.js';

export const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
export const auto = { level: 0 };
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const camera = new THREE.PerspectiveCamera(60, 1, .1, 420);
const touch = matchMedia('(pointer: coarse)').matches;
let composer;
// Potato: no point lights, and character meshes cut to a fraction of their triangles
export function detail() {
  const potato = S.preset === 3;
  if (potato && !loading) loading = import(SIMPLIFIER).then(async m => { await m.MeshoptSimplifier.ready; MeshoptSimplifier = m.MeshoptSimplifier; detail(); })
    .catch(e => console.warn('Potato mode keeps full character models', e));
  scene.traverse(o => {
    if (o.isPointLight && o.userData.pool) o.visible = !potato;
    if (!o.isSkinnedMesh || o.userData.keep) return;
    const full = o.userData.full ||= o.geometry;
    o.geometry = potato && MeshoptSimplifier ? full.userData.lite ||= simplify(full) : full;
  });
}
function simplify(full) {
  const g = mergeVertices(full), index = new Uint32Array(g.index.array), target = Math.floor(index.length * .08 / 3) * 3;
  const [out] = MeshoptSimplifier.simplify(index, new Float32Array(g.attributes.position.array), 3, target, .2);
  g.setIndex(new THREE.BufferAttribute(out, 1)); return g;
}

// Past this distance the fog is opaque, so nothing needs drawing
export const viewRange = () => S.fog ? 2.15 * S.view / [0, .022, .064][S.fog] : 260;
export function applyGraphics() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, [2, 1, 1.5, 1, 2][S.preset]) * S.scale * [1, .85, .72, .6][auto.level];
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  setFlakes(Math.round([1500, 4500, 8000, 300, 10000][S.preset] * (touch ? .6 : 1) * [1, .85, .65, .5][auto.level]));
  snowMat.uniforms.px.value = pr * h / 900;
  moon.castShadow = S.shadows > 0;
  if (moon.shadow.mapSize.x !== S.shadows && S.shadows) {
    moon.shadow.mapSize.set(S.shadows, S.shadows); moon.shadow.map?.dispose(); moon.shadow.map = null;
  }
  snowFine.value = S.preset === 0 || S.preset === 3 ? 0 : 1;
  shadowMat.visible = !S.shadows; skyU.q.value = S.preset === 3 ? 0 : 1;
  detail();
  scene.fog.density = [0, .022, .064][S.fog] / S.view;
  camera.far = viewRange() + 15; camera.updateProjectionMatrix();
  composer?.passes.forEach(p => p.dispose?.()); composer?.dispose(); composer = null;
  if (S.aa === 'off' && !S.fx) return;
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: S.aa === 'msaa' ? 4 : 0 }));
  composer.addPass(new RenderPass(scene, camera));
  if (S.fx) composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), .35, .4, .8));
  composer.addPass(new OutputPass());
  if (S.aa === 'smaa') composer.addPass(new SMAAPass(w * pr, h * pr));
  if (S.aa === 'fxaa') { const p = new ShaderPass(FXAAShader); p.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); composer.addPass(p); }
  composer.setPixelRatio(pr); composer.setSize(w, h);
}
// Auto performance: judge 3 s windows; drop after 2 slow ones, recover after 8 good ones
let prev = 0, sum = 0, count = 0, slow = 0, good = 0, ceiling = 0, raised = false;
export function adapt(now) {
  const gap = now - prev; prev = now;
  if (!S.auto) { if (auto.level) { auto.level = 0; applyGraphics(); } return; }
  if (gap > 250) { sum = count = 0; return; }
  sum += gap; count++;
  if (sum < 3000) return;
  const ratio = sum / count / (S.preset === 3 ? 33.3 : 16.7); sum = count = 0;
  slow = ratio > 1.25 ? slow + 1 : 0; good = ratio < 1.08 ? good + 1 : 0;
  if (slow >= 2 && auto.level < 3) { if (raised) ceiling = auto.level + 1; auto.level++; raised = false; slow = 0; applyGraphics(); }
  else if (good >= 8 && auto.level > ceiling) { auto.level--; raised = true; good = 0; applyGraphics(); }
}
export const draw = () => composer ? composer.render() : renderer.render(scene, camera);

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
import { scene, moon, setFlakes, snowMat } from './world.js';
import { S } from './ui.js';

export const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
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
    if (o.isPointLight) o.visible = !potato;
    if (!o.isSkinnedMesh) return;
    const full = o.userData.full ||= o.geometry;
    o.geometry = potato && MeshoptSimplifier ? full.userData.lite ||= simplify(full) : full;
  });
}
function simplify(full) {
  const g = mergeVertices(full), index = new Uint32Array(g.index.array), target = Math.floor(index.length * .08 / 3) * 3;
  const [out] = MeshoptSimplifier.simplify(index, new Float32Array(g.attributes.position.array), 3, target, .2);
  g.setIndex(new THREE.BufferAttribute(out, 1)); return g;
}

export function applyGraphics() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, [1, 1.25, 1.75, 1][S.preset]) * S.scale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  setFlakes(Math.round([1200, 3500, 6000, 250][S.preset] * (touch ? .6 : 1)));
  snowMat.uniforms.px.value = pr * h / 900;
  moon.castShadow = S.shadows > 0;
  if (moon.shadow.mapSize.x !== S.shadows && S.shadows) {
    moon.shadow.mapSize.set(S.shadows, S.shadows); moon.shadow.map?.dispose(); moon.shadow.map = null;
  }
  detail();
  scene.fog.density = [0, .012, .022][S.fog];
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
export const draw = () => composer ? composer.render() : renderer.render(scene, camera);

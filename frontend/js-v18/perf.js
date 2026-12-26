import * as THREE from 'three';
import { S } from './ui.js';
import { viewRange } from './gfx.js';
// Keeps the GPU cool: a few pooled lights, distance culling and half-rate shadows
const sources = [], culled = [], pool = [], frustum = new THREE.Frustum(), mat = new THREE.Matrix4(), ball = new THREE.Sphere(), at = new THREE.Vector3();
let gl, checked = 0, odd = false;
export function setupPerf(renderer, scene) {
  gl = renderer; gl.shadowMap.autoUpdate = false;
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (o.isPointLight) sources.push(o);
    if (o.userData.cull === 'moving') culled.push([o, new THREE.Sphere(o.position, 5)]); else if (o.userData.cull) { const b = new THREE.Box3().setFromObject(o); if (o.isInstancedMesh) { o.computeBoundingSphere(); culled.push([o, o.boundingSphere]); } else culled.push([o, b.getBoundingSphere(new THREE.Sphere())]); }
  });
  for (const s of sources) s.visible = false;
  for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 10); l.userData.pool = true; l.visible = S.preset !== 3; scene.add(l); pool.push(l); }
}
export function updatePerf(now, camera, players, me) {
  if ((odd = !odd)) gl.shadowMap.needsUpdate = true;
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const q of players) {
    ball.center.copy(q.root.position); ball.center.y = q.body.position.y + .9; ball.radius = 1.8;
    q.root.visible = q === me || (frustum.intersectsSphere(ball) && ball.center.distanceTo(camera.position) < viewRange());
  }
  if (now - checked < 250) return;
  checked = now;
  const range = viewRange();
  const split = [16, 24, 32, 0, 48][S.preset];
  for (const [o, s] of culled) {
    const d = s.center.distanceTo(camera.position) - s.radius, lod = o.userData.lod;
    o.visible = d < range && (!lod || (lod === 'near') === (d < split));
  }
  const near = sources.map(s => [s, s.getWorldPosition(at).distanceTo(camera.position) - s.distance]).sort((a, b) => a[1] - b[1]);
  pool.forEach((l, i) => { const s = near[i]?.[0]; if (!s) return; s.getWorldPosition(l.position); l.color.copy(s.color); l.intensity = s.intensity; l.distance = s.distance; });
}

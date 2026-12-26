import * as THREE from 'three';
import { scene, obstacles, heightAt, HOUSES, HALLS } from './world.js';

const lam = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
function box(parent, w, h, d, c, x, y, z, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); m.rotation.set(0, ry, rz); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
// Where the beds and sofas are. The letters match the server.
export const BEDS = {}, SOFAS = {};
export const houses = HOUSES.map(([x, z], i) => {
  BEDS['efiklm'[i]] = { x: x - 2.2, z: z - 1.6 }; SOFAS['ghjnop'[i]] = { x: x + 1.7, z: z + .2, r: Math.PI };
  const low = new THREE.Group(), high = new THREE.Group(); low.position.set(x, 0, z); high.position.copy(low.position); scene.add(low, high); low.userData.cull = high.userData.cull = true;
  const wall = [0x9a5f3a, 0x7d4a55, 0x55708a, 0x4f7a5a, 0x8a6a3a, 0x6a5a8a][i], trim = 0xf2e8d8;
  box(low, 8, .08, 7, 0x6e4a2e, 0, .02, 0); box(low, 3, .03, 2.4, 0xa3262f, 1.7, .08, -1); // floor and rug
  // walls: [width, depth, x, z]. The bottom stays when you're inside, the top is cut away.
  for (const [w, d, px, pz] of [[8, .25, 0, -3.5], [.25, 7, -4, 0], [.25, 7, 4, 0], [3, .25, -2.5, 3.5], [3, .25, 2.5, 3.5]]) {
    box(low, w, 1, d, wall, px, .5, pz); box(low, w + .06, .09, d + .06, trim, px, 1.02, pz); box(high, w, 1.8, d, wall, px, 1.95, pz);
    const n = Math.ceil(Math.max(w, d) / .5);
    for (let k = 0; k <= n; k++) obstacles.push({ x: x + px + (w > d ? -w / 2 + w * k / n : 0), z: z + pz + (d > w ? -d / 2 + d * k / n : 0), r: .28, wall: i });
  }
  box(high, 2, .5, .26, wall, 0, 2.6, 3.5); box(high, .9, 2.1, .1, 0x4a2d1c, -1.3, 1.05, 3.85, 1.2); // lintel and open door
  for (const px of [-2.5, 2.5]) { box(high, 1.2, 1, .3, trim, px, 1.8, 3.52); box(high, 1, .8, .33, 0xffd98a, px, 1.8, 3.52).material.emissive.set(0xaa7a30); box(high, .07, .8, .36, trim, px, 1.8, 3.52); }
  for (const s of [-1, 1]) { // pitched roof with snow on it
    box(high, 4.9, .18, 8, 0x3a2430, s * 2.1, 3.75, 0, 0, -s * .48); box(high, 4.7, .14, 8.1, 0xe8f0ff, s * 2.08, 3.9, 0, 0, -s * .48);
  }
  const gable = new THREE.Shape(); gable.moveTo(-4, 0); gable.lineTo(4, 0); gable.lineTo(0, 1.95); gable.lineTo(-4, 0);
  for (const pz of [-3.5, 3.5]) { const g = new THREE.Mesh(new THREE.ShapeGeometry(gable), lam(wall, { side: THREE.DoubleSide })); g.position.set(0, 2.85, pz); high.add(g); }
  box(high, .9, 4, .7, 0x6b6168, 1.7, 3, -3.2); box(high, 1.1, .2, .9, 0xe8f0ff, 1.7, 5.1, -3.2); // chimney
  box(low, 1.8, 1.1, .6, 0x6b6168, 1.7, .55, -3.1); box(low, 1, .65, .1, 0x140a08, 1.7, .4, -2.78); box(low, 2.1, .14, .8, 0x4a2d1c, 1.7, 1.15, -3.05); // fireplace
  const flames = [-.22, 0, .22].map((fx, k) => { const f = new THREE.Mesh(new THREE.ConeGeometry(.14, .42, 8), new THREE.MeshBasicMaterial({ color: k === 1 ? 0xffd23c : 0xff6a1a })); f.position.set(1.7 + fx, .3, -2.7); low.add(f); return f; });
  obstacles.push({ x: x + 1.7, z: z - 3, r: .8 });
  box(low, 1.8, .3, .8, 0x2f5b4c, 1.7, .38, .2); box(low, 1.8, .7, .22, 0x2f5b4c, 1.7, .75, .62); // sofa facing the fire
  obstacles.push({ x: x + 1.7, z: z + .38, r: .5, hw: 1.1, hd: .45 });
  for (const s of [-1, 1]) box(low, .2, .55, .85, 0x24473b, 1.7 + s * 1, .5, .25);
  const fire = new THREE.PointLight(0xff8a3a, 16, 9); fire.position.set(1.7, 1.2, -2); low.add(fire);
  const puffs = [0, 1, 2, 3].map(k => { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 1), lam(0xb8bfce, { transparent: true, opacity: .5, depthWrite: false })); high.add(p); return p; });
  return { x, z, high, flames, puffs, i };
});
export const inside = p => [...houses, ...HALLS].find(h => Math.abs(p.x - h.x) < (h.w || 8) / 2 - .1 && Math.abs(p.z - h.z) < (h.d || 7) / 2 - .1);
export function updateHouses(t, p) {
  const now = p && inside(p);
  for (const h of houses) {
    h.high.traverse(m => { if (m.isMesh) m.castShadow = h !== now; }); // roof stays visible, no shadow indoors
    h.flames.forEach((f, k) => f.scale.y = .8 + Math.sin(t * 11 + k * 2) * .25);
    h.puffs.forEach((q, k) => { const u = (t * .18 + k / 4) % 1; q.position.set(1.7 + u * 1.2, 5.2 + u * 3, -3.2); q.scale.setScalar(.5 + u * 1.4); });
  }
}

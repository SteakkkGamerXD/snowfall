// Local-only snow rabbits that hop around you; not synced between players
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, obstacles, heightAt, LAVA } from './world.js';
const part = (hex, r, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz).translate(x, y, z), c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const FUR = 0xe9edf5, PINK = 0xe7a6ae, DARK = 0x15131a;
const geo = mergeGeometries([part(FUR, .16, 0, .17, -.04, .9, .95, 1.25), part(FUR, .1, 0, .31, .15), part(FUR, .06, 0, .2, -.26),
  ...[-1, 1].flatMap(s => [part(FUR, .04, s * .045, .47, .12, .8, 3, .6), part(PINK, .022, s * .045, .47, .14, .7, 3.6, .4),
    part(DARK, .016, s * .055, .34, .23), part(FUR, .06, s * .09, .05, .02, .7, .6, 1.8)])]);
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x20242e, flatShading: true });
const bunnies = Array.from({ length: 7 }, () => {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.visible = false; scene.add(m);
  return { m, wait: Math.random() * 2, u: 1, from: new THREE.Vector2(), to: new THREE.Vector2() };
});
const free = (x, z) => Math.hypot(x - LAVA.x, z - LAVA.z) > LAVA.r + 1 && !obstacles.some(o => !o.off && Math.hypot(x - o.x, z - o.z) < (o.hw ? o.hd : o.r) + .2);
export function updateRabbits(dt, p) {
  for (const b of bunnies) {
    const at = b.m.position;
    if (!p) { b.m.visible = false; continue; }
    const gap = Math.hypot(at.x - p.x, at.z - p.z);
    if (!b.m.visible || gap > 26) { // appear somewhere out in the fog
      const a = Math.random() * 6.283, q = 4.5 + Math.random() * 9, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      if (!free(x, z)) continue;
      at.set(x, heightAt(x, z), z); b.u = 1; b.m.visible = true; continue;
    }
    const scared = gap < 3.5;
    if (b.u >= 1) {
      if ((b.wait -= dt) > 0 && !scared) continue;
      const a = scared ? Math.atan2(at.x - p.x, at.z - p.z) + (Math.random() - .5) : Math.random() * 6.283, q = scared ? 1.5 : .5 + Math.random() * .7;
      const x = at.x + Math.sin(a) * q, z = at.z + Math.cos(a) * q;
      b.wait = Math.random() < .7 ? .08 : 1 + Math.random() * 3;
      if (!free(x, z)) continue;
      b.from.set(at.x, at.z); b.to.set(x, z); b.u = 0; b.m.rotation.y = a;
    }
    b.u = Math.min(1, b.u + dt / (scared ? .24 : .38));
    const x = b.from.x + (b.to.x - b.from.x) * b.u, z = b.from.y + (b.to.y - b.from.y) * b.u, air = Math.sin(b.u * Math.PI);
    at.set(x, heightAt(x, z) + air * .22, z); b.m.rotation.x = (b.u - .5) * air * .9;
  }
}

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
// Deer: bigger, slower, and only now and then
const hide = new THREE.MeshLambertMaterial({ color: 0x9a6a42, emissive: 0x1c120c }), horn = new THREE.MeshLambertMaterial({ color: 0xe0cfae });
const deer = Array.from({ length: 2 }, (_, i) => {
  const g = new THREE.Group(), put = (p, geo, mt, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mt); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; p.add(m); return m; };
  put(g, new THREE.CapsuleGeometry(.24, .6, 4, 10), hide, 0, .95, 0, Math.PI / 2);
  put(g, new THREE.CapsuleGeometry(.1, .4, 4, 8), hide, 0, 1.28, .46, .55);
  put(g, new THREE.CapsuleGeometry(.12, .2, 4, 8), hide, 0, 1.56, .66, Math.PI / 2);
  put(g, new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshLambertMaterial({ color: 0x181010 }), 0, 1.55, .9);
  put(g, new THREE.SphereGeometry(.11, 8, 6), horn, 0, 1.05, -.54);
  for (const s of [-1, 1]) { put(g, new THREE.ConeGeometry(.05, .16, 6), hide, s * .14, 1.68, .56, 0, -s * .8); put(g, new THREE.CylinderGeometry(.015, .025, .38, 5), horn, s * .12, 1.83, .57, -.2, -s * .45); put(g, new THREE.CylinderGeometry(.01, .015, .18, 5), horn, s * .2, 1.91, .63, .7, -s * .2); }
  const legs = [[-1, .3], [1, .3], [-1, -.3], [1, -.3]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x * .15, .8, z); put(l, new THREE.CylinderGeometry(.055, .035, .8, 7), hide, 0, -.4, 0); g.add(l); return l; });
  g.visible = false; scene.add(g);
  return { g, legs, wait: 8 + i * 30 + Math.random() * 15, rest: 0, r: 0, step: 0 };
});
function updateDeer(dt, p) {
  for (const d of deer) {
    const at = d.g.position;
    if (!p) { d.g.visible = false; continue; }
    if (!d.g.visible) {
      if ((d.wait -= dt) > 0) continue;
      const a = Math.random() * 6.283, q = 11 + Math.random() * 7, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      if (free(x, z)) { at.set(x, heightAt(x, z), z); d.g.visible = true; d.r = Math.random() * 6.283; }
      continue;
    }
    const gap = Math.hypot(at.x - p.x, at.z - p.z);
    if (gap > 30) { d.g.visible = false; d.wait = 35 + Math.random() * 40; continue; }
    const scared = gap < 5;
    if (scared) d.r = Math.atan2(at.x - p.x, at.z - p.z);
    else if ((d.rest -= dt) < -4) { d.rest = 2 + Math.random() * 4; d.r += Math.random() * 3 - 1.5; }
    const speed = scared ? 4 : d.rest > 0 ? 0 : .8, x = at.x + Math.sin(d.r) * speed * dt, z = at.z + Math.cos(d.r) * speed * dt;
    const clear = free(x, z);
    if (!clear) d.r += 1.5; else at.set(x, heightAt(x, z), z);
    d.step += dt * speed * 4;
    d.g.rotation.y += Math.atan2(Math.sin(d.r - d.g.rotation.y), Math.cos(d.r - d.g.rotation.y)) * Math.min(1, dt * 6);
    d.legs.forEach((l, i) => l.rotation.x = speed && clear ? Math.sin(d.step + (i === 1 || i === 2 ? Math.PI : 0)) * (scared ? .8 : .4) : 0);
  }
}
export function updateRabbits(dt, p) {
  updateDeer(dt, p);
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

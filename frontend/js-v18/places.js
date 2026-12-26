import * as THREE from 'three';
import { scene, obstacles, heightAt } from './world.js';
function put(geo, color, x, y, z, solid, glow) {
  const m = new THREE.Mesh(geo, glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, heightAt(x, z) + y, z); m.castShadow = !glow; m.userData.cull = true; scene.add(m); if (solid) obstacles.push({ x, z, r: solid });
}
const ring = (n, r, fn) => { for (let i = 0; i < n; i++) fn(Math.cos(i / n * 6.283) * r, Math.sin(i / n * 6.283) * r, i); };
// stone circle
ring(9, 6, (x, z) => put(new THREE.BoxGeometry(1, 3, .7), 0x6d7690, 75 + x, 1.3, -5 + z, .7));
// lantern garden
ring(10, 7, (x, z) => { put(new THREE.CylinderGeometry(.07, .09, 2), 0x2a2d38, -75 + x, 1, 30 + z, .2); put(new THREE.SphereGeometry(.24), 0xffc66a, -75 + x, 2.1, 30 + z, 0, true); });
// giant crystals
ring(7, 3, (x, z, i) => put(new THREE.ConeGeometry(.6, 2 + i % 3, 5), 0x8fe0ff, 30 + x, 1 + (i % 3) / 2, 90 + z, .6, true));

import { HALLS } from './world.js';
const block = (w, h, d, c, x, y, z, glow) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z, 0, glow);
HALLS.forEach((H, id) => {
  const { x, z, w, d, kind } = H, church = kind === 'church';
  const wall = church ? 0x8b93ab : kind === 'mansion' ? 0x7d3f4a : 0x855333, trim = 0xf2e8d8;
  block(w, .08, d, church ? 0x4b4f61 : 0x6e4a2e, x, .03, z);
  const line = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), sx = Math.abs(x2 - x1) || .3, sz = Math.abs(z2 - z1) || .3;
    block(sx, 4.6, sz, wall, (x1 + x2) / 2, 2.3, (z1 + z2) / 2); block(sx + .1, .15, sz + .1, trim, (x1 + x2) / 2, 4.65, (z1 + z2) / 2);
    for (let i = 0, n = Math.ceil(len / .5); i <= n; i++) obstacles.push({ x: x1 + (x2 - x1) * i / n, z: z1 + (z2 - z1) * i / n, r: .28, wall: id + 10 });
  };
  const l = x - w / 2, r = x + w / 2, back = z - d / 2, front = z + d / 2;
  line(l, back, r, back); line(l, back, l, front); line(r, back, r, front); line(l, front, x - 1.6, front); line(x + 1.6, front, r, front);
  for (let k = back + 2.5; k < front - 1; k += 3.5) for (const s of [l - .02, r + .02]) block(.34, 1.8, 1, church ? [0xff7a8a, 0x7ac8ff, 0xffd36b][Math.abs(Math.round(k)) % 3] : 0xffd98a, s, 2.3, k, true);
  block(1.6, .03, d - 3, 0xa3262f, x, .09, z);
  if (church) { // pews, altar, candles, cross and bell tower
    for (let k = back + 6; k < front - 3; k += 1.8) for (const s of [-1, 1]) { block(w / 2 - 2.2, .45, .5, 0x5a3a22, x + s * (w / 4 + .2), .3, k); block(w / 2 - 2.2, .6, .12, 0x5a3a22, x + s * (w / 4 + .2), .8, k + .25); obstacles.push({ x: x + s * (w / 4 + .2), z: k, r: .7 }); }
    block(3, 1.1, 1, trim, x, .55, back + 2); block(.25, 2.4, .2, 0xffd36b, x, 3, back + .3, true); block(1.3, .25, .2, 0xffd36b, x, 3.5, back + .3, true);
    for (const s of [-1.2, -.6, .6, 1.2]) block(.08, .4, .08, 0xffe2a0, x + s, 1.3, back + 2, true);
    block(3, 5, 3, wall, x, 7.2, front - 1.5); put(new THREE.ConeGeometry(2.6, 4, 4), 0x2c3558, x, 11.7, front - 1.5); block(.2, 1.4, .2, 0xffd36b, x, 14.2, front - 1.5, true); block(.8, .2, .2, 0xffd36b, x, 14.4, front - 1.5, true);
  } else { // long dining table, fireplace, tree, sofas, shelves and chandelier
    block(5, .15, 1.6, 0x5a3a22, x - w / 4, .85, z); for (let k = -2; k <= 2; k++) { obstacles.push({ x: x - w / 4 + k, z, r: .7 }); for (const s of [-1.3, 1.3]) block(.6, .5, .6, 0x3e2a1c, x - w / 4 + k * 1.1, .3, z + s); block(.08, .3, .08, 0xffe2a0, x - w / 4 + k, 1.1, z, true); }
    block(3, 1.8, .8, 0x6b6168, x + w / 4, .9, back + .6); block(1.6, .8, .1, 0xff8a2a, x + w / 4, .55, back + 1.02, true);
    for (const s of [-1, 1]) { block(.8, .5, 2.4, 0x2f5b4c, x + w / 4 + s * 2, .35, back + 3.5); obstacles.push({ x: x + w / 4 + s * 2, z: back + 3.5, r: 1 }); }
    for (let k = 0; k < 3; k++) put(new THREE.ConeGeometry(1.2 - k * .3, 1.3, 9), 0x1f6b48, r - 2, .9 + k * .8, front - 2); obstacles.push({ x: r - 2, z: front - 2, r: 1 });
    for (let k = 0; k < 4; k++) block(.5, 3, 1.4, 0x4a2d1c, l + .5, 1.5, back + 1.5 + k * 1.7);
    ring(8, 1, (a, b) => block(.14, .25, .14, 0xffd98a, x + a, 4.1, z + b, true));
    for (const s of [-1, 1]) { const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, .25, .8), new THREE.MeshLambertMaterial({ color: 0xe8f0ff })); roof.position.set(x, heightAt(x, z) + 4.85, z + s * d / 2); scene.add(roof); }
  }
  const lamp = new THREE.PointLight(0xffb060, 40, Math.max(w, d)); lamp.position.set(x, 3.8, z); scene.add(lamp);
});
// christmas market and frozen pond
for (let i = 0; i < 8; i++) { const x = -55 + (i % 4) * 5, z = -120 + Math.floor(i / 4) * 8;
  block(3, 1, 1.2, 0x855333, x, .5, z); block(3.4, .2, 2, i % 2 ? 0xb3141f : 0x1f6b48, x, 2.6, z); for (const s of [-1.4, 1.4]) block(.12, 2.6, .12, 0xf2e8d8, x + s, 1.3, z); block(2.6, .12, .12, 0xffd36b, x, 2.4, z + .7, true); obstacles.push({ x, z, r: 1.6 }); }
put(new THREE.CylinderGeometry(14, 14, .1, 48), 0x8fc4e8, 110, .1, 15);
ring(12, 15.5, (a, b) => { block(.12, 2, .12, 0x2a2d38, 110 + a, 1, 15 + b); put(new THREE.SphereGeometry(.22), 0xffc66a, 110 + a, 2.1, 15 + b, 0, true); });

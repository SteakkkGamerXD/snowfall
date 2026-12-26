import * as THREE from 'three';
import { scene, obstacles, heightAt } from './world.js';

export const BALLS = [[5, 13], [-12, -6], [14, -8], [-4, -14], [10, 17], [-16, 10], [2, -18], [18, 3]];
for (let i = 0; i < 70; i++) { // same spiral as the server
  const a = i * 2.39996, r = 6 + Math.sqrt(i) * 3.8, x = Math.round(Math.cos(a) * r * 100) / 100, z = Math.round(Math.sin(a) * r * 100) / 100;
  if (Math.hypot(x - 13, z - 9) > 4) BALLS.push([x, z]);
}
export const MAN = { x: -5, z: 13 };
export const BENCHES = [{ x: 6, z: 10, r: Math.PI + .5 }, { x: -11, z: -9, r: .9 }];
const lam = c => new THREE.MeshLambertMaterial({ color: c });
function add(parent, geo, color, x, y, z, rx = 0, rz = 0) {
  const m = new THREE.Mesh(geo, lam(color)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m;
}
const group = (x, z) => { const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); scene.add(g); return g; };
const ball = r => new THREE.SphereGeometry(r, 20, 14);

const pickups = BALLS.map(([x, z]) => { const g = group(x, z); add(g, ball(.24), 0xf4f8ff, 0, .24, 0).userData.cull = true; return g; });
for (const b of BENCHES) {
  const g = group(b.x, b.z); g.userData.cull = true; g.rotation.y = b.r; obstacles.push({ x: b.x, z: b.z, r: .5, hw: .95, hd: .45, a: b.r });
  for (const z of [-.18, .02, .22]) add(g, new THREE.BoxGeometry(1.8, .07, .18), 0x7a4a2a, 0, .52, z);
  for (const y of [.85, 1.08]) add(g, new THREE.BoxGeometry(1.8, .17, .06), 0x7a4a2a, 0, y, -.33, -.1);
  for (const x of [-.82, .82]) { add(g, new THREE.BoxGeometry(.09, .52, .55), 0x25262c, x, .26, 0); add(g, new THREE.BoxGeometry(.09, .7, .08), 0x25262c, x, .85, -.34, -.1); }
}

// Snowman: three stacked balls plus accessories
const man = group(MAN.x, MAN.z); man.userData.cull = true; obstacles.push({ x: MAN.x, z: MAN.z, r: .8 });
add(man, new THREE.RingGeometry(.9, 1, 32), 0x8fd0ff, 0, .07, 0, -Math.PI / 2);
const parts = [[.62, .55], [.44, 1.4], [.3, 2]].map(([r, y]) => add(man, ball(r), 0xeef4ff, 0, y, 0));
const acc = { hat: new THREE.Group(), scarf: new THREE.Group(), nose: new THREE.Group(), arms: new THREE.Group() };
add(acc.hat, new THREE.CylinderGeometry(.34, .34, .05, 16), 0x1c1c22, 0, 2.25, 0); add(acc.hat, new THREE.CylinderGeometry(.2, .22, .34, 16), 0x1c1c22, 0, 2.43, 0);
add(acc.hat, new THREE.CylinderGeometry(.225, .225, .08, 16), 0xc0303c, 0, 2.31, 0);
add(acc.scarf, new THREE.TorusGeometry(.27, .08, 8, 24), 0xc0303c, 0, 1.74, 0, Math.PI / 2); add(acc.scarf, new THREE.BoxGeometry(.14, .45, .08), 0xc0303c, .14, 1.52, .38, -.2);
add(acc.nose, new THREE.ConeGeometry(.06, .32, 10), 0xff8a2a, 0, 2, .43, Math.PI / 2);
for (const x of [-.11, .11]) add(acc.nose, ball(.038), 0x15151a, x, 2.1, .27);
for (const y of [1.28, 1.46]) add(acc.nose, ball(.045), 0x15151a, 0, y, .43);
for (const s of [-1, 1]) { add(acc.arms, new THREE.CylinderGeometry(.025, .04, .8, 6), 0x5a3a22, s * .7, 1.6, 0, 0, -s * 1.1); add(acc.arms, new THREE.CylinderGeometry(.018, .018, .28, 6), 0x5a3a22, s * .98, 1.8, 0, 0, -s * .3); }
for (const k in acc) man.add(acc[k]);

export const state = { gone: {}, inv: {}, man: { balls: 0, deco: [] } };
const goal = document.createElement('div'); goal.className = 'glass'; goal.id = 'goal'; goal.hidden = true;
goal.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:8px 14px;text-align:center;font-size:13px;width:max-content;max-width:44vw';
document.body.append(goal);
export function apply(m, myId) {
  const now = performance.now();
  state.inv = m.inv; state.man = m.man; state.flowers = m.flowers; state.wilt = Object.fromEntries(Object.entries(m.wilt || {}).map(([i, s]) => [i, now + s * 1000])); state.gone = {};
  for (const i in m.gone) state.gone[i] = now + m.gone[i] * 1000;
  parts.forEach((p, i) => p.visible = i < m.man.balls);
  for (const k in acc) acc[k].visible = m.man.deco.includes(k);
  const have = m.inv[myId] || 0, n = m.man.balls, d = m.man.deco.length, tick = (ok, text) => (ok ? '✅ ' : '⬜ ') + text;
  goal.hidden = false;
  if (matchMedia('(pointer: coarse)').matches) goal.textContent = d === 4 ? '⛄ Complete!' : `⛄ Bag ${have} · Built ${n}/3 · Decor ${d}/4`;
  else goal.textContent = d === 4 ? '⛄ Your snowman is complete!' : `⛄ Build a snowman  ${tick(n + have >= 3, `Collect (bag: ${have})`)}  ${tick(n === 3, `Place ${n}/3`)}  ${tick(false, `Decorate ${d}/4`)}`;
}
export function update(t) {
  const now = performance.now();
  pickups.forEach((g, i) => { g.visible = !(state.gone[i] > now); g.children[0].position.y = .3 + Math.sin(t * 2 + i) * .06; });
}
export const nearBall = p => BALLS.findIndex(([x, z], i) => !(state.gone[i] > performance.now()) && Math.hypot(p.x - x, p.z - z) < 2.3);

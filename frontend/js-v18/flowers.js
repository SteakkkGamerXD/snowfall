// Flower shop where the spawn bed was, flowers in hand, and proposal hearts
import * as THREE from 'three';
import { scene, heightAt } from './world.js';
import { BED as SHOP } from './ride.js';
import { holdFlower } from './mixamo.js';
export { SHOP };
export const FLOWERS = [['🌼', 'Daisy', 2, 0xfff6d8], ['🌷', 'Tulip', 4, 0xff5fa2], ['🌹', 'Rose', 6, 0xd5102c]]; // prices match the server
const add = (p, geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: .18 })); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = r => new THREE.SphereGeometry(r, 10, 8);
export function bloom(i) { // origin is where the hand holds the stem
  const g = new THREE.Group(), c = FLOWERS[i][3];
  add(g, new THREE.CylinderGeometry(.008, .008, .3, 6), 0x2f7a3a, 0, .07, 0); add(g, ball(.03), 0x3f9a4a, .03, .08, 0).scale.set(1.4, .4, .8);
  if (i === 0) { for (let k = 0; k < 8; k++) add(g, ball(.025), c, Math.cos(k * .785) * .042, .23, Math.sin(k * .785) * .042).scale.y = .45; add(g, ball(.025), 0xffc21a, 0, .24, 0); }
  else if (i === 1) for (let k = 0; k < 3; k++) add(g, ball(.035), c, Math.cos(k * 2.1) * .018, .25, Math.sin(k * 2.1) * .018).scale.y = 1.6;
  else for (let k = 0; k < 3; k++) add(g, new THREE.TorusGeometry(.045 - k * .013, .016, 8, 14), c, 0, .23 + k * .014, 0).rotation.x = Math.PI / 2;
  return g;
}
const shop = new THREE.Group(); shop.position.set(SHOP.x, heightAt(SHOP.x, SHOP.z), SHOP.z); scene.add(shop);
add(shop, box(2.3, .8, .8), 0x7a4a2a, 0, .4, 0); add(shop, box(2.45, .1, .95), 0xf1e6d2, 0, .85, 0);
for (const x of [-1.15, 1.15]) add(shop, box(.1, 2.3, .1), 0x5a3218, x, 1.15, -.35);
for (let k = 0; k < 7; k++) add(shop, box(.36, .08, 1.3), k % 2 ? 0xf8f0f0 : 0xd8405a, (k - 3) * .36, 2.32, 0).rotation.x = .2;
for (let i = 0; i < 3; i++) {
  add(shop, new THREE.CylinderGeometry(.2, .15, .26, 12), 0x8894a8, (i - 1) * .7, 1.03, 0);
  for (let k = 0; k < 5; k++) { const f = bloom(i); f.position.set((i - 1) * .7 + Math.cos(k * 1.26) * .1, 1.12, Math.sin(k * 1.26) * .1); f.rotation.set(Math.sin(k * 1.26) * .3, 0, -Math.cos(k * 1.26) * .3); shop.add(f); }
}
const sign = (text, w, h, font) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd36b'; g.fillText(text, w / 2, h / 2); return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }); };
const title = new THREE.Sprite(sign('🌹 Flower Shop', 512, 96, '600 56px system-ui')); title.scale.set(2.4, .45, 1); title.position.y = 2.8; shop.add(title);
const lamp = new THREE.PointLight(0xffc27a, 6, 7); lamp.position.set(0, 1.9, .5); shop.add(lamp);
const heartMat = sign('❤️', 64, 64, '48px system-ui');
const hearts = Array.from({ length: 14 }, () => { const s = new THREE.Sprite(heartMat); s.visible = false; s.scale.setScalar(.16); scene.add(s); return s; });
const brown = new THREE.Color(0x4a2f18);
export const wilted = end => end ? THREE.MathUtils.clamp(1 - (end - performance.now()) / 3500, 0, 1) : 0;
export function wither(f, w) { // browns, droops and shrinks
  f.traverse(o => { if (!o.isMesh) return; o.userData.fresh ||= o.material.color.clone(); o.material.color.copy(o.userData.fresh).lerp(brown, w); o.material.emissive.copy(o.material.color); });
  f.scale.setScalar(1 - .45 * w * w); f.rotation.x = w * 1.2;
}
const UP = new THREE.Vector3(.55, .1, .83); // tipped forward and up from a relaxed arm
const flying = [];
export function throwFlower(scene_, type, from, dir) {
  const f = bloom(type); f.position.copy(from); scene_.add(f); flying.push({ f, from: from.clone(), dir, at: performance.now() });
}
function release(q) { q.fist?.open(); q.flower?.removeFromParent(); q.fist = q.flower = null; q.flowerType = undefined; }
export function updateFlowers(everyone, owned, wilt, now) {
  let love = null;
  for (const q of everyone) {
    let type = owned?.[q.slot];
    const P = q.pair?.act === 'propose' ? q.pair : null, age = P ? (now - P.at) / 1000 : 0;
    if (P) { type = (age < 3.5 ? q.slot === P.a : q.slot === P.b) ? P.flower : undefined; if (age > 3.5) love = { P, age }; }
    const R = q.reject;
    if (R) {
      const t = (now - R.at) / 1000; type = t < .87 ? R.flower : undefined;
      if (t > .6 && !R.swung) { R.swung = true; q.throwAt = now; q.thrown = true; }
      if (t >= .87) { throwFlower(scene, R.flower, q.root.position.clone().setY(q.body.position.y + 1.3), R.dir); q.reject = null; }
    }
    if (!q.model) continue;
    if (q.flowerType !== type) {
      release(q);
      if (type !== undefined) { q.flower = new THREE.Group(); q.flower.add(bloom(type)); q.fist = holdFlower(q.model, q.modelKey, q.flower, UP); q.flowerType = type; }
    }
    if (!q.flower) continue;
    q.fist.close();
    q.flower.visible = !q.fp;
    wither(q.flower.children[0], P ? 0 : wilted(wilt?.[q.slot]));
    if (q.ball) q.ball.visible = false;
  }
  for (let i = flying.length; i--;) {
    const p = flying[i], t = (now - p.at) / 1000, u = Math.min(1, t / .9), x = p.from.x + Math.sin(p.dir) * 4 * u, z = p.from.z + Math.cos(p.dir) * 4 * u;
    p.f.position.set(x, p.from.y * (1 - u) + (heightAt(x, z) + .05) * u + Math.sin(u * Math.PI) * 1.2, z); p.f.rotation.set(u * 7.85, p.dir, 0);
    if (t > 4) { p.f.removeFromParent(); flying.splice(i, 1); }
  }
  hearts.forEach((s, i) => {
    s.visible = !!love; if (!love) return;
    const u = (love.age * .45 + i / hearts.length) % 1, a = i * 2.4;
    s.position.set(love.P.x + Math.cos(a) * .55 * u, heightAt(love.P.x, love.P.z) + 1 + u * 1.6, love.P.z + Math.sin(a) * .55 * u);
    s.scale.setScalar(.2 * Math.sin(u * Math.PI));
  });
}

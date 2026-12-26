// Screen and body effects: frost in the cold, warm glow by fire and lava, visible breath
import * as THREE from 'three';
import { scene, snowMat, LAVA } from './world.js';
import { inside } from './house.js';
import { S } from './ui.js';
const layer = bg => { const e = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:' + bg; document.getElementById('hud').before(e); return e; };
function crystals() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(225,242,255,.55)';
  const branch = (x, y, a, l) => { if (l < 6) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = l / 22; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); branch(X, Y, a + (Math.random() - .5) * .5, l * .72); branch(X, Y, a + 1, l * .45); branch(X, Y, a - 1, l * .45); };
  for (let i = 0; i < 70; i++) { const u = Math.random() * 512, side = i % 4; branch(side < 2 ? u : (side - 2) * 512, side < 2 ? side * 512 : u, [1.57, -1.57, 0, 3.14][side] + Math.random() - .5, 14 + Math.random() * 24); }
  return c.toDataURL();
}
const frost = layer(`url(${crystals()}) center/100% 100%, radial-gradient(ellipse at center, #0000 55%, #bfe0ff66)`);
const warm = layer('radial-gradient(ellipse at 50% 65%, #0000 40%, #ff6a1a99)');
const hurt = layer('radial-gradient(ellipse at center, #ff7a1a55, #c3140acc)');
const snowed = layer('radial-gradient(circle at 30% 35%, #fffe 0 7%, #fff0 16%), radial-gradient(circle at 68% 55%, #fffd 0 10%, #fff0 22%), radial-gradient(circle at 55% 22%, #fffc 0 4%, #fff0 10%)');
let cold = 0, heat = 0, pain = 0, hit = 0, breathAt = 0;
export const splat = () => hit = 1;
export const burn = () => { pain = 1; cold = 0; };
const puffMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const puffs = [0, 1, 2, 3].map(() => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, transparent: true, depthWrite: false, opacity: 0 })); p.userData = { age: 9, v: new THREE.Vector3() }; scene.add(p); return p; });
let turn = 0;
export function updateFx(t, dt, me, camera) {
  const p = me?.root.position, home = p && inside(p);
  const seen = inside(camera.position) || home;
  if (seen) snowMat.uniforms.room.value.set(seen.x, seen.z, (seen.w || 8) / 2, (seen.d || 7) / 2); else snowMat.uniforms.room.value.set(0, 0, 0, 0);
  const lava = p ? Math.max(0, 1 - (Math.hypot(p.x - LAVA.x, p.z - LAVA.z) - LAVA.r) / 6) : 0;
  const fire = home ? (home.w ? .35 : Math.max(.4, 1 - Math.hypot(p.x - home.x - 1.7, p.z - home.z + 3) / 6)) : 0;
  heat += (Math.max(lava, fire) - heat) * Math.min(1, dt * 1.5);
  // frost creeps in over about 40 s outdoors and thaws quickly in the warmth
  cold = THREE.MathUtils.clamp(cold + dt * (!p ? -1 : heat > .15 || home ? -.25 : .025), 0, 1);
  pain = Math.max(0, pain - dt * .7); hit = Math.max(0, hit - dt * .5);
  const on = S.screen ? 1 : 0;
  frost.style.opacity = on * cold * .85; warm.style.opacity = on * heat * (.55 + .1 * Math.sin(t * 7) * Math.sin(t * 3.1));
  hurt.style.opacity = on * pain; snowed.style.opacity = on * Math.min(1, hit * 1.6);
  if (me && !home && heat < .2 && t > breathAt) {
    breathAt = t + (me.state === 'run' ? 1.1 : 3);
    const q = puffs[turn++ % 4], r = me.root.rotation.y;
    q.userData.age = 0; q.userData.v.set(Math.sin(r) * .35, .12, Math.cos(r) * .35);
    q.position.set(p.x + Math.sin(r) * .3, me.body.position.y + (me.seat ? 1.2 : 1.55), p.z + Math.cos(r) * .3);
  }
  for (const q of puffs) {
    const a = q.userData.age += dt; q.visible = a < 1.6; if (!q.visible) continue;
    q.position.addScaledVector(q.userData.v, dt); q.scale.setScalar(.1 + a * .3); q.material.opacity = .12 * Math.sin(a / 1.6 * Math.PI) * (me?.fp ? .4 : 1);
  }
}

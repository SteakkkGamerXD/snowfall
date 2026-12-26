import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, obstacles, heightAt, LAVA } from './world.js';
import { BENCHES } from './winter.js';
import { BEDS, SOFAS } from './house.js';

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .15 });
const RED = 0xa81420, GOLD = 0xe8b54a, WOOD = 0x5a3218, FUR = 0x8a5a34, CREAM = 0xf1e6d2, DARK = 0x2a1a12;
function part(g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
}
function mesh(parent, parts) { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = true; parent.add(m); return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = r => new THREE.SphereGeometry(r, 14, 10);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 10);
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, r, 7);

// ---- sleigh (faces +z) ----
export const sleigh = new THREE.Group(); sleigh.userData.cull = 'moving'; scene.add(sleigh);
const side = new THREE.Shape();
side.moveTo(-1.25, .4); side.lineTo(.8, .4); side.bezierCurveTo(1.3, .45, 1.45, .9, 1.3, 1.25);
side.bezierCurveTo(1.1, .95, .9, .8, .5, .78); side.bezierCurveTo(0, .72, -.5, .7, -.8, .95);
side.bezierCurveTo(-.95, 1.55, -1.3, 1.75, -1.55, 1.5); side.bezierCurveTo(-1.3, 1.3, -1.25, .9, -1.25, .4);
const wall = x => new THREE.ExtrudeGeometry(side, { depth: .09, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, curveSegments: 16 }).rotateY(-Math.PI / 2).translate(x, 0, 0);
const body = [part(wall(-.72), RED), part(wall(.81), RED), part(box(1.5, .09, 2.1), WOOD, 0, .42, -.2),
  part(box(1.5, .75, .09), RED, 0, .8, -1.22), part(box(1.5, .5, .09), RED, 0, .65, .85),
  part(box(1.4, .16, .55), 0x7a0f18, 0, .66, -.55), part(box(1.4, .55, .12), 0x7a0f18, 0, 1, -.86, -.12)];
for (const x of [-.72, .72]) {
  body.push(part(tube([[x, .08, -1.45], [x, .04, -.6], [x, .04, .8], [x, .14, 1.35], [x, .5, 1.6], [x, .72, 1.35], [x, .55, 1.2]], .05), GOLD),
    part(tube([[x * 1.08, 1.53, -1.55], [x * 1.08, 1.05, -.85], [x * 1.08, .82, 0], [x * 1.08, .86, .8], [x * 1.08, 1.27, 1.3]], .04), GOLD),
    part(cyl(.09, .07, .18), 0xffdf8a, x * 1.1, 1.12, 1.05), part(new THREE.ConeGeometry(.12, .12, 8), GOLD, x * 1.1, 1.27, 1.05));
  for (const z of [-.85, .55]) body.push(part(cyl(.035, .035, .38), GOLD, x, .23, z));
}
body.push(part(ball(.45), 0x8b6b3d, -.25, 1.05, -1.5));
[[.35, .95, -1.45, 0x2f7d4f], [.45, 1.3, -1.5, 0x2f5fb0], [-.3, 1.55, -1.5, 0xc0303c]].forEach(([x, y, z, c]) =>
  body.push(part(box(.34, .34, .34), c, x, y, z, 0, x), part(box(.36, .07, .36), GOLD, x, y, z, 0, x)));
body.push(part(box(1.5, .06, .55), WOOD, 0, .42, -1.5));
mesh(sleigh, body);

// ---- reindeer pair ----
const deer = [];
for (const sx of [-.6, .6]) {
  const d = new THREE.Group(); d.position.set(sx, 0, 2.75); sleigh.add(d);
  const p = [part(cap(.27, .62), FUR, 0, .95, 0, Math.PI / 2), part(ball(.24), CREAM, 0, .9, -.34), part(ball(.2), CREAM, 0, .86, .3),
    part(cap(.13, .38), FUR, 0, 1.3, .48, .55), part(ball(.19), FUR, 0, 1.62, .66), part(cap(.1, .14), 0xa87450, 0, 1.56, .84, Math.PI / 2),
    part(ball(.065), sx < 0 ? 0xff2a1a : DARK, 0, 1.57, 1.01), part(ball(.09), CREAM, 0, 1.08, -.6),
    part(new THREE.TorusGeometry(.19, .035, 8, 18), RED, 0, 1.22, .44, -1), part(ball(.06), GOLD, 0, 1.06, .56),
    part(box(.6, .09, .12), RED, 0, 1.2, .05), part(box(.58, .5, .1), RED, 0, .95, .05)];
  for (const s of [-1, 1]) {
    p.push(part(ball(.033), 0x0c0808, s * .11, 1.66, .81), part(new THREE.ConeGeometry(.065, .2, 8), FUR, s * .18, 1.76, .58, 0, 0, -s * .8),
      part(tube([[s * .08, 1.76, .62], [s * .2, 2, .55], [s * .34, 2.16, .42], [s * .36, 2.36, .46]], .03), CREAM),
      part(tube([[s * .2, 2, .55], [s * .22, 2.18, .7]], .022), CREAM), part(tube([[s * .34, 2.16, .42], [s * .48, 2.27, .34]], .022), CREAM));
  }
  mesh(d, p);
  const legs = [[-.15, .32], [.15, .32], [-.15, -.32], [.15, -.32]].map(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, .86, z); d.add(g);
    mesh(g, [part(cap(.075, .26), FUR, 0, -.19), part(cap(.05, .28), FUR, 0, -.57), part(cyl(.055, .08, .11), DARK, 0, -.8)]);
    return { g, phase: (i > 1 ? Math.PI : 0) + (i % 2) * .5 };
  });
  deer.push({ d, legs });
}
for (const x of [-.6, .6]) mesh(sleigh, [part(tube([[x * .3, 1, .9], [x * .9, .8, 1.8], [x, 1.2, 3.15]], .018), DARK)]);

// ---- cosy bed ----
export const BED = { x: -9, z: 4 };
const bed = new THREE.Group(); bed.position.set(BED.x, heightAt(BED.x, BED.z), BED.z); scene.add(bed);
const soft = (w, h, d, hex, x, y, z) => part(new THREE.BoxGeometry(w, h, d), hex, x, y, z);
const frame = [soft(2.2, .3, 2.6, WOOD, 0, .2, 0), soft(2.05, .22, 2.45, CREAM, 0, .43, 0), soft(2.12, .09, 1.1, RED, 0, .53, .7),
  soft(2.14, .1, .16, CREAM, 0, .54, .18), soft(2.3, 1, .14, WOOD, 0, .6, -1.34), soft(2.3, .45, .14, WOOD, 0, .35, 1.34)];
for (const x of [-.5, .5]) frame.push(part(cap(.17, .45), 0xffffff, x, .57, -.95, 0, 0, Math.PI / 2));
for (const x of [-1.13, 1.13]) for (const z of [-1.34, 1.34]) frame.push(part(cyl(.08, .08, 1.3), WOOD, x, .65, z), part(ball(.11), GOLD, x, 1.35, z));
mesh(bed, frame);
for (const b of Object.values(BEDS)) { const copy = bed.clone(); copy.position.set(b.x, heightAt(b.x, b.z), b.z); copy.userData.cull = true; scene.add(copy); obstacles.push({ x: b.x, z: b.z, r: 1.1, hw: 1.18, hd: 1.42 }); }
const lamp = new THREE.PointLight(0xffc27a, 6, 7); lamp.position.set(0, 1.8, -1.2); bed.add(lamp);
const bedBlock = { x: BED.x, z: BED.z, r: 1.1, hw: 1.18, hd: 1.42 }, block = { x: 0, z: 0, r: 1, hw: 1.05, hd: 2.85 }; obstacles.push(bedBlock, block);

export const ride = { x: 7, z: -3, r: 0, speed: 0 };
const tx = new THREE.Vector3();
let roll = 0;
export function drive(input, steer, dt) {
  const goal = input > 0 ? 8 * input : input * 2.5;
  ride.speed += (goal - ride.speed) * Math.min(1, dt * 1.3);
  ride.r -= steer * dt * 1.5 * Math.min(1, Math.abs(ride.speed) / 2) * Math.sign(ride.speed);
  const x = ride.x + Math.sin(ride.r) * ride.speed * dt, z = ride.z + Math.cos(ride.r) * ride.speed * dt;
  const blocked = (x, z) => [0, 2.7].some(o => {
    const px = x + Math.sin(ride.r) * o, pz = z + Math.cos(ride.r) * o;
    return Math.abs(px) > 90 || Math.abs(pz) > 90 || Math.hypot(px - LAVA.x, pz - LAVA.z) < LAVA.r + 1 || obstacles.some(k => k !== block && Math.hypot(px - k.x, pz - k.z) < k.r + .8 && Math.hypot(px - k.x, pz - k.z) < Math.hypot(ride.x + Math.sin(ride.r) * o - k.x, ride.z + Math.cos(ride.r) * o - k.z));
  });
  if (blocked(x, z) && !blocked(ride.x, ride.z)) ride.speed *= -.3; else { ride.x = x; ride.z = z; }
}
export function updateSleigh(t, dt, remote, riding) {
  const k = 1 - Math.exp(-10 * dt), before = sleigh.position.clone();
  if (remote) {
    sleigh.position.x += (ride.x - sleigh.position.x) * k; sleigh.position.z += (ride.z - sleigh.position.z) * k;
    sleigh.rotation.y += Math.atan2(Math.sin(ride.r - sleigh.rotation.y), Math.cos(ride.r - sleigh.rotation.y)) * k;
  } else { sleigh.position.x = ride.x; sleigh.position.z = ride.z; sleigh.rotation.y = ride.r; }
  const p = sleigh.position, s = Math.sin(sleigh.rotation.y), c = Math.cos(sleigh.rotation.y);
  p.y = heightAt(p.x, p.z);
  sleigh.rotation.order = 'YXZ'; sleigh.rotation.x = Math.atan2(p.y - heightAt(p.x + s * 2.5, p.z + c * 2.5), 2.5);
  const moved = Math.hypot(p.x - before.x, p.z - before.z);
  roll += moved * 3.2;
  const gait = Math.min(1, moved / dt / 3);
  for (const { d, legs } of deer) {
    d.position.y = Math.abs(Math.sin(roll)) * .09 * gait + Math.sin(t * 1.7) * .008;
    for (const l of legs) l.g.rotation.x = Math.sin(roll + l.phase) * .75 * gait;
  }
  block.x = p.x + s; block.z = p.z + c; block.a = sleigh.rotation.y; block.off = riding; block.r = riding ? 0 : 1; // sleigh and both reindeer
  return moved;
}
// Put a seated player on the sleigh, a bed or a bench
export function seatPlayer(q, cuddling, u, yoga = false, isMale = false) {
  const i = +q.seat[1], s = i ? 1 : -1;
  if (q.seat[0] === 's') {
    sleigh.updateMatrixWorld();
    tx.set(s * .36, .75, -.45).applyMatrix4(sleigh.matrixWorld);
    q.root.position.set(tx.x, 0, tx.z); q.root.rotation.y = sleigh.rotation.y;
    q.body.position.set(0, tx.y + .08 - (q.hipY || .85), 0); q.body.rotation.set(0, 0, 0);
  } else if (!'befiklm'.includes(q.seat[0])) {
    const b = SOFAS[q.seat[0]] || BENCHES[q.seat[0] === 'c' ? 0 : 1], side = s * .42;
    q.root.position.set(b.x + Math.cos(b.r) * side, 0, b.z - Math.sin(b.r) * side); q.root.rotation.y = b.r;
    q.body.position.set(0, heightAt(b.x, b.z) + .64 - (q.hipY || .85), 0); q.body.rotation.set(0, 0, 0);
  } else if (yoga) {
    const spot = BEDS[q.seat[0]] || BED;

    // Center everyone on the bed
    q.root.position.set(spot.x, 0, spot.z);
    q.root.rotation.y = 0;

      if (isMale) {
        q.body.position.set(
          0,
          heightAt(spot.x, spot.z) + 1.5 - (q.hipY || .85),
          0
        );

        q.body.rotation.set(0, Math.PI, 0);
      } else {
      // Female: preserve the existing lying-down body orientation
      q.body.position.set(
        0,
        heightAt(spot.x, spot.z) + .68,
        .72
      );
      q.body.rotation.set(-Math.PI / 2, 0, 0);
    }
  } else { // lying down, head on the pillow
    const spot = BEDS[q.seat[0]] || BED, busy = u > 0 && u < 1;
    const roll = busy ? Math.sin(u * Math.PI * 2) * Math.PI * .9 : 0, held = cuddling || busy;
    const d = held ? .19 : .5, base = held ? -s * 1.35 : 0;
    q.root.position.set(spot.x + s * d * Math.cos(roll) - roll * .12, 0, spot.z);
    q.root.rotation.y = 0;
    q.body.position.set(0, heightAt(spot.x, spot.z) + (held ? .76 : .68) + d * Math.abs(Math.sin(roll)) + s * d * Math.sin(roll), .72);
    q.body.rotation.set(-Math.PI / 2, base - roll, 0);
  }
  q.target.copy(q.root.position); q.r = q.root.rotation.y;
}
export const unseat = q => { q.body.rotation.set(0, 0, 0); q.body.position.set(0, 0, 0); };

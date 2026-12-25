import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, obstacles, heightAt, CABIN } from './world.js';
import { SITS } from './ride.js';

const { x: X, z: Z, w: W, d: D } = CABIN, H = 3;
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const LOG = 0x6b4029, DARK = 0x3d2418, PLANK = 0x8a5a36, STONE = 0x6d6873, SNOW = 0xc6d5ee;
function part(g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
}
const box = (w, h, d, hex, x, y, z, ...r) => part(new THREE.BoxGeometry(w, h, d), hex, x, y, z, ...r);
function mesh(parent, parts) { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
const cabin = new THREE.Group(); cabin.position.set(X, 0, Z); scene.add(cabin);

// Floor, rug and furniture
mesh(cabin, [box(W * 2, .12, D * 2, PLANK, 0, -.02, 0), box(3, .03, 2.2, 0x8e2430, 0, .055, -.7), box(2.6, .035, 1.8, 0xb3473c, 0, .057, -.7),
  // fireplace and mantel on the back wall
  box(.45, 1.5, .6, STONE, -.75, .75, -D + .4), box(.45, 1.5, .6, STONE, .75, .75, -D + .4), box(2.2, .3, .7, DARK, 0, 1.6, -D + .42),
  box(1.95, 1.3, .2, 0x171012, 0, .65, -D + .2), box(2.2, .14, .9, STONE, 0, .07, -D + .55), box(.9, 1.3, .4, STONE, 0, 2.4, -D + .3),
  box(.9, .12, .14, DARK, 0, .2, -D + .5, 0, .35), box(.9, .12, .14, DARK, 0, .24, -D + .5, 0, -.35),
  // cushions to sit on
  ...[-.42, .42].map(x => part(new THREE.CylinderGeometry(.34, .38, .3, 14), 0x2f5f86, x, .2, -.9)),
  // music player: a table with a gramophone
  box(.8, .08, .8, DARK, W - .65, .72, -.6), box(.1, .7, .1, DARK, W - .65, .35, -.6), box(.5, .18, .5, PLANK, W - .65, .85, -.6),
  part(new THREE.CylinderGeometry(.2, .2, .03, 18), 0x111016, W - .65, .96, -.6),
  part(new THREE.ConeGeometry(.28, .5, 14, 1, true), 0xe8b54a, W - .6, 1.27, -.75, .6, 0, .6),
  // shelf, books and a small table
  box(.9, .06, .25, DARK, -2.2, 1.7, -D + .25), ...[0x2f7d4f, 0x2f5fb0, 0xc0303c, 0xe8b54a].map((c, i) => box(.1, .36, .18, c, -2.45 + i * .14, 1.91, -D + .25)),
  box(.7, .5, .7, PLANK, -W + .6, .25, D - .7), part(new THREE.CylinderGeometry(.08, .07, .14, 10), 0xf2efe8, -W + .6, .57, D - .7)]);

// Walls are built from logs. A wall hides while it stands between the camera and you
const wall = (nx, nz, holes) => {
  const g = new THREE.Group(), parts = [], along = nx ? D : W;
  for (let row = 0; row < 10; row++) {
    const y = .15 + row * .3; let from = -along - .12;
    const cuts = holes.filter(h => y > h.y0 && y < h.y1).sort((a, b) => a.a - b.a);
    for (const h of [...cuts, { a: along + .12, b: 0 }]) {
      if (h.a - from > .05) { const l = h.a - from, c = (from + h.a) / 2; parts.push(box(nx ? .22 : l, .29, nx ? l : .22, row % 2 ? LOG : PLANK, nx ? nx * W : c, y, nz ? nz * D : c)); }
      from = h.b;
    }
  }
  for (const h of holes) if (h.y0 > 0) { // window frame and glazing bars
    const c = (h.a + h.b) / 2, l = h.b - h.a, m = (h.y0 + h.y1) / 2, t = h.y1 - h.y0;
    for (const [dy, len, tall] of [[h.y0, l + .16, .12], [h.y1, l + .16, .12], [m, l, .05]]) parts.push(box(nx ? .28 : len, tall, nx ? len : .28, DARK, nx ? nx * W : c, dy, nz ? nz * D : c));
    for (const at of [h.a, c, h.b]) parts.push(box(nx ? .28 : .07, t, nx ? .07 : .28, DARK, nx ? nx * W : at, m, nz ? nz * D : at));
  }
  mesh(g, parts); cabin.add(g); return { g, nx, nz };
};
const walls = [wall(0, -1, []), wall(0, 1, [{ a: -.8, b: .8, y0: 0, y1: 2.4 }, { a: 1.5, b: 2.8, y0: .9, y1: 2.1 }]),
  wall(-1, 0, [{ a: -1.6, b: 1.6, y0: .7, y1: 2.4 }]), wall(1, 0, [{ a: .8, b: 2, y0: .9, y1: 2.1 }])];

// Gable roof with snow and a chimney
const roof = new THREE.Group(); cabin.add(roof);
const tilt = .5, run = (D + .45) / Math.cos(tilt), gable = new THREE.Shape();
gable.moveTo(-D, 0); gable.lineTo(D, 0); gable.lineTo(0, D * Math.tan(tilt));
mesh(roof, [...[-1, 1].flatMap(s => [box(W * 2 + .8, .14, run, DARK, 0, H + Math.sin(tilt) * run / 2 - .2, s * (D + .45) / 2, s * tilt),
    box(W * 2 + .85, .1, run, SNOW, 0, H + Math.sin(tilt) * run / 2 - .08, s * (D + .45) / 2, s * tilt)]),
  ...[-W, W].map(x => part(new THREE.ExtrudeGeometry(gable, { depth: .16, bevelEnabled: false }), LOG, x - .08, H, 0, 0, Math.PI / 2)),
  box(.6, 1.6, .6, STONE, 0, H + 1.4, -D + .7), box(.72, .14, .72, SNOW, 0, H + 2.25, -D + .7)]);
const trim = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial(), 16);
for (let i = 0; i < 16; i++) {
  trim.setMatrixAt(i, new THREE.Matrix4().setPosition(-W + i * W * 2 / 15, H - .22 - Math.abs(Math.sin(i * 1.25)) * .1, D + .42));
  trim.setColorAt(i, new THREE.Color([0xff5a5a, 0xffd36b, 0x6bc8ff, 0x7dffa0][i % 4]));
}
roof.add(trim);

// Fire
const flames = [[0xff5a14, .24, .6, 0], [0xff9a2a, .17, .48, -.18], [0xff9a2a, .15, .4, .2], [0xffe08a, .1, .3, .02]].map(([c, r, h, x]) => {
  const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending }));
  f.position.set(x, .27, -D + .52); cabin.add(f); return f;
});
const fire = new THREE.PointLight(0xff8a3a, 14, 8); fire.position.set(0, .9, -D + 1); cabin.add(fire);
const lamp = new THREE.PointLight(0xffd29a, 6, 7); lamp.position.set(0, 2.6, .8); cabin.add(lamp);

// Benches
for (const { x, z, r } of [SITS.k, SITS.j]) {
  const b = new THREE.Group(); b.position.set(x, heightAt(x, z), z); b.rotation.y = r; scene.add(b);
  mesh(b, [box(1.9, .1, .6, PLANK, 0, .46, 0), box(1.9, .42, .08, PLANK, 0, .95, -.34, -.12), box(1.86, .04, .08, SNOW, 0, 1.18, -.37),
    ...[-.85, .85].flatMap(a => [box(.1, .5, .5, DARK, a, .22, 0), box(.09, .7, .08, DARK, a, .78, -.33, -.12), box(.1, .06, .55, DARK, a, .68, 0)])]);
  obstacles.push({ x, z, r: .65 });
}

// Solid walls for players: [minX, maxX, minZ, maxZ], with a doorway on the front
const T = .14, solid = [[-W, W, -D, -D + .7], [-W, -.8, D, D], [.8, W, D, D], [-W, -W, -D, D], [W, W, -D, D], [W - 1, W - .3, -.95, -.25], [-W + .2, -W + 1, D - 1.1, D - .3]]
  .map(([a, b, c, d]) => [X + a - T, X + b + T, Z + c - T, Z + d + T]);
export function collide(p, r = .24) {
  for (const [a, b, c, d] of solid) {
    if (p.x <= a - r || p.x >= b + r || p.z <= c - r || p.z >= d + r) continue;
    const out = [[p.x - (a - r), 'x', a - r], [b + r - p.x, 'x', b + r], [p.z - (c - r), 'z', c - r], [d + r - p.z, 'z', d + r]].sort((m, n) => m[0] - n[0])[0];
    p[out[1]] = out[2];
  }
}
export const inside = p => Math.abs(p.x - X) < W && Math.abs(p.z - Z) < D;
export function updateCabin(t, viewer, camera, windowView) {
  flames.forEach((f, i) => f.scale.set(1 + Math.sin(t * 9 + i) * .1, .85 + Math.sin(t * 13 + i * 2) * .18 + Math.sin(t * 7 + i) * .12, 1));
  fire.intensity = 13 + Math.sin(t * 11) * 1.5 + Math.sin(t * 23) * .8;
  const within = viewer && inside(viewer) && !windowView;
  roof.visible = !within;
  for (const w of walls) w.g.visible = !within || (w.nx ? (camera.x - X) * w.nx < W - .2 : (camera.z - Z) * w.nz < D - .2);
}

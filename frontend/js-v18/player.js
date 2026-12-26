import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clothing } from './textures.js';
// Point a part's UVs at one cell of the clothing atlas
function cell(g, n) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (n + .01 + .98 * Math.min(1, Math.max(0, uv.getX(i)))) / 3);
  g.userData.cell = true; return g;
}
const knit = g => cell(g, 1), fabric = g => cell(g, 2);
import { useModel, animateModel, FEMALE_KEYS } from './mixamo.js';
// One shared material; the slight self-glow keeps players readable at night
const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, map: clothing() });
skinMat.onBeforeCompile = sh => sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
  '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .12;');
export const shadowMat = new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: .25, depthWrite: false });

function shape(g, hex, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  if (!g.userData.cell) cell(g, 0);
  const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.scale(sx, sy, sz).translate(x, y, z);
}
const ball = r => new THREE.SphereGeometry(r, 16, 12);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 20).rotateX(Math.PI / 2);
const dome = (r, to) => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, to);
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 20);
function joint(parent, x, y, z) {
  const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j;
}
function mesh(parent, parts) { // merged per joint to keep draw calls low
  const m = new THREE.Mesh(mergeGeometries(parts), skinMat); m.castShadow = true; parent.add(m);
}

export function makePlayer(char, variant = 0) {
  const f = char === 'female';
  const coat = f ? 0xc8435f : 0x2f6fb5, trim = 0xf4efe6, accent = f ? 0xf2d7a0 : 0xe0803c;
  const skin = 0xf0bd9c, hair = f ? 0x6b3a26 : 0x3b2a22, pants = 0x2a3350, boot = 0x5a3b2c;
  const root = new THREE.Group(), body = joint(root, 0, 0, 0), hips = joint(body, 0, .85, 0), torso = joint(hips, 0, 0, 0);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(.38, 20).rotateX(-Math.PI / 2), shadowMat);
  blob.position.y = .025; body.add(blob);

  const parts = [
    shape(fabric(lathe(f ? [[0, -.17], [.32, -.15], [.2, .14], [.22, .36], [.19, .5], [.09, .6], [0, .62]]
      : [[0, -.07], [.23, -.05], [.21, .16], [.25, .4], [.21, .53], [.1, .6], [0, .62]])), coat, 0, 0, 0, 1, 1, .85),
    shape(ring(f ? .29 : .215, .035), trim, 0, f ? -.14 : -.04, 0, 1, 1, .85),
    shape(knit(ring(.125, .065)), accent, 0, .6, 0),
    shape(knit(cap(.048, .2)), accent, .09, .43, .19, 1, 1, .6),
    ...[.16, .28].map(y => shape(ball(.022), trim, -.02, y, .19))];
  mesh(torso, parts);

  const head = [
    shape(ball(.215), skin, 0, .86, 0, 1, .96, .95),
    shape(ball(.025), 0xe5a387, 0, .83, .207),
    shape(dome(.228, 1.95).rotateX(-.75), hair, 0, .87, -.012),
    shape(knit(dome(.236, 1.25).rotateX(-.22)), coat, 0, .91, -.01),
    shape(ring(.21, .038).rotateX(-.22), trim, 0, .985, .006),
    shape(ball(.075), trim, 0, 1.17, -.06)];
  for (const x of [-.075, .075]) head.push(
    shape(ball(.03), 0x1d1a24, x, .87, .19, 1, 1.25, .6),
    shape(ball(.009), 0xffffff, x + .01, .885, .21),
    shape(ball(.035), 0xe88a85, x * 1.55, .815, .168, 1, .6, .4),
    shape(cap(.008, .04).rotateZ(Math.PI / 2), hair, x, .925, .197));
  head.push(shape(new THREE.TorusGeometry(.035, .008, 6, 10, Math.PI).rotateZ(Math.PI), 0x9c4a4a, 0, .795, .19));
  if (f) {
    head.push(shape(cap(.14, .22), hair, 0, .72, -.11, 1.25, 1, .7));
    for (const x of [-.18, .18]) head.push(shape(cap(.055, .2), hair, x, .73, .02));
  }
  mesh(torso, head);

  const rig = { blob, root, body, hips, torso, arms: [], legs: [], phase: 0 };
  for (const s of [-1, 1]) {
    const arm = joint(torso, s * .27, .52, 0), fore = joint(arm, 0, -.38, 0);
    mesh(arm, [shape(fabric(ball(.09)), coat), shape(fabric(cap(.075, .24)), coat, 0, -.19)]);
    mesh(fore, [shape(fabric(cap(.068, .22)), coat, 0, -.16), shape(ring(.065, .03), trim, 0, -.31),
      shape(ball(.08), accent, 0, -.39, .01, .9, 1.15, 1), shape(ball(.035), accent, -s * .06, -.37, .045)]);
    const leg = joint(hips, s * .11, 0, 0), shin = joint(leg, 0, -.38, 0);
    mesh(leg, [shape(cap(.085, .24), pants, 0, -.19)]);
    mesh(shin, [shape(cap(.072, .2), pants, 0, -.14), shape(cap(.092, .08), boot, 0, -.33),
      shape(ball(.095), boot, 0, -.39, .055, 1, .75, 1.45), shape(ring(.09, .032), trim, 0, -.25)]);
    rig.arms.push({ top: arm, low: fore, s }); rig.legs.push({ top: leg, low: shin, s });
  }
  useModel(rig, f ? FEMALE_KEYS[variant] || 'female' : 'male');
  return rig;
}

// Every joint eases toward its target pose, which blends between states
export function animate(p, state, t, dt) {
  if (p.mixer) return animateModel(p, state, t, dt);
  const k = 1 - Math.exp(-10 * dt), ease = (o, a, v) => o[a] += (v - o[a]) * k;
  const run = state === 'run', moving = run || state === 'walk', dance = state === 'dance';
  p.phase += dt * (run ? 12 : 7.5);
  const sw = Math.sin(dance ? t * 3.14 : p.phase), amp = moving ? (run ? .9 : .5) : 0;
  p.legs.forEach(l => {
    const w = sw * l.s;
    ease(l.top.rotation, 'x', dance ? w * .2 : state === 'jump' ? -.5 : w * amp);
    ease(l.low.rotation, 'x', state === 'jump' ? .9 : moving ? Math.max(0, -w) * amp * 1.4 : 0);
  });
  p.arms.forEach(a => {
    ease(a.top.rotation, 'x', dance ? -1.15 : -sw * a.s * amp);
    ease(a.top.rotation, 'z', dance ? -a.s * .12 : a.s * .12);
    ease(a.low.rotation, 'x', dance ? -.5 : run ? -1.2 : -.15);
  });
  ease(p.torso.rotation, 'x', run ? .2 : 0);
  ease(p.torso.rotation, 'z', dance ? sw * .1 : 0);
  ease(p.hips.position, 'y', .85 + (dance ? Math.abs(sw) * .05 : moving ? Math.abs(Math.cos(p.phase)) * .05 : Math.sin(t * 2) * .01));
}

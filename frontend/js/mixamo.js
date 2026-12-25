import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const models = {}, FILES = { male: 'Walking.fbx', female: 'FemaleWalk.fbx' }, HEIGHT = { male: 1.75, female: 1.66 };
const waiting = [], sin = Math.sin, PI = Math.PI;

// Give an untextured model a winter outfit, coloured by which bone moves each vertex
// The male mesh is made of separate pieces (hair, eyes, hoodie...), so colour it piece by piece
function paint(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, n = pos.count, parent = [], ids = new Map(), of = [], pts = [], v = new THREE.Vector3();
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  let H = 0;
  for (let i = 0; i < n; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    if (!ids.has(key)) { ids.set(key, parent.length); parent.push(parent.length); }
    of.push(ids.get(key));
    pts.push(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone()); H = Math.max(H, pts[i].y);
  }
  for (let i = 0; i < n; i += 3) for (const j of [1, 2]) parent[find(of[i + j])] = find(of[i]);
  const pieces = {};
  of.forEach((id, i) => (pieces[find(id)] ||= new THREE.Box3()).expandByPoint(pts[i]));
  const colors = new Float32Array(n * 3), c = new THREE.Color(), k = 167 / H; // thresholds are in cm for a 167 cm model
  of.forEach((id, i) => {
    const b = pieces[find(id)], lo = b.min.y * k, hi = b.max.y * k, y = pts[i].y * k;
    let hex = 0xf2c3a0; // face, neck and hands
    if (b.min.x * k > 40 || b.max.x * k < -40) { if ((b.max.x - b.min.x) * k > 20) hex = 0xd92b2b; }
    else if (hi <= 12) hex = 0x17171b;
    else if (lo < 20) hex = y > 45 ? 0x6e2c24 : y > 18 ? 0xf2c3a0 : 0x55555c;
    else if (lo < 60) hex = 0x6e2c24;
    else if (lo < 100) hex = 0xd92b2b;
    else if (lo < 126 && hi < 138) hex = 0xf1ece4; // drawstrings
    else if (lo >= 140) hex = hi >= 162 ? 0x2c5f9e : hi <= 146 ? 0xb8706a : 0x1d2333; // hair, mouth, eyes
    c.set(hex).toArray(colors, i * 3);
  });
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
}

// Female outfit colours, matched to the reference picture: one mesh per material
function paintFemale(mesh, head, top) {
  const g = mesh.geometry, n = g.attributes.position.count, name = mesh.material.name;
  const base = { material3: 0xe9e9ea, material4: 0x25262a, material2: 0x6e4e3e, material5: 0xe4e2e0 }[name] ?? 0xeabda6;
  const v = new THREE.Vector3(), pts = [], box = new THREE.Box3();
  for (let i = 0; i < n; i++) { const p = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone(); pts.push(p); box.expandByPoint(p); }
  const colors = new Float32Array(n * 3), c = new THREE.Color(), h = top - head.y;
  pts.forEach((p, i) => {
    let hex = base;
    // white waistband edge and leg hems on the shorts, plus two drawstrings
    if (name === 'material4' && (p.y < box.min.y + 1.3 || (p.z > box.max.z - 3 && Math.abs(Math.abs(p.x) - 1.6) < .5 && p.y > box.max.y - 13))) hex = 0xf2f2f2;
    if (name === 'Material_1' && p.z > box.max.z - 5) {
      const eye = ((Math.abs(p.x) - 3.2) / 1.8) ** 2 + ((p.y - head.y - h * .34) / 1) ** 2;
      if (eye < 1) hex = 0x3a2620;
      else if ((p.x / 2.2) ** 2 + ((p.y - head.y - h * .1) / .7) ** 2 < 1) hex = 0xc4706c;
    }
    c.set(hex).toArray(colors, i * 3);
  });
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
}

export function prepare(kind, model) {
  // Drop lights and cameras saved in the file, and a black duplicate of the body
  const extra = [], meshes = [];
  model.traverse(o => { if (o.isLight || o.isCamera) extra.push(o); else if (o.isSkinnedMesh) meshes.push(o); });
  if (meshes.length > 1) extra.push(...meshes.filter(m => !m.material.map && m.material.color?.getHex() === 0));
  extra.forEach(o => o.removeFromParent());
  const walk = model.animations[0];
  let stride = 0;
  // Lock the hips in place: the game moves the character, not the clip
  for (const tr of walk.tracks) if (/Hips\.position/.test(tr.name)) {
    stride = Math.hypot(tr.values.at(-3) - tr.values[0], tr.values.at(-1) - tr.values[2]);
    for (let i = 3; i < tr.values.length; i += 3) { tr.values[i] = tr.values[0]; tr.values[i + 2] = tr.values[2]; }
  }
  model.updateMatrixWorld(true);
  const bone = n => model.getObjectByName('mixamorig' + n).getWorldPosition(new THREE.Vector3());
  const head = bone('Head'), top = bone('HeadTop_End').y;
  const box = new THREE.Box3().setFromObject(model), scale = HEIGHT[kind] / (box.max.y - box.min.y);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    if (o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.map) kind === 'male' ? paint(o) : paintFemale(o, head, top);
  });
  // Match the walk cycle to the game's 2.5 m/s so the feet slide as little as possible
  const pace = stride * scale / walk.duration, w = pace > .3 ? 2.5 / pace : 1.55;
  const grip = build(model, walk, 'hold', .1, hold).tracks.filter(t => /Arm\.quaternion/.test(t.name));
  const reachOut = build(model, walk, 'link', .1, link).tracks.filter(t => /(Left|Right)(Arm|ForeArm|Hand)\.quaternion/.test(t.name));
  models[kind] = { reachOut, grip, source: model, scale, speed: { idle: 1, walk: w, run: w * 1.75, jump: .35, dance: 1, carried: 1, kiss: 1, hug: 1 },
    clips: { walk, run: walk.clone(), jump: walk.clone(), idle: build(model, walk, 'idle', 8, idle), carried: build(model, walk, 'carried', 1, carried), ...Object.fromEntries(Object.entries({ sit: [sit, 4], lie: [lie, 4], cuddle: [cuddle, 4], wave: [wave, 2], cheer: [cheer, 2], bow: [bow, 3], five: [five, 3], twirl: [twirl, 4], gaze: [gaze, 8] }).map(([n, [f, l]]) => [n, build(model, walk, n, l, f)])),
      dance: build(model, walk, 'dance', 4, kind === 'female' ? dance(1.2, .45) : dance(.7, .6)), kiss: build(model, walk, 'kiss', 6, kiss(kind === 'female')), hug: build(model, walk, 'hug', 6, hug(kind === 'female')) } };
  for (let i = waiting.length; i--;) if (waiting[i][1] === kind) attach(...waiting.splice(i, 1)[0]);
}

// Poses are angles [x, y, z] in the character's own space, relative to the T-pose
const arms = (fwd, bend) => ({
  LeftArm: [-fwd, 0, -1.3], RightArm: [-fwd, 0, 1.3],
  LeftForeArm: [0, -bend, 0], RightForeArm: [0, bend, 0] });
const hold = () => arms(.45, 1.25);
const carried = () => ({ ...arms(1, .8), Hips: [-.95, 0, 0], Spine2: [.2, 0, 0], Head: [.45, 0, 0],
  LeftUpLeg: [-.8, 0, 0], RightUpLeg: [-.75, 0, 0], LeftLeg: [1.5, 0, 0], RightLeg: [1.4, 0, 0] });
// 0 → 1 as the pair leans in
export const ease = t => { const u = Math.min(1, Math.max(0, (t - .3) / 1.3)); return u * u * (3 - 2 * u); };
const reach = (e, fwd, bend, down) => ({
  LeftArm: [-fwd * e, 0, -1.47 - (down - 1.47) * e], RightArm: [-fwd * e, 0, 1.47 + (down - 1.47) * e],
  LeftForeArm: [0, -bend * e, 0], RightForeArm: [0, bend * e, 0] });
// kiss: he bows to her and holds her waist, she lifts her chin and reaches to his shoulders
const kiss = female => t => {
  const e = ease(t);
  return female ? { ...reach(e, 1.55, .9, 1.45), Spine: [.1 * e, 0, 0], Spine2: [.14 * e, 0, 0], Head: [-.34 * e, 0, .16 * e], hips: [0, 4 * e] }
    : { ...reach(e, .75, 1.0, 1.55), Spine1: [.17 * e, 0, 0], Spine2: [.2 * e, 0, 0], Head: [0, 0, .16 * e] };
};
// hug: chests together, heads side by side, arms wrapped round the other's back
const hug = female => t => {
  const e = ease(t), rock = sin(t * PI) * .02 * e;
  return { ...reach(e, female ? 1.7 : 1.4, female ? .85 : 1.3, female ? 1.4 : 1.75),
    Spine1: [0, 0, .12 * e + rock], Spine2: [.05 * e, 0, .13 * e], Head: [.06 * e, 0, .16 * e] };
};
const sit = t => ({ ...arms(.45, .45), LeftUpLeg: [-1.5, 0, 0], RightUpLeg: [-1.5, 0, 0], LeftLeg: [1.45, 0, 0], RightLeg: [1.45, 0, 0], Head: [0, sin(t * PI / 2) * .15, 0] });
const lie = t => ({ LeftArm: [-.05, 0, -1.45], RightArm: [-.05, 0, 1.45], Spine1: [sin(t * PI) * .025, 0, 0] });
const cuddle = t => ({ ...arms(1.25, .8), Head: [.18, 0, 0], LeftUpLeg: [-.3, 0, 0], LeftLeg: [.4, 0, 0], Spine1: [sin(t * PI) * .03, 0, 0] });
// A quarter twist turns raised palms from edge-on to face forward. It is split between forearm and wrist
// so the skin doesn't pinch. 'ZYX' applies the twist along the arm first, then raises the arm
const TWIST = -PI / 4, palm = [TWIST, 0, 0, 'ZYX'];
const wave = t => ({ LeftArm: [-.03, 0, -1.55], RightArm: [0, 0, -.6], RightForeArm: [TWIST, 0, -1.1 - sin(t * PI * 3) * .45, 'ZYX'], RightHand: palm, Head: [0, 0, .08] });
const cheer = t => ({ LeftArm: [0, 0, 1.1 + sin(t * PI * 4) * .2], RightArm: [0, 0, -1.1 - sin(t * PI * 4) * .2],
  LeftForeArm: palm, RightForeArm: palm, LeftHand: palm, RightHand: palm, Head: [-.2, 0, 0], hips: [0, Math.abs(sin(t * PI * 2)) * 9] });
const bow = t => { const e = sin(Math.min(1, t / 3) * PI); return { LeftArm: [-.1 * e, 0, -1.55], RightArm: [-.6 * e, -.6 * e, 1.55], Spine: [.35 * e, 0, 0], Spine2: [.4 * e, 0, 0] }; };
// Synchronized emotes. high five: right hands meet at one second
const five = t => { const e = sin(Math.min(1, t / 1) * PI / 2) * (t < 1.9 ? 1 : Math.max(0, 1 - (t - 1.9) / .7));
  return { LeftArm: [-.03, 0, -1.57], RightArm: [0, 1.85 * e, -.75 * e + 1.57 * (1 - e) * (1 - e), 'YZX'],
    RightForeArm: [TWIST * e, 0, 0], RightHand: [TWIST * e, 0, 0], hips: [0, Math.max(0, sin((t - .8) * PI * 2)) * (t < 1.3 ? 6 : 0)] }; };
const twirl = t => ({ ...arms(1.25, .25), Head: [-.12, 0, sin(t * PI) * .08], hips: [0, Math.abs(sin(t * PI * 2)) * 5] });
const gaze = t => ({ LeftArm: [-.05, 0, -1.5], RightArm: [-.05, 0, 1.5], Spine2: [-.12, 0, 0], Neck: [-.2, 0, 0], Head: [-.35, sin(t * PI / 4) * .2, 0] });
const link = () => ({ LeftArm: [0, 0, -1.08], RightArm: [0, 0, 1.08] });
function idle(t) { // 8 s: breathing, a slow weight shift, relaxed arms and a look around
  const breath = sin(t * PI), sway = sin(t * PI / 4);
  return { LeftArm: [-.03, 0, -1.6], RightArm: [-.03, 0, 1.6], LeftForeArm: [0, -.1 - breath * .04, 0], RightForeArm: [0, .1 + breath * .04, 0], Spine1: [breath * .025, 0, 0], Spine: [0, 0, sway * .025],
    Head: [breath * .015, sin(t * PI / 4 + 1) * .22, -sway * .04], hips: [sway * 2.5, -Math.abs(sway) * .4] };
}
const dance = (fwd, bend) => t => {
  const beat = sin(t * PI), step = v => Math.max(0, v) * .35; // loops every 4 s
  return { ...arms(fwd, bend), Spine: [0, beat * .1, beat * .08], Head: [.05, 0, -beat * .12],
    LeftUpLeg: [-step(beat), 0, 0], LeftLeg: [step(beat) * 2, 0, 0],
    RightUpLeg: [-step(-beat), 0, 0], RightLeg: [step(-beat) * 2, 0, 0],
    hips: [beat * 7, -Math.abs(sin(t * PI)) * 2] };
};

function build(source, walk, name, length, pose) {
  const frames = length * 20 + 1, times = Array.from({ length: frames }, (_, i) => i / 20), tracks = [];
  const bones = new Map();
  source.traverse(o => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
  const q = new THREE.Quaternion(), e = new THREE.Euler(), parent = new THREE.Quaternion();
  for (const [boneName, bone] of bones) {
    const key = boneName.replace('mixamorig', ''), values = [];
    bone.parent.getWorldQuaternion(parent);
    for (const t of times) {
      const [x, y, z, order = 'XYZ'] = pose(t)[key] || [0, 0, 0];
      e.set(x, y, z, order);
      q.copy(parent).invert().multiply(new THREE.Quaternion().setFromEuler(e)).multiply(parent).multiply(bone.quaternion);
      q.toArray(values, values.length);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(boneName + '.quaternion', times, values));
    if (key === 'Hips') {
      const p = bone.position, base = walk.tracks.find(tr => tr.name === boneName + '.position').values;
      tracks.push(new THREE.VectorKeyframeTrack(boneName + '.position', times, times.flatMap(t => {
        const [x, y] = pose(t).hips || [0, 0]; return [p.x + x, base[1] + y, p.z];
      })));
    }
  }
  return new THREE.AnimationClip(name, length, tracks);
}

function attach(rig, kind) {
  const { source, clips, scale, speed, grip, reachOut } = models[kind];
  const model = clone(source); model.scale.multiplyScalar(scale);
  rig.hips.visible = false;
  rig.grip = grip.map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]); rig.body.add(model);
  const pick = side => reachOut.filter(t => t.name.includes(side)).map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]);
  rig.reach = { 1: pick('Left'), [-1]: pick('Right') };
  // Remember where the head and chest are, for wearable accessories
  model.updateMatrixWorld(true);
  rig.bones = Object.fromEntries(['Head', 'Spine2'].map(n => {
    const b = model.getObjectByName('mixamorig' + n), root = rig.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    return [n, { b, rest: root.multiply(b.getWorldQuaternion(new THREE.Quaternion())).invert() }];
  }));
  rig.bones.Head.top = model.getObjectByName('mixamorigHeadTop_End');
  rig.model = model; rig.mixer = new THREE.AnimationMixer(model); rig.actions = {};
  for (const name in clips) {
    const a = rig.mixer.clipAction(clips[name]); a.timeScale = speed[name] ?? 1;
    a.setEffectiveWeight(name === 'idle' ? 1 : 0).play(); rig.actions[name] = a;
  }
}
export const useModel = (rig, kind) => models[kind] ? attach(rig, kind) : waiting.push([rig, kind]);
// If a file fails to load, the built-in character stays
export const modelReady = () => Promise.all(Object.entries(FILES).map(([kind, file]) =>
  new FBXLoader().loadAsync('assets/models/' + file).then(m => prepare(kind, m)).catch(err => console.warn('Model not loaded', err))));

export function animateModel(rig, state, t, dt) {
  const k = 1 - Math.exp(-10 * dt);
  for (const name in rig.actions) {
    const a = rig.actions[name], w = a.getEffectiveWeight();
    a.setEffectiveWeight(w + ((name === state ? 1 : 0) - w) * k);
  }
  rig.mixer.update(dt);
  if (rig.holding) for (const [bone, q] of rig.grip) bone.quaternion.copy(q);
  if (rig.handSide) for (const [bone, q] of rig.reach[rig.handSide]) bone.quaternion.copy(q);
  if (state === 'five' || state === 'twirl' || state === 'gaze') { rig.actions[state].time = state === 'twirl' ? t % 4 : Math.min(t, state === 'five' ? 2.9 : 7.9); rig.mixer.update(0); }
  if (state === 'bow') { rig.actions.bow.time = t % 3; rig.mixer.update(0); }
  if (state === 'dance' || state === 'kiss' || state === 'hug') { rig.actions[state].time = state === 'dance' ? t % 4 : Math.min(t, 5.9); rig.mixer.update(0); } // shared clock
  rig.model.rotation.x += ((state === 'run' ? .16 : 0) - rig.model.rotation.x) * k;
}

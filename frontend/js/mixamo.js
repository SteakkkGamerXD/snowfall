import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const models = {}, FILES = { male: 'Walking.fbx', female: 'FemaleWalk.fbx' }, HEIGHT = { male: 1.75, female: 1.66 };
const waiting = [], sin = Math.sin, PI = Math.PI;

// Give an untextured model a winter outfit, coloured by which bone moves each vertex
function paint(mesh, head, top) {
  const g = mesh.geometry, idx = g.attributes.skinIndex, wt = g.attributes.skinWeight, n = g.attributes.position.count;
  const colors = new Float32Array(n * 3), c = new THREE.Color(), v = new THREE.Vector3(), h = top - head.y;
  const ankle = mesh.skeleton.bones.find(b => /LeftFoot/.test(b.name)).getWorldPosition(new THREE.Vector3()).y;
  const knee = mesh.skeleton.bones.find(b => /LeftLeg$/.test(b.name)).getWorldPosition(new THREE.Vector3()).y;
  let front = -Infinity; const pts = [], names = [];
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let j = 1; j < 4; j++) if (wt.getComponent(i, j) > wt.getComponent(i, best)) best = j;
    names.push(mesh.skeleton.bones[idx.getComponent(i, best)].name);
    pts.push(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone());
    if (/Head/.test(names[i])) front = Math.max(front, pts[i].z);
  }
  pts.forEach((p, i) => {
    const k = names[i];
    let hex = 0xd92b2b;
    if (/Head/.test(k)) {
      hex = p.y > head.y + h * .48 || (p.z > head.z + h * .06 && p.y > head.y + h * .40) || (p.z < head.z && p.y > head.y + h * .15) ? 0x2c5f9e : 0xf2c3a0;
      if (p.z > front - h * .3 && ((Math.abs(p.x - head.x) - h * .14) / (h * .07)) ** 2 + ((p.y - head.y - h * .36) / (h * .05)) ** 2 < 1) hex = 0x1d2333;
    } else if (/Hand/.test(k)) hex = 0xf2c3a0;
    else if (/UpLeg/.test(k)) hex = 0x6e2c24;
    else if (/Leg/.test(k)) hex = p.y > knee - (knee - ankle) * .18 ? 0x6e2c24 : p.y < ankle + (knee - ankle) * .2 ? 0x55555c : 0xf2c3a0;
    else if (/Foot|Toe/.test(k)) hex = 0x17171b;
    c.set(hex).toArray(colors, i * 3);
  });
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.material = new THREE.MeshLambertMaterial({ vertexColors: true });
}

function addHair(model, head, top) {
  const h = top - head.y, mat = new THREE.MeshLambertMaterial({ color: 0x2c5f9e, flatShading: true }), bone = model.getObjectByName('mixamorigHead');
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, up = 1 - i / 30, q = Math.sqrt(1 - up * up);
    const dir = new THREE.Vector3(Math.sin(a) * q, up, Math.cos(a) * q);
    if (dir.z > .5 && dir.y < .75) dir.z *= -1; // keep the face clear
    const s = new THREE.Mesh(new THREE.ConeGeometry(h * .13, h * .4, 5), mat);
    s.position.set(head.x, head.y + h * .62, head.z).addScaledVector(dir, h * .36);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    s.updateMatrixWorld(); bone.attach(s);
  }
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
    if (o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.map) kind === 'male' ? paint(o, head, top) : paintFemale(o, head, top);
  });
  // The FBX already contains the hairstyle; don't add a second layer of procedural spikes.
  // Match the walk cycle to the game's 2.5 m/s so the feet slide as little as possible
  const pace = stride * scale / walk.duration, w = pace > .3 ? 2.5 / pace : 1.55;
  const grip = build(model, walk, 'hold', .1, hold).tracks.filter(t => /Arm\.quaternion/.test(t.name));
  models[kind] = { grip, source: model, scale, speed: { idle: 1, walk: w, run: w * 1.75, jump: .35, dance: 1, carried: 1 },
    clips: { walk, run: walk.clone(), jump: walk.clone(), idle: build(model, walk, 'idle', 8, idle), carried: build(model, walk, 'carried', 1, carried), dance: build(model, walk, 'dance', 4, kind === 'female' ? dance(1.2, .45) : dance(.7, .6)) } };
  for (let i = waiting.length; i--;) if (waiting[i][1] === kind) attach(...waiting.splice(i, 1)[0]);
}

// Poses are angles [x, y, z] in the character's own space, relative to the T-pose
const arms = (fwd, bend) => ({
  LeftArm: [-fwd, 0, -1.3], RightArm: [-fwd, 0, 1.3],
  LeftForeArm: [0, -bend, 0], RightForeArm: [0, bend, 0] });
const hold = () => arms(.45, 1.25);
const carried = () => ({ ...arms(1, .8), Hips: [-.95, 0, 0], Spine2: [.2, 0, 0], Head: [.45, 0, 0],
  LeftUpLeg: [-.8, 0, 0], RightUpLeg: [-.75, 0, 0], LeftLeg: [1.5, 0, 0], RightLeg: [1.4, 0, 0] });
function idle(t) { // 8 s: breathing, a slow weight shift, relaxed arms and a look around
  const breath = sin(t * PI), sway = sin(t * PI / 4);
  return { ...arms(.05 + breath * .03, .22 + breath * .05), Spine1: [breath * .025, 0, 0], Spine: [0, 0, sway * .025],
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
      e.set(...(pose(t)[key] || [0, 0, 0]));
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
  const { source, clips, scale, speed, grip } = models[kind];
  const model = clone(source); model.scale.multiplyScalar(scale);
  rig.hips.visible = false;
  rig.grip = grip.map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]); rig.body.add(model);
  rig.model = model; rig.mixer = new THREE.AnimationMixer(model); rig.actions = {};
  for (const name in clips) {
    const a = rig.mixer.clipAction(clips[name]); a.timeScale = speed[name];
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
  if (state === 'dance') { rig.actions.dance.time = t % 4; rig.mixer.update(0); } // shared clock
  rig.model.rotation.x += ((state === 'run' ? .16 : 0) - rig.model.rotation.x) * k;
}

import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const IDLE_F = 1.4;
// female, female1 and female2 are figure variants sharing one rig. The variants are only downloaded when somebody picks one.
export const FEMALE_KEYS = ['female', 'female2', 'female1']; // slim, medium, curvy
const models = {}, loads = {}, FILES = { male: 'Walking.fbx', female: 'FemaleWalk.fbx', female1: 'FemaleWalk1.fbx', female2: 'FemaleWalk2.fbx' }, HEIGHT = { male: 1.75, female: 1.66 };
const waiting = [], sin = Math.sin, PI = Math.PI;

// Give an untextured model a winter outfit, coloured by which bone moves each vertex
// The male mesh is made of separate pieces (hair, eyes, hoodie...), so colour it piece by piece
function paint(mesh, wrist) {
  const mouth = new THREE.Vector3(); let count = 0;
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
    if (Math.abs(pts[i].x) > wrist) hex = 0xf2c3a0;
    if (hex === 0xb8706a) { mouth.add(pts[i]); count++; }
    c.set(hex).toArray(colors, i * 3);
  });
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('bp', new THREE.Float32BufferAttribute(pts.flatMap(p => [p.x, p.y, p.z]), 3));
  mesh.material = detailed(false);
  return count ? mouth.divideScalar(count) : null;
}

// Female outfit colours, matched to the reference picture: one mesh per material
function paintFemale(mesh, head, top, hips) {
  const g = mesh.geometry, n = g.attributes.position.count, name = mesh.material.name;
  mesh.userData.outfitPart = name;

  const base = { material3: 0xe9e9ea, material4: 0x25262a, material2: 0x6e4e3e, material5: 0xe4e2e0 }[name] ?? 0xeabda6;
  const v = new THREE.Vector3(), pts = [], box = new THREE.Box3();
  for (let i = 0; i < n; i++) { const p = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone(); pts.push(p); box.expandByPoint(p); }
  const colors = new Float32Array(n * 3), c = new THREE.Color();
  pts.forEach((p, i) => {
    let hex = base;
    // white waistband edge and leg hems on the shorts, plus two drawstrings
    if (name === 'material4' && (p.y < box.min.y + 1.3 || (p.z > box.max.z - 3 && Math.abs(Math.abs(p.x) - 1.6) < .5 && p.y > box.max.y - 13))) hex = 0xf2f2f2;
    // black oval on the skin under the shorts, in case it pokes through
    if (base === 0xeabda6) {
      const dx = (p.x - hips.x) / 1, dy = (p.y - (hips.y - 13)) / 2;
      if (dx * dx + dy * dy < 1) hex = 0xBB7777;
    }
    // top-coloured spots on the skin under the chest
    if (base === 0xeabda6 && p.z > head.z) {
      const dx = (Math.abs(p.x - head.x) - 8) / 1, dy = (p.y - (head.y - 25)) / 1;
      if (dx * dx + dy * dy < 1) hex = 0xBB7777;
    }
    c.set(hex).toArray(colors, i * 3);
  });
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('bp', new THREE.Float32BufferAttribute(pts.flatMap(p => [p.x - head.x, p.y - head.y, p.z - head.z]), 3));
  mesh.userData.face = name === 'Material_1';
  mesh.material = detailed(mesh.userData.face);
  if (!mesh.userData.face) return null;
  return pts.filter(p => Math.abs(p.x - head.x) < .8 && Math.abs(p.y - head.y + .8) < .5).reduce((a, p) => !a || p.z > a.z ? p : a, null);
}
// Per-pixel detail: woven grain on clothes, and on the female face crisp eyes, brows and lips
const FACE = `
  if (vBp.z > 8.) {
    vec2 p = vBp.xy; float ax = abs(p.x);
    vec2 e = vec2(ax - 4.8, p.y - 5.3);
    float open = 1.35 * (1. - shut), d = length(e / vec2(2.05, max(open, .01)));
    if (d < 1. && open > .1) {
      float r = length(e - vec2(-.15, -.05));
      vec3 c = vec3(.83, .82, .85);
      if (r < 1.12) c = mix(vec3(.16, .07, .025), vec3(.05, .018, .008), smoothstep(.55, 1.1, r));
      if (r < .5) c = vec3(.004);
      if (length(vec2(p.x - sign(p.x) * 4.65 - .4, p.y - 5.75)) < .27) c = vec3(1.);
      diffuseColor.rgb = c * mix(1., .65, smoothstep(.2, 1.2, e.y));
    }
    float lid = 5.3 + open * sqrt(max(0., 1. - pow(e.x / 2.05, 2.))) - shut * (.5 - .12 * e.x * e.x);
    if (abs(e.x) < 2.25 && abs(p.y - lid) < .17 + .1 * smoothstep(0., 2., e.x)) diffuseColor.rgb = vec3(.012, .006, .004);
    if (ax > 2.6 && ax < 7. && abs(p.y - 9.6 + .07 * pow(ax - 5.2, 2.)) < .34 - .04 * (ax - 2.6)) diffuseColor.rgb = vec3(.07, .03, .015);
    float lip = length(vec2(p.x / 1.75, (p.y + .8) / .65));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .13, .14), (1. - smoothstep(.7, 1.05, lip)) * .85);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .25, .2), .22 * (1. - smoothstep(.3, 1.8, length(vec2(ax - 5.8, p.y - 2.3)))));
  }`;
function detailed(face) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide });
  const shut = m.userData.shut = { value: 0 };
  const yogaMode = m.userData.yoga = { value: 0 };
  const fpCut = m.userData.fpCut = { value: 0 };
  m.customProgramCacheKey = () => 'snow' + face;
  m.onBeforeCompile = sh => {
    sh.uniforms.shut = shut;
    sh.uniforms.fpCut = fpCut;
    sh.uniforms.yogaMode = yogaMode;

    sh.vertexShader = 'attribute vec3 bp; varying vec3 vBp; attribute vec2 own; varying vec2 vOwn;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBp = bp; vOwn = own;'
      );

    sh.fragmentShader = 'uniform float shut; uniform float yogaMode; uniform float fpCut; varying vec3 vBp; varying vec2 vOwn;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (fpCut > .5 && (!gl_FrontFacing || (fpCut > 2.5 ? vOwn.y < .5 : vOwn.x > .5 || (fpCut > 1.5 && vOwn.y > .5)))) discard;

        if (vColor.r < .7 || vColor.g > .7)
          diffuseColor.rgb *= .94 + .06 * sin(vBp.x * 9.) * sin(vBp.y * 9.)
          + .05 * fract(sin(dot(floor(vBp * 4.), vec3(12.9, 78.2, 37.7))) * 43758.5);

        // male yoga: warmer red workout pants
        if (yogaMode > 0.5 && distance(vColor.rgb, vec3(.155, .025, .018)) < .02) {
          diffuseColor.rgb = vec3(.888, .546, .352);
        }

        ${face ? FACE : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (.1 + .22 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.));`);
  };
  return m;
}

export function prepare(key, model) {
  const kind = key === 'male' ? 'male' : 'female';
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
  let lips = null;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
if (o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.map) lips = (kind === 'male' ? paint(o, Math.abs(bone('LeftHand').x) * .98) : paintFemale(o, head, top, bone('Hips'))) || lips;  });
  // Match the walk cycle to the game's 2.5 m/s so the feet slide as little as possible
  const pace = stride * scale / walk.duration, w = pace > .3 ? 2.5 / pace : 1.55;
  const gripBack = build(model, walk, 'holdBack', .1, () => ({ LeftArm: [.55, 0, -1.2], RightArm: [.55, 0, 1.2], LeftForeArm: [0, -.25, 0], RightForeArm: [0, .25, 0] })).tracks.filter(t => /Arm\.quaternion/.test(t.name));
  const grip = build(model, walk, 'hold', .1, hold).tracks.filter(t => /Arm\.quaternion/.test(t.name));
  const hands = ['Left', 'Right'].map((side, i) => build(model, walk, 'h' + i, .1, hand(side, kind === 'male' ? 1.19 : .89)).tracks.filter(k => new RegExp('mixamorig' + side + '(Fore)?Arm\\.quat').test(k.name)));
  const hipY = (bone('Hips').y - box.min.y) * scale;
  const headBone = model.getObjectByName('mixamorigHead');
  const face = lips || head.clone().add(new THREE.Vector3(0, 0, 11));
  const eyes = headBone.worldToLocal(new THREE.Vector3(head.x, face.y + .07 / scale, face.z + .02 / scale));
  // how much of each vertex belongs to the head/neck (x) or the arms (y); also pick up sleeve and hand colours
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const { skinIndex: si, skinWeight: sw, position } = o.geometry.attributes, own = new Float32Array(position.count * 2);
    const under = re => o.skeleton.bones.map(b => { for (; b && b.isBone; b = b.parent) if (re.test(b.name)) return true; return false; });
    const head = under(/(Neck|Head)$/), arm = under(/(Left|Right)Arm$/);
    for (let i = 0; i < position.count; i++) {
      for (let j = 0; j < 4; j++) {
        const b = si.getComponent(i, j), v = sw.getComponent(i, j);
        if (head[b]) own[i * 2] += v;
        if (arm[b]) own[i * 2 + 1] += v;
      }
    }
    o.geometry.setAttribute('own', new THREE.BufferAttribute(own, 2));
  });
  lips = headBone.worldToLocal(lips || head.clone().add(new THREE.Vector3(0, 0, 11)));
  models[key] = { lips, eyes, gripBack, hipY, hands, grip, source: model, scale, speed: { idle: 1, walk: w, run: w * 1.75, jump: .35, dance: 1, carried: 1, kiss: 1, hug: 1, slow: 1, piggy: 1, tight: 1 },
    clips: { walk, run: walk.clone(), jump: walk.clone(), idle: build(model, walk, 'idle', 8, idle(kind === 'female' ? IDLE_F : 1.55)), carried: build(model, walk, 'carried', 1, carried), ...Object.fromEntries(Object.entries({ sit: [sit, 4], lie: [lie, 4], cuddle: [cuddle, 4], yoga: [(t) => yoga(t, kind === 'female'), 4], wave: [wave, 2], cheer: [cheer, 2], piggy: [piggy, 4], slow: [slow(kind === 'female'), 8], bow: [bow, 3], roll: [roll, 2], jig: [jig, 2] }).map(([n, [f, l]]) => [n, build(model, walk, n, l, f)])),
      passion0: build(model, walk, 'passion0', 8, passion(false)), passion1: build(model, walk, 'passion1', 8, passion(true)),
      dance: build(model, walk, 'dance', 4, kind === 'female' ? dance(1.2, .45) : dance(.7, .6)), kiss: build(model, walk, 'kiss', 6, kiss(kind === 'female')), hug: build(model, walk, 'hug', 6, hug(kind === 'female')), tight: build(model, walk, 'tight', 8, tight(kind === 'female')) } };
  for (let i = waiting.length; i--;) if (waiting[i][1] === key) attach(...waiting.splice(i, 1)[0]);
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
  return female ? { ...reach(e, 1.55, .9, 1.45), Spine: [.1 * e, 0, 0], Spine2: [.14 * e, 0, 0], Neck: [-.1 * e, 0, 0], Head: [-.48 * e, 0, .16 * e], hips: [0, 4 * e] }
    : { ...reach(e, .75, 1.0, 1.55), Spine1: [.17 * e, 0, 0], Spine2: [.2 * e, 0, 0], Head: [0, 0, .16 * e] };
};
// hug: chests together, heads side by side, arms wrapped round the other's back
const hug = female => t => {
  const e = ease(t), rock = sin(t * PI) * .02 * e;
  return { ...reach(e, female ? 1.7 : 1.4, female ? .85 : 1.3, female ? 1.4 : 1.75),
    Spine1: [0, 0, .12 * e + rock], Spine2: [.05 * e, 0, .13 * e], Head: [.06 * e, 0, .16 * e] };
};
const tight = female => t => {
  const e = ease(t), squeeze = sin(t * PI) * .03 * e;
  return { LeftArm: [(female ? -1.6 : -1.1) * e, 0, -1.47 + (female ? .35 : .25) * e], RightArm: [(female ? -1.6 : -1.1) * e, 0, 1.47 - (female ? .35 : .25) * e],
    LeftForeArm: [0, -.7 * e, -(female ? .7 : 1) * e], RightForeArm: [0, .7 * e, (female ? .7 : 1) * e],
    Spine1: [.05 * e + squeeze, 0, .1 * e], Spine2: [.1 * e, 0, .12 * e], Head: [.1 * e, 0, .24 * e] };
};
// passion0 lies on the back, passion1 lies on top; hands are placed afterwards
const passion = top => t => {
  const b = sin(t * PI * .6), n = sin(t * PI / 2), a = top ? -1 : -1.2;
  return { LeftArm: [a, 0, -1], RightArm: [a, 0, 1], LeftForeArm: [0, -.9, 0], RightForeArm: [0, .9, 0],
    Spine1: [b * .025, 0, 0], Head: [(top ? -.3 : -.1) + n * .03, b * .05, .17 + n * .03],
    LeftUpLeg: [0, 0, .06], RightUpLeg: [0, 0, -.06], LeftLeg: [top ? .3 + b * .15 : 0, 0, 0], RightLeg: [top ? .12 : 0, 0, 0] };
};
const sit = t => ({ LeftArm: [-.15, 0, -1.42], RightArm: [-.15, 0, 1.42], LeftForeArm: [0, -.85, -.32], RightForeArm: [0, .85, .32], Spine: [-.07, 0, 0], Spine1: [sin(t * PI / 2) * .02, 0, 0], Spine2: [.05, 0, 0], LeftUpLeg: [-1.52, 0, .08], RightUpLeg: [-1.52, 0, -.08], LeftLeg: [1.42, 0, 0], RightLeg: [1.42, 0, 0], Head: [0, sin(t * PI / 2) * .15, 0] });
// piggyback: arms over the shoulders, knees hugging the carrier's waist
const piggy = t => ({ LeftArm: [-1.2, 0, -1.08], RightArm: [-1.2, 0, 1.08], LeftForeArm: [0, -.9, -.55], RightForeArm: [0, .9, .55], Spine: [.2, 0, 0], Spine2: [.12, 0, 0], Head: [.05, 0, .14 + sin(t * PI / 2) * .03],
  LeftUpLeg: [-1.15, 0, .38], RightUpLeg: [-1.15, 0, -.38], LeftLeg: [1.25, 0, 0], RightLeg: [1.25, 0, 0] });
// slow dance: close, a gentle weight shift every four seconds
const slow = female => t => {
  const s = sin(t * PI / 2), step = v => Math.max(0, v) * .14;
  return { ...reach(1, female ? 1.55 : 1.05, female ? .8 : 1.05, female ? 1.15 : 1.75), Spine: [0, 0, s * .045], Head: [.07, 0, .13 + s * .03],
    LeftUpLeg: [-step(s), 0, 0], LeftLeg: [step(s) * 2, 0, 0], RightUpLeg: [-step(-s), 0, 0], RightLeg: [step(-s) * 2, 0, 0], hips: [s * 4, -Math.abs(s)] };
};
const lie = t => ({ LeftArm: [-.05, 0, -1.45], RightArm: [-.05, 0, 1.45], Spine1: [sin(t * PI) * .025, 0, 0] });
const cuddle = t => ({ ...arms(1.25, .8), Head: [.18, 0, 0], LeftUpLeg: [-.3, 0, 0], LeftLeg: [.4, 0, 0], Spine1: [sin(t * PI) * .03, 0, 0] });
// Solo bed stretch: supine knees-to-chest. Thighs draw close to the torso,
// knees angle gently outward, and bent arms rest against the fronts of the thighs.
const yoga = (t, female = false) => {
  const breathe = sin(t * PI * 2) * 0.1;

    if (female) {
      return {
        // Arms up and out — classic missionary hand placement
        LeftArm: [-1.55, 0, -.55],
        RightArm: [-1.55, 0, .55],
        LeftForeArm: [-.35, -.10, -.12],
        RightForeArm: [-.35, -.10, .12],
        LeftHand: [-.10, 0, -.06],
        RightHand: [-.10, 0, .06],

        // Thighs raised and spread wide; knees nearly straight
        LeftUpLeg: [-1.55, .30, .85],
        RightUpLeg: [-1.55, -.30, -.85],
        LeftLeg: [.22, 0, 0],
        RightLeg: [.22, 0, 0],
        LeftFoot: [.55, 0, 0],
        RightFoot: [.55, 0, 0],

        // Slight back arch with breathing, head tilted back
        Spine1: [breathe, 0, 0],
        Spine2: [breathe * .4, 0, 0],
        Head: [-.08, 0, 0]
      };
    }

    // Male: upright but leaning in toward her — chest forward and slightly toward her side,
    // head tipped so it reads as intimate rather than neutral.
    return {
      // Arms hanging down, hands near the thighs — keep his hands from clipping her
      LeftArm: [-.15, 0, -1.4],
      RightArm: [-.15, 0, 1.4],
      LeftForeArm: [-.2, 0, 0],
      RightForeArm: [-.2, 0, 0],

      // Thighs vertical
      LeftUpLeg: [0, 0, 0],
      RightUpLeg: [0, 0, 0],

      // Shins flat on the mattress, pointing back
      LeftLeg: [1.57, 0, 0],
      RightLeg: [1.57, 0, 0],
      LeftFoot: [.85, 0, 0],
      RightFoot: [.85, 0, 0],

      // --- the lean ---
      // Forward pitch through the spine so the torso angles toward her (chest closure)
      Spine:  [.10, 0, 0],
      Spine1: [breathe + .12, 0, 0],
      Spine2: [breathe * .4 + .10, 0, 0],

      // Slight roll toward her side (mirror this sign if she's on his other side)
      // and a little yaw so his shoulder turns in — reads as "leaning on her"
      Head: [.06, .08, .10],

      // Lower the body so the knees meet the mattress; add a tiny forward hip pitch
      // so the lean starts at the pelvis rather than only at the spine
      hips: [.06, -42]
    };
};


const wave = t => ({ LeftArm: [-.03, 0, -1.55], RightArm: [0, 0, -.6], RightForeArm: [-.8, 0, -1.1 - sin(t * PI * 3) * .45, 'ZYX'], RightHand: [-.77, 0, 0], Head: [0, 0, .08] });
const cheer = t => ({ LeftArm: [0, 0, 1.1 + sin(t * PI * 4) * .2], RightArm: [0, 0, -1.1 - sin(t * PI * 4) * .2], LeftForeArm: [-.8, 0, 0], RightForeArm: [-.8, 0, 0], LeftHand: [-.77, 0, 0], RightHand: [-.77, 0, 0], Head: [-.2, 0, 0], hips: [0, Math.abs(sin(t * PI * 2)) * 9] });
const roll = () => ({ LeftArm: [-.5, 0, -1.5], RightArm: [-.5, 0, 1.5], LeftForeArm: [0, -1.9, 0], RightForeArm: [0, 1.9, 0], LeftUpLeg: [-.45, 0, 0], RightUpLeg: [-.3, 0, 0], LeftLeg: [.8, 0, 0], RightLeg: [.55, 0, 0], Head: [.15, 0, 0] });
const bow = t => { const e = sin(Math.min(1, t / 3) * PI); return { LeftArm: [-.1 * e, 0, -1.55], RightArm: [-.6 * e, -.6 * e, 1.55], Spine: [.35 * e, 0, 0], Spine2: [.4 * e, 0, 0] }; };
const jig = t => { const b = sin(t * PI * 2); return { LeftArm: [-.8, 0, -.9 + b * .4], RightArm: [-.8, 0, .9 + b * .4], LeftForeArm: [0, -1, 0], RightForeArm: [0, 1, 0], Spine: [0, b * .25, b * .12],
  LeftUpLeg: [-Math.max(0, b) * .7, 0, 0], LeftLeg: [Math.max(0, b) * 1.2, 0, 0], RightUpLeg: [-Math.max(0, -b) * .7, 0, 0], RightLeg: [Math.max(0, -b) * 1.2, 0, 0], hips: [b * 5, Math.abs(b) * 4] }; };
const hand = (side, down) => () => ({ [side + 'Arm']: [-.06, 0, (side === 'Left' ? -1 : 1) * down], [side + 'ForeArm']: [0, 0, 0] });
const idle = down => t => { // 8 s: breathing, a slow weight shift, relaxed arms and a look around
  const breath = sin(t * PI), sway = sin(t * PI / 4);
  const sh = down > 1.5 ? .34 : 0, arm = down > 1.5 ? 1.17 : down; // the male hoodie bulges unless the collarbone shares the drop
  return { LeftShoulder: [0, 0, -sh], RightShoulder: [0, 0, sh], LeftArm: [-.06, 0, -arm], RightArm: [-.06, 0, arm], LeftForeArm: [0, -.22 - breath * .04, 0], RightForeArm: [0, .22 + breath * .04, 0], Spine1: [breath * .025, 0, 0], Spine: [0, 0, sway * .025],
    Head: [breath * .015, sin(t * PI / 4 + 1) * .22, -sway * .04], hips: [sway * 2.5, -Math.abs(sway) * .4] };
};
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
      const [ax, ay, az, order = 'XYZ'] = pose(t)[key] || [0, 0, 0];
      e.set(ax, ay, az, order);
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

function attach(rig, key) {
  const { source, clips, scale, speed, grip, gripBack, eyes, hands, hipY, lips } = models[key];
  rig.hipY = hipY; rig.lips = lips;
  rig.modelKey = key; rig.kind = key === 'male' ? 'male' : 'female';
  const model = clone(source); model.scale.multiplyScalar(scale);
  rig.hips.visible = false;
  rig.rest = Object.fromEntries(['Left', 'Right'].map(s => [s, model.getObjectByName('mixamorig' + s + 'ForeArm').quaternion.clone()]));
  rig.hands = hands.map(list => list.map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]));
  rig.eyes = eyes;
  rig.gripBack = gripBack.map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]);
  rig.grip = grip.map(t => [model.getObjectByName(t.name.split('.')[0]), new THREE.Quaternion().fromArray(t.values)]); rig.body.add(model);
  rig.mats = [];
  model.traverse(o => { if (!o.isMesh || !o.material.userData?.shut && !o.userData.face) return;
    o.material = detailed(!!o.userData.face); rig.mats.push(o.material); if (o.userData.face) rig.shut = o.material.userData.shut; });
  rig.model = model; rig.mixer = new THREE.AnimationMixer(model); rig.actions = {};
  for (const name in clips) {
    const a = rig.mixer.clipAction(clips[name]); a.timeScale = speed[name] ?? 1;
    a.setEffectiveWeight(name === 'idle' ? 1 : 0).play(); rig.actions[name] = a;
  }
}
export function useModel(rig, key) {
  if (models[key]) return attach(rig, key);
  waiting.push([rig, key]); loadModel(key);
}
// If a file fails to load, the built-in character stays (and the next pick tries again)
export const loadModel = key => loads[key] ||= new FBXLoader().loadAsync('assets/models/' + FILES[key]).then(m => prepare(key, m))
  .catch(err => { delete loads[key]; console.warn('Model not loaded', err); });
export const modelReady = () => Promise.all([loadModel('male'), loadModel('female')]);

function aim(rig) {
  const side = rig.hand ? 'Right' : 'Left', [arm, fore, hand] = ['Arm', 'ForeArm', 'Hand'].map(n => rig.model.getObjectByName('mixamorig' + side + n));
  rig.saved.push([arm, arm.quaternion.clone()], [fore, fore.quaternion.clone()]);
  fore.quaternion.copy(rig.rest[side]); arm.updateWorldMatrix(true, true);
  const from = arm.getWorldPosition(new THREE.Vector3()), now = hand.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(now, rig.point.clone().sub(from).normalize());
  const parent = arm.parent.getWorldQuaternion(new THREE.Quaternion());
  arm.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}
const turnBone = (rig, bone, turn) => {
  rig.saved.push([bone, bone.quaternion.clone()]);
  bone.parent.updateWorldMatrix(true, false);
  const p = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.premultiply(p.clone().invert().multiply(turn).multiply(p));
};
export function reachHand(rig, side, target, u) {
  const [a, b, c] = ['Arm', 'ForeArm', 'Hand'].map(n => rig.model.getObjectByName('mixamorig' + side + n));
  const at = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
  const A = at(a), Bp = at(b), C = at(c), goal = C.clone().lerp(target, u), ab = A.distanceTo(Bp), bc = Bp.distanceTo(C);
  const want = Math.min(ab + bc - .005, Math.max(Math.abs(ab - bc) + .01, A.distanceTo(goal)));
  const u1 = A.clone().sub(Bp).normalize(), u2 = C.clone().sub(Bp).normalize(), axis = u1.clone().cross(u2).normalize();
  const now = u1.angleTo(u2), need = Math.acos(THREE.MathUtils.clamp((ab * ab + bc * bc - want * want) / (2 * ab * bc), -1, 1));
  turnBone(rig, b, new THREE.Quaternion().setFromAxisAngle(axis, need - now));
  turnBone(rig, a, new THREE.Quaternion().setFromUnitVectors(at(c).sub(A).normalize(), goal.sub(A).normalize()));
}
function lookAround(rig, k) {
  const l = rig.lk ||= { y: 0, p: 0 }, clamp = THREE.MathUtils.clamp;
  l.y += ((rig.look?.y || 0) - l.y) * k; l.p += ((rig.look?.p || 0) - l.p) * k;
  if (Math.abs(l.y) < .01 && Math.abs(l.p) < .01) return;
  rig.model.updateWorldMatrix(true, false);
  const mq = rig.model.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(mq), side = new THREE.Vector3(1, 0, 0).applyQuaternion(mq);
  const head = clamp(l.y, -1.2, 1.2), pitch = clamp(l.p, -.7, .7);
  for (const [name, y, p] of [['Spine1', l.y - head, 0], ['Neck', head * .4, pitch * .4], ['Head', head * .6, pitch * .6]])
    turnBone(rig, rig.model.getObjectByName('mixamorig' + name), new THREE.Quaternion().setFromAxisAngle(up, y).multiply(new THREE.Quaternion().setFromAxisAngle(side, p)));
}
// One of the character's own arms (real fingers), taken from the T-pose, for the first person view
export function viewArm(kind, side) {
  const { source, scale } = models[kind], model = clone(source); model.scale.multiplyScalar(scale);
  model.updateMatrixWorld(true);
  const bone = n => model.getObjectByName('mixamorig' + n), sign = side === 'Left' ? -1 : 1;
  const bends = [];
  model.traverse(o => {
    const m = o.isBone && o.name.match(/Hand(Index|Middle|Ring|Pinky)([123])$/);
    if (m && o.name.includes(side)) bends.push([o, o.parent.getWorldQuaternion(new THREE.Quaternion()), { Index: .12, Middle: .18, Ring: .24, Pinky: .3 }[m[1]]]);
    if (!o.isMesh) return;
    o.castShadow = false; o.frustumCulled = false; o.userData.keep = true; // keep full detail fingers
    if (!o.material.userData?.shut) return void (o.visible = false);
    o.material = detailed(!!o.userData.face); o.material.userData.fpCut.value = 3;
  });
  for (const [o, p, a] of bends) // relaxed, slightly curled fingers
    o.quaternion.premultiply(p.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sign * a)).multiply(p));
  const wrist = bone(side + 'Hand').getWorldPosition(new THREE.Vector3());
  const along = wrist.clone().sub(bone(side + 'ForeArm').getWorldPosition(new THREE.Vector3())).normalize();
  bone((side === 'Left' ? 'Right' : 'Left') + 'Arm').scale.setScalar(.001); // only one arm per copy
  return { model, wrist, along };
}
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0x8fa4c4, emissiveIntensity: .35, roughness: 1 });
export const snowball = () => new THREE.Mesh(new THREE.SphereGeometry(.045, 14, 10), snowMat);
// a ball resting in the right palm; the offset is worked out on the T-pose
export function heldBall(rig) {
  const bind = models[rig.modelKey].source.getObjectByName('mixamorigRightHand').getWorldQuaternion(new THREE.Quaternion());
  const hand = rig.model.getObjectByName('mixamorigRightHand'), ball = snowball();
  hand.updateWorldMatrix(true, false);
  const size = hand.getWorldScale(new THREE.Vector3()).x;
  ball.position.set(-.08, -.045, 0).applyQuaternion(bind.invert()).divideScalar(size); ball.scale.setScalar(1 / size);
  hand.add(ball); return ball;
}
// Put a stem through the right fist, worked out on the T-pose like the snowball. Returns a function that opens the hand again.
export function holdFlower(model, kind, holder, up) {
  const source = models[kind].source, bindOf = n => source.getObjectByName('mixamorig' + n).getWorldQuaternion(new THREE.Quaternion());
  const hand = model.getObjectByName('mixamorigRightHand'), back = bindOf('RightHand').invert();
  hand.updateWorldMatrix(true, false);
  const size = hand.getWorldScale(new THREE.Vector3()).x;
  holder.position.set(-.078, -.026, .004).applyQuaternion(back).divideScalar(size); holder.scale.setScalar(1 / size);
  holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().normalize().applyQuaternion(back));
  hand.add(holder);
  const saved = [], curl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1);
  model.traverse(b => {
    const m = b.isBone && b.name.match(/RightHand(Index|Middle|Ring|Pinky)([123])$/); if (!m) return;
    const bind = bindOf(b.name.replace('mixamorig', '')), own = source.getObjectByName(b.name).quaternion;
    const turn = bind.clone().invert().multiply(new THREE.Quaternion().slerp(curl, [.95, 1.2, .9][m[2] - 1] * (kind === 'male' ? .15 : 1))).multiply(bind);
    saved.push([b, b.quaternion.clone(), own.clone().multiply(turn)]);
  });
  const close = () => saved.forEach(([b, , q]) => b.quaternion.copy(q));
  close();
  return { close, open: () => saved.forEach(([b, q]) => b.quaternion.copy(q)) };
}
export const THROW_MS = 500, RELEASE = .55;
// 0..1 through the throw, or null when not throwing
export const throwU = rig => { const u = (performance.now() - rig.throwAt) / THROW_MS; return u >= 0 && u < 1 ? u : null; };
export function curve(u, keys) {
  let i = 1; while (i < keys.length - 1 && u > keys[i][0]) i++;
  const [a, x] = keys[i - 1], [b, y] = keys[i];
  return x + (y - x) * THREE.MathUtils.smoothstep(u, a, b);
}
function throwArm(rig) {
  const u = throwU(rig); if (u === null) return;
  rig.model.updateWorldMatrix(true, false);
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.model.getWorldQuaternion(new THREE.Quaternion()));
  for (const [name, keys] of [['RightArm', [[0, 0], [.35, -3.3], [RELEASE, -1.7], [.75, -.7], [1, 0]]], ['RightForeArm', [[0, 0], [.35, -1.5], [RELEASE, -.1], [1, 0]]]])
    turnBone(rig, rig.model.getObjectByName('mixamorig' + name), new THREE.Quaternion().setFromAxisAngle(side, curve(u, keys)));
}
function poseLove(rig) { // one-knee proposal, and hands to the face for the partner
  const k = rig.kneel || 0, j = rig.joy || 0; if (!k && !j) return;
  rig.model.updateWorldMatrix(true, false);
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.model.getWorldQuaternion(new THREE.Quaternion()));
  const pose = k ? { LeftUpLeg: -1.5 * k, LeftLeg: 1.5 * k, RightLeg: 1.55 * k, RightArm: -1.15 * k, RightForeArm: -.45 * k }
    : { LeftArm: -.7 * j, LeftForeArm: -2 * j, RightArm: -.7 * j, RightForeArm: -2 * j };
  for (const name in pose) turnBone(rig, rig.model.getObjectByName('mixamorig' + name), new THREE.Quaternion().setFromAxisAngle(side, pose[name]));
}
export function animateModel(rig, state, t, dt) {
  const moving = state === 'walk' || state === 'run', k = 1 - Math.exp(-(moving ? 10 : 7) * dt);
  const other = state === 'run' ? 'walk' : 'run';
  if (moving && rig.actions[state].getEffectiveWeight() < .05 && rig.actions[other].getEffectiveWeight() > .3)
    rig.actions[state].time = rig.actions[other].time / rig.actions[other].getClip().duration * rig.actions[state].getClip().duration;
  for (const name in rig.actions) {
    const a = rig.actions[name], w = a.getEffectiveWeight();
    a.setEffectiveWeight(w + ((name === state ? 1 : 0) - w) * (state.startsWith('passion') ? 1 : k));
  }
  if (rig.saved) for (let i = rig.saved.length; i--;) rig.saved[i][0].quaternion.copy(rig.saved[i][1]);
  rig.saved = [];
  rig.mixer.update(dt);
  if (rig.kind === 'male') {
    rig.model.traverse(o => {
      if (o.isMesh && o.material.userData.yoga) {
        o.material.userData.yoga.value = state === 'yoga' ? 1 : 0;
      }
    });
  }
  if (rig.kind === 'female') {
    rig.model.traverse(o => {
      if (o.isMesh && o.userData.outfitPart === 'material4') {
        o.visible = state !== 'yoga';
      }
      if (o.isMesh && o.userData.outfitPart === 'material3') {
        o.visible = state !== 'yoga';
      }
    });
  }
  if (rig.sync?.actions && (state === 'walk' || state === 'run')) {
    const lead = rig.sync.actions[state];
    rig.actions[state].time = lead.time / lead.getClip().duration * rig.actions[state].getClip().duration;
    rig.mixer.update(0);
  }
  if (rig.hand >= 0 && rig.point) aim(rig);
  if (['idle', 'walk', 'run', 'jump', 'sit'].includes(state)) lookAround(rig, 1 - Math.exp(-12 * dt));
  throwArm(rig);
  poseLove(rig);
  if (rig.holding) for (const [bone, q] of (rig.piggy ? rig.gripBack : rig.grip)) { rig.saved.push([bone, bone.quaternion.clone()]); bone.quaternion.copy(q); }
  if (state === 'bow') { rig.actions.bow.time = t % 3; rig.mixer.update(0); }
  if (state === 'dance' || state === 'kiss' || state === 'hug' || state === 'slow' || state === 'tight') { rig.actions[state].time = state === 'dance' ? t % 4 : state === 'slow' ? t % 8 : Math.min(t, state === 'tight' ? 7.9 : 5.9); rig.mixer.update(0); } // shared clock
  const kissing = state.startsWith('passion');
  if (kissing) { rig.actions[state].time = t % 8; rig.mixer.update(0); }
  if (kissing) rig.shut && (rig.shut.value = 1);
  if (rig.shut) rig.shut.value += ((kissing || state === 'kiss' ? 1 : 0) - rig.shut.value) * k;
  rig.model.rotation.x += ((kissing ? rig.lay * Math.PI / 2 : rig.fp ? 0 : state === 'run' ? .16 : rig.piggy ? .14 : 0) - rig.model.rotation.x) * k;
  if (kissing) rig.model.rotation.x = rig.lay * Math.PI / 2; // already lying, not tipping over
}

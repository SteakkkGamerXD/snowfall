import * as THREE from 'three';
import { scene, sky, snowMat, heightAt } from './world.js';
import { panel } from './xmas.js';
import { play, quieten, chime, sound, SONGS } from './ui.js';
import { inside } from './cabin.js';
const $ = id => document.getElementById(id);
export const SNOWMAN = { x: -5, z: 13 };
export const world = { items: [], piles: [], need: [12, 8, 5], found: [], snowman: { parts: 0, deco: {} }, radio: { track: 0, at: 0 }, aurora: 0 };
let send = () => {};
export const connect = fn => send = fn;
const lambert = color => new THREE.MeshLambertMaterial({ color });
const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, typeof m === 'number' ? lambert(m) : m); o.position.set(x, y, z); parent.add(o); return o; };
const ball = r => new THREE.SphereGeometry(r, 20, 14), cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const snowy = new THREE.MeshLambertMaterial({ color: 0xe4eeff, emissive: 0x2a3858 });

export function toast(text) {
  const t = document.createElement('div'); t.className = 'glass'; t.textContent = text; $('toasts').append(t);
  setTimeout(() => t.remove(), 6000);
}

// ---- hidden collectibles ----
const KINDS = ['star', 'bell', 'ornament'], COLORS = [0xffd45a, 0x7fffd4, 0xff6fae];
const star = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 1.571, r = i % 2 ? .14 : .32; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, '#fffc'); f.addColorStop(.4, '#fff4'); f.addColorStop(1, '#fff0'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
let treasures = [];
function buildItems() {
  treasures.forEach(o => scene.remove(o));
  treasures = world.items.map(([x, z], i) => {
    const g = new THREE.Group(), k = i % 3, m = new THREE.MeshBasicMaterial({ color: COLORS[k] });
    if (k === 0) add(g, new THREE.ExtrudeGeometry(star, { depth: .08, bevelEnabled: false }).center(), m);
    else if (k === 1) { add(g, new THREE.LatheGeometry([[0, .2], [.09, .17], [.13, .02], [.16, -.12], [.23, -.17]].map(p => new THREE.Vector2(...p)), 16), m).material.side = THREE.DoubleSide; add(g, ball(.06), m, 0, -.2); add(g, new THREE.TorusGeometry(.06, .018, 6, 12), m, 0, .25); }
    else { add(g, ball(.2), m); add(g, cyl(.06, .06, .1), 0xe8e2d0, 0, .23); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: COLORS[k], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(1.6); g.add(s); g.position.set(x, heightAt(x, z) + .9, z); g.visible = !world.found.includes(i); scene.add(g); return g;
  });
}

// ---- snow piles, rolled snowballs and the snowman ----
let piles = [];
function buildPiles() {
  piles.forEach(o => scene.remove(o));
  piles = world.piles.map(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); scene.add(g);
    for (const [a, y, b, r] of [[0, .13, 0, .24], [.3, .09, .1, .17], [-.26, .09, .14, .18], [.04, .08, -.28, .16], [.02, .38, .02, .15]]) add(g, ball(r), snowy, a, y, b);
    return g;
  });
}
const mound = new THREE.Group(); mound.position.set(SNOWMAN.x, heightAt(SNOWMAN.x, SNOWMAN.z), SNOWMAN.z); mound.rotation.y = Math.atan2(5, -6); scene.add(mound);
add(mound, new THREE.TorusGeometry(.95, .07, 8, 36).rotateX(Math.PI / 2), 0x9cc8ff, 0, .04);
const RADIUS = [.62, .44, .31], CENTRE = [.55, 1.42, 2.04], man = new THREE.Group(); mound.add(man);
function buildSnowman() {
  man.traverse(o => o.geometry?.dispose()); man.clear();
  const { parts, deco } = world.snowman;
  for (let i = 0; i < parts; i++) add(man, ball(RADIUS[i]), snowy, 0, CENTRE[i]).castShadow = true;
  if (parts < 3) return;
  const top = CENTRE[2] + RADIUS[2];
  if (deco.face) {
    for (const x of [-.1, .1]) add(man, ball(.04), 0x15121a, x, 2.12, .28);
    add(man, new THREE.ConeGeometry(.055, .3, 10).rotateX(Math.PI / 2), 0xff8a2a, 0, 2.03, .42);
    for (let i = -2; i <= 2; i++) add(man, ball(.022), 0x15121a, i * .055, 1.9 + i * i * .012, .29);
  }
  if (deco.buttons) for (const [y, z] of [[1.25, .41], [1.42, .45], [1.59, .41]]) add(man, ball(.045), 0x15121a, 0, y, z);
  if (deco.scarf) { const c = { red: 0xd0303c, green: 0x2f8f5a, blue: 0x3b6fd0 }[deco.scarf];
    add(man, new THREE.TorusGeometry(.26, .075, 10, 24).rotateX(Math.PI / 2), c, 0, 1.79); add(man, new THREE.BoxGeometry(.15, .45, .07), c, .15, 1.55, .39).rotation.z = .12; }
  if (deco.arms) for (const s of [-1, 1]) {
    add(man, cyl(.025, .035, .75, 6), 0x4a3024, s * .66, 1.6).rotation.z = -s * 1.15;
    add(man, cyl(.018, .022, .24, 5), 0x4a3024, s * .93, 1.8).rotation.z = -s * .3;
  }
  if (deco.mittens) for (const s of [-1, 1]) add(man, ball(.11), 0xd0303c, s * 1.02, 1.74).scale.set(1, 1.25, .7);
  if (deco.lantern) { add(man, cyl(.1, .1, .22, 8), new THREE.MeshBasicMaterial({ color: 0xffc75a }), .78, .18, .45); add(man, new THREE.ConeGeometry(.15, .12, 8), 0x2a2a33, .78, .35, .45); }
  if (deco.hat) { const h = hat(deco.hat); h.scale.setScalar(1.9); h.position.y = top - .06; man.add(h); }
}
// Hats sit with their base at y = 0 and fit a head about 0.1 wide each side
function hat(kind) {
  const g = new THREE.Group();
  if (kind === 'tophat') { add(g, cyl(.17, .17, .018), 0x17151c); add(g, cyl(.11, .1, .18), 0x17151c, 0, .09); add(g, cyl(.105, .105, .035), 0xc0303c, 0, .03); }
  else if (kind === 'beanie') { add(g, new THREE.SphereGeometry(.13, 16, 10, 0, 6.283, 0, 1.571), 0x3b6fd0); add(g, new THREE.TorusGeometry(.128, .024, 8, 20).rotateX(1.571), 0xf4efe6); add(g, ball(.045), 0xf4efe6, 0, .15); }
  else if (kind === 'santa') { add(g, new THREE.TorusGeometry(.125, .032, 8, 20).rotateX(1.571), 0xf4efe6); add(g, new THREE.ConeGeometry(.125, .27, 16), 0xc8232f, 0, .135); add(g, ball(.045), 0xf4efe6, 0, .28); }
  else if (kind === 'crown') { const gold = new THREE.MeshBasicMaterial({ color: 0xffcf4a });
    add(g, new THREE.CylinderGeometry(.11, .11, .055, 16, 1, true), gold, 0, .025).material.side = THREE.DoubleSide;
    for (let i = 0; i < 6; i++) add(g, new THREE.ConeGeometry(.028, .09, 8), gold, Math.sin(i * 1.047) * .11, .095, Math.cos(i * 1.047) * .11); }
  else if (kind === 'antlers') for (const s of [-1, 1]) { add(g, cyl(.012, .018, .24, 6), 0xc9a57a, s * .11, .08).rotation.z = -s * .5; add(g, cyl(.009, .012, .11, 6), 0xc9a57a, s * .2, .15).rotation.z = -s * 1.4; add(g, cyl(.008, .011, .09, 6), 0xc9a57a, s * .14, .18).rotation.z = s * .4; }
  else if (kind === 'halo') add(g, new THREE.TorusGeometry(.14, .018, 8, 28).rotateX(1.571), new THREE.MeshBasicMaterial({ color: 0xfff2a8 }), 0, .11);
  return g;
}

// ---- wearables: placed on the head or chest every frame ----
const tmp = new THREE.Vector3(), q2 = new THREE.Quaternion();
export function dress(p) {
  if (p.worn !== p.wear || !p.accessory) {
    if (p.accessory) scene.remove(p.accessory);
    p.worn = p.wear; p.accessory = new THREE.Group(); scene.add(p.accessory);
    if (p.wear === 'lights') for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283;
      add(p.accessory, ball(.022), new THREE.MeshBasicMaterial({ color: [0xff5a5a, 0xffd36b, 0x6bc8ff, 0x7dffa0][i % 4] }), Math.sin(a) * .15, .08 - Math.max(0, Math.cos(a)) * .16, Math.cos(a) * .15); }
    else if (p.wear) p.accessory.add(hat(p.wear));
  }
  if (!p.wear) return;
  const bone = p.bones?.[p.wear === 'lights' ? 'Spine2' : 'Head'];
  if (bone) {
    bone.b.getWorldQuaternion(q2).multiply(bone.rest);
    p.accessory.quaternion.copy(q2);
    if (p.wear === 'lights') { bone.b.getWorldPosition(p.accessory.position); p.accessory.position.y += .1; }
    else { bone.top.getWorldPosition(p.accessory.position); p.accessory.position.add(tmp.set(0, -.045, 0).applyQuaternion(q2)); }
  } else { // built-in character
    p.root.updateMatrixWorld(); p.torso.localToWorld(p.accessory.position.set(0, p.wear === 'lights' ? .5 : 1.06, 0)); p.torso.getWorldQuaternion(p.accessory.quaternion);
  }
}
export function undress(p) { if (p.accessory) scene.remove(p.accessory); if (p.snowball) scene.remove(p.snowball); }

export function rolled(p, dt) {
  if (p.ball === null || p.ball === undefined) { if (p.snowball) p.snowball.visible = false; return; }
  if (!p.snowball) { p.snowball = new THREE.Mesh(ball(1), snowy); p.snowball.castShadow = true; scene.add(p.snowball); }
  const i = Math.min(2, world.snowman.parts), r = .13 + (RADIUS[i] - .13) * Math.min(1, p.ball / world.need[i]);
  const a = p.root.rotation.y, x = p.root.position.x + Math.sin(a) * (r + .34), z = p.root.position.z + Math.cos(a) * (r + .34);
  const s = p.snowball, moved = s.visible ? Math.hypot(x - s.position.x, z - s.position.z) : 0;
  s.visible = true; s.position.set(x, heightAt(x, z) + r * .92, z); s.scale.setScalar(r);
  s.rotation.order = 'YXZ'; s.rotation.y = a; s.rotation.x += Math.min(.3, moved / r);
}

// ---- footprints: one instanced mesh, oldest prints are reused ----
const MAX = 500, born = new Float32Array(MAX).fill(-1e3), now = { value: 0 };
const print = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
const bornAttr = new THREE.InstancedBufferAttribute(born, 1); print.setAttribute('born', bornAttr);
const prints = new THREE.InstancedMesh(print, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { now },
  vertexShader: `attribute float born; uniform float now; varying float a; varying vec2 p; void main(){ p = position.xz; a = 1.-smoothstep(14.,30.,now-born);
    gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
  fragmentShader: `varying float a; varying vec2 p; void main(){ gl_FragColor = vec4(.09,.13,.27, a*.68*smoothstep(1.,.55,length(p))); }` }), MAX);
prints.frustumCulled = false; scene.add(prints);
const dummy = new THREE.Object3D(); let slot = 0;
for (let i = 0; i < MAX; i++) prints.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
function stamp(x, z, yaw, w, l) {
  dummy.position.set(x, heightAt(x, z) + .03, z);
  dummy.rotation.set((heightAt(x, z - .2) - heightAt(x, z + .2)) / .4, 0, (heightAt(x + .2, z) - heightAt(x - .2, z)) / .4);
  dummy.rotateY(yaw); dummy.scale.set(w, 1, l); dummy.updateMatrix();
  prints.setMatrixAt(slot, dummy.matrix); born[slot] = now.value; slot = (slot + 1) % MAX;
  prints.instanceMatrix.needsUpdate = bornAttr.needsUpdate = true;
}
export function footprints(p, t) {
  now.value = t;
  const at = p.root.position, last = p.lastPrint ||= { x: at.x, z: at.z, side: 1 };
  const dx = at.x - last.x, dz = at.z - last.z, d = Math.hypot(dx, dz);
  const run = p.state === 'run', off = p.seat || p.pair || p.heldBy !== null || p.fly || at.y > .05 || inside(at);
  if (off || d > 3) { last.x = at.x; last.z = at.z; return; }
  if (d < (run ? .85 : .48)) return;
  const yaw = Math.atan2(dx, dz), s = last.side *= -1, sx = Math.cos(yaw) * s, sz = -Math.sin(yaw) * s;
  if (run) { // longer, wider apart, with kicked-up snow behind
    stamp(at.x + sx * .17, at.z + sz * .17, yaw + s * .12, .085, .22);
    for (let i = 0; i < 2; i++) stamp(at.x + sx * (.13 + i * .12) - Math.sin(yaw) * (.27 + i * .09), at.z + sz * (.13 + i * .12) - Math.cos(yaw) * (.27 + i * .09), yaw, .035, .045);
  } else stamp(at.x + sx * .12, at.z + sz * .12, yaw, .09, .165);
  last.x = at.x; last.z = at.z;
}

// ---- northern lights ----
const power = { value: 0 }, clock = { value: 0 };
const curtain = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, 150, 96, 1, true), new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { k: power, t: clock },
  vertexShader: `varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float k, t; varying vec3 v;
  void main(){ float a = atan(v.z, v.x), h = v.y/150.+.5, c = 0.; vec3 col = vec3(0.);
    for(int i=0;i<3;i++){ float f = float(i), base = .15 + f*.14 + sin(a*(3.+f)+t*.12+f*2.)*.07 + sin(a*(7.+f*2.)-t*.2)*.03;
      float band = smoothstep(base-.025, base+.015, h)*(1.-smoothstep(base+.02, base+.4, h));
      float ray = .55 + .45*sin(a*(60.+f*17.) + sin(a*9.+t*.6)*4. + t*(.5+f*.2));
      col += mix(vec3(.1,1.,.55), vec3(.55,.25,1.), clamp((h-base)*4.+f*.2,0.,1.))*band*ray; }
    gl_FragColor = vec4(col*.75*k*smoothstep(1.,.7,h), 1.);
    #include <colorspace_fragment>
  }` }));
curtain.position.y = 75; curtain.visible = false; sky.add(curtain);
const tint = new THREE.HemisphereLight(0x55ffbb, 0x553388, 0); scene.add(tint);

function startAurora(left) {
  if (left <= 0) return;
  world.aurora = performance.now() / 1000 + left;
  toast('The northern lights are out. Drag upward to look at the sky.'); chime([76, 83, 88, 95]);
  if (document.hidden && window.Notification?.permission === 'granted') new Notification('Snowfall', { body: 'The northern lights are out.' });
}

// ---- panels ----
const UNLOCK = { santa: ['Santa hat', 3], antlers: ['Antlers', 6], halo: ['Halo', 9], lights: ['Fairy lights', 12], crown: ['Gold crown', 15] };
let open = null, me = null;
const el = (tag, text, onclick, on) => { const e = document.createElement(tag); e.textContent = text; if (onclick) e.onclick = onclick; if (on) e.className = 'on'; return e; };
function row(title, options) {
  const d = document.createElement('div'); d.className = 'row'; d.append(el('b', title), ...options); return d;
}
export function wardrobe() {
  open = 'wear';
  const n = world.found.length, count = k => world.found.filter(i => i % 3 === k).length;
  panel('Collection', el('p', `${n} of ${world.items.length} found together: ${count(0)} stars, ${count(1)} bells, ${count(2)} ornaments.`),
    row('Wear', [el('button', 'Nothing', () => send('wear', { item: '' }), !me?.wear), ...Object.entries(UNLOCK).map(([id, [name, need]]) => {
      const b = el('button', n >= need ? name : `${name} (find ${need})`, () => send('wear', { item: id }), me?.wear === id); b.disabled = n < need; return b;
    })]));
}
export function decorate() {
  open = 'deco';
  const d = world.snowman.deco, n = world.found.length;
  const pick = (key, title, options) => row(title, options.map(([value, name, need = 0]) => {
    const b = el('button', n >= need ? name : `${name} (find ${need})`, () => send('deco', { key, value }), (d[key] || '') === value); b.disabled = n < need; return b;
  }));
  const toggle = (key, title, need) => pick(key, title, [['', 'Off'], ['on', 'On', need]]);
  panel('Decorate the snowman', pick('hat', 'Hat', [['', 'None'], ['tophat', 'Top hat'], ['beanie', 'Beanie'], ['santa', 'Santa', 3], ['crown', 'Crown', 15]]),
    pick('scarf', 'Scarf', [['', 'None'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']]),
    toggle('face', 'Face'), toggle('buttons', 'Buttons'), toggle('arms', 'Stick arms'), toggle('mittens', 'Mittens'), toggle('lantern', 'Lantern', 9));
}
const refresh = () => { if (!$('modal').hidden) { if (open === 'wear' && $('mtitle').textContent === 'Collection') wardrobe(); else if (open === 'deco' && $('mtitle').textContent === 'Decorate the snowman') decorate(); } };
const counter = () => $('collection').textContent = `✨ ${world.found.length} of ${world.items.length || 15}`;
$('collection').onclick = () => { window.Notification?.permission === 'default' && Notification.requestPermission(); wardrobe(); };

export function handle(m, self, get) {
  me = self;
  if (m.type === 'world') {
    Object.assign(world, { items: m.items, piles: m.piles, need: m.need, found: m.found, snowman: m.snowman, aurora: 0 });
    world.radio = { track: m.radio.track, at: performance.now() / 1000 - m.radio.age };
    buildItems(); buildPiles(); buildSnowman(); counter(); $('collection').hidden = false; startAurora(m.aurora);
    // Put your accessory back on if this room has unlocked it
    let saved = ''; try { saved = localStorage.getItem('snowfall-wear') || ''; } catch {}
    if (UNLOCK[saved] && m.found.length >= UNLOCK[saved][1]) send('wear', { item: saved });
  } else if (m.type === 'found') {
    world.found = m.found; if (treasures[m.id]) treasures[m.id].visible = false; counter(); chime();
    const gift = Object.values(UNLOCK).find(([, need]) => need === m.found.length);
    toast(`${m.by} found a ${KINDS[m.id % 3]}! ${m.found.length} of ${world.items.length}` + (gift ? `. Unlocked: ${gift[0]}` : ''));
    refresh();
  } else if (m.type === 'snowman') {
    const grew = m.snowman.parts > world.snowman.parts; world.snowman = m.snowman; buildSnowman(); refresh();
    if (grew) { chime([72, 76, 79]); toast(m.snowman.parts === 3 ? 'Your snowman is built. Decorate it together.' : `${m.by} added a section. ${3 - m.snowman.parts} to go.`); }
  } else if (m.type === 'ball') { const q = get(m.id); if (q) q.ball = m.d; }
  else if (m.type === 'wear') {
    const q = get(m.id); if (!q) return; q.wear = m.item;
    if (q === self) { try { localStorage.setItem('snowfall-wear', m.item); } catch {} refresh(); }
  } else if (m.type === 'radio') {
    world.radio = { track: m.track, at: performance.now() / 1000 - m.age };
    toast(m.track ? `Playing: ${SONGS[m.track].name}` : 'Music player off');
  } else if (m.type === 'aurora') startAurora(m.left);
}

let asked = [], crackle = 0, glow = 0;
export function update(t, dt, self) {
  me = self;
  const p = self?.root.position, secs = performance.now() / 1000;
  treasures.forEach((o, i) => {
    if (!o.visible) return;
    o.rotation.y = t * 1.3 + i; o.position.y = heightAt(o.position.x, o.position.z) + .9 + Math.sin(t * 2 + i) * .12;
    if (p && Math.hypot(p.x - o.position.x, p.z - o.position.z) < 1.3 && !(asked[i] > secs)) { asked[i] = secs + 1; send('collect', { id: i }); }
  });
  const on = world.aurora > secs;
  glow += ((on ? 1 : 0) - glow) * Math.min(1, dt * .5);
  power.value = glow; clock.value = t; curtain.visible = glow > .01; snowMat.uniforms.glow.value = glow; tint.intensity = glow * .8;
  // Cabin player is loud indoors and fades with distance. The aurora track takes over outdoors
  const far = p ? Math.hypot(p.x + 15, p.z + 13) : 99, radio = world.radio.track;
  const near = radio ? (p && inside(p) ? 1 : Math.max(0, 1 - (far - 3) / 9) * .4) : 0;
  const sky2 = on ? 1 - near : 0;
  play('radio', radio || null, secs - world.radio.at, near);
  play('sky', on ? 'aurora' : null, secs, sky2);
  quieten(1 - Math.min(.92, Math.max(near, sky2)));
  if (far < 9 && t > crackle && p) { crackle = t + .05 + Math.random() * .4; sound(1800 + Math.random() * 2500, (inside(p) ? .22 : .05) * Math.random(), .04, 'bandpass'); }
  if (open && $('modal').hidden) open = null;
}

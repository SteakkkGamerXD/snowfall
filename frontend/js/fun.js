import * as THREE from 'three';
import { scene, sky, snowMat, heightAt, obstacles } from './world.js';
import { S, note, toast } from './ui.js';
const V = (x, z, y = 0) => new THREE.Vector3(x, heightAt(x, z) + y, z), dist = (p, x, z) => Math.hypot(p.x - x, p.z - z);
const mat = c => new THREE.MeshLambertMaterial({ color: c });
function add(geo, m, x, y, z, parent = scene) { const o = new THREE.Mesh(geo, typeof m === 'number' ? mat(m) : m); o.position.set(x, y, z); parent.add(o); return o; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = r => new THREE.SphereGeometry(r, 14, 10), cone = (r, h) => new THREE.ConeGeometry(r, h, 10);
const glow = c => new THREE.MeshBasicMaterial({ color: c });

// snowballs, stars
const balls = [[9,14],[-4,13],[15,-6],[-12,18],[22,4],[2,-14],[-20,2],[12,24],[-6,-22]].map(([x, z]) => add(ball(.25), 0xf4f9ff, x, heightAt(x, z) + .22, z));
const stars = [[20,20],[-25,15],[30,-12],[-8,30],[5,-32],[-35,-8],[38,8],[-18,-13],[16,-24],[-28,28]].map(([x, z]) => add(new THREE.OctahedronGeometry(.3), glow(0xffe27a), x, heightAt(x, z) + .9, z));
// snowman
const MAN = { x: 4, z: 16 }, man = new THREE.Group(); man.position.copy(V(MAN.x, MAN.z)); scene.add(man);
const parts = [[.7,.6],[.5,1.6],[.35,2.3]].map(([r, y]) => add(ball(r), 0xf4f9ff, 0, y, 0, man));
const deco = { nose: add(cone(.07, .4).rotateX(Math.PI / 2), 0xf08030, 0, 2.3, .5, man), hat: add(new THREE.CylinderGeometry(.22, .25, .4, 12), 0x202030, 0, 2.75, 0, man), scarf: add(new THREE.TorusGeometry(.32, .08, 8, 20).rotateX(Math.PI / 2), 0xc0303c, 0, 2.03, 0, man) };
for (const x of [-.12, .12]) add(ball(.04), 0x111118, x, 2.4, .32, parts[2].parent);
const eyes = man.children.slice(-2);
// cabin (door faces +z, window in the back wall)
const C = { x: -18, z: -13 }, cab = new THREE.Group(); cab.position.set(C.x, 0, C.z); scene.add(cab);
for (const [w, h, d, x, y, z] of [[6,.1,6,0,.02,0],[.25,3,6,-3,1.5,0],[.25,3,6,3,1.5,0],[2.2,3,.25,-1.9,1.5,3],[2.2,3,.25,1.9,1.5,3],[2,3,.25,-2,1.5,-3],[2,3,.25,2,1.5,-3],[2,1,.25,0,.5,-3],[2,.7,.25,0,2.65,-3],[.08,1.3,.1,0,1.65,-3],[2,.08,.1,0,1.65,-3]]) add(box(w, h, d), y < .1 ? 0x4a2e1c : 0x6e4528, x, y, z, cab);
const roof = add(new THREE.ConeGeometry(4.8, 2, 4).rotateY(Math.PI / 4), 0xc3d2ea, 0, 4, 0, cab);
add(box(.6, 1.5, 1.8), 0x555060, -2.6, .75, 0, cab);
const fire = [0xff6a1a, 0xffb020, 0xff8a10].map((c, i) => add(cone(.18, .5), glow(c), -2.25, .4, (i - 1) * .28, cab));
const light = new THREE.PointLight(0xff8a3a, 12, 9); light.position.set(-1.8, 1.2, 0); cab.add(light);
add(box(.7, .5, .5), 0x8a2a30, 2.4, .25, -2, cab);
for (let i = -3; i <= 3; i += .6) for (const [x, z] of [[-3, i], [3, i], [i, -3], ...(Math.abs(i) > 1 ? [[i, 3]] : [])]) obstacles.push({ x: C.x + x, z: C.z + z, r: .2 });
// benches and armchairs: [x, z, facing]
const SEATS = [[-5.5,12,Math.PI],[-6.3,12,Math.PI],[C.x-.9,C.z-.5,-Math.PI/2],[C.x-.9,C.z+.5,-Math.PI/2]];
add(box(1.8, .12, .55), 0x6e4528, -5.9, heightAt(-5.9, 12) + .45, 12);
add(box(1.8, .6, .1), 0x6e4528, -5.9, heightAt(-5.9, 12) + .8, 12.3);
for (const [x, z] of SEATS.slice(2)) add(box(.6, .45, .6), 0x8a2a30, x, .23, z);
// footprints
const N = 240, prints = new THREE.InstancedMesh(new THREE.CircleGeometry(.1, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x55688f, transparent: true, opacity: .55, depthWrite: false }), N);
prints.frustumCulled = false; scene.add(prints);
const born = new Array(N), o = new THREE.Object3D(); let pi = 0;
// aurora
const au = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { t: snowMat.uniforms.t, a: { value: 0 } },
  vertexShader: `varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float t,a; varying vec2 u; void main(){ float w=sin(u.x*30.+t*.4)*.1+sin(u.x*71.-t*.7)*.05;
    float b=smoothstep(.1,.35,u.y+w)*smoothstep(.95,.35,u.y+w); vec3 c=mix(vec3(.1,1.,.5),vec3(.6,.2,1.),u.y+w);
    gl_FragColor=vec4(c, a*b*(.35+.25*sin(u.x*140.+t))); }` });
add(new THREE.CylinderGeometry(200, 200, 110, 64, 1, true), au, 0, 70, 0, sky).renderOrder = 1;

// UI
const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;right:12px;top:66px;display:grid;gap:6px;justify-items:end'; document.body.append(bar);
const counter = document.createElement('div'); counter.className = 'glass'; counter.style.padding = '8px 12px'; counter.hidden = true; bar.append(counter);
let st = { balls: [], parts: 0, deco: [], stars: [], song: 0 }, sock, me, hand = null, loaded = false, was = false, beat = 0, step = 0;
const send = m => sock?.readyState === 1 && sock.send(JSON.stringify(m));
const fun = (k, v) => send({ type: 'fun', k, v }), act = a => send({ type: 'act', act: a });
const btn = (text, run) => { const b = document.createElement('button'); b.className = 'glass'; b.textContent = text; b.hidden = true; b.onclick = run; bar.append(b); return b; };
const B = {
  roll: btn('⛄ Roll a section', () => fun('roll')), hat: btn('🎩 Hat', () => fun('deco', 'hat')), scarf: btn('🧣 Scarf', () => fun('deco', 'scarf')), nose: btn('🥕 Nose', () => fun('deco', 'nose')),
  sit: btn('🪑 Sit', () => {
    const p = me.root.position, free = SEATS.filter(s => dist(p, s[0], s[1]) < 2.5 && !others.some(q => dist(q.root.position, s[0], s[1]) < .4));
    if (!free.length) return;
    const [x, z, r] = free[0]; p.x = x; p.z = z; me.root.rotation.y = r; send({ type: 'state', x, y: 0, z, r, a: 'idle' }); act('sit');
  }),
  song: btn('🎵 Change song', () => fun('song')), hands: btn('🤝 Hold hands / let go', () => act('hands')), party: btn('🎊 Cheer together', () => act('party')) };
let others = [];
// cosmetics unlocked by stars
function dress(p, n) {
  if (p.tier === n) return; p.tier = n; p.gear?.removeFromParent(); const g = p.gear = new THREE.Group(); p.body.add(g);
  if (n >= 1) { add(cone(.2, .4), 0xc0202c, 0, 1.85, 0, g); add(ball(.07), 0xffffff, 0, 2.07, 0, g); }
  if (n >= 2) add(new THREE.TorusGeometry(.25, .025, 8, 24).rotateX(Math.PI / 2), glow(0xffe27a), 0, 2.25, 0, g);
  if (n >= 3) add(ball(.12), glow(0x8fe8ff), .55, 1.6, 0, g);
}
export function handle(m, ws) {
  sock = ws;
  if (m.type === 'welcome') { loaded = false; hand = null; counter.hidden = false; }
  if (m.type === 'hands') hand = [m.a, m.b].includes(me?.slot) ? (m.on ? { id: m.a === me.slot ? m.b : m.a, lead: m.a === me.slot } : null) : hand;
  if (m.type !== 'fun') return;
  if (loaded) {
    if (m.s.stars.length > st.stars.length) toast([3, 7, 10].includes(m.s.stars.length) ? '🎁 New accessory unlocked!' : '⭐ A star was found');
    if (m.s.balls.length > st.balls.length) toast('❄️ Snowball collected');
    if (m.s.parts === 3 && st.parts < 3) toast('⛄ Your snowman is complete!');
  }
  st = m.s; loaded = true;
}
export function follow(p, get) {
  const q = hand && !hand.lead && get(hand.id);
  if (!q || p.seat || p.pair || p.heldBy !== null) return;
  const r = q.root.rotation.y, a = p.root.position;
  a.x = q.root.position.x + Math.cos(r) * .62; a.z = q.root.position.z - Math.sin(r) * .62; p.root.rotation.y = r; p.state = q.state === 'jump' ? 'idle' : q.state;
}
const SONGS = [[], [523,659,784,659,880,784,659,587], [392,440,523,440,392,330,294,330]], PAD = [220,330,440,494,330,277];
export function update(t, dt, p, all) {
  me = p; if (!me || !loaded) return;
  others = all.filter(q => q !== me); const at = me.root.position;
  balls.forEach((b, i) => { b.visible = !st.balls.includes(i); if (b.visible && dist(at, b.position.x, b.position.z) < 1.1) fun('ball', i); });
  stars.forEach((s, i) => { s.visible = !st.stars.includes(i); s.rotation.y = t * 2; if (s.visible && dist(at, s.position.x, s.position.z) < 1.3) fun('star', i); });
  const spare = st.balls.length - st.parts * 3, done = st.parts === 3, atMan = dist(at, MAN.x, MAN.z) < 4;
  parts.forEach((m, i) => m.visible = i < st.parts); eyes.forEach(e => e.visible = done);
  for (const k in deco) { deco[k].visible = done && st.deco.includes(k); B[k].hidden = !(atMan && done); }
  B.roll.hidden = !(atMan && !done && spare >= 3);
  counter.textContent = `⭐ ${st.stars.length}/10  ❄️ ${done ? '⛄ done' : spare + ' · snowman ' + st.parts + '/3'}`;
  const tier = [3, 7, 10].filter(n => st.stars.length >= n).length; all.forEach(q => dress(q, tier));
  const inside = dist(at, C.x, C.z) < 3; roof.visible = !inside;
  fire.forEach((f, i) => f.scale.y = 1 + Math.sin(t * 9 + i * 2) * .3); light.intensity = 11 + Math.sin(t * 13) * 2;
  B.song.hidden = !inside; B.sit.hidden = !SEATS.some(s => dist(at, s[0], s[1]) < 2.5) || me.emote?.name === 'sit';
  B.hands.hidden = !(hand || others.some(q => dist(at, q.root.position.x, q.root.position.z) < 2.5));
  B.party.hidden = !others.some(q => dist(at, q.root.position.x, q.root.position.z) < 6);
  for (const q of all) q.hand = null;
  const mate = hand && all.find(q => q.slot === hand.id);
  if (mate) { me.hand = hand.lead ? 'Left' : 'Right'; mate.hand = hand.lead ? 'Right' : 'Left'; }
  // aurora: clock-based, so everyone sees it together (about 1 in 3 four-minute windows, lasting 1 minute)
  const now = Date.now(), w = Math.floor(now / 240000), on = (w * 7919) % 3 === 0 && now % 240000 < 60000;
  au.uniforms.a.value += ((on ? 1 : 0) - au.uniforms.a.value) * Math.min(1, dt * .5);
  snowMat.uniforms.glow.value = 1 + au.uniforms.a.value * .6;
  if (on && !was) toast('🌌 The northern lights are here'); was = on;
  if (t > beat) {
    beat = t + .55; step++;
    if (inside && st.song) note(SONGS[st.song][step % 8], 1.2, .12);
    if (on && step % 6 === 0) for (const k of [0, 2]) note(PAD[(step / 6 + k) % 6], 4, .07);
  }
  for (const q of all) {
    const c = q.root.position, moving = q.state === 'walk' || q.state === 'run', run = q.state === 'run';
    if (!moving || q.seat || (q.last && c.distanceTo(q.last) < (run ? .8 : .4))) continue;
    q.last = c.clone(); q.foot = -(q.foot || 1);
    const r = q.root.rotation.y, x = c.x + Math.cos(r) * .13 * q.foot, z = c.z - Math.sin(r) * .13 * q.foot;
    o.position.set(x, heightAt(x, z) + .04, z); o.rotation.y = r; born[pi] = { t, run, x, y: o.position.y, z, r };
    pi = (pi + 1) % N;
  }
  born.forEach((f, i) => {
    const s = Math.max(0, Math.min(1, (20 - (t - f.t)) / 8));
    o.position.set(f.x, f.y, f.z); o.rotation.y = f.r; o.scale.set(s * (f.run ? 1.2 : 1), 1, s * (f.run ? 2.4 : 1.6)); o.updateMatrix(); prints.setMatrixAt(i, o.matrix);
  });
  prints.count = born.length; prints.instanceMatrix.needsUpdate = true;
}

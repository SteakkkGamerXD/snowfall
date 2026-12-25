import * as THREE from 'three';
import { scene, obstacles } from './world.js';
const $ = id => document.getElementById(id);
const add = (geo, color, y, Mat = THREE.MeshLambertMaterial, parent = scene) => {
  const m = new THREE.Mesh(geo, new Mat({ color })); m.position.y = y; parent.add(m); return m;
};

// The giant tree
obstacles.push({ x: 0, z: 0, r: 2.1 });
add(new THREE.CylinderGeometry(.35, .5, 2, 8), 0x4a3128, 1);
const bulbs = [];
[[2.8, 2.6, 2.7], [2.3, 2.4, 4], [1.8, 2.2, 5.3], [1.2, 2, 6.5]].forEach(([r, h, y]) => {
  add(new THREE.ConeGeometry(r, h, 12), 0x1f5a45, y).castShadow = true;
  for (let i = 0; i < r * 9; i++) {
    const a = i / (r * 9) * 6.283 + y, up = .12 + (i % 3) * .14, q = r * (1 - up) + .05;
    bulbs.push([Math.cos(a) * q, y - h / 2 + h * up, Math.sin(a) * q]);
  }
});
const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial(), bulbs.length);
bulbs.forEach((p, i) => {
  lights.setMatrixAt(i, new THREE.Matrix4().setPosition(...p));
  lights.setColorAt(i, new THREE.Color([0xff5a5a, 0xffd36b, 0x6bc8ff][i % 3]));
});
scene.add(lights);
add(new THREE.OctahedronGeometry(.45), 0xffe08a, 7.9, THREE.MeshBasicMaterial);
const glow = new THREE.PointLight(0xffc977, 12, 12); glow.position.set(0, 3, 3); scene.add(glow);

// Envelopes under the tree, shown to the owner only
const envelopes = new THREE.Group(); scene.add(envelopes);
const paper = new THREE.BoxGeometry(.42, .28, .04);
let notes = [], socket, myName = '', owner = false;
const describe = n => n.open ? `From ${n.name}` : `From ${n.name} · opens after 25 December`;

function panel(title, ...nodes) {
  $('modal').hidden = false; $('mtitle').textContent = title; $('mbody').replaceChildren(...nodes);
}
function el(tag, text, onclick) {
  const e = document.createElement(tag); e.textContent = text; if (onclick) e.onclick = onclick; return e;
}
const openNote = n => panel(describe(n), el('p', n.open ? n.text : 'This letter is still sealed.'));
function list() {
  panel('Letters', ...(notes.length ? notes.map(n => el('button', describe(n), () => openNote(n))) : [el('p', 'No letters yet.')]));
  $('mbody').dataset.list = 1;
}
$('letters').onclick = () => { list(); socket?.send('{"type":"letters"}'); };
$('mclose').onclick = () => $('modal').hidden = true;
$('note').onclick = () => {
  const from = el('input', ''), text = el('textarea', '');
  from.value = myName; from.maxLength = 16; text.maxLength = 500; text.rows = 5; text.placeholder = 'Your Christmas note…';
  panel('Leave a note', from, text, el('button', 'Hang it on the tree', () => {
    if (text.value.trim() && socket.readyState === 1) socket.send(JSON.stringify({ type: 'note', name: from.value, text: text.value }));
  }));
  delete $('mbody').dataset.list; text.focus();
};

export function handle(m, ws) {
  socket = ws;
  if (m.type === 'welcome') {
    owner = m.owner; myName = m.you.name;
    const link = `${location.origin}/?room=${m.code}`;
    $('room').hidden = false; $('letters').hidden = false;
    const short = matchMedia('(pointer: coarse)').matches;
    $('room').textContent = short ? `🔗 ${m.code}` : `Room ${m.code} · Copy link`;
    const manual = () => prompt('Invite link', link);
    $('room').onclick = () => navigator.clipboard ? navigator.clipboard.writeText(link).then(() => $('room').textContent = short ? '✅ Copied' : `Room ${m.code} · Copied`, manual) : manual();
  } else if (m.type === 'letters') {
    notes = m.letters;
    envelopes.clear();
    notes.forEach((n, i) => {
      const a = i * 2.4, q = 2.35 + (i % 3) * .22;
      const e = add(paper, n.open ? 0xfff2cf : 0xf4f1ea, .3, THREE.MeshBasicMaterial, envelopes);
      e.position.x = Math.sin(a) * q; e.position.z = Math.cos(a) * q; e.rotation.y = a; e.userData = n;
      add(new THREE.CircleGeometry(.055, 10), 0xc0303c, 0, THREE.MeshBasicMaterial, e).position.z = .025;
    });
    if (!$('modal').hidden && $('mbody').dataset.list) list();
  } else if (m.type === 'noted') panel(m.error || 'Your note is under the tree', el('p', m.error ? '' : 'Everyone in the room can read it after 25 December.'));
}

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
export function hover(e, camera, click) {
  ray.setFromCamera(mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const hit = ray.intersectObjects(envelopes.children, false)[0];
  $('tip').hidden = !hit;
  if (!hit) return;
  const n = hit.object.userData;
  Object.assign($('tip').style, { left: e.clientX + 12 + 'px', top: e.clientY - 34 + 'px' });
  $('tip').textContent = describe(n);
  if (click && n.open) { delete $('mbody').dataset.list; openNote(n); }
}
export const update = p => $('note').hidden = !(p && Math.hypot(p.x, p.z) < 5);

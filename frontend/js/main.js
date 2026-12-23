import * as THREE from 'three';
import { scene, obstacles, updateSnow, heightAt } from './world.js';
import { renderer, camera, applyGraphics, draw } from './gfx.js';
import * as xmas from './xmas.js';
import { modelReady } from './mixamo.js';
import { S, buildSettings, startAudio, sound, volumes, music } from './ui.js';
import { makePlayer, animate } from './player.js';
const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
document.body.prepend(renderer.domElement);
buildSettings(k => { volumes(); if (!['mouse','cam','invert','master','sfx','tracks','fps'].includes(k)) applyGraphics(); $('fps').hidden = !S.fps; });
$('fps').hidden = !S.fps;
addEventListener('resize', applyGraphics); applyGraphics();
document.querySelectorAll('.open').forEach(b => b.onclick = () => $('settings').hidden = !$('settings').hidden);
fetch(location.href, { method: 'HEAD' }).then(r => $('net').textContent = r.ok ? 'Server online' : 'Server unavailable').catch(() => $('net').textContent = 'Server unavailable');

let preview;
function showPreview() {
  if (preview) scene.remove(preview.root);
  preview = makePlayer($('char').value); preview.root.position.z = 7; scene.add(preview.root);
}
$('char').onchange = showPreview; showPreview();
let carry = null;
let ws, me, other, dance, yaw = 0, pitch = .35, vy = 0, sent = 0, stepAt = 0, status = 'Waiting for a friend';
const keys = {}, stick = { x: 0, y: 0 };
function actor(d) {
  const p = makePlayer(d.char);
  Object.assign(p, { name: d.name, slot: d.id, state: d.a, target: new THREE.Vector3(d.x, d.y, d.z), r: d.r });
  p.root.position.copy(p.target); scene.add(p.root); return p;
}
function removeOther() { if (other) scene.remove(other.root); other = null; }
const hud = () => $('hud').textContent = `${me.name}  ${other ? '🟢 ' + other.name + ' is here' : '⚪ ' + status}`;

const owned = () => { try { return JSON.parse(localStorage.getItem('snowfall-rooms')) || {}; } catch { return {}; } };
$('code').value = new URLSearchParams(location.search).get('room') || Object.keys(owned()).at(-1) || '';
$('create').onclick = async () => {
  try {
    const r = await (await fetch('api/rooms', { method: 'POST' })).json();
    if (r.error) return $('net').textContent = r.error;
    try { localStorage.setItem('snowfall-rooms', JSON.stringify({ ...owned(), [r.code]: r.key })); } catch {}
    $('code').value = r.code; $('play').onclick();
  } catch { $('net').textContent = 'Could not create a room'; }
};
$('play').onclick = () => {
  const code = $('code').value.trim();
  if (!/^\d{4}$/.test(code)) return $('net').textContent = 'Enter a 4-digit code';
  $('play').disabled = $('create').disabled = true; startAudio(); $('net').textContent = 'Connecting…';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => ws.send(JSON.stringify({ code, key: owned()[code], name: $('name').value, char: $('char').value }));
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'error') { $('net').textContent = m.text; $('play').disabled = $('create').disabled = false; ws.onclose = null; return; }
    xmas.handle(m, ws);
    if (m.type === 'welcome') {
      scene.remove(preview.root); preview = null; me = actor(m.you); if (m.others[0]) other = actor(m.others[0]);
      $('menu').hidden = $('settings').hidden = true; $('hud').hidden = $('gear').hidden = false; $('touch').hidden = !touch;
    } else if (m.type === 'join') { removeOther(); other = actor(m.player); }
    else if (m.type === 'state' && other) {
      const s = m.player; other.target.set(s.x, s.y, s.z); other.r = s.r; other.state = s.a;
    } else if (m.type === 'left') { removeOther(); dance = null; carry = null; status = 'Your friend left'; }
    else if (m.type === 'carry') {
      if (m.by === null && other) {
        const q = carry === me.slot ? other : me;
        q.root.position.set(m.x, 0, m.z); q.target.set(m.x, 0, m.z); q.state = 'idle'; vy = 0;
      }
      carry = m.by;
    }
    else if (m.type === 'dance') dance = { ...m, at: performance.now() + m.start - m.now };
    else if (m.type === 'dance_cancel') dance = null;
    if (me) hud();
  };
  ws.onclose = () => {
    $('net').textContent = 'Disconnected';
    $('play').disabled = $('create').disabled = false; dance = null; carry = null; removeOther();
    if (me) { status = 'Disconnected. Reload to rejoin'; hud(); }
  };
};

const near = () => me && other && !dance && carry === null && me.root.position.distanceTo(other.root.position) <= 3;
const tryDance = () => me && ws?.readyState === 1 && (dance || near()) && ws.send('{"type":"dance"}');
const held = () => me && carry !== null && carry !== me.slot;
const canCarry = () => me && other && (carry === me.slot || near());
const tryCarry = () => canCarry() && ws.readyState === 1 && ws.send('{"type":"carry"}');
$('carry').onclick = tryCarry;
const jump = () => { if (me && !held() && !dance && me.root.position.y === 0) vy = 4.5; };
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  keys[e.code] = true;
  if (e.code === 'KeyE') tryDance();
  if (e.code === 'KeyQ') tryCarry();
  if (e.code === 'Space') { e.preventDefault(); jump(); }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));
$('dance').onclick = tryDance; $('jump').onpointerdown = jump;
$('run').onpointerdown = () => keys.TouchRun = true;
$('run').onpointerup = $('run').onpointercancel = $('run').onpointerleave = () => keys.TouchRun = false;

const canvas = renderer.domElement; let drag;
canvas.onpointerdown = e => { drag = e.pointerId; canvas.setPointerCapture(drag); };
canvas.addEventListener('pointerup', e => xmas.hover(e, camera, true));
canvas.onpointermove = e => {
  xmas.hover(e, camera);
  if (e.pointerId !== drag) return;
  yaw -= e.movementX * .005 * S.mouse; pitch = THREE.MathUtils.clamp(pitch + e.movementY * .004 * S.mouse * (S.invert ? -1 : 1), .1, 1);
};
canvas.onpointerup = canvas.onpointercancel = () => drag = null;
function moveStick(e) {
  const r = $('stick').getBoundingClientRect();
  let x = (e.clientX - r.x - 55) / 45, y = (e.clientY - r.y - 55) / 45, l = Math.max(1, Math.hypot(x, y));
  stick.x = x / l; stick.y = y / l;
  $('knob').style.transform = `translate(${stick.x * 33}px,${stick.y * 33}px)`;
}
$('stick').onpointerdown = e => { $('stick').setPointerCapture(e.pointerId); moveStick(e); };
$('stick').onpointermove = e => e.buttons && moveStick(e);
$('stick').onpointerup = $('stick').onpointercancel = () => { stick.x = stick.y = 0; $('knob').style.transform = ''; };

const turn = (o, to, k) => o.rotation.y += Math.atan2(Math.sin(to - o.rotation.y), Math.cos(to - o.rotation.y)) * k;
const want = new THREE.Vector3(), look = new THREE.Vector3(), lookAt = new THREE.Vector3(), origin = new THREE.Vector3();
camera.position.set(0, 4, 9);
let last = performance.now(), frames = 0, since = last;
const frame = now => {
  const dt = Math.min((now - last) / 1000, .05), t = now / 1000, k = 1 - Math.exp(-8 * dt); last = now;
  frames++; if (now - since > 500) { $('fps').textContent = Math.round(frames * 1000 / (now - since)) + ' FPS'; frames = 0; since = now; }
  if (dance && now >= dance.at + 20000) dance = null;
  const dt0 = dance ? (now - dance.at) / 1000 : -1, dancing = dt0 >= 0;
  if (me) {
    const p = me.root.position;
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + stick.y;
    const len = Math.hypot(x, z), run = keys.ShiftLeft || keys.ShiftRight || keys.TouchRun;
    me.state = 'idle';
    if (!dance && !held() && len > .15) {
      const sp = (run ? 5.5 : 2.5) * dt / Math.max(1, len);
      const mx = (x * Math.cos(yaw) + z * Math.sin(yaw)) * sp, mz = (z * Math.cos(yaw) - x * Math.sin(yaw)) * sp;
      p.x = THREE.MathUtils.clamp(p.x + mx, -55, 55); p.z = THREE.MathUtils.clamp(p.z + mz, -55, 55);
      turn(me.root, Math.atan2(mx, mz), k * 1.5); me.state = run ? 'run' : 'walk';
    }
    for (const o of obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + .25;
      if (d < min && d > 0) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
    }
    vy -= 12 * dt; p.y = Math.max(0, p.y + vy * dt);
    if (p.y === 0) vy = 0; else me.state = 'jump';
    if ((me.state === 'walk' || me.state === 'run') && t > stepAt) {
      stepAt = t + (run ? .27 : .45); sound(run ? 1400 : 900, .5, .14);
    }
    if (!dance && !held() && ws.readyState === 1 && now - sent > 66) {
      sent = now; ws.send(JSON.stringify({ type: 'state', x: p.x, y: p.y, z: p.z, r: me.root.rotation.y, a: me.state }));
    }
  }
  if (other) { other.root.position.lerp(other.target, k * 1.4); turn(other.root, other.r, k); }
  for (const q of [me, other]) if (q) q.holding = q.slot === carry;
  if (carry !== null && me && other) {
    const a = me.holding ? me : other, b = me.holding ? other : me, r = a.root.rotation.y;
    b.root.position.set(a.root.position.x + Math.sin(r) * .36, a.root.position.y, a.root.position.z + Math.cos(r) * .36);
    b.root.rotation.y = r + Math.PI / 2; b.target.copy(b.root.position); b.r = b.root.rotation.y; b.state = 'carried';
    b.body.position.y = heightAt(a.root.position.x, a.root.position.z) + .12;
  }
  music(dancing || carry !== null ? 'dance' : 'normal');
  $('carry').hidden = !canCarry(); $('carry').textContent = carry === null ? (touch ? 'Carry' : 'Press Q to Carry') : (touch ? 'Put down' : 'Press Q to put down');
  if (dancing && me && other) {
    // Both clients derive the same pose from the shared start time
    const a = dance.angle + dt0 * .6;
    const first = me.slot === 0 ? me : other;
    [first, first === me ? other : me].forEach((q, i) => {
      const s = i ? 1 : -1;
      want.set(dance.x + Math.sin(a) * .29 * s, 0, dance.z + Math.cos(a) * .29 * s);
      q.root.position.lerp(want, Math.min(1, k * 2)); turn(q.root, a + (i ? Math.PI : 0), k * 1.5);
      q.target.copy(want); q.r = q.root.rotation.y; q.state = 'idle';
    });
  }
  for (const q of [me, other]) if (q && (carry === null || q.holding)) q.body.position.y = heightAt(q.root.position.x, q.root.position.z);
  if (preview) animate(preview, 'idle', t, dt);
  for (const q of [me, other]) if (q) animate(q, dancing ? 'dance' : q.state, dancing ? dt0 : t, dt);

  if (dancing) {
    const a = dance.angle + 1.57 + dt0 * .25;
    want.set(dance.x + Math.sin(a) * 3, 2.1 + heightAt(dance.x, dance.z), dance.z + Math.cos(a) * 3); look.set(dance.x, 1.1 + heightAt(dance.x, dance.z), dance.z);
  } else {
    const p = me ? me.root.position : origin;
    look.set(p.x, p.y + heightAt(p.x, p.z) + 1.3, p.z);
    let dist = 5;
    const dx = Math.sin(yaw) * Math.cos(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    // Pull the camera in when a tree or rock is in the way
    for (; dist > 1.5; dist -= .25)
      if (!obstacles.some(o => Math.hypot(p.x + dx * dist - o.x, p.z + dz * dist - o.z) < o.r)) break;
    want.set(p.x + dx * dist, look.y + Math.sin(pitch) * dist, p.z + dz * dist);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + .7);
    if (!me) { const a = Math.sin(t * .2) * .35; want.set(Math.sin(a) * 3.4, 1.7, Math.cos(a) * 3.4 + 7); look.set(0, innerWidth < 600 ? .35 : 1, 7); }
  }
  camera.position.lerp(want, Math.min(1, (dancing ? k * .5 : k) * S.cam)); lookAt.lerp(look, k); camera.lookAt(lookAt);
  xmas.update(me?.root.position);
  $('dance').hidden = !near(); $('dance').textContent = touch ? 'Dance' : 'Press E to Dance';
  updateSnow(t, dt, camera.position, lookAt);
  draw();
};
$('bar').value = 60; $('step').textContent = 'Preparing the snow…';
modelReady().then(() => renderer.compileAsync(scene, camera)).catch(() => {}).then(() => {
  renderer.setAnimationLoop(frame); $('bar').value = 100; $('loading').classList.add('done');
});

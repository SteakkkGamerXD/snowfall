import * as THREE from 'three';
import { scene, obstacles, updateSnow, heightAt, LAVA } from './world.js';
import { renderer, camera, applyGraphics, draw } from './gfx.js';
import * as xmas from './xmas.js';
import { ride, drive, updateSleigh, seatPlayer, unseat, sleigh, BED } from './ride.js';
import { modelReady, ease } from './mixamo.js';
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
let ws, me, yaw = 0, pitch = .35, vy = 0, sent = 0, stepAt = 0, bubbleAt = 0, status = '';
const others = new Map(), keys = {}, stick = { x: 0, y: 0 };
const actor = d => {
  const p = makePlayer(d.char);
  Object.assign(p, { name: d.name, slot: d.id, state: d.a, target: new THREE.Vector3(d.x, d.y, d.z), r: d.r, holds: d.holds, seat: d.seat, emote: null, cuddle: false, heldBy: null, pair: null, fly: null });
  p.root.position.copy(p.target); scene.add(p.root); return p;
};
const get = id => me?.slot === id ? me : others.get(id);
const everyone = () => me ? [me, ...others.values()] : [];
const remove = id => { const q = others.get(id); if (q) scene.remove(q.root); others.delete(id); };
const hud = () => $('hud').textContent = `${me.name}  ${status || (others.size ? '🟢 ' + others.size + ' here with you' : '⚪ Waiting for friends')}`;
function place(q, x, z) { q.root.position.set(x, 0, z); q.target.set(x, 0, z); q.state = 'idle'; if (q === me) vy = 0; }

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
      if (preview) scene.remove(preview.root); preview = null; status = ''; Object.assign(ride, m.ride); sleigh.position.set(ride.x, 0, ride.z); sleigh.rotation.y = ride.r; [...others.keys()].forEach(remove); if (me) scene.remove(me.root); me = actor(m.you);
      m.others.forEach(d => others.set(d.id, actor(d)));
      everyone().forEach(p => { if (p.holds !== null && get(p.holds)) get(p.holds).heldBy = p.slot; });
      $('menu').hidden = $('settings').hidden = true; $('hud').hidden = $('gear').hidden = false; $('touch').hidden = !touch;
    } else if (m.type === 'join') { remove(m.player.id); others.set(m.player.id, actor(m.player)); }
    else if (m.type === 'ride') Object.assign(ride, m);
    else if (m.type === 'seat') {
      const q = get(m.id), was = q.seat; q.seat = m.seat; q.cuddle = false; q.emote = null; ride.speed = 0;
      if (was && !m.seat) { unseat(q); place(q, m.x, m.z); }
      for (const p of everyone()) if (p.seat?.[0] === 'b') p.cuddle = false;
    } else if (m.type === 'emote') for (const id of m.ids) {
      const q = get(id);
      if (m.name === 'cuddle') q.cuddle = !q.cuddle; else q.emote = { name: m.name, at: performance.now(), dur: m.dur };
    }
    else if (m.type === 'state') {
      const d = m.player, q = others.get(d.id);
      if (q && !q.fly) { q.target.set(d.x, d.y, d.z); q.r = d.r; q.state = d.a; }
    } else if (m.type === 'left') {
      for (const p of everyone()) { if (p.heldBy === m.id) p.heldBy = null; if (p.holds === m.id) p.holds = null; }
      remove(m.id);
    } else if (m.type === 'pair') {
      const a = get(m.a), b = get(m.b), at = performance.now() + 300;
      if (a && b) { a.pair = { ...m, at, side: -1 }; b.pair = { ...m, at, side: 1 }; }
    } else if (m.type === 'unpair') {
      for (const q of [get(m.a), get(m.b)]) if (q) { q.pair = null; q.target.copy(q.root.position); q.r = q.root.rotation.y; q.state = 'idle'; }
    } else if (m.type === 'carry') { get(m.by).holds = m.who; get(m.who).heldBy = m.by; }
    else if (m.type === 'drop' || m.type === 'throw') {
      const by = get(m.by), q = get(m.who);
      by.holds = q.heldBy = null;
      if (m.type === 'drop') place(q, m.lava ? 0 : m.x, m.lava ? 7 : m.z);
      else q.fly = { from: q.root.position.clone(), x: m.x, z: m.z, lava: m.lava, at: performance.now() };
    }
    if (me) hud();
  };
  ws.onclose = () => {
    $('net').textContent = 'Disconnected';
    $('play').disabled = $('create').disabled = false; [...others.keys()].forEach(remove);
    if (me) { status = 'Disconnected. Reload to rejoin'; hud(); }
  };
};

const idleNow = p => !p.seat && !p.pair && p.holds === null && p.heldBy === null && !p.fly;
const near = () => me && idleNow(me) && [...others.values()].some(q => idleNow(q) && me.root.position.distanceTo(q.root.position) <= 2.5);
const send = act => ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'act', act }));
const ACTS = { dance: ['E', '💃 Dance'], kiss: ['R', '💋 Kiss'], hug: ['H', '🤗 Hug'], carry: ['Q', '🫂 Carry / put down'], throw: ['F', '🤾 Throw'], stop: ['E', '✋ Stop'],
  sleigh: ['G', '🛷 Sleigh'], bed: ['B', '🛏 Bed'], cuddle: ['C', '🥰 Cuddle'], roll: ['V', '🔄 Roll'], wave: ['1', '👋 Wave'], cheer: ['2', '🎉 Cheer'], bow: ['3', '🙇 Bow'] };
for (const [act, [key, label]] of Object.entries(ACTS)) {
  const b = document.createElement('button');
  b.className = 'glass'; b.id = 'act-' + act; b.hidden = true; b.textContent = touch ? label : `${key} · ${label}`;
  b.onclick = () => send(act); $('acts').append(b);
}
const jump = () => { if (me && idleNow(me) && me.root.position.y === 0) vy = 4.5; };
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  keys[e.code] = true;
  for (const [act, [key]] of Object.entries(ACTS)) if ((e.code === 'Key' + key || e.code === 'Digit' + key) && !e.repeat && !$('act-' + act).hidden) { send(act); break; }
  if (e.code === 'Space') { e.preventDefault(); jump(); }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));
$('jump').onpointerdown = jump;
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
  const pair = me?.pair, dt0 = pair ? Math.max(0, (now - pair.at) / 1000) : 0;
  if (pair && now > pair.at + pair.dur + 150) send('stop');
  if (me) {
    const p = me.root.position, locked = !!(me.seat || me.pair || me.heldBy !== null || me.fly);
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + stick.y;
    const len = Math.hypot(x, z), run = keys.ShiftLeft || keys.ShiftRight || keys.TouchRun;
    me.state = 'idle';
    if (!locked && len > .15) {
      const sp = (run ? 5.5 : 2.5) * dt / Math.max(1, len);
      const mx = (x * Math.cos(yaw) + z * Math.sin(yaw)) * sp, mz = (z * Math.cos(yaw) - x * Math.sin(yaw)) * sp;
      p.x = THREE.MathUtils.clamp(p.x + mx, -90, 90); p.z = THREE.MathUtils.clamp(p.z + mz, -90, 90);
      turn(me.root, Math.atan2(mx, mz), k * 1.5); me.state = run ? 'run' : 'walk';
    }
    for (const o of obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + .25;
      if (d < min && d > 0) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
    }
    if (!locked && p.y === 0 && Math.hypot(p.x - LAVA.x, p.z - LAVA.z) < LAVA.r) { sound(3500, .7, 1.5, 'highpass'); place(me, 0, 7); }
    vy -= 12 * dt; p.y = Math.max(0, p.y + vy * dt);
    if (p.y === 0) vy = 0; else me.state = 'jump';
    if ((me.state === 'walk' || me.state === 'run') && t > stepAt) {
      stepAt = t + (run ? .27 : .45); sound(run ? 1400 : 900, .5, .14);
    }
    if (!locked && ws.readyState === 1 && now - sent > 66) {
      sent = now; ws.send(JSON.stringify({ type: 'state', x: p.x, y: p.y, z: p.z, r: me.root.rotation.y, a: me.state }));
    }
  }
  if (me?.seat === 's0') {
    drive(THREE.MathUtils.clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - stick.y, -1, 1), THREE.MathUtils.clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, -1, 1), dt);
    if (ws.readyState === 1 && now - sent > 66) { sent = now; ws.send(JSON.stringify({ type: 'ride', x: ride.x, z: ride.z, r: ride.r })); }
  }
  const moved = updateSleigh(t, dt, me?.seat !== 's0', me?.seat?.[0] === 's');
  if (moved > .03 && t > stepAt && me && Math.hypot(me.root.position.x - ride.x, me.root.position.z - ride.z) < 15) { stepAt = t + .28; sound(5200, .12, .2, 'bandpass'); }
  for (const q of everyone()) {
    const P = q.pair;
    if (q.seat) continue;
    if (q.fly) {
      const f = q.fly, u = Math.min(1, (now - f.at) / 900);
      q.root.position.set(f.from.x + (f.x - f.from.x) * u, 0, f.from.z + (f.z - f.from.z) * u);
      if (now - f.at > (f.lava ? 1500 : 900)) { q.fly = null; place(q, f.lava ? 0 : f.x, f.lava ? 7 : f.z); }
    } else if (P) {
      const a = P.angle + (P.act === 'dance' ? Math.max(0, (now - P.at) / 1000) * .6 : 0), gap = P.act === 'dance' ? .58 : .75 - (.75 - (P.act === 'kiss' ? .33 : .27)) * ease((now - P.at) / 1000), r = gap / 2 * P.side;
      want.set(P.x + Math.sin(a) * r, 0, P.z + Math.cos(a) * r);
      q.root.position.lerp(want, Math.min(1, k * 2)); turn(q.root, a + (P.side > 0 ? Math.PI : 0), k * 1.5);
    } else if (q !== me) { q.root.position.lerp(q.target, k * 1.4); turn(q.root, q.r, k); }
  }
  for (const q of everyone()) {
    const by = q.heldBy !== null && get(q.heldBy);
    q.holding = q.holds !== null;
    if (q.emote && q.emote.dur && now - q.emote.at > q.emote.dur) q.emote = null;
    if (q.seat) {
      const u = q.emote?.name === 'roll' ? (now - q.emote.at) / q.emote.dur : 0;
      seatPlayer(q, q.cuddle, u);
      animate(q, q.seat[0] === 's' ? 'sit' : q.cuddle ? 'cuddle' : 'lie', t, dt);
      continue;
    }
    if (by) {
      const r = by.root.rotation.y;
      q.root.position.set(by.root.position.x + Math.sin(r) * .36, by.root.position.y, by.root.position.z + Math.cos(r) * .36);
      q.root.rotation.y = r + Math.PI / 2; q.target.copy(q.root.position); q.r = q.root.rotation.y;
      q.body.position.y = heightAt(by.root.position.x, by.root.position.z) + .12;
    } else {
      q.body.position.y = heightAt(q.root.position.x, q.root.position.z);
      if (q.fly) { const ms = now - q.fly.at; if (q.fly.lava && ms > 900 && !q.fly.hiss) { q.fly.hiss = true; sound(3500, .7, 1.5, 'highpass'); }
        q.body.position.y += Math.sin(Math.min(1, ms / 900) * Math.PI) * 2.6 - (q.fly.lava && ms > 900 ? (ms - 900) / 500 : 0); }
    }
    animate(q, q.pair ? q.pair.act : by || q.fly ? 'carried' : q.emote && q.state === 'idle' ? q.emote.name : q.state, q.emote?.name === 'bow' ? (now - q.emote.at) / 1000 : q.pair ? Math.max(0, (now - q.pair.at) / 1000) : t, dt);
  }
  if (preview) animate(preview, 'idle', t, dt);
  const free = near(), holding = me && me.holds !== null;
  const p = me?.root.position, inBed = me?.seat?.[0] === 'b', inSleigh = me?.seat?.[0] === 's', solo = me && idleNow(me);
  const both = inBed && [...others.values()].some(q => q.seat?.[0] === 'b');
  const show = { sleigh: inSleigh || (solo && Math.hypot(p.x - ride.x, p.z - ride.z) <= 4), bed: inBed || (solo && Math.hypot(p.x - BED.x, p.z - BED.z) <= 4), cuddle: both, roll: both, wave: solo, cheer: solo, bow: solo };
  for (const act in ACTS) $('act-' + act).hidden = !(act in show ? show[act] : act === 'stop' ? me?.pair : act === 'carry' ? free || holding : act === 'throw' ? holding : free);
  music(pair || (me && (me.holding || me.heldBy !== null)) ? 'dance' : 'normal');
  const heat = me ? 1 - Math.hypot(me.root.position.x - LAVA.x, me.root.position.z - LAVA.z) / 16 : 0;
  if (heat > 0 && t > bubbleAt) { // rumble and bubbling, louder as you get closer
    bubbleAt = t + .1 + Math.random() * .3;
    sound(90, heat * .7, .6); sound(250 + Math.random() * 500, heat * .9, .09);
  }
  xmas.update(me?.root.position);
  if (pair) {
    const a = pair.angle + 1.57 + dt0 * .25, q = pair.act === 'dance' ? 3 : 1.8, g = heightAt(pair.x, pair.z);
    want.set(pair.x + Math.sin(a) * q, g + 1.9, pair.z + Math.cos(a) * q); look.set(pair.x, g + 1.2, pair.z);
  } else if (me?.seat) {
    const bedView = me.seat[0] === 'b', cx = bedView ? BED.x : sleigh.position.x, cz = bedView ? BED.z : sleigh.position.z, far = bedView ? 3.2 : 8.5;
    look.set(cx, heightAt(cx, cz) + .9, cz);
    want.set(cx + Math.sin(yaw) * far * Math.cos(pitch), look.y + Math.sin(pitch) * far + (bedView ? 1.5 : .8), cz + Math.cos(yaw) * far * Math.cos(pitch));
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
  camera.position.lerp(want, Math.min(1, (pair ? k * .5 : k) * S.cam)); lookAt.lerp(look, k); camera.lookAt(lookAt);
  xmas.update(me?.root.position);
  updateSnow(t, dt, camera.position, lookAt);
  draw();
};
$('bar').value = 60; $('step').textContent = 'Preparing the snow…';
modelReady().then(() => renderer.compileAsync(scene, camera)).catch(() => {}).then(() => {
  renderer.setAnimationLoop(now => { try { frame(now); } catch (e) { console.error(e); draw(); } }); $('bar').value = 100; $('loading').classList.add('done');
});

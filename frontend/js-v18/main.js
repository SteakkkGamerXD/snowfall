import * as THREE from 'three';
import { scene, obstacles, updateSnow, heightAt, LAVA } from './world.js';
import { renderer, camera, applyGraphics, draw, detail, adapt } from './gfx.js';
import './places.js';
import { setupPerf, updatePerf } from './perf.js';
import * as xmas from './xmas.js';
import { ride, drive, updateSleigh, seatPlayer, unseat, sleigh, BED } from './ride.js';
import * as winter from './winter.js';
import { BEDS, SOFAS, houses, inside, updateHouses } from './house.js';
import * as hudKit from './hud.js';
import { setupMobile, updateMobile } from './mobile.js';
import { modelReady, loadModel, FEMALE_KEYS, ease, reachHand, heldBall, throwU, THROW_MS, RELEASE } from './mixamo.js';
import { updateHands, fpBall } from './fpview.js';
import { FLOWERS, SHOP, updateFlowers } from './flowers.js';
import { love, ask, closeAsk, heartbreak } from './love.js';
import { tried, say, updateTips } from './tips.js';
import { updateRabbits } from './rabbits.js';
import { updateFx, splat, burn } from './fx.js';
import { S, buildSettings, startAudio, sound, volumes, music } from './ui.js';
import { makePlayer, animate } from './player.js';
import { setupChat, showChat, openChat, addMessage, addNotice, dropBubbles, updateBubbles } from './chat.js';
const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
document.body.prepend(renderer.domElement);
buildSettings(k => { volumes(); if (!['mouse','cam','invert','fov','master','sfx','tracks','fps','screen'].includes(k)) applyGraphics(); $('fps').hidden = !S.fps; });
$('fps').hidden = !S.fps;
addEventListener('resize', applyGraphics); applyGraphics();
document.querySelectorAll('.open').forEach(b => b.onclick = () => $('settings').hidden = !$('settings').hidden);
fetch(location.href, { method: 'HEAD' }).then(r => $('net').textContent = r.ok ? 'Server online' : 'Server unavailable').catch(() => $('net').textContent = 'Server unavailable');

let preview;
const picked = name => document.querySelector(`input[name=${name}]:checked`).value;
function showPreview() {
  if (preview) scene.remove(preview.root);
  const char = picked('char'), variant = +picked('figure');
  $('figures').hidden = char !== 'female';
  preview = makePlayer(char, variant); preview.root.position.z = 7; scene.add(preview.root);
  const shown = preview;
  $('loadnote').hidden = !!preview.model;
  loadModel(char === 'female' ? FEMALE_KEYS[variant] : 'male').then(() => { if (preview === shown) $('loadnote').hidden = true; });
}
document.querySelectorAll('input[name=char],input[name=figure]').forEach(r => r.onchange = showPreview); showPreview();
let ws, me, yaw = 0, pitch = .12, lookedAt = 0, vy = 0, sent = 0, stepAt = 0, detailAt = 0, bubbleAt = 0, status = '';
const others = new Map(), keys = {}, stick = { x: 0, y: 0 };
const actor = d => {
  const p = makePlayer(d.char, d.model);
  Object.assign(p, { name: d.name, kind: d.char, slot: d.id, state: d.a, target: new THREE.Vector3(d.x, d.y, d.z), r: d.r, holds: d.holds, back: d.back, seat: d.seat, emote: null, cuddle: false, yoga: !!d.yoga, buddy: null, lead: false, hand: -1, heldBy: null, pair: null, fly: null });
  p.root.position.copy(p.target); scene.add(p.root); return p;
};
const get = id => me?.slot === id ? me : others.get(id);
const everyone = () => me ? [me, ...others.values()] : [];
const remove = id => { dropBubbles(id); const q = others.get(id); if (q) scene.remove(q.root); others.delete(id); };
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
  ws.onopen = () => ws.send(JSON.stringify({ code, key: owned()[code], name: $('name').value, char: picked('char'), model: +picked('figure') }));
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'error') { $('net').textContent = m.text; $('play').disabled = $('create').disabled = false; ws.onclose = null; return; }
    xmas.handle(m, ws);
    if (m.type === 'welcome') {
      if (preview) scene.remove(preview.root); preview = null; status = ''; Object.assign(ride, m.ride); sleigh.position.set(ride.x, 0, ride.z); sleigh.rotation.y = ride.r; [...others.keys()].forEach(remove); if (me) scene.remove(me.root); me = actor(m.you); me.root.rotation.y = m.you.r;
      m.others.forEach(d => others.set(d.id, actor(d)));
      everyone().forEach(p => { if (p.holds !== null && get(p.holds)) get(p.holds).heldBy = p.slot; });
      $('menu').hidden = $('settings').hidden = true; $('hud').hidden = $('gear').hidden = false; $('touch').hidden = !touch; showChat();
    } else if (m.type === 'join') { remove(m.player.id); others.set(m.player.id, actor(m.player)); }
    else if (m.type === 'winter') winter.apply(m, me.slot);
    else if (m.type === 'chat') addMessage(m, m.id === me.slot);
    else if (m.type === 'chat_wait') addNotice('You are sending too fast. Wait a few seconds.');
    else if (m.type === 'hands') {
      const a = get(m.a), b = get(m.b);
      for (const [q, o, lead] of [[a, b, true], [b, a, false]]) if (q) { q.buddy = m.on && o ? o.slot : null; q.lead = lead; q.emote = null; if (!m.on) { q.target.copy(q.root.position); q.state = 'idle'; } }
      if (!m.on) for (const d of m.at || []) { const q = get(d.id); if (q) { q.root.position.set(d.x, 0, d.z); q.target.copy(q.root.position); q.r = q.root.rotation.y = d.r; } }
    }
    else if (m.type === 'snow') launch(m);
    else if (m.type === 'look') { const q = others.get(m.id); if (q) q.look = m; }
    else if (m.type === 'ride') Object.assign(ride, m);
    else if (m.type === 'seat') {
      const q = get(m.id), was = q.seat; q.seat = m.seat; q.cuddle = false; q.yoga = false; q.emote = null; ride.speed = 0;
      if (was && !m.seat) { unseat(q); place(q, m.x, m.z); }
      for (const p of everyone()) if (p.seat?.[0] === 'b') p.cuddle = false;
    } else if (m.type === 'emote') for (const id of m.ids) {
      const q = get(id);
      if (m.name === 'cuddle') q.cuddle = !q.cuddle; else q.emote = { name: m.name, at: performance.now(), dur: m.dur };
    }
    else if (m.type === 'yoga') {
      const q = get(m.id);
      if (q) q.yoga = m.yoga;
    }
    else if (m.type === 'state') {
      const d = m.player, q = others.get(d.id);
      if (q && !q.fly) { q.target.set(d.x, d.y, d.z); q.r = d.r; q.state = d.a; }
    } else if (m.type === 'left') {
      for (const p of everyone()) if (p.buddy === m.id) p.buddy = null;
      for (const p of everyone()) { if (p.heldBy === m.id) p.heldBy = null; if (p.holds === m.id) p.holds = null; }
      remove(m.id);
    } else if (m.type === 'ask') {
      ask(get(m.from)?.name || 'Your partner', FLOWERS[m.flower][1], yes => ws.send(JSON.stringify({ type: 'answer', yes })));
    } else if (m.type === 'asked') say('Waiting for their answer… 💍');
    else if (m.type === 'cancel') { closeAsk(); say('The moment passed. Stand close and try again'); }
    else if (m.type === 'reject') {
      closeAsk();
      const a = get(m.a), b = get(m.b); if (!a || !b) return;
      const away = Math.atan2(b.root.position.x - a.root.position.x, b.root.position.z - a.root.position.z), at = performance.now();
      b.reject = { at, flower: m.flower, dir: away + Math.PI / 2 };
      if (a === me) heartbreak();
      if (b === me) love.flee = { from: at + 1300, to: at + 4800, dir: away };
    } else if (m.type === 'pair') {
      closeAsk();
      const a = get(m.a), b = get(m.b), at = performance.now() + 300;
      if (a && b) { a.pair = { ...m, at, side: -1 }; b.pair = { ...m, at, side: 1 }; }
    } else if (m.type === 'unpair') {
      for (const q of [get(m.a), get(m.b)]) if (q) { q.pair = null; q.target.copy(q.root.position); q.r = q.root.rotation.y; q.state = 'idle'; }
    } else if (m.type === 'carry') { get(m.by).holds = m.who; get(m.who).heldBy = m.by; get(m.who).back = m.back; }
    else if (m.type === 'drop' || m.type === 'throw') {
      const by = get(m.by), q = get(m.who);
      by.holds = q.heldBy = null; q.back = false;
      if (m.type === 'drop') place(q, m.lava ? 0 : m.x, m.lava ? 7 : m.z);
      else q.fly = { from: q.root.position.clone(), x: m.x, z: m.z, lava: m.lava, at: performance.now() };
    }
    if (me) hud();
  };
  ws.onclose = () => {
    if (me) addNotice('Disconnected from the room.');
    $('net').textContent = 'Disconnected';
    $('play').disabled = $('create').disabled = false; [...others.keys()].forEach(remove);
    if (me) { status = 'Disconnected. Reload to rejoin'; hud(); }
  };
};

const idleNow = p => p.buddy === null && !p.seat && !p.pair && p.holds === null && p.heldBy === null && !p.fly;
const near = () => me && idleNow(me) && [...others.values()].some(q => idleNow(q) && me.root.position.distanceTo(q.root.position) <= 2.5);
const send = act => ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'act', act }));
const ACTS = { dance: ['E', '💃 Dance'], kiss: ['R', '💋 Kiss'], passion: ['P', '❤️ Deep kiss'], hug: ['H', '🤗 Hug'], tight: ['K', '💗 Tight hug'], slow: ['L', '💞 Slow dance'], piggy: ['U', '🎒 Piggyback'], carry: ['Q', '🫂 Carry / put down'], throw: ['F', '🤾 Throw'], stop: ['E', '✋ Stop'],
  sleigh: ['G', '🛷 Sleigh'], bed: ['B', '🛏 Bed'], propose: ['\\', '💍 Propose'], ...Object.fromEntries(FLOWERS.map(([icon, name, cost], i) => ['buy' + i, [String(7 + i), `${icon} ${name} ❄${cost}`]])), cuddle: ['C', '🥰 Cuddle'], yoga: ['0', '🧘 Yoga'], roll: ['V', '🔄 Roll'], wave: ['I', '👋 Wave'], cheer: ['J', '🎉 Cheer'], bow: ['N', '🙇 Bow'], jig: ['Y', '👯 Group dance'], gcheer: [',', '🙌 Group cheer'], hold: ['-', '🤝 Hold hands'], bench: ['X', '🪑 Bench'],
  pick: ['Z', '❄ Pick up'], place: ['.', '⛄ Place ball'], hat: ['[', '🎩'], scarf: [']', '🧣'], nose: [';', '🥕 Face'], arms: ["'", '🌿 Arms'], melt: ['M', 'Rebuild'] };
const emoteRow = document.createElement('div'); emoteRow.id = 'emotes'; (touch ? $('acts') : document.body).append(emoteRow);
for (const [act, [key, label]] of Object.entries(ACTS)) {
  const b = document.createElement('button');
  b.className = 'act'; b.id = 'act-' + act; b.hidden = true;
  const emote = ['wave', 'cheer', 'bow', 'jig', 'gcheer'].includes(act), [icon] = label.split(' ');
  if (!touch) b.innerHTML = `<kbd>${key}</kbd>${emote ? icon : label}`;
  b.title = label; b.onclick = () => {
  if (act === 'propose' && !near()) say('Walk up to your partner to propose 💍');
  const cost = act.startsWith('buy') && FLOWERS[+act[3]][2];
  if (cost && (winter.state.inv[me.slot] || 0) < cost) say(`You need ${cost} snowballs. Collect some first ❄`);
  if (act === 'yoga') {
    if (me?.seat && 'befiklm'.includes(me.seat[0])) send('yoga');
  } else {
    send(act);
  }
}; emote ? emoteRow.append(b) : $('acts').append(b);
}
const jump = () => { if (me && idleNow(me) && me.root.position.y === 0) vy = 4.5; };
const flakes = new THREE.SphereGeometry(.11, 10, 8), white = new THREE.MeshBasicMaterial({ color: 0xf4f8ff }), shots = [];
function launch(m) {
  const q = get(m.by); if (!q) return;
  q.throwAt = performance.now(); q.thrown = false;
  if (!q.seat) { q.r = q.root.rotation.y = m.r; }
  const mesh = new THREE.Mesh(flakes, white); mesh.visible = false; mesh.scale.setScalar(.45); scene.add(mesh);
  shots.push({ q, mesh, m, at: q.throwAt + THROW_MS * RELEASE, ms: m.dist * 55 });
}
function flySnow(now) {
  for (let i = shots.length; i--;) {
    const s = shots[i], u = (now - s.at) / s.ms;
    if (u < 0) continue;
    if (!s.from) { // release: start at the hand, land where the server says
      const q = s.q; q.thrown = true;
      const hand = q === me && q.fp && fpBall?.parent.visible ? fpBall : q.ball;
      s.from = hand ? hand.getWorldPosition(new THREE.Vector3()) : q.root.position.clone().setY(q.body.position.y + 1.35);
      s.end = new THREE.Vector3(q.root.position.x + Math.sin(s.m.r) * s.m.dist, 0, q.root.position.z + Math.cos(s.m.r) * s.m.dist);
      s.mesh.visible = true; sound(1800, .35, .12);
    }
    if (u < 1) { s.mesh.scale.setScalar(.45 + .55 * Math.min(1, u * 3)); s.mesh.position.set(s.from.x + (s.end.x - s.from.x) * u, s.from.y - (s.m.hit === null ? u * u * 1.3 : u * .2) + Math.sin(u * Math.PI) * .5, s.from.z + (s.end.z - s.from.z) * u); continue; }
    s.mesh.scale.setScalar(1 + (u - 1) * 14); // puff
    const hit = s.m.hit !== null && get(s.m.hit);
    if (hit && !s.done) { s.done = true; sound(2500, .8, .25); if (hit === me) { splat(); $('hud').textContent = '❄ You got hit!'; setTimeout(() => me && hud(), 1200); } }
    if (u > 1 + 140 / s.ms) { scene.remove(s.mesh); shots.splice(i, 1); }
  }
}
const throwSnow = () => { if (me && (winter.state.inv[me.slot] || 0) > 0 && me.holds === null && ws?.readyState === 1) ws.send(JSON.stringify({ type: 'snow', r: yaw + Math.PI })); };
const CODES = { '-': 'Minus', '0': 'Digit0', ',': 'Comma', '.': 'Period', '[': 'BracketLeft', ']': 'BracketRight', ';': 'Semicolon', "'": 'Quote' };
// inventory, first person and crosshair lock
let fp = false, fpSeat = null, slot = 0, viewBefore = null;
const ui = (tag, css, html = '') => { const el = document.createElement(tag); el.style.cssText = css; el.innerHTML = html; el.hidden = true; document.body.append(el); return el; };
const bar = ui('div', ''); bar.id = 'hotbar';
const slots = Array.from({ length: 9 }, (_, i) => {
  const b = document.createElement('button'); b.onclick = () => { pickSlot(i); b.blur(); }; bar.append(b); return b;
});
const pickSlot = i => { slot = (i + 9) % 9; slots.forEach((b, n) => { b.classList.toggle('on', n === slot); }); };
pickSlot(0);
const items = Array(9).fill(false);
function syncBag(have) {
  let n = items.filter(Boolean).length;
  for (; n < have; n++) items[items.indexOf(false)] = true;
  for (; n > have; n--) items[items[slot] ? slot : items.lastIndexOf(true)] = false;
  slots.forEach((b, i) => { const s = items[i] ? '❄' : ''; if (b.textContent !== s) b.textContent = s; });
}
const throwBtn = ui('button', touch ? '' : 'position:fixed;right:20px;bottom:14px;z-index:2', '❄ Throw (F)'); throwBtn.className = 'act'; throwBtn.id = 'throw';
throwBtn.onclick = () => { throwSnow(); throwBtn.blur(); };
let wheelAt = 0;
const cross = ui('div', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);font:24px system-ui;pointer-events:none;text-shadow:0 0 3px #000', '+');
const viewBtn = ui('button', touch ? '' : 'position:fixed;right:116px;top:12px', touch ? '👁 View' : '<kbd>Tab</kbd>👁 View'); viewBtn.className = 'act'; viewBtn.id = 'view'; viewBtn.title = 'First / third person (Tab or O) · double-click locks aim';
const toggleView = () => { fp = !fp; if (fp) pitch = .2;  };
viewBtn.onclick = () => { toggleView(); viewBtn.blur(); };
const locked = () => document.pointerLockElement === renderer.domElement;
const look2 = e => { lookedAt = performance.now(); yaw -= e.movementX * .0025 * S.mouse; pitch = THREE.MathUtils.clamp(pitch + e.movementY * .002 * S.mouse * (S.invert ? -1 : 1), -1, 1); };
document.addEventListener('mousemove', e => locked() && look2(e));
document.addEventListener('pointerlockchange', () => cross.hidden = !locked());
addEventListener('wheel', e => { if (me && e.target === renderer.domElement && e.deltaY && performance.now() - wheelAt > 80) wheelAt = performance.now(), pickSlot(slot + Math.sign(e.deltaY)); }, { passive: true });
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (me && e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (!e.repeat) openChat(); return; }
  if (me && !e.repeat && e.code === 'KeyF' && me.holds === null) throwSnow();
  if (me && /^Digit[1-9]$/.test(e.code)) pickSlot(+e.code[5] - 1);
  if (me && !e.repeat && e.code === 'KeyO') toggleView();
  if (me && e.code === 'Tab') { e.preventDefault(); if (!e.repeat) toggleView(); }
  keys[e.code] = true;
  for (const [act, [key]] of Object.entries(ACTS)) if (e.code === (CODES[key] || ({ '\\': 'Backslash', 7: 'Digit7', 8: 'Digit8', 9: 'Digit9' })[key] || 'Key' + key) && !e.repeat && !$('act-' + act).hidden) { send(act); break; }
  if (e.code === 'Space') { e.preventDefault(); jump(); }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));
// Chat frees the mouse and stops any held movement, then gives the aim lock back
let relock = false;
setupChat({
  send: text => ws?.readyState === 1 && (ws.send(JSON.stringify({ type: 'chat', text })), true),
  onOpen: () => {
    Object.keys(keys).forEach(k => k !== 'TouchRun' && (keys[k] = false));
    relock = locked(); if (relock) document.exitPointerLock();
  },
  onClose: () => { if (relock) renderer.domElement.requestPointerLock()?.catch?.(() => {}); relock = false; }
});
$('jump').onpointerdown = jump;
$('run').onpointerdown = () => keys.TouchRun = !keys.TouchRun; // tap on, tap off

const tag = ui('div', 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;padding:4px 12px;border-radius:99px;background:#000b;border:1px solid #fff3;font-size:13px;z-index:2');
const mouse = { x: -999, y: -999 }, hp = new THREE.Vector3();
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
function nameTag() {
  const mx = locked() ? innerWidth / 2 : mouse.x, my = locked() ? innerHeight / 2 : mouse.y;
  tag.hidden = true;
  for (const q of others.values()) {
    const at = h => { hp.copy(q.root.position); hp.y = q.body.position.y + h; hp.project(camera); return [(hp.x + 1) / 2 * innerWidth, (1 - hp.y) / 2 * innerHeight, hp.z]; };
    const [x, top, z] = at(1.9), [, foot] = at(0);
    if (z < 1 && Math.abs(mx - x) < Math.max(20, (foot - top) * .25) && my > top && my < foot) { tag.textContent = q.name; tag.style.left = x + 'px'; tag.style.top = top + 'px'; tag.hidden = false; }
  }
}
const canvas = renderer.domElement; let drag;
canvas.ondblclick = () => { if (!touch && me && !locked()) canvas.requestPointerLock()?.catch?.(() => {}); };
canvas.onpointerdown = e => { if (locked()) { if (e.button === 0) throwSnow(); return; } drag = e.pointerId; canvas.setPointerCapture(drag); };
canvas.addEventListener('pointerup', e => xmas.hover(e, camera, true));
canvas.onpointermove = e => {
  xmas.hover(e, camera);
  if (e.pointerId !== drag) return;
  lookedAt = performance.now();
  yaw -= e.movementX * .005 * S.mouse; pitch = THREE.MathUtils.clamp(pitch + e.movementY * .004 * S.mouse * (S.invert ? -1 : 1), -1, 1);
};
canvas.onpointerup = canvas.onpointercancel = () => drag = null;
function moveStick(e) {
  const r = $('stick').getBoundingClientRect();
  let x = (e.clientX - r.x - r.width / 2) / 45, y = (e.clientY - r.y - r.height / 2) / 45, l = Math.max(1, Math.hypot(x, y));
  stick.x = x / l; stick.y = y / l;
  $('knob').style.transform = `translate(${stick.x * 33}px,${stick.y * 33}px)`;
}
$('stick').onpointerdown = e => { $('stick').setPointerCapture(e.pointerId); moveStick(e); };
$('stick').onpointermove = e => e.buttons && moveStick(e);
$('stick').onpointerup = $('stick').onpointercancel = () => { stick.x = stick.y = 0; $('knob').style.transform = ''; };

const turn = (o, to, k) => o.rotation.y += Math.atan2(Math.sin(to - o.rotation.y), Math.cos(to - o.rotation.y)) * k;
const want = new THREE.Vector3(), look = new THREE.Vector3(), lookAt = new THREE.Vector3(), origin = new THREE.Vector3();
camera.position.set(0, 4, 9);
// Indoor camera collision: slide in along the floor plan and rise a little when squeezed against a wall
function keepIn(v, h) {
  const lx = THREE.MathUtils.clamp(look.x, h.x - (h.w || 8) / 2 + .5, h.x + (h.w || 8) / 2 - .5), lz = THREE.MathUtils.clamp(look.z, h.z - (h.d || 7) / 2 + .5, h.z + (h.d || 7) / 2 - .5);
  const dx = v.x - lx, dz = v.z - lz;
  const s = Math.min(1, dx ? (h.x + Math.sign(dx) * ((h.w || 8) / 2 - .4) - lx) / dx : 1, dz ? (h.z + Math.sign(dz) * ((h.d || 7) / 2 - .4) - lz) / dz : 1);
  v.x = lx + dx * s; v.z = lz + dz * s;
  v.y = Math.min(h.w ? 4.2 : 2.65, Math.max(v.y, look.y + Math.max(0, 1.6 - Math.hypot(dx * s, dz * s))));
}
const bonePos = (q, n) => { const b = q.model.getObjectByName('mixamorig' + n); b.updateWorldMatrix(true, false); return b.getWorldPosition(new THREE.Vector3()); };
const lipsOf = q => { const h = q.model.getObjectByName('mixamorigHead'); h.scale.setScalar(1); q.root.updateMatrixWorld(true); return h.localToWorld(q.lips.clone()); };
const shift = (q, d, u) => { q.root.position.x += d.x * u; q.root.position.z += d.z * u; q.body.position.y += d.y * u; };
function embrace(a, b, now) {
  if (!a.model || !b?.model) return;
  const P = a.pair, man = a.kind === 'male' || b.kind !== 'male' ? a : b, her = man === a ? b : a, u = P.act === 'passion' ? 1 : ease((now - P.at) / 1000); // lying kiss: no slide in
  if (P.act === 'passion') {
    man.root.rotation.y = P.angle + Math.PI; her.root.rotation.y = P.angle;
    man.root.updateMatrixWorld(true);
    const head = new THREE.Vector3(P.x + Math.sin(P.angle) * .5, heightAt(P.x, P.z) + .15, P.z + Math.cos(P.angle) * .5);
    shift(man, head.sub(bonePos(man, 'Head')), u);
    const lips = lipsOf(man);
    shift(her, lips.clone().add(new THREE.Vector3(0, .004, 0)).sub(lipsOf(her)), u);
    P.mid = lips;
  } else {
    const d = lipsOf(man).sub(lipsOf(her));
    shift(her, new THREE.Vector3(d.x / 2, THREE.MathUtils.clamp(d.y, 0, .12), d.z / 2), u);
    shift(man, new THREE.Vector3(-d.x / 2, 0, -d.z / 2), u);
  }
  man.root.updateMatrixWorld(true); her.root.updateMatrixWorld(true);
  const across = new THREE.Vector3(1, 0, 0).applyQuaternion(her.model.getWorldQuaternion(new THREE.Quaternion()));
  const waist = bonePos(her, 'Spine');
  for (const [side, s] of [['Left', -1], ['Right', 1]]) {
    reachHand(man, side, waist.clone().addScaledVector(across, s * .14), u);
    reachHand(her, side, bonePos(man, side === 'Left' ? 'RightArm' : 'LeftArm').lerp(bonePos(man, 'Neck'), .3), u);
  }
}
const orbit = () => Math.max(pitch, 0);
let next = 0, lookSent = 0, lookWas = { y: 0, p: 0 };
let last = performance.now(), frames = 0, since = last;
const frame = now => {
  if (now < next) return; // 60 FPS cap, 30 on Potato
  next = Math.max(next + (S.preset === 3 ? 33.3 : 16.6), now);
  const dt = Math.min((now - last) / 1000, .05), t = now / 1000, k = 1 - Math.exp(-8 * dt); last = now;
  frames++; adapt(now);
  if (S.preset === 3 && (detailAt += dt) > .5) { detailAt = 0; detail(); } // newly joined players
  if (now - since > 500) { $('fps').textContent = Math.round(frames * 1000 / (now - since)) + ' FPS'; frames = 0; since = now; }
  const pair = me?.pair, dt0 = pair ? Math.max(0, (now - pair.at) / 1000) : 0;
  if (pair && now > pair.at + pair.dur + 150) send('stop');
  const proposing = pair?.act === 'propose'; // third person for the moment (Tab still works), then back
  if (proposing && viewBefore === null) { viewBefore = fp; fp = false; }
  else if (!proposing && viewBefore !== null) { fp = viewBefore; viewBefore = null; }
  if (me) {
    const p = me.root.position, locked = !!((me.buddy !== null && !me.lead) || me.seat || me.pair || me.heldBy !== null || me.fly);
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + stick.y;
    const flee = love.flee && now > love.flee.from && now < love.flee.to;
    if (flee) { x = 0; z = -1; yaw = love.flee.dir + Math.PI; }
    const len = Math.hypot(x, z), run = flee || keys.ShiftLeft || keys.ShiftRight || keys.TouchRun;
    me.state = 'idle';
    if (!locked && len > .15) {
      const sp = (run ? 5.5 : 2.5) * dt / Math.max(1, len);
      const mx = (x * Math.cos(yaw) + z * Math.sin(yaw)) * sp, mz = (z * Math.cos(yaw) - x * Math.sin(yaw)) * sp;
      p.x = THREE.MathUtils.clamp(p.x + mx, -230, 230); p.z = THREE.MathUtils.clamp(p.z + mz, -230, 230);
      turn(me.root, Math.atan2(mx, mz), k * 1.5);
      if (!fp && z < .1 && now - lookedAt > 1200) yaw += Math.atan2(Math.sin(me.root.rotation.y + Math.PI - yaw), Math.cos(me.root.rotation.y + Math.PI - yaw)) * Math.min(1, dt * (run ? 1.4 : .9)); me.state = run ? 'run' : 'walk';
    }
    const solid = locked || me.buddy !== null || me.holds !== null ? [] : [...others.values()].filter(q => idleNow(q)).map(q => ({ x: q.root.position.x, z: q.root.position.z, r: .3 }));
    if (!locked) for (let n = 0; n < 2; n++) for (const o of [...obstacles, ...solid]) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + .25;
      if (o.hw) { // rotated box
        const c = Math.cos(o.a || 0), s = Math.sin(o.a || 0);
        let lx = dx * c - dz * s, lz = dx * s + dz * c;
        const ex = o.hw + .25 - Math.abs(lx), ez = o.hd + .25 - Math.abs(lz);
        if (!o.off && ex > 0 && ez > 0) { if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez; p.x = o.x + lx * c + lz * s; p.z = o.z - lx * s + lz * c; }
        continue;
      }
      if (d < min && d > 0) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
    }
    if (!locked && p.y === 0 && Math.hypot(p.x - LAVA.x, p.z - LAVA.z) < LAVA.r) { sound(3500, .7, 1.5, 'highpass'); burn(); place(me, 0, 7); }
    vy -= 12 * dt; p.y = Math.max(0, p.y + vy * dt);
    if (p.y === 0) vy = 0; else me.state = 'jump';
    if ((me.state === 'walk' || me.state === 'run') && t > stepAt) {
      stepAt = t + (run ? .27 : .45); sound(run ? 1400 : 900, .5, .14);
    }
    me.look = null;
    const lying = me.seat && 'befiklm'.includes(me.seat[0]);
    if (fp && !lying && !me.pair && me.heldBy === null && !me.fly && (me.buddy === null || me.lead)) {
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      let rel = wrap(yaw + Math.PI - me.root.rotation.y);
      if (me.seat) { const c = THREE.MathUtils.clamp(rel, -1.9, 1.9); yaw += c - rel; rel = c; }
      else {
        const c = me.state === 'idle' ? THREE.MathUtils.clamp(rel, -1.2, 1.2) : 0;
        me.root.rotation.y = wrap(me.root.rotation.y + rel - c); rel = c;
      }
      me.look = { y: rel, p: pitch };
    }
    const lk = me.look || { y: 0, p: 0 };
    if (ws.readyState === 1 && now - lookSent > 100 && (Math.abs(lk.y - lookWas.y) + Math.abs(lk.p - lookWas.p) > .03 || (me.look && now - lookSent > 1000))) {
      lookSent = now; lookWas = lk; ws.send(JSON.stringify({ type: 'look', ...lk }));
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
    const lead = q.buddy !== null && !q.lead && get(q.buddy);
    if (lead) {
      const r = lead.root.rotation.y, arm = c => c === 'female' ? .42 : .445, apart = arm(lead.kind) + arm(q.kind); // wrists meet in the middle
      want.set(lead.root.position.x + Math.cos(r) * apart, 0, lead.root.position.z - Math.sin(r) * apart);
      q.root.position.lerp(want, q.root.position.distanceTo(want) < .3 ? 1 : Math.min(1, k * 2)); turn(q.root, r, 1); q.state = lead.state; q.target.copy(q.root.position); q.r = r; continue;
    }
    if (q.fly) {
      const f = q.fly, u = Math.min(1, (now - f.at) / 900);
      q.root.position.set(f.from.x + (f.x - f.from.x) * u, 0, f.from.z + (f.z - f.from.z) * u);
      if (now - f.at > (f.lava ? 1500 : 900)) { q.fly = null; place(q, f.lava ? 0 : f.x, f.lava ? 7 : f.z); }
    } else if (P) {
      const a = P.angle + Math.max(0, (now - P.at) / 1000) * (P.act === 'dance' ? .6 : P.act === 'slow' ? .22 : 0), gap = P.act === 'dance' ? .58 : .75 - (.75 - (P.act === 'kiss' ? .33 : P.act === 'slow' ? .36 : P.act === 'tight' ? .21 : .27)) * ease((now - P.at) / 1000), r = gap / 2 * P.side;
      want.set(P.x + Math.sin(a) * r, 0, P.z + Math.cos(a) * r);
      q.root.position.lerp(want, Math.min(1, k * 2)); turn(q.root, a + (P.side > 0 ? Math.PI : 0), k * 1.5);
    } else if (q !== me) { q.root.position.lerp(q.target, k * 1.4); turn(q.root, q.r, k); }
  }
  for (const q of everyone().sort((a, b) => (b.lead ? 1 : 0) - (a.lead ? 1 : 0))) {
    q.sync = q.buddy !== null && !q.lead ? get(q.buddy) : null;
    const by = q.heldBy !== null && get(q.heldBy);
    q.holding = q.holds !== null;
    q.blob.visible = !q.seat; // the round fake shadow stands upright on a lying body
    q.piggy = q.holding && !!get(q.holds)?.back;
    q.hand = q.buddy === null ? -1 : q.lead ? 0 : 1;
    const mate = q.buddy !== null && get(q.buddy);
    if (mate) { q.point = q.root.position.clone().add(mate.root.position).multiplyScalar(.5); q.point.y = heightAt(q.point.x, q.point.z) + .92; }
    if (q.emote && q.emote.dur && now - q.emote.at > q.emote.dur) q.emote = null;
    if (q.seat) {
      const u = q.emote?.name === 'roll' ? (now - q.emote.at) / q.emote.dur : 0;

      seatPlayer(q, q.cuddle, u, q.yoga, q.kind === 'male');

      animate(
        q,
        !'befiklm'.includes(q.seat[0])
          ? 'sit'
          : q.yoga ? 'yoga'
          : u > 0 ? 'cuddle'
          : q.cuddle ? 'cuddle'
          : 'lie',
        t,
        dt
      );
      continue;
    }
    if (by && q.back) { // riding on the carrier's back
      const r = by.root.rotation.y, bob = by.state === 'walk' || by.state === 'run' ? Math.abs(Math.sin(t * (by.state === 'run' ? 11 : 7))) * .03 : 0;
      q.root.position.set(by.root.position.x - Math.sin(r) * .2, by.root.position.y, by.root.position.z - Math.cos(r) * .2);
      q.root.rotation.y = r; q.target.copy(q.root.position); q.r = r;
      q.body.position.y = heightAt(by.root.position.x, by.root.position.z) + .16 + bob;
    } else if (by) {
      const r = by.root.rotation.y;
      q.root.position.set(by.root.position.x + Math.sin(r) * .36, by.root.position.y, by.root.position.z + Math.cos(r) * .36);
      q.root.rotation.y = r + Math.PI / 2; q.target.copy(q.root.position); q.r = q.root.rotation.y;
      q.body.position.y = heightAt(by.root.position.x, by.root.position.z) + .12;
    } else {
      q.body.position.y = heightAt(q.root.position.x, q.root.position.z);
      if (q.fly) { const ms = now - q.fly.at; if (q.fly.lava && ms > 900 && !q.fly.hiss) { q.fly.hiss = true; sound(3500, .7, 1.5, 'highpass'); }
        q.body.position.y += Math.sin(Math.min(1, ms / 900) * Math.PI) * 2.6 - (q.fly.lava && ms > 900 ? (ms - 900) / 500 : 0); }
    }
    const lying = q.pair?.act === 'passion';
    if (lying) { // he lies underneath; with two of the same, whoever started it does
      const o = get(q.pair.a === q.slot ? q.pair.b : q.pair.a);
      q.lay = (q.kind === o?.kind ? q.pair.side < 0 : q.kind === 'male') ? -1 : 1;
    }
    q.kneel = q.joy = 0;
    if (q.pair?.act === 'propose') {
      const P = q.pair, s = P.side, age = (now - P.at) / 1000;
      q.root.position.set(P.x + Math.sin(P.angle) * .55 * s, q.root.position.y, P.z + Math.cos(P.angle) * .55 * s);
      q.root.rotation.y = P.angle + (s > 0 ? Math.PI : 0); q.target.copy(q.root.position); q.r = q.root.rotation.y;
      q.body.position.y = heightAt(q.root.position.x, q.root.position.z);
      if (s < 0) { q.kneel = ease(Math.max(0, Math.min(1, age / 1.2, (7.8 - age) / 1))); q.body.position.y -= .45 * (q.hipY || .85) * q.kneel; }
      else q.joy = ease(Math.max(0, Math.min(1, (age - 1.6) / .6, (3.6 - age) / .5)));
    }
    animate(q, lying ? (q.lay < 0 ? 'passion0' : 'passion1') : q.pair ? (q.pair.act === 'propose' ? 'idle' : q.pair.act) : by && q.back ? 'piggy' : by || q.fly ? 'carried' : q.emote && q.state === 'idle' ? q.emote.name : q.state, q.emote?.name === 'bow' ? (now - q.emote.at) / 1000 : q.pair ? Math.max(0, (now - q.pair.at) / 1000) : t, dt);
  }
  for (const q of everyone()) {
    if (q.model) q.ball ||= heldBall(q);
    q.hasBall = q.holds === null && (throwU(q) !== null ? !q.thrown : (winter.state.inv[q.slot] || 0) > 0);
    if (q.ball) q.ball.visible = q.hasBall && !(q === me && q.fp);
  }
  for (const q of everyone()) if ((q.pair?.act === 'kiss' || q.pair?.act === 'passion') && q.pair.a === q.slot) embrace(q, get(q.pair.b), now);
  updateFlowers(everyone(), winter.state.flowers, winter.state.wilt, now);
  if (preview) animate(preview, 'idle', t, dt);
  const free = near(), holding = me && me.holds !== null;
  const p = me?.root.position, inBed = !!me?.seat && 'befiklm'.includes(me.seat[0]), inSleigh = me?.seat?.[0] === 's', solo = me && idleNow(me);
  const both = inBed && [...others.values()].some(q => q.seat?.[0] === me.seat[0]);
  const onBench = !!me?.seat && 'cdghjnop'.includes(me.seat[0]), atMan = solo && Math.hypot(p.x - winter.MAN.x, p.z - winter.MAN.z) <= 3.5, man = winter.state.man;
  const deco = atMan && man.balls === 3;
  const show = { hold: (me && me.buddy !== null) || free, bench: onBench || (solo && [...winter.BENCHES, ...Object.values(SOFAS)].some(b => Math.hypot(p.x - b.x, p.z - b.z) <= 3)),
    jig: solo, gcheer: solo, pick: solo && winter.nearBall(p) >= 0 && (winter.state.inv[me.slot] || 0) < 9, place: atMan && man.balls < 3 && winter.state.inv[me.slot] > 0,
    hat: deco, scarf: deco, nose: deco, arms: deco, melt: deco, sleigh: inSleigh || (solo && Math.hypot(p.x - ride.x, p.z - ride.z) <= 4), propose: solo && winter.state.flowers?.[me.slot] !== undefined, ...Object.fromEntries(FLOWERS.map((f, i) => ['buy' + i, solo && Math.hypot(p.x - SHOP.x, p.z - SHOP.z) <= 3.5])), bed: inBed || (solo && [...Object.values(BEDS)].some(b => Math.hypot(p.x - b.x, p.z - b.z) <= 3)), cuddle: both, yoga: inBed, roll: both, wave: solo, cheer: solo, bow: solo };
  for (const act in ACTS) $('act-' + act).hidden = !(act in show ? show[act] : act === 'stop' ? me?.pair : act === 'carry' || act === 'piggy' ? free || holding : act === 'throw' ? holding && !others.get(me.holds)?.back : free);
  const seated = kind => me?.seat?.[0] === kind && [...others.values()].some(q => q.seat?.[0] === kind);
  music(pair || (me && (me.holding || me.heldBy !== null || me.buddy !== null || me.cuddle || me.emote?.name === 'jig' || me.emote?.name === 'roll'
    || [...'cdsghjnop'].some(seated))) ? 'dance' : 'normal');
  const heat = me ? 1 - Math.hypot(me.root.position.x - LAVA.x, me.root.position.z - LAVA.z) / 16 : 0;
  if (heat > 0 && t > bubbleAt) { // rumble and bubbling, louder as you get closer
    bubbleAt = t + .1 + Math.random() * .3;
    sound(90, heat * .7, .6); sound(250 + Math.random() * 500, heat * .9, .09);
  }
  xmas.update(me?.root.position);
  winter.update(t);
  updateHouses(t, me?.root.position);
  hudKit.update(me, [...others.values()], camera, yaw);
  updateMobile(me, ACTS, keys.TouchRun);
  const deep = pair?.act === 'passion';
  if (deep) {
    const sx = Math.cos(pair.angle), sz = -Math.sin(pair.angle), dx = Math.sin(pair.angle), dz = Math.cos(pair.angle);
    const th = .32 + Math.sin(dt0 * .25) * .22, far = (1.6 - .35 * ease(dt0 / 7)) * Math.max(1, .9 / camera.aspect);
    const mid = pair.mid || origin.set(pair.x, heightAt(pair.x, pair.z) + .3, pair.z);
    look.set(mid.x - dx * .2, mid.y - .04, mid.z - dz * .2);
    want.set(look.x + (sx * Math.cos(th) + dx * Math.sin(th)) * far, look.y + .34, look.z + (sz * Math.cos(th) + dz * Math.sin(th)) * far);
  } else if (pair?.act === 'propose') { // side on and far enough to see both from head to toe
    const a = pair.angle + 1.57 + Math.sin(dt0 * .4) * .25, q = 4.2 * Math.max(1, .8 / camera.aspect), g = heightAt(pair.x, pair.z);
    want.set(pair.x + Math.sin(a) * q, g + 1.7, pair.z + Math.cos(a) * q); look.set(pair.x, g + .9, pair.z);
  } else if (pair) {
    const a = pair.angle + 1.57 + dt0 * .25, q = pair.act === 'dance' ? 3 : pair.act === 'slow' ? 2.4 : 1.8, g = heightAt(pair.x, pair.z);
    want.set(pair.x + Math.sin(a) * q, g + 1.9, pair.z + Math.cos(a) * q); look.set(pair.x, g + 1.2, pair.z);
  } else if (me?.seat && 'sbefiklm'.includes(me.seat[0])) {
    const bedView = me.seat[0] !== 's', spot = BEDS[me.seat[0]] || BED, cx = bedView ? spot.x : sleigh.position.x, cz = bedView ? spot.z : sleigh.position.z, far = bedView ? 3.2 : 8.5;
    look.set(cx, heightAt(cx, cz) + .9, cz);
    want.set(cx + Math.sin(yaw) * far * Math.cos(orbit()), look.y + Math.sin(orbit()) * far + (bedView ? 1.5 : .8), cz + Math.cos(yaw) * far * Math.cos(orbit()));
  } else {
    const p = me ? me.root.position : origin;
    look.set(p.x, p.y + heightAt(p.x, p.z) + 1.28, p.z);
    let dist = camera.aspect < .8 ? 3.7 : 3;
    const dx = Math.sin(yaw) * Math.cos(orbit()), dz = Math.cos(yaw) * Math.cos(orbit());
    // Pull the camera in when a tree or rock is in the way
    for (; dist > 1.1; dist -= .2)
      if (!obstacles.some(o => !(o.wall >= 0 && inside(p)) && Math.hypot(p.x + dx * dist - o.x, p.z + dz * dist - o.z) < o.r)) break;
    want.set(p.x + dx * dist, look.y + Math.sin(orbit()) * dist, p.z + dz * dist);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + .7);
    if (me) { const sx = Math.cos(yaw) * .48, sz = -Math.sin(yaw) * .48; want.x += sx; want.z += sz; look.x += sx; look.z += sz; }
    if (!me) { const a = Math.sin(t * .2) * .35; want.set(Math.sin(a) * 3.4, 1.7, Math.cos(a) * 3.4 + 7); look.set(0, innerWidth < 600 ? .35 : 1, 7); }
  }
  if (me && !pair && !fp && pitch < 0) look.y += Math.tan(-pitch) * 3; // tilt up, camera stays above ground
  const room = me && !deep && inside({ x: look.x, z: look.z });
  if (!fp || !me || deep) {
    if (room) keepIn(want, room);
    camera.position.lerp(want, Math.min(1, (pair ? k * .5 : k * 2) * S.cam));
    if (room) keepIn(camera.position, room);
  }
  // closer view while seated, in bed, dancing, kissing or hugging; a little closer indoors
  const close = me && ((me.pair && me.pair.act !== 'propose') || me.emote?.name === 'jig' || (me.seat && me.seat[0] !== 's'));
  const fov = deep ? 36 : fp ? S.fov + 10 : S.fov - (close ? 15 : room ? 10 : 4);
  bar.hidden = viewBtn.hidden = !me;
  if (!me) throwBtn.hidden = true;
  if (me) {
    const have = winter.state.inv[me.slot] || 0;
    syncBag(have);
    throwBtn.hidden = !have || me.holds !== null;
    me.fp = fp && !deep;
    const hands = fp && !deep && !!me.model && !me.seat && !me.pair && !me.fly && !me.emote && me.holds === null && me.heldBy === null && me.buddy === null;
    updateHands(me, hands, scene, camera, t, dt, yaw, !!me.hasBall, throwU(me), me.flowerType, me.pair ? 0 : winter.state.wilt?.[me.slot]);
    if (fp) tried('view');
    if (have) tried('pick');
    me.mats?.forEach(m => m.userData.fpCut.value = fp && !deep ? (hands ? 2 : 1) : 0); // hides your head in your view only; your shadow keeps it
    const near = fp && !deep ? .03 : .1; if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    const inBedNow = !!me.seat && 'befiklm'.includes(me.seat[0]), kneel = inBedNow && me.yoga && me.kind === 'male';
    const flat = inBedNow && !kneel, facing = kneel ? 0 : me.root.rotation.y + Math.PI;
    const seatKey = me.seat ? me.seat + (me.yoga ? 'y' : '') : null;
    if (!fp) fpSeat = null;
    else if (seatKey !== fpSeat) { fpSeat = seatKey; if (me.seat) { yaw = facing; pitch = flat ? .35 : .2; } }
    if (fp && inBedNow) yaw = facing + THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing)), -1.4, 1.4);
    if (fp && !deep) { // eyes follow the head bone, so sitting and lying work too
      const head = me.model?.getObjectByName('mixamorigHead');
      if (head && me.eyes) { head.updateWorldMatrix(true, false); head.localToWorld(camera.position.copy(me.eyes)); } else camera.position.copy(me.root.position).setY(me.body.position.y + 1.55);
      if (flat) camera.position.y += .14; // head raised on the pillow, so you see over your chest and knees
      lookAt.set(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(camera.position);
      // never end up inside someone else's head; during a shared action, look at their face
      for (const o of others.values()) {
        const h = o.model?.getObjectByName('mixamorigHead'); if (!h) continue;
        const at = h.getWorldPosition(new THREE.Vector3()); at.y += .07;
        const away = camera.position.clone().sub(at);
        if (away.length() < .45) camera.position.copy(at).add(away.lengthSq() < 1e-4 ? away.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(.45) : away.setLength(.45));
        if (me.pair && (me.pair.a === o.slot || me.pair.b === o.slot)) lookAt.copy(at);
      }
      camera.lookAt(lookAt);
    }
  }
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
  if (!fp || !me || deep) { lookAt.lerp(look, me && !pair ? Math.min(1, k * 2) : k); camera.lookAt(lookAt); }
  if (deep) camera.rotateZ(.14);
  flySnow(now);
  nameTag();
  xmas.update(me?.root.position);
  updateSnow(t, dt, camera.position, lookAt);
  updateFx(t, dt, me, camera);
  updateTips(now, !!me && !me.pair);
  updateRabbits(dt, me?.root.position);
  updatePerf(now, camera, everyone(), me);
  updateBubbles(now, camera, everyone());
  draw();
};
setupPerf(renderer, scene);
setupMobile(ACTS);
$('bar').value = 60; $('step').textContent = 'Preparing the snow…';
modelReady().then(() => renderer.compileAsync(scene, camera)).catch(() => {}).then(() => {
  renderer.setAnimationLoop(now => { try { frame(now); } catch (e) { console.error(e); draw(); } }); $('bar').value = 100; $('loading').classList.add('done');
});

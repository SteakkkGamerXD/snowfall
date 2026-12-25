import * as THREE from 'three';
import { scene, obstacles, updateSnow, heightAt, LAVA, CABIN } from './world.js';
import * as features from './features.js';
import { collide, inside, updateCabin } from './cabin.js';
import { renderer, camera, applyGraphics, draw } from './gfx.js';
import * as xmas from './xmas.js';
import { ride, drive, updateSleigh, seatPlayer, unseat, sleigh, BED, SITS } from './ride.js';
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
  Object.assign(p, { name: d.name, slot: d.id, state: d.a, target: new THREE.Vector3(d.x, d.y, d.z), r: d.r, holds: d.holds, seat: d.seat, wear: d.wear, ball: d.ball, hand: d.hand, lead: d.lead, emote: null, cuddle: false, heldBy: null, pair: null, fly: null });
  p.root.position.copy(p.target); scene.add(p.root); return p;
};
const get = id => me?.slot === id ? me : others.get(id);
const everyone = () => me ? [me, ...others.values()] : [];
const remove = id => { const q = others.get(id); if (q) { scene.remove(q.root); features.undress(q); } others.delete(id); };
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
    features.handle(m, me, get);
    if (m.type === 'welcome') {
      if (preview) scene.remove(preview.root); preview = null; status = ''; Object.assign(ride, m.ride); sleigh.position.set(ride.x, 0, ride.z); sleigh.rotation.y = ride.r; [...others.keys()].forEach(remove); if (me) { scene.remove(me.root); features.undress(me); } me = actor(m.you);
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
      for (const p of everyone()) if (p.hand === m.id) p.hand = null;
      remove(m.id);
    } else if (m.type === 'hands') {
      const a = get(m.a), b = get(m.b);
      if (a && b) { a.hand = m.b; a.lead = true; b.hand = m.a; b.lead = false; a.emote = b.emote = null; }
    } else if (m.type === 'unhands') {
      for (const q of [get(m.a), get(m.b)]) if (q) q.hand = null;
      const q = get(m.who); if (q) place(q, m.x, m.z);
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

const idleNow = p => !p.seat && !p.pair && p.holds === null && p.heldBy === null && !p.fly && p.hand === null && p.ball === null;
const near = () => me && idleNow(me) && [...others.values()].some(q => idleNow(q) && me.root.position.distanceTo(q.root.position) <= 2.5);
const send = (act, extra) => ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'act', act, ...extra }));
features.connect(send);
let windowView = false;
const LOCAL = { deco: () => features.decorate(), window: () => windowView = !windowView };
const ACTS = { dance: ['E', '💃 Dance'], kiss: ['R', '💋 Kiss'], hug: ['H', '🤗 Hug'], carry: ['Q', '🫂 Carry / put down'], throw: ['F', '🤾 Throw'], stop: ['E', '✋ Stop'],
  sleigh: ['G', '🛷 Sleigh'], bed: ['B', '🛏 Bed'], cuddle: ['C', '🥰 Cuddle'], roll: ['V', '🔄 Roll'], wave: ['1', '👋 Wave'], cheer: ['2', '🎉 Cheer'], bow: ['3', '🙇 Bow'],
  hands: ['T', '🤝 Hold hands'], five: ['4', '🙌 High five'], twirl: ['5', '💫 Twirl'], gaze: ['6', '🌠 Stargaze'],
  snow: ['X', '⚪ Snowball'], dropball: ['Z', '✖ Drop snowball'], deco: ['O', '⛄ Decorate'],
  bench: ['K', '🪑 Bench'], fire: ['K', '🔥 Sit by the fire'], radio: ['M', '🎵 Music player'], window: ['N', '🪟 Window view'] };
for (const [act, [key, label]] of Object.entries(ACTS)) {
  const b = document.createElement('button');
  b.className = 'glass'; b.id = 'act-' + act; b.hidden = true; b.textContent = touch ? label : `${key} · ${label}`;
  b.onclick = () => LOCAL[act] ? LOCAL[act]() : send(act); $('acts').append(b);
  if (['kiss', 'hug', 'five', 'twirl', 'gaze', 'wave', 'cheer', 'bow'].includes(act)) b.classList.add('extra');
}
// Emotes stay folded away until asked for; their keyboard shortcuts always work
$('emotes').onclick = () => $('emotes').setAttribute('aria-expanded', $('acts').classList.toggle('more'));
const jump = () => { if (me && idleNow(me) && me.root.position.y === 0) vy = 4.5; };
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  keys[e.code] = true;
  for (const [act, [key]] of Object.entries(ACTS)) if ((e.code === 'Key' + key || e.code === 'Digit' + key) && !e.repeat && !$('act-' + act).hidden) { $('act-' + act).click(); break; }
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
  yaw -= e.movementX * .005 * S.mouse; pitch = THREE.MathUtils.clamp(pitch + e.movementY * .004 * S.mouse * (S.invert ? -1 : 1), -.45, 1);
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
    const p = me.root.position, locked = !!(me.seat || me.pair || me.heldBy !== null || me.fly || (me.hand !== null && !me.lead));
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + stick.y;
    const len = Math.hypot(x, z), run = keys.ShiftLeft || keys.ShiftRight || keys.TouchRun;
    me.state = 'idle';
    if (len > .15) windowView = false;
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
    if (!locked) collide(p);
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
      const spin = { dance: .6, twirl: 2.2 }[P.act] || 0, a = P.angle + Math.max(0, (now - P.at) / 1000) * spin, side = P.act === 'gaze';
      const gap = { dance: .58, twirl: 1, five: .7, gaze: .75 }[P.act] ?? .75 - (.75 - (P.act === 'kiss' ? .33 : .27)) * ease((now - P.at) / 1000), r = gap / 2 * P.side;
      want.set(P.x + (side ? Math.cos(a) : Math.sin(a)) * r, 0, P.z + (side ? -Math.sin(a) : Math.cos(a)) * r);
      q.root.position.lerp(want, Math.min(1, k * 2)); turn(q.root, a + (!side && P.side > 0 ? Math.PI : 0), k * 1.5);
    } else if (q.hand !== null && !q.lead) { continue; // placed beside the leader below
    } else if (q !== me) { q.root.position.lerp(q.target, k * 1.4); turn(q.root, q.r, k); }
  }
  for (const q of everyone()) {
    q.handSide = 0;
    const leader = q.hand !== null && get(q.hand);
    if (!leader) continue;
    q.handSide = q.lead ? 1 : -1; // the leader reaches with the left hand, the follower with the right
    if (q.lead) continue;
    const r = leader.root.rotation.y;
    q.root.position.set(leader.root.position.x + Math.cos(r) * .62, leader.root.position.y, leader.root.position.z - Math.sin(r) * .62);
    q.root.rotation.y = r; q.state = leader.state; q.target.copy(q.root.position); q.r = r;
  }
  for (const q of everyone()) {
    const by = q.heldBy !== null && get(q.heldBy);
    q.holding = q.holds !== null;
    if (q.emote && q.emote.dur && now - q.emote.at > q.emote.dur) q.emote = null;
    if (q.seat) {
      const u = q.emote?.name === 'roll' ? (now - q.emote.at) / q.emote.dur : 0;
      seatPlayer(q, q.cuddle, u);
      animate(q, q.seat[0] !== 'b' ? 'sit' : q.cuddle ? 'cuddle' : 'lie', t, dt);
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
    if (q.pair?.act === 'five' && q === me && now - q.pair.at > 1000 && !q.pair.clapped) { q.pair.clapped = true; sound(1800, .9, .1, 'bandpass'); }
    animate(q, q.pair ? q.pair.act : by || q.fly ? 'carried' : q.emote && q.state === 'idle' ? q.emote.name : q.state, q.emote?.name === 'bow' ? (now - q.emote.at) / 1000 : q.pair ? Math.max(0, (now - q.pair.at) / 1000) : t, dt);
  }
  if (preview) animate(preview, 'idle', t, dt);
  for (const q of everyone()) { features.footprints(q, t); features.rolled(q, dt); features.dress(q); }
  features.update(t, dt, me);
  const free = near(), holding = me && me.holds !== null;
  const p = me?.root.position, inBed = me?.seat?.[0] === 'b', inSleigh = me?.seat?.[0] === 's', solo = me && idleNow(me);
  const both = inBed && [...others.values()].some(q => q.seat?.[0] === 'b');
  const show = { sleigh: inSleigh || (solo && Math.hypot(p.x - ride.x, p.z - ride.z) <= 4), bed: inBed || (solo && Math.hypot(p.x - BED.x, p.z - BED.z) <= 4), cuddle: both, roll: both, wave: solo, cheer: solo, bow: solo };
  if (me) {
    const to = (x, z) => Math.hypot(p.x - x, p.z - z), W = features.world, parts = W.snowman.parts, carrying = me.ball !== null;
    const atSnowman = to(features.SNOWMAN.x, features.SNOWMAN.z), ready = carrying && me.ball >= W.need[parts];
    const freeHands = solo, partner = free;
    Object.assign(show, { hands: me.hand !== null || partner, five: partner, twirl: partner, gaze: partner,
      snow: parts < 3 && (carrying ? ready && atSnowman <= 2.8 : freeHands && W.piles.some(([x, z]) => to(x, z) <= 1.7)),
      dropball: carrying, deco: parts === 3 && atSnowman <= 3.5 && !me.seat,
      bench: me.seat?.[0] === 'k' || me.seat?.[0] === 'j' || (solo && [SITS.k, SITS.j].some(s => to(s.x, s.z) <= 2.2)),
      fire: me.seat?.[0] === 'c' || (solo && inside(p) && to(SITS.c.x, SITS.c.z) <= 2.2),
      radio: !me.pair && inside(p), window: !me.pair && inside(p) });
    const goal = carrying ? (ready ? 'Snowball ready. Take it to the blue ring.' : `Rolling your snowball: ${Math.floor(me.ball / W.need[parts] * 100)}%`)
      : me.hand !== null ? (me.lead ? 'Holding hands. You lead.' : 'Holding hands. Press Hold hands to let go.') : '';
    $('goal').textContent = goal; $('goal').hidden = !goal;
    $('act-snow').textContent = (touch ? '' : 'X · ') + (carrying ? '⛄ Place on snowman' : '⚪ Make a snowball');
    $('act-hands').textContent = (touch ? '' : 'T · ') + (me.hand !== null ? '👐 Let go' : '🤝 Hold hands');
    if (!inside(p)) windowView = false;
  }
  for (const act in ACTS) $('act-' + act).hidden = !(act in show ? show[act] : act === 'stop' ? me?.pair : act === 'carry' ? free || holding : act === 'throw' ? holding : free);
  $('emotes').hidden = !Object.keys(ACTS).some(a => $('act-' + a).classList.contains('extra') && !$('act-' + a).hidden);
  music((pair && ['dance', 'kiss', 'hug', 'twirl'].includes(pair.act)) || (me && (me.holding || me.heldBy !== null)) ? 'dance' : 'normal');
  const heat = me ? 1 - Math.hypot(me.root.position.x - LAVA.x, me.root.position.z - LAVA.z) / 16 : 0;
  if (heat > 0 && t > bubbleAt) { // rumble and bubbling, louder as you get closer
    bubbleAt = t + .1 + Math.random() * .3;
    sound(90, heat * .7, .6); sound(250 + Math.random() * 500, heat * .9, .09);
  }
  xmas.update(me?.root.position);
  if (pair?.act === 'gaze') { // behind the two of you, looking up
    const g = heightAt(pair.x, pair.z), sx = Math.sin(pair.angle), sz = Math.cos(pair.angle);
    want.set(pair.x - sx * 3.6, g + .9, pair.z - sz * 3.6); look.set(pair.x + sx * 5, g + 3.6, pair.z + sz * 5);
  } else if (pair) {
    const a = pair.angle + 1.57 + dt0 * .25, q = pair.act === 'dance' || pair.act === 'twirl' ? 3 : 2.2, g = heightAt(pair.x, pair.z);
    want.set(pair.x + Math.sin(a) * q, g + 1.9, pair.z + Math.cos(a) * q); look.set(pair.x, g + 1.2, pair.z);
  } else if (windowView) { // by the fire, looking out of the big west window
    want.set(CABIN.x + .4, 1.7, CABIN.z + .2); look.set(CABIN.x - 8, 1.5, CABIN.z);
  } else if (me && inside(me.root.position)) { // dollhouse view: roof and near walls are hidden
    const p = me.root.position, tilt = Math.max(.55, pitch);
    look.set(p.x * .6 + CABIN.x * .4, 1, p.z * .6 + CABIN.z * .4);
    want.set(look.x + Math.sin(yaw) * 5.8 * Math.cos(tilt), 1 + Math.sin(tilt) * 5.8, look.z + Math.cos(yaw) * 5.8 * Math.cos(tilt));
  } else if (me?.seat?.[0] === 'b' || me?.seat?.[0] === 's') {
    const bedView = me.seat[0] === 'b', cx = bedView ? BED.x : sleigh.position.x, cz = bedView ? BED.z : sleigh.position.z, far = bedView ? 3.2 : 8.5;
    const tilt = Math.max(.1, pitch);
    look.set(cx, heightAt(cx, cz) + .9 + Math.max(0, .1 - pitch) * 7, cz);
    want.set(cx + Math.sin(yaw) * far * Math.cos(tilt), heightAt(cx, cz) + .9 + Math.sin(tilt) * far + (bedView ? 1.5 : .8), cz + Math.cos(yaw) * far * Math.cos(tilt));
  } else {
    const p = me ? me.root.position : origin, tilt = Math.max(.1, pitch), base = p.y + heightAt(p.x, p.z) + 1.3;
    // Dragging past level keeps the camera low and raises its aim to the sky
    look.set(p.x, base + Math.max(0, .1 - pitch) * 7, p.z);
    let dist = 5;
    const dx = Math.sin(yaw) * Math.cos(tilt), dz = Math.cos(yaw) * Math.cos(tilt);
    // Pull the camera in when a tree, rock or the cabin is in the way
    for (; dist > 1.5; dist -= .25) {
      const x = p.x + dx * dist, z = p.z + dz * dist;
      if (!inside({ x, z }) && !obstacles.some(o => Math.hypot(x - o.x, z - o.z) < o.r)) break;
    }
    want.set(p.x + dx * dist, base + Math.sin(tilt) * dist, p.z + dz * dist);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + .7);
    if (!me) { const a = Math.sin(t * .2) * .35; want.set(Math.sin(a) * 3.4, 1.7, Math.cos(a) * 3.4 + 7); look.set(0, innerWidth < 600 ? .35 : 1, 7); }
  }
  camera.position.lerp(want, Math.min(1, (pair ? k * .5 : k) * S.cam)); lookAt.lerp(look, k); camera.lookAt(lookAt);
  updateCabin(t, me?.root.position, camera.position, windowView);
  updateSnow(t, dt, camera.position, lookAt);
  draw();
};
$('bar').value = 60; $('step').textContent = 'Preparing the snow…';
modelReady().then(() => renderer.compileAsync(scene, camera)).catch(() => {}).then(() => {
  renderer.setAnimationLoop(now => { try { frame(now); } catch (e) { console.error(e); draw(); } }); $('bar').value = 100; $('loading').classList.add('done');
});

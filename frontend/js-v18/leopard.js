// A snow leopard that stalks you every few minutes. Local to each player, like the rabbits.
import * as THREE from 'three';
import { scene, obstacles, heightAt, LAVA } from './world.js';
import { S } from './ui.js';
const EVERY = 300000, SPEED = 1.9; // walking is 2.5
const skin = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d9d6cc'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#3b3a3c'; g.lineWidth = 3; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc((i * 47) % 128, (i * 29 + i * i * 3) % 128, 3 + i % 4, i, i + 4.6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const fur = new THREE.MeshLambertMaterial({ map: skin, emissive: 0x14161c }), dark = new THREE.MeshLambertMaterial({ color: 0x222126 }), eye = new THREE.MeshBasicMaterial({ color: 0xd8f06a });
const cat = new THREE.Group(); cat.visible = false; scene.add(cat);
const put = (p, geo, mt, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mt); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; p.add(m); return m; };
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12), ball = r => new THREE.SphereGeometry(r, 12, 10);
put(cat, cap(.24, .7), fur, 0, .62, 0, Math.PI / 2); put(cat, ball(.21), fur, 0, .82, .62); put(cat, ball(.11), fur, 0, .76, .8); put(cat, ball(.035), dark, 0, .79, .91);
for (const s of [-1, 1]) { put(cat, ball(.07), fur, s * .14, 1.01, .58); put(cat, ball(.03), eye, s * .08, .87, .8); }
const tail = new THREE.Group(); tail.position.set(0, .68, -.55); cat.add(tail); put(tail, cap(.09, .45), fur, 0, -.06, -.3, 1.35); put(tail, cap(.085, .4), fur, 0, .02, -.82, 1.85);
const legs = [[-1, .38], [1, .38], [-1, -.38], [1, -.38]].map(([s, z]) => { const l = new THREE.Group(); l.position.set(s * .16, .55, z); put(l, cap(.075, .4), fur, 0, -.27, 0); cat.add(l); return l; });

// generated sounds: heartbeat, hard breathing and a growl
let audio = null;
function noise(at, dur, freq, gain) {
  const n = audio.sampleRate * dur | 0, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2;
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .9; g.gain.value = gain * S.master * S.sfx;
  src.connect(f).connect(g).connect(audio.destination); src.start(at);
}
function thump(at, gain) {
  const o = audio.createOscillator(), g = audio.createGain(), v = Math.max(.0001, gain * S.master * S.sfx);
  o.frequency.setValueAtTime(75, at); o.frequency.exponentialRampToValueAtTime(38, at + .14);
  g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0001, at + .18); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + .2);
}
const sounds = () => { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); return audio.currentTime; };

let next = 0, wounds = 0, fear = 0, jolt = 0, beat = 0, breath = 0, strike = 0, born = 0, dying = 0, step = 0;
function leave() { cat.visible = false; cat.rotation.z = 0; wounds = 0; dying = 0; }
export function hitLeopard(at) { // one snowball is enough
  if (!cat.visible || dying || Math.hypot(at.x - cat.position.x, at.z - cat.position.z) > 1) return false;
  dying = performance.now(); const t = sounds(); noise(t, .5, 700, 1); return true;
}
export function updateLeopard(now, dt, me, camera, indoors, hurt, respawn, say) {
  if (!me) { leave(); next = 0; fear = 0; return; }
  next ||= now + EVERY;
  const p = me.root.position, at = cat.position, safe = indoors || me.seat || me.pair || me.heldBy !== null || me.fly;
  if (!cat.visible && now > next) {
    const a = Math.random() * 6.283, x = p.x + Math.sin(a) * 12, z = p.z + Math.cos(a) * 12;
    if (!safe && Math.hypot(x - LAVA.x, z - LAVA.z) > LAVA.r + 1) {
      next = now + EVERY; born = now; strike = 0; at.set(x, heightAt(x, z), z); cat.visible = true;
      noise(sounds(), 1.4, 180, 1.6); say('🐆 A snow leopard is hunting you! Hit it with a snowball');
    }
  }
  let near = 0;
  if (cat.visible && dying) {
    const u = (now - dying) / 1500; cat.rotation.z = Math.min(1, u * 3) * 1.5; at.y = heightAt(at.x, at.z) - Math.max(0, u - .6);
    if (u > 1.5) leave();
  } else if (cat.visible) {
    const dx = p.x - at.x, dz = p.z - at.z, gap = Math.hypot(dx, dz);
    if (gap > 35 || now - born > 90000) leave();
    near = Math.max(0, 1 - gap / 14);
    let dir = Math.atan2(dx, dz), moving = gap > 1.2 && !safe;
    if (moving) {
      const go = a => { const x = at.x + Math.sin(a) * SPEED * dt, z = at.z + Math.cos(a) * SPEED * dt;
        if (Math.hypot(x - LAVA.x, z - LAVA.z) < LAVA.r + .5 || obstacles.some(o => !o.off && Math.hypot(x - o.x, z - o.z) < (o.hw ? o.hd : o.r) + .2)) return false;
        at.set(x, heightAt(x, z), z); dir = a; return true; };
      moving = [0, .8, -.8, 1.6, -1.6].some(turn => go(dir + turn));
    }
    cat.rotation.y += Math.atan2(Math.sin(dir - cat.rotation.y), Math.cos(dir - cat.rotation.y)) * Math.min(1, dt * 6);
    step += moving ? dt * 8 : 0;
    legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(step + (i === 1 || i === 2 ? Math.PI : 0)) * .6 : 0);
    tail.rotation.y = Math.sin(now / 500) * .35;
    if (!safe && gap < 1.4 && now > strike) {
      strike = now + 3000; wounds++; jolt = 1; hurt();
      const t = sounds(); noise(t, .6, 260, 1.8); noise(t + .1, .3, 2200, .7);
      if (wounds >= 3) { respawn(); leave(); say('🐆 The snow leopard got you. Back at spawn'); }
      else say(`🐆 Hit ${wounds} of 3! Run or throw a snowball`);
    }
  }
  // fear rises with each hit and fades after the danger has gone
  const goal = cat.visible && !dying ? Math.max(near * .4, wounds * .45) : 0;
  fear += (goal - fear) * Math.min(1, dt * (goal > fear ? 3 : .25));
  jolt = Math.max(0, jolt - dt * 1.2);
  const shake = jolt * .035 + fear * .006;
  camera.rotateZ((Math.random() - .5) * shake); camera.rotateX((Math.random() - .5) * shake);
  if (fear < .08) return;
  const t = sounds();
  if (now > beat) { beat = now + 1000 - fear * 550; thump(t, .4 + fear * .5); thump(t + .2, .25 + fear * .4); }
  if (wounds && now > breath) { const len = .65 - fear * .25; breath = now + len * 2300; noise(t, len, 1500, .25 + fear * .35); noise(t + len * 1.1, len, 800, .3 + fear * .4); }
}

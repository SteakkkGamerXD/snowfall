const $ = id => document.getElementById(id);
const low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4 || navigator.deviceMemory <= 4;
export const presets = [
  { preset: 0, aa: 'fxaa', scale: .8, shadows: 0, fx: false, fog: 1 },
  { preset: 1, aa: 'msaa', scale: 1, shadows: 1024, fx: false, fog: 2 },
  { preset: 2, aa: 'msaa', scale: 1, shadows: 2048, fx: true, fog: 2 }];
export const S = { ...presets[low ? 0 : 1], mouse: 1, cam: 1, invert: false, master: 1, sfx: .7, tracks: 1, fps: false };
try { Object.assign(S, JSON.parse(localStorage.getItem('snowfall'))); } catch {}

const rows = ['Graphics',
  ['preset', 'Quality', ['Low', 'Medium', 'High']],
  ['aa', 'Anti-aliasing', { off: 'Off', fxaa: 'FXAA', smaa: 'SMAA', msaa: 'MSAA' }],
  ['scale', 'Resolution scale', [.5, 1.25, .05]],
  ['shadows', 'Shadows', { 0: 'Off', 1024: 'Soft', 2048: 'Sharp' }],
  ['fx', 'Ambient glow'],
  ['fog', 'Fog', ['Off', 'Light', 'Atmospheric']],
  'Gameplay', ['mouse', 'Mouse sensitivity', [.3, 2, .1]], ['cam', 'Camera follow speed', [.4, 2, .1]], ['invert', 'Invert camera Y'],
  'Audio', ['master', 'Master', [0, 1, .05]], ['sfx', 'Sound effects', [0, 1, .05]], ['tracks', 'Music', [0, 1, .05]],
  'Other', ['fps', 'Show FPS']];

export function buildSettings(apply) {
  const box = $('rows'), inputs = {};
  const show = () => { for (const k in inputs) inputs[k][inputs[k].type === 'checkbox' ? 'checked' : 'value'] = S[k]; };
  for (const row of rows) {
    if (typeof row === 'string') { box.insertAdjacentHTML('beforeend', `<h3>${row}</h3>`); continue; }
    const [key, label, spec] = row, range = Array.isArray(spec) && typeof spec[0] === 'number';
    const el = document.createElement(spec && !range ? 'select' : 'input'), wrap = document.createElement('label');
    if (!spec) el.type = 'checkbox';
    else if (range) Object.assign(el, { type: 'range', min: spec[0], max: spec[1], step: spec[2] });
    else for (const [v, t] of Object.entries(spec)) el.add(new Option(t, v));
    el.oninput = () => {
      const v = el.type === 'checkbox' ? el.checked : key === 'aa' ? el.value : +el.value;
      if (key === 'preset') Object.assign(S, presets[v]); else S[key] = v;
      try { localStorage.setItem('snowfall', JSON.stringify(S)); } catch {}
      show(); apply(key);
    };
    wrap.append(label, el); box.append(wrap); inputs[key] = el;
  }
  show();
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
}

// Synthesized audio, no files
let ctx, noise, buses, duck = 1;
const track = name => Object.assign(new Audio(`assets/audio/${name}.mp3`), { loop: true });
const normal = track('normal'), dancing = track('dance'), LEVEL = [[normal, .75], [dancing, 1]];
let mode = 'normal';
export function volumes() {
  if (buses) for (const k in buses) buses[k].gain.value = S[k];
  for (const [a, v] of LEVEL) a.volume = v * S.master * S.tracks * duck;
}
export function music(next) {
  if (!ctx || next === mode) return;
  mode = next;
  const [on, off] = next === 'dance' ? [dancing, normal] : [normal, dancing];
  off.pause(); if (on === dancing) on.currentTime = 0; on.play().catch(() => {});
}
export function sound(freq, gain, dur, type = 'lowpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.value = gain;
  s.connect(f).connect(g).connect(buses.sfx);
  if (dur) { g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + dur); s.start(0, Math.random()); s.stop(ctx.currentTime + dur); }
  else { s.loop = true; s.start(); }
}
export function startAudio() {
  if (ctx) return;
  ctx = new AudioContext();
  buses = { master: ctx.createGain(), sfx: ctx.createGain(), tracks: ctx.createGain() };
  buses.master.connect(ctx.destination); buses.sfx.connect(buses.master); buses.tracks.connect(buses.master); volumes();
  normal.play().catch(() => {});
  dancing.muted = true; dancing.play().then(() => { if (mode !== 'dance') dancing.pause(); dancing.muted = false; }).catch(() => dancing.muted = false);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  sound(350, .12); sound(6000, .012, 0, 'highpass');
}

// ---- synthesized songs for the cabin player and the aurora ----
const hz = n => 440 * 2 ** ((n - 69) / 12); // MIDI note number
export const SONGS = {
  1: { name: 'Fireside', step: .46, wave: 'triangle', len: 1.1, chords: [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]], tune: [72, 0, 76, 74, 0, 72, 69, 0, 72, 0, 69, 65, 0, 67, 71, 0] },
  2: { name: 'Music box', step: .3, wave: 'sine', len: .9, chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], tune: [86, 81, 78, 81, 83, 78, 74, 78, 79, 74, 71, 74, 81, 76, 73, 76] },
  3: { name: 'Snow waltz', step: .38, wave: 'triangle', len: .8, chords: [[50, 57, 65], [46, 53, 62], [41, 48, 57], [48, 55, 64]], tune: [74, 0, 77, 81, 0, 79, 77, 0, 74, 72, 0, 77] },
  aurora: { name: 'Northern lights', step: 1.6, wave: 'sine', len: 6, chords: [[52, 59, 66], [48, 55, 64], [55, 62, 69], [50, 57, 66]], tune: [83, 0, 78, 0, 86, 0, 0, 81] } };
const voices = {};
function note(out, n, at, len, level, wave) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave; o.frequency.value = hz(n);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(level, at + Math.min(.6, len * .25)); g.gain.exponentialRampToValueAtTime(.0001, at + len);
  o.connect(g).connect(out); o.start(at); o.stop(at + len);
}
// Call every frame. `since` is seconds since the song started, so both players hear the same bar
export function play(channel, song, since, level) {
  if (!ctx) return;
  const v = voices[channel] ||= { gain: ctx.createGain(), next: 0, song: null };
  if (!v.connected) { v.gain.gain.value = 0; v.gain.connect(buses.tracks); v.connected = true; }
  v.gain.gain.setTargetAtTime(song ? level : 0, ctx.currentTime, .4);
  if (!song || level < .01) { v.song = null; return; }
  const s = SONGS[song], now = Math.floor(since / s.step);
  if (v.song !== song || Math.abs(v.next - now) > 4) { v.song = song; v.next = now + 1; }
  while (v.next * s.step - since < .25) {
    const i = v.next++, at = ctx.currentTime + Math.max(0, i * s.step - since), per = song === 'aurora' ? 4 : song === 3 ? 6 : 8;
    if (i % per === 0) for (const n of s.chords[Math.floor(i / per) % s.chords.length]) note(v.gain, n, at, s.step * per * 1.1, .07, 'sine');
    const n = s.tune[i % s.tune.length]; if (n) note(v.gain, n, at, s.len, .13, s.wave);
  }
}
export function quieten(k) { if (Math.abs(k - duck) > .01) { duck = k; volumes(); } }
export function chime(notes = [79, 83, 86]) { if (ctx) notes.forEach((n, i) => note(buses.sfx, n, ctx.currentTime + i * .1, 1.2, .2, 'sine')); }

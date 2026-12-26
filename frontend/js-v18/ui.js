const $ = id => document.getElementById(id);
const low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4 || navigator.deviceMemory <= 4;
export const presets = [
  { preset: 0, aa: 'fxaa', scale: .8, shadows: 0, fx: false, fog: 2 },
  { preset: 1, aa: 'msaa', scale: 1, shadows: 1024, fx: false, fog: 2 },
  { preset: 2, aa: 'msaa', scale: 1, shadows: 2048, fx: true, fog: 2 },
  { preset: 3, aa: 'off', scale: .55, shadows: 0, fx: false, fog: 2 },
  { preset: 4, aa: 'msaa', scale: 1, shadows: 4096, fx: true, fog: 2 }];
export const S = { ...presets[navigator.hardwareConcurrency <= 2 ? 3 : low ? 0 : 1], auto: true, view: .7, screen: true, mouse: 1, cam: 1, fov: 60, invert: false, master: 1, sfx: .7, tracks: 1, fps: false };
try { // saved settings win, except older fog and view values, which move to the new defaults once
  const { fog, view, v, ...saved } = JSON.parse(localStorage.getItem('snowfall')) || {};
  Object.assign(S, saved, v === 2 ? { fog, view } : {});
} catch {}
S.v = 2;

const rows = ['Graphics',
  ['preset', 'Quality', ['Low', 'Medium', 'High', 'Potato', 'Ultra']],
  ['aa', 'Anti-aliasing', { off: 'Off', fxaa: 'FXAA', smaa: 'SMAA', msaa: 'MSAA' }],
  ['scale', 'Resolution scale', [.5, 1.25, .05]],
  ['shadows', 'Shadows', { 0: 'Off', 1024: 'Soft', 2048: 'Sharp', 4096: 'Ultra' }],
  ['fx', 'Ambient glow'],
  ['fog', 'Fog', ['Off', 'Light', 'Close']],
  ['view', 'View distance', [.7, 1.6, .1]],
  ['auto', 'Auto performance'], ['screen', 'Cold and heat effects'],
  'Gameplay', ['mouse', 'Mouse sensitivity', [.3, 2, .1]], ['cam', 'Camera follow speed', [.4, 2, .1]], ['fov', 'Field of view', [45, 90, 1]], ['invert', 'Invert camera Y'],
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
}

// Synthesized audio, no files
let ctx, noise, buses;
const track = name => Object.assign(new Audio(`assets/audio/${name}.mp3`), { loop: true });
const normal = track('normal'), dancing = track('dance'), LEVEL = [[normal, .75], [dancing, 1]];
let mode = 'normal';
export function volumes() {
  if (buses) for (const k in buses) buses[k].gain.value = S[k];
  for (const [a, v] of LEVEL) a.volume = v * S.master * S.tracks;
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
  buses = { master: ctx.createGain(), sfx: ctx.createGain() };
  buses.master.connect(ctx.destination); buses.sfx.connect(buses.master); volumes();
  normal.play().catch(() => {});
  dancing.muted = true; dancing.play().then(() => { if (mode !== 'dance') dancing.pause(); dancing.muted = false; }).catch(() => dancing.muted = false);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  sound(350, .12); sound(6000, .012, 0, 'highpass');
}

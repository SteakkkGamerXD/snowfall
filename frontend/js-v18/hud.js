import * as THREE from 'three';
import { LAVA, heightAt, obstacles, HOUSES, HALLS } from './world.js';
import * as winter from './winter.js';
import { ride, BED } from './ride.js';

const $ = id => document.getElementById(id);
export const touch = matchMedia('(pointer: coarse)').matches;
const style = document.createElement('style');
style.textContent = `
#acts,#emotes{display:flex;gap:7px}
.act{font:13px Outfit,system-ui;white-space:nowrap;cursor:pointer}
#fs{position:fixed;right:64px;top:12px}
#map{position:fixed;left:12px;bottom:12px;width:170px;height:170px;border-radius:50%;background:#07080cd9;border:3px solid #dbe9ff99;box-shadow:0 0 0 4px #07080c,0 8px 24px #000a;pointer-events:none}
@media(pointer:fine){
  #map{left:16px;top:16px;bottom:auto;width:160px;height:160px;border-radius:12px;border-width:2px;box-shadow:0 8px 24px #0008}
  #hud{left:16px;top:188px;border-radius:12px;font-size:13px}
  #room{left:16px;top:236px}#letters{left:16px;top:284px}
  #acts,#emotes{position:fixed;flex-direction:column;align-items:stretch;gap:5px}
  #acts{left:0;top:0}#emotes{right:16px;top:50%;transform:translateY(-50%)}
  .act{padding:5px 12px 5px 6px;border-radius:10px;box-shadow:0 4px 0 #000,0 8px 14px #0008;text-align:left}
  .act:active{box-shadow:0 1px 0 #000;transform:translateY(3px)}
  #emotes .act{width:46px;height:46px;padding:2px;text-align:center;font-size:17px}
  #emotes kbd{display:block;margin:0 auto;width:14px;font-size:9px}
  kbd{display:inline-block;min-width:20px;margin-right:6px;padding:1px 4px;border-radius:6px;background:#eef4ff;color:#0b1020;box-shadow:0 3px 0 #8d9bb8;font:600 11px system-ui;text-align:center}
  #hotbar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);display:flex;gap:3px;padding:3px;background:#000a;border-radius:8px;z-index:2}
  #hotbar button{width:46px;height:46px;padding:0;border-radius:4px;border:2px solid #777c;background:#1b1e26b3}
  #hotbar button.on{border-color:#fff;box-shadow:0 0 0 1px #000,inset 0 0 8px #fff5}
}
`;
document.head.append(style);

const fs = $('fs'), root = document.documentElement;
const enter = root.requestFullscreen || root.webkitRequestFullscreen;
fs.onclick = () => {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else enter?.call(root);
};
$('full').onclick = fs.onclick;
if (!enter) $('full').remove(); // e.g. iPhone Safari has no page fullscreen

const canvas = $('map'), g = canvas.getContext('2d'), SCALE = 5.5, PX = 3;
canvas.width = canvas.height = 340;
let land;
function paintLand() { // once: hill shading, pines and rocks
  const c = document.createElement('canvas'), n = 500, p = c.getContext('2d');
  c.width = c.height = n * PX;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i - 250, z = j - 250, h = heightAt(x, z), light = Math.max(-1, Math.min(1, (h - heightAt(x + 1.5, z + 1.5)) * 2.5));
    p.fillStyle = `hsl(216 38% ${56 + h * 5 + light * 16}%)`; p.fillRect(i * PX, j * PX, PX, PX);
  }
  for (const o of obstacles) {
    if (o.r < .25 || o.r > 1.6 || o.wall >= 0 || Math.hypot(o.x, o.z) < 20) continue;
    const x = (o.x + 250) * PX, y = (o.z + 250) * PX, size = o.r * 6;
    p.fillStyle = '#0d1c3055'; p.beginPath(); p.ellipse(x + 3, y + 4, size, size * .8, 0, 0, 7); p.fill();
    for (const [k, color] of [[1, '#1d4a45'], [.62, '#2f6b5c'], [.28, '#e8f1ff']]) { p.fillStyle = color; p.beginPath(); p.arc(x, y, size * k, 0, 7); p.fill(); }
  }
  return c;
}
const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x - w / 2, y - h / 2, w, h); };
const icons = {
  church: (x, y) => { rect(x, y + 5, 20, 18, '#aab4cc'); rect(x, y - 13, 4, 18, '#ffd36b'); rect(x, y - 16, 12, 4, '#ffd36b'); },
  house: (x, y) => { rect(x, y + 4, 22, 15, '#c98d5c'); g.fillStyle = '#e8f0ff'; g.beginPath(); g.moveTo(x - 16, y - 3); g.lineTo(x, y - 17); g.lineTo(x + 16, y - 3); g.fill(); },
  tree: (x, y) => { for (const [k, dy] of [[17, 8], [13, -1], [9, -9]]) { g.fillStyle = '#1f7a52'; g.beginPath(); g.moveTo(x, y + dy - k); g.lineTo(x + k, y + dy + 5); g.lineTo(x - k, y + dy + 5); g.fill(); } dot(x, y - 19, 4, '#ffd36b'); },
  lava: (x, y) => { dot(x, y, 15, '#2a1d22'); dot(x, y, 11, '#ff5a14'); dot(x - 2, y - 2, 5, '#ffc43a'); },
  sleigh: (x, y) => { rect(x, y, 24, 13, '#b3141f'); rect(x, y + 10, 30, 3, '#e8b54a'); },
  bed: (x, y) => { rect(x, y + 7, 4, 16, '#3f9a4a'); for (let k = 0; k < 5; k++) dot(x + Math.cos(k * 1.26) * 8, y - 5 + Math.sin(k * 1.26) * 8, 6, '#ff5f8a'); dot(x, y - 5, 5, '#ffd36b'); },
  bench: (x, y) => { rect(x, y - 4, 22, 4, '#7a4a2a'); rect(x, y + 4, 22, 6, '#96603a'); },
  ball: (x, y) => { dot(x, y, 4, '#fff'); },
  man: (x, y, done) => { dot(x, y + 6, 10, '#fff'); dot(x, y - 7, 7, '#fff'); if (done) { rect(x, y - 16, 12, 9, '#14151a'); rect(x, y - 1, 14, 4, '#c0303c'); } else { g.strokeStyle = '#4fb8ff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 18, 0, 7); g.stroke(); } }
};
function minimap(me, others, yaw) {
  land ||= paintLand();
  const p = me.root.position, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (x, z) => { // far things stay on the rim, pointing the way
    const dx = x - p.x, dz = z - p.z;
    let mx = (dx * c - dz * s) * SCALE, my = (dx * s + dz * c) * SCALE;
    const far = Math.max(1, Math.max(Math.abs(mx), Math.abs(my)) / 146);
    return [170 + mx / far, 170 + my / far];
  };
  g.clearRect(0, 0, 340, 340); g.save();
  g.beginPath(); g.rect(0, 0, 340, 340); g.clip(); rect(170, 170, 340, 340, '#34486e');
  g.translate(170, 170); g.transform(c, s, -s, c, 0, 0); g.scale(SCALE / PX, SCALE / PX);
  g.drawImage(land, -(p.x + 250) * PX, -(p.z + 250) * PX); g.restore();
  HOUSES.forEach(([x, z]) => icons.house(...at(x, z))); HALLS.forEach(h => icons[h.kind === 'church' ? 'church' : 'house'](...at(h.x, h.z))); icons.tree(...at(0, 0)); icons.lava(...at(LAVA.x, LAVA.z)); icons.sleigh(...at(ride.x, ride.z)); icons.bed(...at(BED.x, BED.z));
  winter.BENCHES.forEach(b => icons.bench(...at(b.x, b.z)));
  winter.BALLS.forEach(([x, z], i) => { if (!(winter.state.gone[i] > performance.now())) icons.ball(...at(x, z)); });
  icons.man(...at(winter.MAN.x, winter.MAN.z), winter.state.man.balls === 3);
  for (const o of others) { const [x, y] = at(o.root.position.x, o.root.position.z); dot(x, y, 10, '#fff'); dot(x, y, 7, o.kind === 'female' ? '#ff6f9f' : '#3f8cff'); }
  g.fillStyle = '#ffd36b'; g.strokeStyle = '#1a1206'; g.lineWidth = 3; g.beginPath(); g.moveTo(170, 154); g.lineTo(182, 184); g.lineTo(170, 176); g.lineTo(158, 184); g.closePath(); g.stroke(); g.fill();
  g.fillStyle = '#fff'; g.font = '600 22px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 170 + s * 150, 170 - c * 150);
}

const v = new THREE.Vector3(), right = new THREE.Vector3();
let drawn = 0, flip = false;
export function update(me, others, camera, yaw) {
  canvas.hidden = !me; fs.hidden = !me || !enter;
  $('acts').hidden = !me;
  if (!me) { if (!touch) $('emotes').hidden = true; return; }
  const now = performance.now();
  drawn += Math.atan2(Math.sin(yaw - drawn), Math.cos(yaw - drawn)) * .35;
  if ((flip = !flip)) minimap(me, others, drawn);
  if (touch) return;
  $('emotes').hidden = false;
  camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  v.copy(me.root.position).addScaledVector(right, .8); v.y = me.body.position.y + 1.25; v.project(camera);
  const box = $('acts'), w = box.offsetWidth || 160, h = box.offsetHeight || 200;
  box.style.left = (me.fp ? innerWidth - w - 80 : Math.max(8, Math.min(innerWidth - w - 80, (v.x + 1) / 2 * innerWidth))) + 'px';
  box.style.top = Math.max(70, Math.min(innerHeight - h - 80, (1 - v.y) / 2 * innerHeight - h / 2)) + 'px';
}

import * as THREE from 'three';
// All textures are drawn in code, so there is nothing to download
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function speckle(g, x0, w, h, n, size, lo, hi) {
  for (let i = 0; i < n; i++) {
    const v = lo + Math.random() * (hi - lo) | 0; g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x0 + Math.random() * (w - size), Math.random() * (h - size), size, size);
  }
}
const tile = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); return t; };
export const snowGrain = () => tile(canvas(256, 256, g => {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256);
  speckle(g, 0, 256, 256, 2500, 3, 225, 255); speckle(g, 0, 256, 256, 2500, 1, 205, 255);
}));
export const snowSparkle = () => tile(canvas(256, 256, g => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); speckle(g, 0, 256, 256, 40, 1.5, 160, 255);
}));
// Atlas cells: 0 plain, 1 knit, 2 stitched fabric
export const clothing = () => canvas(768, 256, g => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 768, 256);
  g.strokeStyle = '#c4c4c4'; g.lineWidth = 3;
  for (let x = 256; x < 512; x += 16) for (let y = 0; y < 256; y += 12) {
    g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 8, y + 9); g.lineTo(x + 14, y); g.stroke();
  }
  speckle(g, 512, 256, 256, 3000, 2, 215, 255);
  for (let y = 40; y < 256; y += 56) {
    g.fillStyle = '#c8c8c8'; g.fillRect(512, y, 256, 3);
    g.fillStyle = '#eee'; for (let x = 512; x < 768; x += 10) g.fillRect(x, y + 6, 6, 2);
  }
});

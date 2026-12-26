// Answering a proposal, running off after a "no", and the heartbreak that follows
const css = document.createElement('style');
css.textContent = '#ask{position:fixed;z-index:8;left:50%;bottom:24%;transform:translateX(-50%);width:min(300px,calc(100vw - 40px));box-sizing:border-box;padding:16px;text-align:center}#ask button{margin:8px 6px 0}#sad{position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden;background:radial-gradient(circle,#0000 30%,#06102acc);text-align:center;transition:opacity 1.5s}#sad p{margin-top:22vh;font-size:22px;text-shadow:0 2px 8px #000}#sad i{position:absolute;top:-30px;font-style:normal;opacity:.6;animation:tear 3.5s linear infinite}@keyframes tear{to{transform:translateY(110vh)}}';
document.head.append(css);
let timer = 0;
export const love = { flee: null };
export function closeAsk() { clearInterval(timer); document.getElementById('ask')?.remove(); }
export function ask(name, flower, answer) {
  closeAsk();
  const el = document.createElement('div'); el.id = 'ask'; el.className = 'glass';
  el.innerHTML = '<div></div><button></button><button>💔 Deny</button>';
  const [text, yes, no] = el.children; let left = 5;
  text.textContent = `💍 ${name} is proposing to you with a ${flower}`;
  const show = () => yes.textContent = `💖 Accept (${Math.max(0, left)})`; show();
  yes.onclick = () => { answer(true); closeAsk(); }; no.onclick = () => { answer(false); closeAsk(); };
  timer = setInterval(() => { left--; show(); if (left < 0) closeAsk(); }, 1000); // the server accepts after 5 s
  document.body.append(el);
}
export function heartbreak() {
  const el = document.createElement('div'), view = document.querySelector('canvas:not(#map)'); el.id = 'sad';
  el.innerHTML = '<p>💔 They said no…</p>' + Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * .43)}s">💧</i>`).join('');
  document.body.append(el);
  view.style.transition = 'filter 1.5s'; view.style.filter = 'grayscale(.85) brightness(.7)';
  setTimeout(() => { view.style.filter = ''; el.style.opacity = 0; setTimeout(() => el.remove(), 1500); }, 20000);
}

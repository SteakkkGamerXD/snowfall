// Session-only chat: a see-through log plus Roblox style bubbles above heads. Nothing is stored.
import * as THREE from 'three';

const LOG_IDLE = 10000, FADE = 600, MAX_BUBBLES = 3, MAX_HISTORY = 200, FAR = 45;
const touch = matchMedia('(pointer: coarse)').matches;

const style = document.createElement('style');
style.textContent = `
#chatbox{position:fixed;left:16px;bottom:74px;z-index:3;width:min(330px,calc(100vw - 32px));display:flex;flex-direction:column;gap:6px;opacity:0;pointer-events:none;transition:opacity ${FADE}ms}
#chatbox.show,#chatbox.open{opacity:1}
#chatlog{max-height:clamp(70px,calc(100vh - 440px),230px);overflow-y:auto;padding:6px 10px;border-radius:12px;background:#05081240;font-size:14px;line-height:1.4;overflow-wrap:anywhere;text-shadow:0 1px 2px #000,0 0 4px #000;scrollbar-width:thin;touch-action:pan-y}
#chatlog:empty{display:none}
#chatbox.open{pointer-events:auto}
#chatbox.open #chatlog{background:#05081299;user-select:text;-webkit-user-select:text}
#chatline{display:none;gap:6px}
#chatbox.open #chatline{display:flex}
#chatinput{flex:1;min-width:0;font:inherit;color:inherit;background:#05081ad9;border:1px solid #bcd8ff66;border-radius:999px;padding:9px 14px;outline:0}
#chatinput:focus{border-color:#bfdcff}
#chatsend{padding:8px 14px;animation:none}
.who{font-weight:500;margin-right:5px}
.who.female{color:#ff6b7d}.who.male{color:#6fb1ff}
.sys{opacity:.7;font-style:italic}
#chatbtn{position:fixed;left:16px;bottom:32px;z-index:3;animation:none}
#chatbtn.unread::after{content:"";position:absolute;top:-1px;right:-1px;width:10px;height:10px;border-radius:50%;background:#ffd36b}
.bubbles{position:fixed;left:0;top:0;z-index:2;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;width:max-content;max-width:min(240px,70vw)}
.bubble{position:relative;background:#fffffff2;color:#141a2b;border-radius:14px;padding:6px 12px;font-size:14px;line-height:1.3;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box;box-shadow:0 3px 10px #0006;transition:opacity ${FADE}ms;animation:pop .18s ease-out}
.bubble:last-child::after{content:"";position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#fffffff2}
.bubble.old{opacity:0}
.bubble .who.female{color:#cf1f3c}.bubble .who.male{color:#1661cf}
@keyframes pop{from{transform:scale(.7);opacity:0}}
@media(pointer:coarse){
  #chatbtn{left:auto;bottom:auto;right:calc(var(--sr) + 192px);top:calc(var(--st) + 8px);width:40px;height:40px;padding:0;border-radius:10px;font-size:18px;line-height:1}
  #chatbox{left:calc(var(--sl) + 8px);bottom:calc(var(--base) + 120px);width:min(270px,calc(100vw - 100px))}
  #chatlog{max-height:clamp(60px,calc(100vh - var(--base) - 340px),160px);font-size:12.5px}
  #chatbox.open{top:calc(var(--st) + 56px);bottom:auto;width:min(360px,calc(100vw - 16px));z-index:5}
  #chatbox.open #chatlog{max-height:24vh}
  .bubble{font-size:12.5px}
}
@media(pointer:coarse) and (max-width:359px){#chatbtn{right:calc(var(--sr) + 8px);top:calc(var(--st) + 126px)}}
@media(pointer:coarse) and (max-height:520px){#chatbox:not(.open){left:calc(var(--sl) + 166px);bottom:calc(var(--base) + 56px);width:230px}#chatlog{max-height:30vh}}
@media(prefers-reduced-motion:reduce){.bubble{animation:none}}
`;
document.head.append(style);

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const log = el('div', { id: 'chatlog', role: 'log' });
const input = el('input', { id: 'chatinput', maxLength: 160, placeholder: 'Say something…', autocomplete: 'off', enterKeyHint: 'send' });
const sendBtn = el('button', { id: 'chatsend', type: 'button', textContent: 'Send' });
const box = el('div', { id: 'chatbox' }, log, el('div', { id: 'chatline' }, input, sendBtn));
const btn = el('button', { id: 'chatbtn', type: 'button', className: 'act', title: 'Chat (T)', hidden: true });
btn.innerHTML = touch ? '💬' : '<kbd>T</kbd>💬 Chat';
btn.setAttribute('aria-label', 'Chat');
box.hidden = true;
document.body.append(box, btn);

let opts = {}, idle = 0;
const bubbles = new Map(); // player id -> { wrap, items }
const isOpen = () => box.classList.contains('open');

// Show the log, then hide it again after a quiet spell (never while typing)
function wake() {
  box.classList.add('show');
  clearTimeout(idle);
  if (!isOpen()) idle = setTimeout(() => box.classList.remove('show'), LOG_IDLE);
}
const bottom = () => log.scrollTop = log.scrollHeight;

export function openChat() {
  if (box.hidden) return;
  if (!isOpen()) { opts.onOpen?.(); box.classList.add('open'); btn.classList.remove('unread'); wake(); bottom(); }
  input.focus();
}
export function closeChat() {
  if (!isOpen()) return;
  box.classList.remove('open'); input.blur(); wake(); bottom(); opts.onClose?.();
}
export function setupChat(options) {
  opts = options;
  btn.onclick = () => { btn.blur(); isOpen() ? closeChat() : openChat(); };
}
export function showChat() { box.hidden = btn.hidden = false; }

function submit() {
  const text = input.value.trim();
  if (text && !opts.send(text)) return addNotice('Not connected. Your message was not sent.');
  input.value = ''; closeChat();
}
sendBtn.onpointerdown = e => e.preventDefault(); // keeps the phone keyboard up until the click lands
sendBtn.onclick = submit;
input.addEventListener('keydown', e => {
  e.stopPropagation(); // typing never moves the player or triggers actions
  if (e.isComposing) return;
  if (e.key === 'Enter') { e.preventDefault(); submit(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
});
addEventListener('pointerdown', e => { if (isOpen() && !box.contains(e.target) && !btn.contains(e.target)) closeChat(); }, true);

// Player text only ever goes in as text nodes, never as HTML
const line = m => [el('span', { className: `who ${m.char === 'female' ? 'female' : 'male'}`, textContent: m.name + ':' }), m.text];
function push(row) {
  const follow = !isOpen() || log.scrollHeight - log.scrollTop - log.clientHeight < 30;
  log.append(row);
  while (log.children.length > MAX_HISTORY) log.firstChild.remove();
  wake();
  if (follow) bottom();
}
export const addNotice = text => push(el('div', { className: 'sys', textContent: text }));

export function addMessage(m, mine) {
  push(el('div', {}, ...line(m)));
  if (!mine && !isOpen()) btn.classList.add('unread');
  let b = bubbles.get(m.id);
  if (!b) {
    b = { wrap: el('div', { className: 'bubbles', hidden: true }), items: [] };
    document.body.append(b.wrap); bubbles.set(m.id, b);
  }
  const node = el('div', { className: 'bubble' }, ...line(m));
  const life = Math.min(12000, 5000 + m.text.length * 60); // longer messages stay longer
  b.wrap.append(node); b.items.push({ node, until: performance.now() + life });
  while (b.items.length > MAX_BUBBLES) b.items.shift().node.remove();
}
export function dropBubbles(id) { bubbles.get(id)?.wrap.remove(); bubbles.delete(id); }

const at = new THREE.Vector3();
export function updateBubbles(now, camera, players) {
  if (!bubbles.size) return;
  const shown = [];
  for (const [id, b] of bubbles) {
    while (b.items.length && now > b.items[0].until + FADE) b.items.shift().node.remove();
    if (!b.items.length) { dropBubbles(id); continue; }
    for (const i of b.items) i.node.classList.toggle('old', now > i.until);
    const q = players.find(p => p.slot === id);
    b.wrap.hidden = true;
    if (!q || !q.root.visible || (q.fp)) continue; // fp: your own head is the camera
    const head = q.model?.getObjectByName('mixamorigHead'); // follows sitting and lying poses
    if (head) head.getWorldPosition(at); else at.copy(q.root.position).setY(q.body.position.y + 1.55);
    at.y += .42;
    const far = at.distanceTo(camera.position);
    at.project(camera);
    if (far > FAR || at.z > 1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.3) continue;
    b.wrap.hidden = false;
    shown.push({ b, far, x: (at.x + 1) / 2 * innerWidth, y: (1 - at.y) / 2 * innerHeight });
  }
  // nearest first; anyone whose bubbles would overlap is lifted above them
  const placed = [];
  shown.sort((a, b) => a.far - b.far).forEach((s, order) => {
    const w = s.b.wrap.offsetWidth, h = s.b.wrap.offsetHeight;
    const x = Math.max(4, Math.min(innerWidth - w - 4, s.x - w / 2));
    let y = s.y - h - 6;
    for (let again = true; again;) {
      again = false;
      for (const r of placed) if (x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y) { y = r.y - h - 4; again = true; }
    }
    y = Math.max(4, y);
    placed.push({ x, y, w, h });
    s.b.wrap.style.transform = `translate(${x}px,${y}px)`;
    s.b.wrap.style.opacity = s.far > FAR - 10 ? (FAR - s.far) / 10 : 1;
  });
}

// Rotating hints: skip what you've already tried, and only show where nothing is covered
const done = new Set();
try { JSON.parse(localStorage.getItem('snowfall-tried') || '[]').forEach(k => done.add(k)); } catch {}
const touch = matchMedia('(pointer: coarse)').matches;
export function tried(key) {
  if (done.has(key)) return;
  done.add(key);
  try { localStorage.setItem('snowfall-tried', JSON.stringify([...done])); } catch {}
  if (key === 'view') document.getElementById('view')?.classList.add('used');
}
const TIPS = { view: touch ? 'Tap 👁 View to try first person' : 'Press Tab to try first person', pick: '❄ Walk to a snowball and pick it up', throw: touch ? 'Tap Throw to toss a snowball' : 'Press F to throw a snowball',
  flower: '🌹 Trade snowballs for a flower at the shop', propose: '💍 Holding a flower? Propose to your partner', drag: 'Drag to look around', jump: touch ? 'Tap Jump to hop' : 'Press Space to jump',
  sprint: touch ? 'Tap Sprint to run faster' : 'Hold Shift to sprint', place: '⛄ Build a snowman with your snowballs', sleigh: '🛷 Find the sleigh and take a ride' };
const el = document.createElement('div'); el.id = 'hint'; el.className = 'glass'; el.hidden = true;
el.style.cssText = 'position:fixed;z-index:1;pointer-events:none;box-sizing:border-box;padding:7px 12px;font-size:13px;text-align:center;width:max-content;max-width:min(280px,calc(100vw - 24px));border-color:#ffd36b80!important';
document.body.append(el);
const style = document.createElement('style');
style.textContent = '#view{border:2px solid #ffd36b!important}#view:not(.used){animation:gold 1.6s ease-in-out infinite!important}@keyframes gold{0%,100%{box-shadow:0 0 4px #ffd36b}50%{box-shadow:0 0 18px 3px #ffd36b}}';
document.head.append(style);
if (done.has('view')) document.getElementById('view')?.classList.add('used');
const HUD = '#corner>*,#hud,#goal,#map,button,#stick,#hotbar,#acts>*,#emotes,#drawer,#room,#note,#chatbox.show';
function place() { // first free spot, top down, centre first
  el.style.left = el.style.top = '0px';
  const w = el.offsetWidth, h = el.offsetHeight, taken = [...document.querySelectorAll(HUD)].map(n => n.getBoundingClientRect()).filter(r => r.width && r.height);
  for (let y = 8; y < innerHeight - h - 8; y += 10) for (const x of [(innerWidth - w) / 2, 8, innerWidth - w - 8])
    if (!taken.some(r => x < r.right + 6 && x + w > r.left - 6 && y < r.bottom + 6 && y + h > r.top - 6)) { el.style.left = x + 'px'; el.style.top = y + 'px'; return true; }
  return false;
}
let key = null, until = 0, next = 3000, last = -1, checked = 0, forced = null;
export const say = text => forced = text;
export function updateTips(now, playing) {
  const busy = !playing || !document.getElementById('modal').hidden || !document.getElementById('settings').hidden;
  if (busy) { el.hidden = true; key = null; next = now + 3000; return; }
  if (forced) { el.textContent = forced; forced = null; key = 'msg'; until = now + 3000; el.hidden = false; checked = 0; }
  if (key && (now > until || done.has(key))) { el.hidden = true; key = null; next = now + 4000; }
  if (!key && now > next) {
    const names = Object.keys(TIPS);
    for (let i = 1; i <= names.length; i++) { const n = (last + i) % names.length; if (!done.has(names[n])) { last = n; key = names[n]; el.textContent = TIPS[key]; until = now + 5000; el.hidden = false; checked = 0; break; } }
    if (!key) next = now + 10000;
  }
  if (key && now - checked > 250) { checked = now; el.hidden = false; el.style.visibility = place() ? '' : 'hidden'; }
}
// remember what has been tried
addEventListener('pointerdown', e => { const id = e.target.closest?.('button')?.id; if (id) tried({ run: 'sprint', 'act-pick': 'pick', 'act-place': 'place', 'act-sleigh': 'sleigh', 'act-propose': 'propose' }[id] || (id.startsWith('act-buy') ? 'flower' : id)); }, true);
addEventListener('keydown', e => { const k = { Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyF: 'throw', KeyZ: 'pick', Period: 'place', KeyG: 'sleigh' }[e.code]; if (k && e.target.tagName !== 'INPUT') tried(k); });
let from = null;
addEventListener('pointerdown', e => from = e.target.tagName === 'CANVAS' ? e.clientX : null);
addEventListener('pointermove', e => { if (from !== null && e.buttons && Math.abs(e.clientX - from) > 40) tried('drag'); });

// Touch layout (Minecraft style): map top-left, hotbar at the very bottom,
// thumbs in the lower corners, social actions tucked into one drawer.
const $ = id => document.getElementById(id);
export const touch = matchMedia('(pointer: coarse)').matches;

const SOCIAL = ['dance', 'kiss', 'passion', 'hug', 'tight', 'slow', 'piggy', 'carry', 'hold', 'wave', 'cheer', 'bow', 'jig', 'gcheer'];
const SHORT = { buy0: 'Daisy ❄2', buy1: 'Tulip ❄4', buy2: 'Rose ❄6', tight: 'Tight hug', slow: 'Slow dance', carry: 'Carry', hold: 'Hold hands', jig: 'Group dance', gcheer: 'All cheer',
  hat: 'Hat', scarf: 'Scarf', nose: 'Face', arms: 'Arms', pick: 'Pick up', place: 'Place', melt: 'Rebuild' };

const CSS = `
:root{--st:env(safe-area-inset-top,0px);--sr:env(safe-area-inset-right,0px);--sb:env(safe-area-inset-bottom,0px);--sl:env(safe-area-inset-left,0px);
  --slot:min(40px,calc((100vw - 40px)/9));--base:calc(var(--sb) + var(--slot) + 18px)}
body{-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
button{animation:none}
/* top left */
#corner{position:fixed;left:calc(var(--sl) + 8px);top:calc(var(--st) + 8px);display:flex;flex-direction:column;align-items:flex-start;gap:5px;pointer-events:none;width:150px}
#corner>*{position:static!important;transform:none!important;margin:0}
#corner #map{width:104px;height:104px;border-radius:8px;box-shadow:0 4px 12px #0008}
#corner #hud,#corner #goal{font-size:11px!important;line-height:1.35;padding:4px 8px!important;border-radius:8px;max-width:100%!important;box-sizing:border-box;text-align:left!important;box-shadow:none}
#corner #fps{font-size:11px}
/* top right */
#gear,#fs,#view,#letters{position:fixed!important;top:calc(var(--st) + 8px)!important;left:auto!important;width:40px;height:40px;padding:0!important;border-radius:10px!important;font-size:18px!important;line-height:1}
#gear{right:calc(var(--sr) + 8px)!important}
#fs{right:calc(var(--sr) + 54px)!important}
#view{right:calc(var(--sr) + 100px)!important}
#letters{right:calc(var(--sr) + 146px)!important}
#room,#note{position:fixed!important;left:auto!important;bottom:auto!important;transform:none!important;right:calc(var(--sr) + 8px)!important;font-size:12px;padding:6px 10px;border-radius:10px;white-space:nowrap}
#room{top:calc(var(--st) + 54px)!important}
#note{top:calc(var(--st) + 90px)!important}
/* bottom: hotbar */
#hotbar{position:fixed;left:50%;bottom:calc(var(--sb) + 6px);transform:translateX(-50%);display:flex;gap:2px;z-index:2;padding:2px;background:#000a;border-radius:6px}
#hotbar button{width:var(--slot);height:var(--slot);padding:0;border-radius:3px;border:2px solid #777c;background:#1b1e26b3;font-size:13px}
#hotbar button.on{border-color:#fff;box-shadow:0 0 0 1px #000,inset 0 0 8px #fff5}
/* thumbs */
#stick{left:calc(var(--sl) + 16px);bottom:calc(var(--base) + 4px);width:104px;height:104px;touch-action:none;background:#0004;border:2px solid #fff4}
#knob{left:30px;top:30px}
#touch #jump,#touch #run,#throw{position:fixed;margin:0;padding:0;border-radius:14px;background:#0006;border:2px solid #fff4;touch-action:none;z-index:2;font-size:11px;line-height:1.2}
#touch #jump{right:calc(var(--sr) + 12px);bottom:var(--base);width:64px;height:64px}
#touch #run{right:calc(var(--sr) + 84px);bottom:var(--base);width:52px;height:52px}
#throw{right:calc(var(--sr) + 18px);bottom:calc(var(--base) + 72px);width:52px;height:52px}
#touch #run.on{background:#bfdcff;color:#0b1a38}
#jump b,#run b,#throw b{display:block;font-size:20px;font-weight:400}
/* actions */
#acts{position:fixed;right:calc(var(--sr) + 12px);bottom:calc(var(--base) + 132px);max-height:calc(100vh - var(--base) - var(--st) - 260px);min-height:54px;
  display:flex;flex-direction:column-reverse;flex-wrap:wrap-reverse;align-content:flex-start;gap:6px;pointer-events:none}
#drawer{position:fixed;right:calc(var(--sr) + 78px);bottom:calc(var(--base) + 122px);z-index:3;display:grid;grid-template-columns:repeat(4,58px);gap:6px;padding:8px;
  max-height:calc(100vh - var(--base) - var(--st) - 190px);overflow-y:auto;touch-action:pan-y;background:#07080ce6;border:1px solid #fff3;border-radius:14px}
.tile{pointer-events:auto;width:58px;height:52px;flex:none;padding:2px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:#000a;border:1px solid #fff4}
.tile i{font-style:normal;font-size:19px;line-height:1}
.tile span{font-size:9.5px;line-height:1.05;text-align:center}
#more.on{background:#bfdcff;color:#0b1a38}
#acts.open>:not(#more){visibility:hidden}
@media(max-width:359px){#drawer{grid-template-columns:repeat(3,58px)}}
/* panels and menu */
#settings{z-index:6;top:calc(var(--st) + 54px);right:calc(var(--sr) + 8px);max-height:calc(100vh - var(--st) - var(--sb) - 100px)}
#modal{z-index:6;max-height:70vh}
#menu{touch-action:pan-y;box-sizing:border-box;width:min(348px,calc(100vw - 24px));max-height:calc(100vh - 24px)}
#menu *{touch-action:pan-y}
input,textarea{-webkit-user-select:text;user-select:text;font-size:16px!important}
/* wide or landscape: the hotbar leaves the corners free, so thumbs drop to the bottom edge */
@media(min-width:620px){
  :root{--base:calc(var(--sb) + 10px)}
  #drawer{grid-template-columns:repeat(7,58px);bottom:calc(var(--sb) + 62px);max-height:calc(100vh - 130px)}
}
@media(max-height:520px){
  #corner #map{width:88px;height:88px}
  #acts{max-height:calc(100vh - var(--base) - var(--st) - 232px)}
  #menu{padding:14px;gap:7px;left:50%;top:50%;bottom:auto;transform:translate(-50%,-50%);max-height:calc(100dvh - 16px)}
  #menu h1{font-size:24px}
  #modal{max-height:calc(100vh - 16px);width:min(420px,80vw)}
  #mbody textarea{height:56px}
}`;

const tile = (icon, label) => `<i>${icon}</i><span>${label}</span>`;
let drawer, more, open = false;

export function setupMobile(acts) {
  if (!touch) return;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  document.querySelector('meta[name=viewport]').content += ',viewport-fit=cover';

  const corner = document.createElement('div'); corner.id = 'corner';
  corner.append($('map'), $('hud'), $('goal'), $('fps')); document.body.append(corner);

  drawer = document.createElement('div'); drawer.id = 'drawer'; drawer.hidden = true; document.body.append(drawer);
  more = document.createElement('button'); more.id = 'more'; more.className = 'tile'; more.innerHTML = tile('😊', 'Actions');
  more.onclick = () => open = !open; $('acts').append(more);

  for (const [act, [, label]] of Object.entries(acts)) {
    const b = $('act-' + act), cut = label.indexOf(' ');
    b.dataset.icon = cut > 0 ? label.slice(0, cut) : /\p{L}/u.test(label) ? '♻' : label;
    b.dataset.name = SHORT[act] || (cut > 0 ? label.slice(cut + 1) : label);
    b.className = 'tile';
    b.addEventListener('click', () => open = false);
  }
  $('letters').textContent = '✉'; $('letters').title = 'Letters';
  $('view').textContent = '👁';
  $('jump').innerHTML = '<b>⤒</b>Jump';
  $('run').innerHTML = '<b>»</b>Sprint';
  $('throw').innerHTML = '<b>❄</b>Throw';
  addEventListener('contextmenu', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
  document.querySelector('canvas:not(#map)').addEventListener('pointerdown', () => open = false);
}

// Every frame: decide which actions sit on screen and which wait in the drawer
export function updateMobile(me, acts, running) {
  if (!touch) return;
  if (!me) { drawer.hidden = true; return; }
  const busy = !$('modal').hidden || !$('settings').hidden;
  const holding = me.holds !== null, linked = me.buddy !== null, seated = me.seat?.[0];
  let stored = 0;
  for (const act in acts) {
    const b = $('act-' + act);
    const urgent = (holding && (act === 'carry' || act === 'piggy')) || (linked && act === 'hold');
    const home = SOCIAL.includes(act) && !urgent ? drawer : $('acts');
    if (b.parentNode !== home) home.append(b);
    if (holding && act === 'piggy') b.hidden = true; // same as "Put down"
    let name = b.dataset.name;
    if (holding && act === 'carry') name = 'Put down';
    if (linked && act === 'hold') name = 'Let go';
    if ((act === 'sleigh' && seated === 's') || (act === 'bed' && 'befiklm'.includes(seated || '-')) || (act === 'bench' && 'cdghjnop'.includes(seated || '-'))) name = 'Get up';
    if (b.dataset.shown !== name) { b.dataset.shown = name; b.innerHTML = tile(b.dataset.icon, name); b.setAttribute('aria-label', name); }
    if (home === drawer && !b.hidden) stored++;
  }
  if (!stored) open = false;
  more.hidden = !stored;
  more.classList.toggle('on', open);
  drawer.hidden = !open || busy;
  $('acts').classList.toggle('open', open);
  $('acts').style.visibility = busy ? 'hidden' : '';
  $('run').classList.toggle('on', !!running);
}

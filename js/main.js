// Zagon: videz, pet zavihkov, zgodovina brskalnika, posodobitve. Vsebina zavihkov je v js/views, vaje v js/play.
import { S, save, count, flush } from './core/store.js';
import { $, $$, on, emit, morph, isoOf } from './core/util.js';
import { icon } from './core/icons.js';
import { anim, onPop, onKeydown, pageOpen, topPage, toast, sound, pushHist } from './core/ui.js';
import * as G from './core/games.js';
import { checkLesson, dueMist } from './core/plan.js';
import * as today from './views/today.js';

export const VERSION = '2027.01.01-1'; window.sahVersion = VERSION;
const TABS = [['danes', 'Danes', 'today'], ['vadba', 'Vadba', 'train'], ['igraj', 'Igraj', 'play'], ['partije', 'Partije', 'swords'], ['jaz', 'Jaz', 'me']];
const V = { danes: today }, LOAD = { vadba: () => import('./views/train.js'), igraj: () => import('./views/play.js'), partije: () => import('./views/games.js'), jaz: () => import('./views/me.js') };
let cur = 'danes';

// ---------- videz ----------
export function applyLook() {
  const h = document.documentElement; h.dataset.look = S.look === 'light' ? 'light' : 'dark'; h.dataset.board = S.board || 'green'; if (S.calm) h.dataset.calm = ''; else delete h.dataset.calm;
  const href = `pieces/${S.pieces || 'celtic'}.css`, l = $('#pcs'); if (l && l.getAttribute('href') !== href) { const n = l.cloneNode(); n.href = href; n.onload = () => l.remove(); l.removeAttribute('id'); l.after(n); }
  $('meta[name=theme-color]')?.setAttribute('content', S.look === 'light' ? '#f4f3ee' : '#1a1b1e');
}
on('look', applyLook); applyLook();

// ---------- zavihki ----------
const tabs = $('#tabs'), nav = $('nav');
const shell = h => TABS.map(([id, name]) => `<section id="t-${id}" aria-label="${name}"${h && id === 'danes' ? '' : ' hidden'}><div>${id === 'danes' ? h : ''}</div></section>`).join('');
// index.html ob zagonu pokaže zadnji posnetek današnje strani; če je iz iste različice, ga samo osvežimo na mestu.
if (window.__snap !== VERSION) { tabs.innerHTML = shell(''); nav.innerHTML = TABS.map(([id, name, ic]) => `<button type="button" data-tab="${id}">${icon(ic)}<span>${name}</span></button>`).join(''); }
let snapT = 0; const snap = () => { clearTimeout(snapT); snapT = 0; const h = $('#t-danes>div').innerHTML; if (cur !== 'danes' || !h || window.__wiped) return; try { localStorage.setItem('sah3-snap', JSON.stringify({ v: VERSION, d: isoOf(), t: shell(h), n: nav.innerHTML })); } catch (e) { /* ni prostora */ } };
document.addEventListener('visibilitychange', () => { if (document.hidden && snapT) snap(); });
let raf = 0; const stale = new Set(TABS.map(t => t[0]));
export function draw(all) { if (all !== false) for (const t of TABS) stale.add(t[0]); if (!raf) raf = requestAnimationFrame(() => { raf = 0; badges(); if (!pageOpen()) paint(cur); }); }
function paint(id) { const v = V[id], box = $(`#t-${id}>div`); if (!v) return; const f = document.activeElement; if (f && box.contains(f) && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.type !== 'range') return; if (!stale.has(id)) return; stale.delete(id); const html = v.render(); if (box.__h === html) return; if (id === 'danes' && !snapT) snapT = setTimeout(snap, 1500);
  // Ko se na zaslonu kaj doda ali odstrani, ostali deli na novo mesto zdrsijo in ne skočijo.
  const live = !S.calm && box.childElementCount && !$(`#t-${id}`).hidden, was = live ? new Map([...box.children].map(e => [e, e.getBoundingClientRect().top])) : null; morph(box, html); if (!was) return;
  for (const e of box.children) { const b = was.get(e); if (b == null) anim(e, [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], 240); else { const d = b - e.getBoundingClientRect().top; if (Math.abs(d) > 1) anim(e, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], 260); } } }
function badges() { const n = G.allGames().filter(g => G.analysis(g.url) && !S.reviewed[g.url] && Date.now() - g.when < 864e5).length, b = $('[data-tab=partije]', nav); let i = $('i', b); if (!n) return i?.remove(); if (!i) { i = document.createElement('i'); b.append(i); } i.textContent = n; }
export async function show(id, { push = true, quiet } = {}) {
  if (!TABS.some(t => t[0] === id)) id = 'danes'; const from = cur, dir = TABS.findIndex(t => t[0] === id) - TABS.findIndex(t => t[0] === from); cur = id;
  for (const b of $$('[data-tab]', nav)) b.setAttribute('aria-current', b.dataset.tab === id ? 'page' : 'false');
  if (!V[id]) { try { V[id] = await LOAD[id](); } catch (e) { console.error(e); toast('Zavihka ni bilo mogoče naložiti. Preveri povezavo.'); return show(from, { push: false }); } if (cur !== id) return; }
  stale.add(id); paint(id); for (const s of tabs.children) s.hidden = s.id !== `t-${id}`; V[id].shown?.();
  if (dir && !quiet) anim($(`#t-${id}`), [{ opacity: 0, transform: `translateX(${dir > 0 ? 18 : -18}px)` }, { opacity: 1, transform: 'none' }], 170);
  if (push && dir) { const st = { d: 0, t: id }; try { if (from === 'danes') pushHist(st, '#' + id); else if (id === 'danes' && history.state?.t) history.back(); else history.replaceState(st, '', '#' + id); } catch (e) { /* brez zgodovine */ } }
}
nav.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; if (b.dataset.tab === cur) { $(`#t-${cur}`).scrollTo({ top: 0, behavior: S.calm ? 'auto' : 'smooth' }); } else show(b.dataset.tab); });
tabs.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; V[cur].actions?.[b.dataset.do]?.(b, e); });
tabs.addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (b) V[cur].seg?.(b.dataset.seg, b.dataset.v); });
tabs.addEventListener('input', e => { V[cur].input?.(e.target); }); tabs.addEventListener('change', e => { V[cur].change?.(e.target); });
addEventListener('popstate', e => { if (onPop(e)) return; if (!pageOpen()) { const t = e.state?.t || 'danes'; if (t !== cur) show(t, { push: false }); } });
addEventListener('keydown', e => { if (onKeydown(e)) return; if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || e.ctrlKey || e.metaKey || e.altKey) return; const i = '12345'.indexOf(e.key); if (i >= 0) show(TABS[i][0]); else if (e.key === '?') import('./views/settings.js').then(m => m.openKeys()); else if (e.key === 'Enter' && document.activeElement === document.body) $(`#t-${cur} .go`)?.click(); });

// ---------- osveževanje ----------
for (const ev of ['lesson', 'games', 'analysis', 'mistakes', 'state', 'loading', 'count', 'draw']) on(ev, () => draw());
on('progress', () => { if (!pageOpen()) draw(); });
// Ko je sveža partija analizirana, ponudi pregled z enim klikom.
on('analysis', async u => { const g = G.byUrl(u); if (!g || pageOpen() || S.reviewed[u] || Date.now() - g.when > 2 * 36e5) return; const n = G.bigErrors(g); toast(`Partija proti ${g.opp} je analizirana${n ? `: ${n} ${n === 1 ? 'večja napaka' : n === 2 ? 'večji napaki' : n < 5 ? 'večje napake' : 'večjih napak'}` : ''}.`, { action: 'Preglej', ms: 8000, run: async () => (await import('./play/flow.js')).go('review', { url: u }) }); }); on('state', applyLook);
on('lesson-done', () => { sound('done'); });
on('storage-full', () => toast('Na napravi zmanjkuje prostora. V Jaz → Varnostna kopija shrani podatke.'));
addEventListener('page-closed', () => { draw(); if (updateReady && !pageOpen()) apply(); });
let day = isoOf(); const refresh = () => { if (isoOf() !== day) { day = isoOf(); emit('lesson'); } if (Date.now() - G.live.at > 45e3) G.refresh(true); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); checkUpdate(); } }); addEventListener('focus', refresh); addEventListener('online', () => { emit('draw'); refresh(); }); addEventListener('offline', () => emit('draw'));
setInterval(() => { if (!document.hidden) refresh(); }, 6e4);
// Čas vaje: šteje samo, ko je vaja odprta in si aktiven.
let act = 0; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { act = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if (!document.hidden && pageOpen() && topPage().timed !== false && Date.now() - act < 9e4) { const d = S.day[isoOf()] = S.day[isoOf()] || {}; d.sec = (d.sec || 0) + 10; save(); } }, 1e4);

// ---------- posodobitve ----------
// Nova različica se naloži v ozadju. Preklopi ob zagonu, v ozadju ali ko nekaj časa nič ne klikneš; sredi vaje nikoli.
let reg = null, updateReady = false, checked = 0, nextV = '';
const askV = (w, ms = 1500) => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = e => r(e.data); setTimeout(() => r(''), ms); w.postMessage('version', [c.port2]); });
const free = () => !pageOpen() && !document.querySelector('.sheet') && (!act || document.hidden || Date.now() - act > 2e4);
async function checkUpdate(force) { if (!reg || (!force && Date.now() - checked < 6e5)) return false; checked = Date.now(); try { await reg.update(); return !!(reg.waiting || reg.installing); } catch (e) { return false; } }
function apply() { updateReady = false; flush(); reg?.waiting?.postMessage('skip'); }
export const updates = { check: () => checkUpdate(true), apply, get ready() { return updateReady; } };
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !/nosw/.test(location.search)) {
  let once = false, had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', async () => { if (once) return; if (!had) { had = true; return; } once = true; if ((nextV || await askV(navigator.serviceWorker.controller, 8000)) !== VERSION) { flush(); location.reload(); } else once = false; });
  setInterval(() => { if (updateReady && free()) apply(); }, 3e3); document.addEventListener('visibilitychange', () => { if (document.hidden && updateReady && free()) apply(); });
  navigator.serviceWorker.register('./sw.js').then(r => {
    reg = r; checked = Date.now();
    const ready = async w => { if (!navigator.serviceWorker.controller) return; nextV = await askV(w); if (nextV === VERSION) return w.postMessage('skip'); updateReady = true; if (free()) apply(); else if (pageOpen()) toast('Nova različica je pripravljena. Namesti se po vaji.', { action: 'Osveži', run: apply, ms: 9000 }); };
    if (r.waiting) ready(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    navigator.serviceWorker.ready.then(x => { if (!navigator.connection?.saveData) setTimeout(() => x.active?.postMessage('warm'), 12e3); });
  }).catch(() => {});
}
addEventListener('unhandledrejection', e => { if (/preklicano/.test(e.reason?.message || '')) e.preventDefault(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__install = e; emit('draw'); });

// ---------- zagon ----------
const OLD = { napake: ['danes', 'mist'], napredek: ['jaz'], nastavitve: ['jaz', 'settings'], otvoritve: ['vadba', 'lines'], otvoritev: ['vadba', 'lines'], slikaj: ['vadba', 'photo'] };
(async () => {
  const h = location.hash.slice(1), o = OLD[h], start = o ? o[0] : TABS.some(t => t[0] === h) ? h : 'danes'; try { history.replaceState({ d: 0 }, '', location.pathname + location.search + (start === 'danes' ? '' : '#' + start)); } catch (e) { /* nič */ }
  if (start !== 'danes') { try { history.replaceState({ d: 0 }, '', location.pathname + location.search); history.pushState({ d: 0, t: start }, '', '#' + start); } catch (e) { /* nič */ } }
  await Promise.race([G.boot(), new Promise(r => setTimeout(r, 400))]); await show(start, { push: false, quiet: true }); document.documentElement.classList.add('up'); if (window.__early) { document.removeEventListener('click', window.__early, true); if (window.__tap?.isConnected) window.__tap.click(); } await G.boot(); checkLesson(); draw(); G.refresh(true);
  if (o?.[1]) { const F = await import('./play/flow.js'); if (o[1] === 'mist') F.go('mist'); else if (o[1] === 'lines') F.go('trick', { list: 1 }); else if (o[1] === 'photo') F.go('photo'); else if (o[1] === 'settings') (await import('./views/settings.js')).openSettings(); }
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200)); idle(async () => { for (const [k, f] of Object.entries(LOAD)) if (!V[k]) try { V[k] = await f(); } catch (e) { /* poskusi ob kliku */ } (await import('./play/flow.js')).preload(['tac', 'mist', 'trick', 'rep', 'play', 'review']); (await import('./core/engine.js')).warm(); });
})();
window.sah = { S, G, show, draw, count, dueMist };

// Okna, prehodi, obvestila, zvok. Vsako okno (stran) drsi čez aplikacijo, gumb nazaj na telefonu ga zapre.
import { S } from './store.js';
import { $, $$, esc, el, put } from './util.js';
import { icon } from './icons.js';

const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
export const calm = () => !!S.calm || mq.matches;
const EASE = 'cubic-bezier(.2,.75,.25,1)';
export function anim(e, frames, ms = 220, o = {}) { if (!e || !e.animate || calm()) return Promise.resolve(); const a = e.animate(frames, { duration: ms, easing: EASE, fill: 'backwards', ...o }); return a.finished.catch(() => {}); }
export const fadeIn = (e, dy = 6, ms = 200) => anim(e, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], ms);

// ---------- zvok in tresljaj ----------
let ac = null, noise = null;
function audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.12, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.012)); } if (ac.state === 'suspended') ac.resume(); return ac; }
function tock(t, f, v) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.4; g.gain.value = v; s.connect(b).connect(g).connect(ac.destination); s.start(t); const o = ac.createOscillator(), h = ac.createGain(); o.frequency.setValueAtTime(f / 6, t); o.frequency.exponentialRampToValueAtTime(f / 11, t + 0.07); h.gain.setValueAtTime(v * 0.55, t); h.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(h).connect(ac.destination); o.start(t); o.stop(t + 0.1); }
function tone(t, f, v, len = 0.16) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02); }
export function sound(k) {
  if (S.sound === false || typeof window === 'undefined') return;
  try { audio(); const t = ac.currentTime + 0.002;
    if (k === 'move') tock(t, 1500, 0.5); else if (k === 'capture') { tock(t, 1900, 0.6); tock(t + 0.045, 1200, 0.5); } else if (k === 'check') { tock(t, 1700, 0.5); tone(t + 0.02, 740, 0.05, 0.12); }
    else if (k === 'good') { tone(t, 587, 0.09); tone(t + 0.08, 880, 0.09, 0.2); } else if (k === 'bad') { tone(t, 196, 0.12, 0.14); tone(t + 0.09, 147, 0.12, 0.2); } else if (k === 'done') { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0.08, 0.26)); } else if (k === 'tick') tone(t, 1200, 0.03, 0.04);
  } catch (e) { /* brez zvoka */ }
}
export const moveSound = m => sound(m.check ? 'check' : m.captured ? 'capture' : 'move');
export const buzz = p => { if (S.haptic !== false && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* nič */ } };

// ---------- obvestila ----------
export function toast(msg, { action, run, ms = 2600 } = {}) {
  let box = $('#toasts'); if (!box) { box = el('<div id="toasts" role="status" aria-live="polite"></div>'); document.body.append(box); }
  const t = el(`<div class="toast"><span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}</div>`);
  const out = () => { if (!t.isConnected || t.dataset.o) return; t.dataset.o = 1; anim(t, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], 160).then(() => t.remove()); };
  $('button', t)?.addEventListener('click', () => { out(); run?.(); }); box.append(t); while (box.children.length > 2) box.firstChild.remove(); fadeIn(t, 12); setTimeout(out, action ? Math.max(ms, 6000) : ms); return out;
}

// ---------- strani čez cel zaslon ----------
// Vsaka stran in vsak list ima svoj zapis v zgodovini, zato gumb nazaj zapre najprej list, potem stran. Zapis zaprtega lista ostane kot »rezerva« in ga porabi naslednje okno.
const stack = [], sheets = []; let waitPop = 0, spare = false;
export function pushHist(st, url) { try { if (spare) { spare = false; history.replaceState(st, '', url); } else history.pushState(st, '', url); } catch (e) { /* brez zgodovine */ } }
 const app = () => $('#app');
export const topPage = () => stack[stack.length - 1] || null;
export const pageOpen = () => stack.length > 0;
const root = () => { let r = $('#pages'); if (!r) { r = el('<div id="pages"></div>'); document.body.append(r); } return r; };
function build(o) {
  const e = el(`<section class="page ${o.cls || ''}" data-id="${o.id || ''}" role="dialog" aria-modal="true" tabindex="-1"><header class="ph"><button type="button" class="ibtn" data-close aria-label="Nazaj">${icon('back')}</button><div class="ptt"><b></b><small></small></div><div class="phx"></div></header><div class="ppb"><i></i></div><div class="pb"></div><footer class="pf"></footer></section>`);
  const offs = []; const p = {
    el: e, id: o.id || '', body: $('.pb', e), foot: $('.pf', e), alive: true, onKey: o.onKey, depth: 0,
    title(t, s) { $('.ptt b', e).textContent = t; const q = $('.ptt small', e); q.textContent = s || ''; q.hidden = !s; e.setAttribute('aria-label', t); },
    right(html) { put($('.phx', e), html || ''); }, progress(v, max) { const b = $('.ppb', e); b.hidden = v == null; if (v != null) { if (b.dataset.p) { delete b.dataset.p; b.innerHTML = '<i></i>'; b.className = 'ppb'; } $('i', b).style.transform = `scaleX(${Math.max(0, Math.min(1, max ? v / max : v))})`; } },
    /** Kazalnik po nalogah: 1 = v prvo, 0 = zgrešeno; zadnja prazna polja še čakajo. */
    pips(list, n) { const b = $('.ppb', e); b.hidden = false; b.dataset.p = 1; b.className = 'ppb pips'; const h = Array.from({ length: Math.max(n, list.length) }, (_, k) => `<i class="${k < list.length ? (list[k] ? 'ok' : 'no') : k === list.length ? 'cur' : ''}"></i>`).join(''); if (b.__p !== h) { b.__p = h; b.innerHTML = h; } },
    /** Spodnja vrstica: [{ id, label, icon, go (glavni gumb), hidden, off }] */
    acts(list) { const L = (list || []).filter(a => a && !a.hidden); p.foot.hidden = !L.length; put(p.foot, L.map(a => (a.go ? `<button type="button" class="go" data-a="${a.id}" ${a.off ? 'disabled' : ''}>${a.icon ? icon(a.icon) : ''}<span>${esc(a.label)}</span></button>` : `<button type="button" class="ab${a.on ? ' on' : ''}" data-a="${a.id}" ${a.off ? 'disabled' : ''}>${icon(a.icon)}<span>${esc(a.label)}</span></button>`)).join('')); },
    on(k, f) { (p.h = p.h || {})[k] = f; return p; }, off(f) { offs.push(f); return p; },
    close() { closePage(p); }, replace(q) { return replacePage(p, q); }, done() { p.alive = false; for (const f of offs.splice(0)) { try { f(); } catch (err) { console.error(err); } } o.onClose?.(); },
  };
  e.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) { ev.stopPropagation(); return p.close(); } const b = ev.target.closest('[data-a]'); if (b && !b.disabled && p.h) { const f = p.h[b.dataset.a]; if (f) f(b, ev); } });
  p.title(o.title || '', o.sub); p.progress(null); p.acts([]); return p;
}
export function openPage(o) {
  const p = build(o), prev = document.activeElement; p.back = prev; stack.push(p); p.depth = stack.length; root().append(p.el); document.body.classList.add('paged'); const under = stack.length > 1 ? stack[stack.length - 2].el : app(); if (under) under.inert = true;
  pushHist({ ...(history.state || {}), d: stack.length, s: 0 });
  o.build?.(p); p.el.focus({ preventScroll: true });
  anim(p.el, [{ transform: 'translateX(28%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 230).then(() => p.alive && p.onShown?.()); if (under) anim(under, [{ transform: 'none' }, { transform: 'translateX(-6%)' }], 230, { fill: 'none' });
  return p;
}
function drop(p, how) {
  const i = stack.indexOf(p); if (i < 0) return; stack.splice(i, 1); p.done(); const under = stack.length ? stack[stack.length - 1].el : app(); if (under) under.inert = false; if (!stack.length) document.body.classList.remove('paged');
  if (how === 'swap') { p.el.remove(); return; } p.el.inert = true; p.el.classList.add('leaving');
  anim(p.el, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(28%)', opacity: 0 }], 190, { fill: 'forwards' }).then(() => p.el.remove()); if (under) anim(under, [{ transform: 'translateX(-6%)' }, { transform: 'none' }], 190, { fill: 'none' });
  if (p.back?.isConnected) p.back.focus({ preventScroll: true }); dispatchEvent(new CustomEvent('page-closed', { detail: p.id }));
}
export function closePage(p = topPage()) {
  if (!p || !p.alive) return; if (p !== topPage()) return; if (waitPop) return; if (!history.state?.d) return drop(p);
  waitPop = setTimeout(() => { waitPop = 0; if (p.alive) drop(p); }, 350); history.back(); // samo zapiranje opravi popstate
}
export function closeAll() { while (stack.length > 1) drop(stack[stack.length - 2], 'swap'); if (stack.length) closePage(); }
/** Zamenja vsebino okna z naslednjo vajo, brez skoka nazaj na začetno stran. */
export function replacePage(p, o) {
  const i = stack.indexOf(p); if (i < 0) return openPage(o); const q = build(o); q.back = p.back; q.depth = p.depth; stack[i] = q; p.done(); p.el.inert = true; root().append(q.el); o.build?.(q); q.el.focus({ preventScroll: true });
  anim(p.el, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-16%)', opacity: 0 }], 200, { fill: 'forwards' }).then(() => p.el.remove()); anim(q.el, [{ transform: 'translateX(28%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 230).then(() => q.alive && q.onShown?.()); return q;
}
export function onPop(e) { if (sheets.length) { sheets[sheets.length - 1].hide(null); return true; } clearTimeout(waitPop); waitPop = 0; const d = e.state?.d || 0; if (spare) { spare = false; if (d === stack.length) { history.back(); return true; } } while (stack.length > d) drop(stack[stack.length - 1]); }
export function onKeydown(e) { const p = topPage(); if (sheets.length) { if (e.key === 'Escape') { e.preventDefault(); $$('.sheet .shx').pop()?.click(); } return true; } if (!p) return false; if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return true; if (e.key === 'Escape') { e.preventDefault(); p.close(); return true; } if (p.onKey && !e.ctrlKey && !e.metaKey && !e.altKey) p.onKey(e); return true; }

// ---------- mali list od spodaj (izbire, potrditve) ----------
export function sheet(title, html, { wide } = {}) {
  const s = el(`<div class="sheet"><div class="shb"></div><div class="shc${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="shh"><b>${esc(title)}</b><button type="button" class="ibtn shx" aria-label="Zapri">${icon('close')}</button></div><div class="shi">${html}</div></div></div>`);
  document.body.append(s); const c = $('.shc', s); let gone = false; const me = {}; pushHist({ ...(history.state || {}), s: 1 }); sheets.push(me); const under = stack.length ? stack[stack.length - 1].el : app(); if (under) under.inert = true;
  const close = v => { if (gone) return; const top = sheets[sheets.length - 1] === me; if (top && history.state?.s) { spare = true; history.replaceState({ ...history.state, s: 0 }, ''); } hide(v); };
  const hide = v => { if (gone) return; gone = true; const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); if (!sheets.length && under) under.inert = false; s.style.pointerEvents = 'none'; anim(s.firstElementChild, [{ opacity: 1 }, { opacity: 0 }], 160, { fill: 'forwards' }); anim(c, [{ transform: 'none' }, { transform: 'translateY(100%)' }], 180, { fill: 'forwards' }).then(() => s.remove()); s.res?.(v); };
  anim(s.firstElementChild, [{ opacity: 0 }, { opacity: 1 }], 180); anim(c, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 240);
  me.hide = hide; s.addEventListener('click', e => { if (e.target.closest('.shx') || e.target === s.firstElementChild) close(null); }); $('.shx', s).focus({ preventScroll: true });
  return { el: s, body: $('.shi', s), close, result: new Promise(r => { s.res = r; }) };
}
export function ask(title, text, yes = 'Da', no = 'Prekliči', danger) { const s = sheet(title, `<p>${text}</p><div class="btns"><button type="button" class="go${danger ? ' red' : ''}" data-y>${esc(yes)}</button><button type="button" class="sec" data-n>${esc(no)}</button></div>`); $('[data-y]', s.el).addEventListener('click', () => s.close(true)); $('[data-n]', s.el).addEventListener('click', () => s.close(false)); return s.result.then(v => v === true); }
export async function copy(text, ok = 'Kopirano.') { try { await navigator.clipboard.writeText(text); toast(ok); return true; } catch (e) { toast('Kopiranje ni uspelo.'); return false; } }

// ---------- gradniki ----------
export const seg = (name, items, val, label) => `<div class="seg" role="group" aria-label="${esc(label || name)}">${items.map(([v, t]) => `<button type="button" data-seg="${name}" data-v="${esc(v)}" aria-pressed="${String(v) === String(val)}">${t}</button>`).join('')}</div>`;
export const bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="transform:scaleX(${max ? Math.max(0, Math.min(1, v / max)) : 0})"></i></div>`;
export const folds = new Set();
export const fold = (key, title, inner) => `<details class="fold" data-k="f-${esc(key)}" data-fold="${esc(key)}" ${folds.has(key) ? 'open' : ''}><summary>${title}${icon('down')}</summary><div>${inner}</div></details>`;
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.fold) { if (d.open) folds.add(d.dataset.fold); else folds.delete(d.dataset.fold); } }, true);
export function ringSvg(v, max, txt, cls = '') { const r = 20, c = 2 * Math.PI * r, k = max ? Math.max(0, Math.min(1, v / max)) : 0; return `<svg class="rng ${cls}" viewBox="0 0 48 48" role="img" aria-label="${esc(txt)}"><circle cx="24" cy="24" r="${r}"/><circle cx="24" cy="24" r="${r}" class="v" stroke-dasharray="${(c * k).toFixed(1)} ${c.toFixed(1)}"/><text x="24" y="28.5">${esc(txt)}</text></svg>`; }
/** Črtni graf: pts = [{ x: oznaka, y }], goal = ciljna črta. */
export function lineChart(pts, { h = 120, goal } = {}) {
  if (pts.length < 2) return ''; const ys = pts.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys, goal && goal - Math.max(...ys) < 120 ? goal : -1e9), pad = Math.max(10, (hi - lo) * 0.18), a = lo - pad, b = hi + pad, n = pts.length, X = i => (100 * i / (n - 1)).toFixed(2), Y = v => (100 - 100 * (v - a) / (b - a)).toFixed(2), d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i)},${Y(p.y)}`).join(''), ch = pts[n - 1].y - pts[0].y;
  return `<figure class="chart" style="--h:${h}px"><div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="ca" d="${d}L100,100L0,100Z"/><path class="cl" d="${d}"/>${goal && goal < b ? `<path class="cg" d="M0,${Y(goal)}L100,${Y(goal)}"/>` : ''}</svg><em style="top:${Y(Math.max(...ys))}%">${Math.max(...ys)}</em><em class="lo" style="top:${Y(lo)}%">${lo}</em></div><figcaption><span>${esc(pts[0].x)}</span><b class="${ch > 0 ? 'up' : ch < 0 ? 'dn' : ''}">${ch > 0 ? '+' : ''}${ch}</b><span>${esc(pts[n - 1].x)}</span></figcaption></figure>`;
}
export const hbars = (items, max, unit = '') => `<div class="hbs">${items.map(i => `<div><span>${esc(i.label)}</span>${bar(i.v, max || Math.max(1, ...items.map(q => q.v)), i.cls || '')}<b>${i.v}${unit}</b></div>`).join('')}</div>`;
export { $, $$, esc, el, icon };

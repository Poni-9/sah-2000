// Drobni pomočniki brez stanja.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const uniq = a => [...new Set(a)];
export const sum = a => a.reduce((p, q) => p + q, 0);
export const avg = a => (a.length ? sum(a) / a.length : null);
export const pct = (a, n) => (n ? Math.round(100 * a / n) : 0);
export function shuffle(a, rnd = Math.random) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
// Slovenska množina: pl(3, ['naloga', 'nalogi', 'naloge', 'nalog'])
export const pl = (n, f) => { const k = Math.abs(n) % 100; return f[k === 1 ? 0 : k === 2 ? 1 : k === 3 || k === 4 ? 2 : 3]; };
export const npl = (n, f) => `${n} ${pl(n, f)}`;
export const W = {
  puzzle: ['naloga', 'nalogi', 'naloge', 'nalog'], puzzleA: ['nalogo', 'nalogi', 'naloge', 'nalog'], day: ['dan', 'dneva', 'dni', 'dni'], mist: ['napaka', 'napaki', 'napake', 'napak'],
  mistA: ['napako', 'napaki', 'napake', 'napak'], pos: ['pozicija', 'poziciji', 'pozicije', 'pozicij'], posA: ['pozicijo', 'poziciji', 'pozicije', 'pozicij'], game: ['partija', 'partiji', 'partije', 'partij'],
  gameA: ['partijo', 'partiji', 'partije', 'partij'], move: ['poteza', 'potezi', 'poteze', 'potez'], step: ['korak', 'koraka', 'koraki', 'korakov'], pt: ['točka', 'točki', 'točke', 'točk'], ptA: ['točko', 'točki', 'točke', 'točk'],
  win: ['zmaga', 'zmagi', 'zmage', 'zmag'], loss: ['poraz', 'poraza', 'porazi', 'porazov'], draw: ['remi', 'remija', 'remiji', 'remijev'], line: ['linija', 'liniji', 'linije', 'linij'], trick: ['trik', 'trika', 'triki', 'trikov'],
};
// ---------- datumi (dan je vedno po našem času) ----------
const FMT = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Ljubljana' });
export const isoOf = (d = new Date()) => FMT.format(d);
export const parseIso = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (iso, n) => new Date(parseIso(iso) + n * 864e5).toISOString().slice(0, 10);
export const dayDiff = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5);
export const weekday = iso => (new Date(parseIso(iso)).getUTCDay() + 6) % 7;
export const midnight = () => { const now = new Date(), iso = isoOf(now); let lo = now.getTime() - 26 * 36e5, hi = now.getTime(); while (hi - lo > 1000) { const m = (lo + hi) / 2; if (isoOf(new Date(m)) === iso) hi = m; else lo = m; } return hi; };
export const dm = iso => `${+iso.slice(8)}. ${+iso.slice(5, 7)}.`;
export const WD = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
export const dateLong = iso => new Date(parseIso(iso)).toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
export const dateShort = iso => `${cap(new Date(parseIso(iso)).toLocaleDateString('sl-SI', { weekday: 'long', timeZone: 'UTC' }))}, ${dm(iso)}`;
export function relDay(ts) { const a = isoOf(new Date(ts)), d = dayDiff(a, isoOf()); return d === 0 ? 'Danes' : d === 1 ? 'Včeraj' : `${cap(WD[weekday(a)])}, ${dm(a)}`; }
export const hm = ts => new Date(ts).toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
export const mmss = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const dueText = (due, iso) => { if (!due) return ''; const d = dayDiff(iso, due); return d <= 0 ? 'danes' : d === 1 ? 'jutri' : d < 7 ? `čez ${npl(d, W.day)}` : dm(due); };
// ---------- dogodki med moduli ----------
const subs = {};
export const on = (t, f) => { (subs[t] = subs[t] || new Set()).add(f); return () => subs[t].delete(f); };
export const emit = (t, d) => { for (const f of [...(subs[t] || [])]) { try { f(d); } catch (e) { console.error(e); } } };
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
// Vsebino zamenja samo, če se je res spremenila (brez nepotrebnega risanja).
export function put(node, html) { if (!node || node.__h === html) return false; node.__h = html; node.innerHTML = html; return true; }
/** Posodobi obstoječo vsebino po delih: ohrani drsenje, fokus in prehode (npr. rast vrstice napredka), zamenja samo spremenjeno. */
export function morph(node, html) {
  if (!node || node.__h === html) return false; node.__h = html; const t = document.createElement(node.tagName); t.innerHTML = html; kids(node, t); return true;
}
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.dataset?.k || '') === (b.dataset?.k || ''));
function kids(a, b) {
  let x = a.firstChild, y = b.firstChild;
  const K = n => (n.nodeType === 1 && n.dataset?.k) || '';
  while (y) { const ny = y.nextSibling, ky = K(y); if (x && ky && K(x) !== ky) { let q = x.nextSibling; while (q && K(q) !== ky) q = q.nextSibling; if (q && q.nodeName === y.nodeName) { a.insertBefore(q, x); one(q, y); } else a.insertBefore(y, x); y = ny; continue; } if (!x) { a.append(y); } else if (same(x, y)) { const nx = x.nextSibling; one(x, y); x = nx; } else { const nx = x.nextSibling; a.replaceChild(y, x); x = nx; } y = ny; }
  while (x) { const nx = x.nextSibling; x.remove(); x = nx; }
}
function one(x, y) {
  if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; } if (x.isEqualNode(y)) return; const v0 = x.getAttribute('value');
  for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value); for (const { name } of [...x.attributes]) if (!y.hasAttribute(name) && !(name === 'open' && x.nodeName === 'DETAILS')) x.removeAttribute(name);
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(x.nodeName)) { if (document.activeElement !== x && v0 !== y.getAttribute('value')) x.value = y.value; if (x.nodeName !== 'SELECT') return; } x.__h = undefined; kids(x, y);
}

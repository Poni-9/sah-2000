// Stanje uporabnika: nastavitve in napredek. Majhno, v localStorage; partije in analize so v IndexedDB (db.js).
import { isoOf, addDays, emit } from './util.js';

export const KEY = 'sah3', OLD = 'sah2000', SEEN = 'sah3-seen';
const read = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
export const DEFAULTS = {
  v: 3, platform: 'chesscom', user: '', liUser: '', liToken: '', rating0: 800, minutes: 45, gemKey: '', gemModel: 'gemini-3.5-flash', autoAn: true, depth: 12,
  look: 'dark', board: 'green', pieces: 'celtic', sound: true, haptic: true, calm: false, coords: true, note: 'fig', autoMs: 900, replyBest: false, warn: true,
  done: {}, hist: [], day: {}, path: { idx: 0, round: 1, hist: {} }, tr: { r: 0, n: 0, hist: [] }, fails: [], ol: {}, rep: {}, eg: {}, les: {}, best: {}, ten: { n: 0, pass: 0 }, mistakes: [], reviewed: {}, shots: [], cur: null, prog: null, lesson: null,
};
// Prenos iz stare različice (ključ »sah2000«). Star zapis ostane nedotaknjen kot varnostna kopija.
export function migrate(o) {
  const n = {}, cp = (a, b = a) => { if (o[a] !== undefined && o[a] !== null && o[a] !== '') n[b] = o[a]; };
  for (const k of ['platform', 'user', 'liUser', 'liToken', 'gemKey', 'gemModel', 'look', 'vapid', 'hist', 'ol', 'path', 'coach']) cp(k);
  if (+o.manualRating) n.rating0 = +o.manualRating; if (+o.minutes) n.minutes = +o.minutes; if (o.autoAn === false) n.autoAn = false; if (+o.depth) n.depth = +o.depth >= 13 ? 14 : +o.depth <= 10 ? 10 : 12;
  if (o.theme) n.board = o.theme; for (const k of ['sound', 'haptic', 'coords']) if (o[k] === false) n[k] = false; if (o.calm) n.calm = true; if (+o.autoMs) n.autoMs = +o.autoMs; if (o.replyLevel === 'best') n.replyBest = true;
  n.done = {}; for (const [k, v] of Object.entries(o.done || {})) if (v) n.done[k] = v === true ? 1 : +v || 1;
  n.day = {}; for (const [k, v] of Object.entries(o.tac || {})) n.day[k] = { ...(n.day[k] || {}), t: v.n || 0, tk: v.ok || 0 }; for (const [k, v] of Object.entries(o.pday || {})) n.day[k] = { ...(n.day[k] || {}), m: +v || 0 };
  if (o.op && +o.op.n) n.ten = { n: +o.op.n || 0, pass: +o.op.pass || 0 }; if (+o.pgoal) n.pgoal = +o.pgoal;
  if (n.path) n.path = { idx: +n.path.idx || 0, round: +n.path.round || 1, hist: n.path.hist || {} };
  const t = o.pzT ? Object.values(o.pzT).filter(x => +x) : []; if (t.length) n.tr = { r: Math.round(t.reduce((a, b) => a + b, 0) / t.length), n: Object.values(o.tac || {}).reduce((a, v) => a + (v.n || 0), 0), hist: [], t: { ...o.pzT } };
  n.fails = (o.tacFail || []).filter(f => f.id && f.angle).map(f => ({ id: f.id, th: f.angle, due: addDays(f.iso || isoOf(), 1), lvl: 0 })).slice(-60);
  n.mistakes = (o.mistakes || []).filter(m => m.fen && m.best).map(m => ({ id: `${m.fen}|${m.played}`, fen: m.fen, color: m.color || (m.fen.split(' ')[1] === 'b' ? 'b' : 'w'), played: m.played, best: m.best, bu: m.bestUci || '', pv: m.pv || [m.best], loss: m.loss || 0, cls: m.cls || 'mistake', mate: m.mate ? 1 : 0, url: m.gurl || '', opp: m.opp || '', n: m.moveNo || 1, added: m.added || Date.now(), lvl: m.lvl || 0, due: m.due || '', tries: m.tries || 0, ok: m.ok || 0 })).slice(-300);
  n.from = 'sah2000'; return { state: n, seen: (o.pzSeen || []).filter(x => typeof x === 'string') };
}
let fresh = read(KEY), seenList = null;
if (!fresh) { const old = read(OLD); if (old) { const m = migrate(old); fresh = m.state; seenList = m.seen; } }
export const firstRun = !fresh;
export const S = { ...structuredClone(DEFAULTS), ...(fresh || {}) };
if (!S.first) S.first = Object.keys(S.done).sort()[0] || isoOf();

let timer = 0, dirty = false;
export function flush() { clearTimeout(timer); timer = 0; if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { trim(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e2) { emit('storage-full'); } } }
export function save(now) { dirty = true; if (now) return flush(); if (!timer) timer = setTimeout(flush, 200); }
// Če zmanjka prostora, najprej odpadejo najstarejši podrobni podatki.
function trim() { const ks = Object.keys(S.day).sort(); for (const k of ks.slice(0, Math.max(0, ks.length - 120))) delete S.day[k]; S.mistakes = S.mistakes.slice(-120); S.tr.hist = S.tr.hist.slice(-200); try { localStorage.removeItem('sah2000-cache'); } catch (e) { /* nič */ } }
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  // druga odprta kopija aplikacije je nekaj shranila: prevzemi, če tu ni neshranjenega dela
  addEventListener('storage', e => { if (e.key === KEY && e.newValue && !dirty) { try { Object.assign(S, JSON.parse(e.newValue)); emit('state'); } catch (err) { /* nič */ } } });
}
if (fresh && !read(KEY)) { dirty = true; flush(); }

// Že videne naloge (samo oznake), v svojem ključu, ker se spreminjajo pri vsaki nalogi.
const seenSet = new Set(seenList || (() => { try { return (localStorage.getItem(SEEN) || '').split(' ').filter(Boolean); } catch (e) { return []; } })());
let seenT = 0; const saveSeen = () => { seenT = 0; try { localStorage.setItem(SEEN, [...seenSet].slice(-16000).join(' ')); } catch (e) { /* nič */ } };
if (seenList) saveSeen();
export const seen = { has: id => seenSet.has(id), get size() { return seenSet.size; }, all: () => seenSet, add(id) { seenSet.delete(id); seenSet.add(id); if (!seenT) seenT = setTimeout(saveSeen, 300); }, replace(list) { seenSet.clear(); for (const x of list) seenSet.add(x); saveSeen(); } };
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { if (seenT) { clearTimeout(seenT); saveSeen(); } });

// Dnevni števci: t naloge (tk v prvo), m napake iz partij (mk), s varna poteza (sk), l linije, r otvoritvene poteze (rk), e končnice, q prepoznane pasti (qk), v pregledi, g partije v aplikaciji, c šola, sec čas
export function today(iso = isoOf()) { return (S.day[iso] = S.day[iso] || {}); }
export function count(k, by = 1, iso) { const d = today(iso); d[k] = (d[k] || 0) + by; save(); emit('count', k); return d[k]; }

// ---------- ponavljanje v razmikih (skupno za napake, linije, otvoritve, naloge) ----------
export const GAPS = [1, 3, 7, 21, 60];
export function srs(p, ok, iso = isoOf()) { const lvl = ok ? Math.min((p.lvl || 0) + 1, GAPS.length) : 0; p.lvl = lvl; p.due = addDays(iso, ok ? GAPS[lvl - 1] : 1); return p; }
export const isDue = (p, iso = isoOf()) => !!p && (!p.due || p.due <= iso);

/** Zgrešena naloga se vrne čez 1, 3 in 7 dni; ko je trikrat zapored rešena v prvo, odpade. */
export function addFail(x, clean, iso = isoOf()) { const f = S.fails.find(q => q.id === x.id); if (clean) { if (!f) return; f.lvl = (f.lvl || 0) + 1; if (f.lvl >= 3) S.fails = S.fails.filter(q => q !== f); else f.due = addDays(iso, GAPS[f.lvl]); } else if (f) { f.lvl = 0; f.due = addDays(iso, 1); } else S.fails = S.fails.concat({ id: x.id, th: x.th, due: addDays(iso, 1), lvl: 0 }).slice(-80); }

// ---------- varnostna kopija in združevanje dveh naprav ----------
const PRIVATE = ['vapid', 'coach'];
export function exportState(withKeys) { const o = structuredClone(S); for (const k of PRIVATE) delete o[k]; if (!withKeys) { delete o.gemKey; delete o.liToken; } delete o.play; return { app: 'sah2000', v: 3, at: Date.now(), s: o, seen: [...seenSet].slice(-16000) }; }
const later = (a, b) => ((a?.lvl || 0) > (b?.lvl || 0) || (a?.n || 0) + (a?.tries || 0) > (b?.n || 0) + (b?.tries || 0) ? a : b);
// Združi napredek z druge naprave: nič se ne izgubi, pri vsaki stvari obvelja tista z več dela.
export function mergeState(x) {
  if (!x || x.app !== 'sah2000' || !x.s) throw new Error('To ni koda aplikacije Šah 2000.');
  const o = x.s;
  for (const k of ['user', 'liUser', 'liToken', 'gemKey']) if (!S[k] && o[k]) S[k] = o[k]; if (!S.user && o.user) S.platform = o.platform || S.platform; if (o.user && !S.user) S.platform = o.platform;
  for (const [k, v] of Object.entries(o.done || {})) S.done[k] = Math.max(+S.done[k] || 0, +v || 0);
  for (const [k, v] of Object.entries(o.day || {})) { const d = (S.day[k] = S.day[k] || {}); for (const [q, n] of Object.entries(v)) d[q] = Math.max(+d[q] || 0, +n || 0); }
  for (const k of ['ol', 'rep', 'eg', 'les']) for (const [id, p] of Object.entries(o[k] || {})) S[k][id] = S[k][id] ? later(p, S[k][id]) : p;
  for (const [k, v] of Object.entries(o.best || {})) S.best[k] = Math.max(+S.best[k] || 0, +v || 0);
  for (const [k, v] of Object.entries(o.reviewed || {})) S.reviewed[k] = S.reviewed[k] || v;
  const P = p => (p.round || 1) * 100 + (p.idx || 0); if (o.path && P(o.path) > P(S.path)) S.path = o.path;
  if ((o.tr?.n || 0) > (S.tr.n || 0)) S.tr = o.tr; if ((o.ten?.n || 0) > (S.ten.n || 0)) S.ten = o.ten;
  const h = new Map([...(o.hist || []), ...S.hist].map(q => [q.iso, q])); S.hist = [...h.values()].sort((a, b) => (a.iso < b.iso ? -1 : 1));
  const ms = new Map(S.mistakes.map(m => [m.id, m])); for (const m of o.mistakes || []) ms.set(m.id, ms.has(m.id) ? later(m, ms.get(m.id)) : m); S.mistakes = [...ms.values()].sort((a, b) => a.added - b.added).slice(-300);
  const f = new Map(S.fails.map(q => [q.id, q])); for (const q of o.fails || []) if (!f.has(q.id)) f.set(q.id, q); S.fails = [...f.values()].slice(-80);
  if (o.first && o.first < S.first) S.first = o.first; for (const id of x.seen || []) if (!seenSet.has(id)) seenSet.add(id); saveSeen(); save(true); emit('state');
}

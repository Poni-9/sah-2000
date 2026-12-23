// Otvoritveni repertoar: kaj igram na najpogostejše poteze nasprotnikov mojega nivoja. Vsaka pozicija se ponavlja v razmikih.
import { REP } from '../data/repertoire.js';
import { S, isDue, srs, save } from './store.js';
import { isoOf } from './util.js';
import { play, START } from './chessx.js';

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const ALL = {}, AT = {};
for (const c of ['w', 'b']) { AT[c] = new Map(); ALL[c] = REP[c].map(([u, f, m, p, rep, note]) => { const x = { id: hash(c + f), c, u: u.match(/..../g) || [], key: f, fen: `${f} 0 ${1 + Math.floor(u.length / 8)}`, m, p, rep: rep ? rep.split(' ').map(r => [r.slice(0, 4), +r.slice(4)]) : [], note }; AT[c].set(f, x); return x; }); }
export const repNodes = c => (c ? ALL[c] : ALL.w.concat(ALL.b).sort((a, b) => b.p - a.p));
export const repAt = (c, fen) => AT[c].get(key(fen)) || null;
export const known = x => (S.rep[x.id]?.lvl || 0) >= 1;
export const repDue = (iso = isoOf(), c) => repNodes(c).filter(x => S.rep[x.id] && isDue(S.rep[x.id], iso));
export const repNew = (n, c) => { const out = []; for (const x of repNodes(c)) { if (!S.rep[x.id]) { out.push(x); if (out.length >= n) break; } } return out; };
export function repMark(x, ok, iso = isoOf()) { const r = (S.rep[x.id] = S.rep[x.id] || { lvl: 0, n: 0, ok: 0 }); if (r.day === iso && !ok) r.lvl = 0; r.n++; if (ok) r.ok++; if (r.day !== iso || !ok) srs(r, ok, iso); r.day = iso; save(); return r; }
/** Koliko pozicij znam in kolikšen delež tistega, kar srečam v otvoritvi, to pokrije. */
export function repStats() { const o = { n: 0, all: 0, due: repDue().length }; for (const c of ['w', 'b']) { let a = 0, k = 0, n = 0; for (const x of ALL[c]) { a += x.p; if (known(x)) { k += x.p; n++; } } o[c] = { n, all: ALL[c].length, cover: Math.round(100 * k / a) }; o.n += n; o.all += ALL[c].length; } o.cover = Math.round((o.w.cover + o.b.cover) / 2); return o; }
/** Poteze od začetka do pozicije: [{ uci, node (če je na potezi moja barva), fen pred potezo }] */
export function pathTo(x) { const out = []; let f = START; for (const u of x.u) { const mine = f.split(' ')[1] === x.c; out.push({ uci: u, fen: f, node: mine ? repAt(x.c, f) : null }); f = play(f, u).fen; } return out; }
/** Odgovor nasprotnika po pogostosti; prednost imajo odgovori, za katerimi čaka pozicija, ki jo moram še vaditi. */
export function pickReply(x, want, rnd = Math.random) {
  const after = play(x.fen, x.m); if (!after) return null; const o = x.rep.map(([u, w]) => { const n = play(after.fen, u); return n ? { u, w, fen: n.fen, node: repAt(x.c, n.fen) } : null; }).filter(q => q && q.node); if (!o.length) return null;
  const good = o.filter(q => want(q.node)), a = good.length ? good : null; if (!a) return null; let r = rnd() * a.reduce((s, q) => s + q.w, 0); for (const q of a) { r -= q.w; if (r <= 0) return q; } return a[0];
}
/** Naslednja pozicija, s katero se začne krog vadbe: najprej zapadle, nato nove (najpogostejše najprej). */
export function repTarget(done, c, iso = isoOf()) { const free = x => !done.has(x.id); return repDue(iso, c).find(free) || repNew(40, c).find(free) || null; }

// Banka nalog: 17.432 nalog iz odprte Lichessove zbirke (CC0) po temah. Vsaka naloga pride samo enkrat, dokler jih ne zmanjka. Tu sta tudi težavnost in rating nalog.
import { S, save, seen, addFail } from './store.js';
import { play } from './chessx.js';
import { isoOf, clamp } from './util.js';
import { rating } from './games.js';

const cache = new Map();
export function load(theme) {
  if (!cache.has(theme)) { const p = fetch(new URL(`../../data/puzzles/${theme}.txt`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`Nalog ni bilo mogoče naložiti (napaka ${r.status}).`); return r.text(); }).then(t => t.split('\n').filter(Boolean).map(l => { const [id, fen, mv, r] = l.split(','), m = mv.split(' '); return { id, start: fen + ' 0 1', pre: m[0], sol: m.slice(1), r: +r, th: theme }; })); p.catch(() => cache.delete(theme)); cache.set(theme, p); }
  return cache.get(theme);
}
/** Naslednja naloga: neverjetna ponovitev je izključena, izbira je med 10 najbližjimi ciljni težavnosti. */
export function pick(list, target, not = new Set(), rnd = Math.random) {
  let a = list.filter(x => !seen.has(x.id) && !not.has(x.id)); if (!a.length) { const old = [...seen.all()], m = new Map(list.map(x => [x.id, x])); const id = old.find(q => m.has(q) && !not.has(q)); return m.get(id) || list[Math.floor(rnd() * list.length)]; }
  a = a.sort((p, q) => Math.abs(p.r - target) - Math.abs(q.r - target)).slice(0, 10); return a[Math.floor(rnd() * a.length)];
}
export const fenOf = x => play(x.start, x.pre)?.fen;
// Težavnost sledi tebi pri vsaki temi posebej: rešena v prvo +15, zgrešena −45. Tako se uspešnost ustali pri približno 75 %.
const T = () => (S.tr.t = S.tr.t || {});
export const target = th => T()[th] ?? clamp((S.tr.r || rating() + 100) - 150 + 100 * ((S.path.round || 1) - 1), 500, 1900);
export function result(x, clean) {
  const iso = isoOf(), r0 = S.tr.r || clamp(rating() + 100, 500, 1800), n = S.tr.n || 0, K = n < 25 ? 36 : n < 80 ? 22 : 12, e = 1 / (1 + 10 ** ((x.r - r0) / 400)), r = Math.round(clamp(r0 + K * ((clean ? 1 : 0) - e), 200, 2800));
  T()[x.th] = clamp(target(x.th) + (clean ? 15 : -45), 450, 2200); S.tr.r = r; S.tr.n = n + 1; const h = (S.tr.hist = S.tr.hist || []); if (h.length && h[h.length - 1][0] === iso) h[h.length - 1][1] = r; else h.push([iso, r]); if (h.length > 500) h.splice(0, h.length - 500);
  seen.add(x.id); addFail(x, clean); save(); return { r, d: r - r0 };
}
/** Zgrešene naloge, ki so danes na vrsti za ponovitev. */
export async function dueFails(th, iso = isoOf(), max = 2) { const f = S.fails.filter(q => (!th || q.th === th) && q.due <= iso).slice(0, max), out = []; for (const q of f) { const l = await load(q.th).catch(() => []), x = l.find(z => z.id === q.id); if (x) out.push({ ...x, again: true }); else S.fails = S.fails.filter(z => z !== q); } return out; }

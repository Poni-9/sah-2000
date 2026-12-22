// Naloge so v aplikaciji: 17.467 nalog iz odprte Lichessove zbirke (CC0), razdeljenih po temah in težavnosti.
// Vsaka naloga pride samo enkrat. Datoteka teme: ena vrstica na nalogo, "id,fen,poteze,težavnost"; prva poteza je nasprotnikova.
import { Chess } from './vendor/chess.js';
const cache = {};
export async function bank(theme) {
  if (!cache[theme]) cache[theme] = fetch(`puzzles/${theme}.txt`).then(r => { if (!r.ok) throw new Error(`Nalog ni bilo mogoče naložiti (napaka ${r.status}).`); return r.text(); })
    .then(t => t.split('\n').filter(Boolean).map(l => { const [id, fen, mv, ra] = l.split(','); return { id, fen, mv, rating: +ra }; })).catch(e => { delete cache[theme]; throw e; });
  return cache[theme];
}
export function toPuzzle(x, theme) {
  const c = new Chess(x.fen + ' 0 1'), m = x.mv.split(' '), f = m[0]; c.move({ from: f.slice(0, 2), to: f.slice(2, 4), promotion: f[4] });
  return { id: x.id, rating: x.rating, themes: [theme], sol: m.slice(1), fen: c.fen(), last: f.slice(0, 4) };
}
// Med nerešenimi izbere eno od 12 najbližjih ciljni težavnosti. Če so vse porabljene, vzame najdlje nevideno.
export function choose(list, seen, target, rnd = Math.random) {
  const fresh = list.filter(x => !seen.has(x.id)); if (!fresh.length) { const order = [...seen], inL = new Map(list.map(x => [x.id, x])); return inL.get(order.find(id => inL.has(id))) || list[0]; }
  const near = fresh.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 12); return near[Math.floor(rnd() * near.length)];
}
// Ciljna težavnost sledi tebi: v prvo +20, zgrešena -30.
export const nextTarget = (t, first) => Math.max(500, Math.min(2200, t + (first ? 20 : -30)));

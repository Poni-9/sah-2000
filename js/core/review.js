// Pregled partije: oceni vsako potezo, določi razred, natančnost in razlog. Čista logika nad motorjem.
import { pgnMoves, clocks, tag, isSacrifice, line, pieceCount, VAL, legal } from './chessx.js';
import { evaluate, cancel, LANES } from './engine.js';
import { clamp, avg } from './util.js';

// Možnost za zmago (0–100) iz ocene. Naklon in formula natančnosti sta umerjena na 328 partijah z uradno natančnostjo chess.com (rating 300–1700): povprečno odstopanje 3,6 točke.
export const winPct = cp => 100 / (1 + Math.exp(-0.0042 * clamp(cp, -1500, 1500)));
export const moveAcc = loss => clamp(103.1668 * Math.exp(-0.04354 * loss) - 3.1669, 0, 100);
export function accuracy(losses) { if (losses.length < 3) return null; return Math.round(clamp(2.3573 * avg(losses.map(moveAcc)) - 0.1519 * 100 * losses.filter(l => l < 0.5).length / losses.length - 123.163, 0, 100)); }
export const BAD = ['inacc', 'mistake', 'miss', 'blunder'], BIG = ['mistake', 'miss', 'blunder'], GOODC = ['brill', 'great', 'best', 'exc', 'good', 'book'];
export const classify = (loss, best) => (best ? 'best' : loss < 2 ? 'exc' : loss < 5 ? 'good' : loss < 10 ? 'inacc' : loss < 20 ? 'mistake' : 'blunder');
/** Deli partije: otvoritev (prvih 10 potez), končnica (največ 12 figur), vmes središčnica. */
export const phaseOf = (k, fen) => (k < 20 ? 'o' : pieceCount(fen) <= 12 ? 'e' : 'm');
export const PHASE = { o: ['Otvoritev', 'v otvoritvi'], m: ['Središčnica', 'v središčnici'], e: ['Končnica', 'v končnici'] };

function times(pgn, n) {
  const c = clocks(pgn, n); if (!c) return null; const t = /^(\d+)(?:\+(\d+))?$/.exec(tag(pgn, 'TimeControl')), base = t ? +t[1] : c[0], inc = t && t[2] ? +t[2] : 0;
  return c.map((v, i) => Math.max(0, Math.round(((i < 2 ? base : c[i - 2]) - v + inc) * 10) / 10));
}
let bookP = null; const book = () => (bookP = bookP || import('../../data/book.js').catch(() => ({ inBook: () => false, bookName: () => '' })));
/**
 * Analizira partijo. onProgress({ i, n, stage, ww: [belega možnosti po potezah] }).
 * Vrne { v, moves: [{ n, c, san, u, cp, mt, loss, cls, bu, bs, pv, rp, t, only }], accW, accB, bookN, book }.
 */
export async function analyzePgn(pgn, color, { depth = 12, prio = 0, tag: tg = '', onProgress } = {}) {
  const M = pgnMoves(pgn).slice(0, 300); if (M.length < 6) throw new Error('Partija je prekratka za analizo (manj kot 3 poteze).');
  const { inBook, bookName } = await book(), N = M.length, F = [M[0].before, ...M.map(m => m.fen)], T = times(pgn, N), E = [], ww = [], std = M[0].before.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w');
  let bookN = 0, bookT = ''; while (std && bookN < N && inBook(F[bookN + 1])) { bookN++; bookT = bookName(F[bookN]) || bookT; }
  const go = (i, d, multi = 1, ms = 0) => evaluate(F[i], { depth: d, multi, prio, tag: tg, ms, par: true });
  // Vzporedno, a napredek se sporoča po vrsti.
  const each = async (n, f, step) => { let nx = 0, ok = 0; const got = Array(n).fill(false); await Promise.all(Array.from({ length: LANES }, async () => { while (nx < n) { const i = nx++; await f(i); got[i] = true; while (ok < n && got[ok]) step(ok++); } })); };
  await each(N + 1, async i => { E[i] = await go(i, depth); }, i => { if (i) { const w = winPct(E[i].cp); ww.push(M[i - 1].color === 'w' ? Math.round((100 - w) * 10) / 10 : Math.round(w * 10) / 10); } onProgress?.({ i, n: N, stage: 1, ww, move: i ? M[i - 1] : null }); });
  // Druga najboljša poteza je potrebna samo tam, kjer je bila odigrana najboljša in bi lahko bila edina dobra.
  const two = {}; const cand = M.map((m, i) => i).filter(i => { const a = E[i], b = E[i + 1], m = M[i]; return i >= bookN && a.best === m.uci && winPct(-b.cp) >= 40 && winPct(a.cp) <= 97 && !(m.captured && (VAL[m.captured] >= VAL[m.piece] || (i && M[i - 1].captured && M[i - 1].last[1] === m.last[1]))) && legal(F[i]).length > 1; });
  await each(cand.length, async k => { const r = await go(cand[k], Math.max(8, depth - 2), 2); two[cand[k]] = r.lines[1] ? winPct(r.lines[0].cp) - winPct(r.lines[1].cp) : null; }, () => {});
  const out = [];
  const build = i => {
    const m = M[i], a = E[i], b = E[i + 1], before = a.cp, after = -b.cp, wb = winPct(before), wa = winPct(after), loss = Math.max(0, wb - wa), best = !a.best || a.best === m.uci, prev = out[i - 1];
    let cls = i < bookN && loss < 5 ? 'book' : classify(loss, best); const recapture = m.captured && i && M[i - 1].captured && M[i - 1].last[1] === m.last[1], forced = legal(F[i]).length === 1;
    const only = two[i] ?? 0;
    if ((best || loss < 1) && cls !== 'book' && !forced) { if (wa >= 45 && wb <= 97 && isSacrifice(F[i], m.uci)) cls = 'brill'; else if (only >= 14 && !recapture && wa >= 40 && wb <= 97 && !(m.captured && VAL[m.captured] >= VAL[m.piece])) cls = 'great'; }
    const missMate = before >= 9000 && after < 9000;
    if ((cls === 'mistake' || cls === 'blunder' || (missMate && loss < 10 && cls !== 'best')) && ((prev && BIG.includes(prev.cls) && wa >= 30) || missMate) && wa < 90) cls = 'miss'; else if (missMate && BAD.includes(cls)) cls = 'miss';
    const bad = BAD.includes(cls), sgn = m.color === 'w' ? 1 : -1;
    return { n: Math.floor(i / 2) + 1, c: m.color, san: m.san, u: m.uci, cp: Math.round(after * sgn), mt: b.mate, loss: Math.round(loss * 10) / 10, cls, bu: a.best || '', bs: a.best && !best ? line(F[i], [a.best])[0]?.san || '' : m.san, pv: bad || cls === 'brill' || cls === 'great' ? a.pv.slice(0, 9) : undefined, rp: bad ? b.pv.slice(0, 9) : undefined, mate: before >= 9000 ? Math.round((10000 - before) / 10) : undefined, t: T ? T[i] : null };
  };
  for (let i = 0; i < N; i++) out.push(build(i));
  // Tvoje slabe poteze preveri še globlje, da ne vadiš lažnih napak.
  const key = out.map((m, i) => ({ m, i })).filter(x => (!color || x.m.c === color) && BAD.includes(x.m.cls)).sort((a, b) => b.m.loss - a.m.loss).slice(0, 10), idx = [...new Set(key.flatMap(({ i }) => [i, i + 1]))];
  await each(idx.length, async k => { const i = idx[k], r = await go(i, depth + 2, 1, 600); if (r.depth >= depth) E[i] = r; }, k => onProgress?.({ i: k + 1, n: idx.length, stage: 2, ww })); for (const { i } of key) out[i] = build(i);
  const L = c => out.filter(m => m.c === c).map(m => m.loss);
  return { v: 3, at: Date.now(), depth, moves: out, accW: accuracy(L('w')), accB: accuracy(L('b')), bookN, book: bookT };
}
export const stopAnalysis = tg => cancel(tg);

/** Povzetek za enega igralca. */
export function insight(a, color, fens) {
  const me = a.moves.map((m, i) => ({ ...m, i })).filter(m => m.c === color), bad = me.filter(m => BIG.includes(m.cls)), acc = xs => (xs.length >= 3 ? Math.round(avg(xs.map(m => moveAcc(m.loss)))) : null), timed = me.filter(m => m.t != null), bt = bad.filter(m => m.t != null), ph = {};
  for (const p of ['o', 'm', 'e']) ph[p] = fens ? accuracyPart(me.filter(m => phaseOf(m.i, fens[m.i + 1]) === p)) : null;
  let run = 0, best = 0; for (const m of me) { run = GOODC.includes(m.cls) ? run + 1 : 0; best = Math.max(best, run); }
  return { acc: color === 'w' ? a.accW : a.accB, bad, inacc: me.filter(m => m.cls === 'inacc').length, ph, raw: acc(me), avgT: timed.length ? avg(timed.map(m => m.t)) : null, long: timed.slice().sort((p, q) => q.t - p.t)[0] || null, fast: bt.filter(m => m.t < 5).length, timed: bt.length, streak: best, worst: bad.concat(me.filter(m => m.cls === 'inacc')).sort((p, q) => q.loss - p.loss)[0] || null };
}
const accuracyPart = xs => (xs.length >= 3 ? accuracy(xs.map(m => m.loss)) : null);
// Groba ocena, kot kateri rating si igral (iz natančnosti). Ni meritev.
const EST = [[33, 100], [47, 200], [57, 400], [65, 600], [72, 900], [78, 1250], [84, 1650], [90, 2100], [96, 2600]];
export function estRating(acc) { if (acc == null) return null; if (acc <= EST[0][0]) return EST[0][1]; for (let k = 1; k < EST.length; k++) if (acc <= EST[k][0]) { const [a, r] = EST[k - 1], [b, s] = EST[k]; return Math.round((r + (s - r) * (acc - a) / (b - a)) / 50) * 50; } return 2600; }
export const moveLabel = m => `${m.n}.${m.c === 'b' ? '..' : ''}`;

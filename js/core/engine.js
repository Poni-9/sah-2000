// Računalnik: Stockfish 19 (enak motor kot na chess.com, lažja mreža) v ozadju in »človeški« nasprotnik Maia.
// Ena vrsta z obema prednostma: 2 = uporabnik čaka, 1 = nasprotnikova poteza, 0 = analiza v ozadju. Nujno delo ozadje prekine in to se potem ponovi.
import { Chess } from '../../vendor/chess.js';

const root = new URL('../../', import.meta.url), key = fen => fen.split(' ').slice(0, 4).join(' ');
const q = [], cache = new Map(), put = (k, v) => { cache.set(k, v); if (cache.size > 900) cache.delete(cache.keys().next().value); };
// Na napravah z dovolj jedri tečeta dva računalnika hkrati, zato je analiza partije približno dvakrat hitrejša.
const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2; export const LANES = cores >= 4 ? 2 : 1;
const lanes = [];
class Lane {
  constructor() { this.w = null; this.booting = null; this.cur = null; this.onLine = null; this.opt = {}; }
  start() {
    if (this.booting) return this.booting;
    this.booting = new Promise((res, rej) => {
      const w = (this.w = new Worker(new URL('vendor/stockfish.js', root))); this.opt = {};
      w.onmessage = e => { const l = typeof e.data === 'string' ? e.data : ''; if (l === 'uciok') { w.postMessage('setoption name Hash value 16'); w.postMessage('isready'); } else if (l === 'readyok') res(); else if (this.onLine) this.onLine(l); };
      w.onerror = e => { const err = new Error('Računalnik se ni zagnal: ' + (e.message || 'napaka')), c = this.cur; rej(err); this.kill(); if (c) c.rej(err); };
      w.postMessage('uci');
    });
    this.booting.catch(() => { this.booting = null; }); return this.booting;
  }
  kill() { try { this.w && this.w.terminate(); } catch (e) { /* že ustavljen */ } this.w = null; this.booting = null; this.cur = null; this.onLine = null; }
  set(n, v) { if (this.opt[n] !== v) { this.opt[n] = v; this.w.postMessage(`setoption name ${n} value ${v}`); } }
  async run(j) {
    this.cur = j; try { await this.start(); } catch (e) { this.cur = null; j.rej(e); return pump(); }
    if (j.dead) { this.cur = null; return pump(); }
    const L = []; let depth = 0; this.set('MultiPV', j.multi); this.set('UCI_LimitStrength', !!j.elo); if (j.elo) this.set('UCI_Elo', j.elo);
    this.onLine = l => {
      const m = / depth (\d+) .*?score (cp|mate) (-?\d+)( lowerbound| upperbound)?/.exec(l);
      if (m && !m[4]) { const mp = +(/ multipv (\d+)/.exec(l) || [0, 1])[1] - 1, pv = (/ pv (.+)$/.exec(l) || [0, ''])[1].trim(), n = +m[3]; if (pv || !L[mp]) L[mp] = { cp: m[2] === 'cp' ? n : n > 0 ? 10000 - n * 10 : -10000 - n * 10, mate: m[2] === 'mate' ? n : null, pv: pv ? pv.split(' ') : [] }; if (!mp) { depth = +m[1]; j.onInfo?.(depth, L[0]); } return; }
      if (!l.startsWith('bestmove')) return;
      this.onLine = null; this.cur = null; const best = l.split(' ')[1];
      if (j.dead) { /* preklicano */ } else if (j.cut && depth < j.depth) { j.cut = false; q.unshift(j); } else { const r = { cp: L[0]?.cp ?? 0, mate: L[0]?.mate ?? null, best: best === '(none)' ? null : best, pv: L[0]?.pv || [], lines: L.filter(Boolean), depth }; if (!j.elo) put(j.k, r); j.res(r); }
      pump();
    };
    this.w.postMessage('position fen ' + j.fen); this.w.postMessage(`go depth ${j.depth}${j.ms ? ' movetime ' + j.ms : ''}`);
  }
}
function pump() {
  if (!q.length) return; let bi = 0; for (let i = 1; i < q.length; i++) if (q[i].prio > q[bi].prio) bi = i; const j = q[bi];
  let l = lanes.find(x => !x.cur); if (!l && lanes.length < LANES && (!lanes.length || j.par)) lanes.push((l = new Lane()));
  if (l) { q.splice(bi, 1); l.run(j); if (q.length) pump(); return; }
  // vsi delajo: nujno delo prekine najmanj pomembnega
  const v = lanes.filter(x => x.cur && !x.cur.cut && x.cur.prio < j.prio && x.w).sort((a, b) => a.cur.prio - b.cur.prio)[0]; if (v && !lanes.some(x => x.cur?.cut)) { v.cur.cut = true; v.w.postMessage('stop'); }
}
/** Ocena pozicije z vidika strani na potezi: { cp, mate, best, pv, lines, depth }. Mat je ±(10000 − 10·št. potez). par: sme teči na drugem računalniku. */
export function evaluate(fen, { depth = 12, multi = 1, prio = 2, ms = 0, tag = '', elo = 0, onInfo, par } = {}) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return Promise.resolve({ cp: -10000, mate: 0, best: null, pv: [], lines: [], depth: 99 });
  if (c.isStalemate() || c.isInsufficientMaterial()) return Promise.resolve({ cp: 0, mate: null, best: null, pv: [], lines: [], depth: 99 });
  if (!elo) for (let d = depth; d <= depth + 4; d++) for (let m = multi; m <= 3; m++) { const h = cache.get(`${key(fen)}|${d}|${m}`); if (h) return Promise.resolve(h); }
  return new Promise((res, rej) => { q.push({ fen, depth, multi, prio, ms, tag, elo, onInfo, par, res, rej, k: `${key(fen)}|${depth}|${multi}` }); pump(); });
}
// Prekliče čakajoče delo z oznako (npr. ko zapreš zaslon).
export function cancel(tag) { for (let i = q.length - 1; i >= 0; i--) if (q[i].tag === tag) { q[i].rej(new Error('preklicano')); q.splice(i, 1); } for (const l of lanes) if (l.cur && l.cur.tag === tag && !l.cur.dead) { l.cur.dead = true; l.cur.rej(new Error('preklicano')); l.w?.postMessage('stop'); } }
export const warm = () => { if (!lanes.length) lanes.push(new Lane()); return lanes[0].start().catch(() => {}); };
export const queueSize = () => q.length + lanes.filter(l => l.cur).length;

// ---------- človeški nasprotnik ----------
let mw = null, mid = 0; const wait = new Map();
function maia(msg) {
  if (!mw) { mw = new Worker(new URL('../workers/maia.js', import.meta.url)); mw.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); if (p) e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.v); }; mw.onerror = () => { for (const p of wait.values()) p[1](new Error('Maia ni na voljo')); wait.clear(); mw = null; }; }
  return new Promise((res, rej) => { const id = ++mid; wait.set(id, [res, rej]); mw.postMessage({ id, ...msg }); });
}
// Rating chess.com → katera mreža in kako razpršeno izbira. Umerjeno na izgubo možnosti za zmago v pravih partijah (glej tests/README.md).
export const LEVELS = [[400, 1100, 1.6], [500, 1100, 1.42], [700, 1100, 1.1], [900, 1100, 0.9], [1100, 1300, 0.9], [1300, 1500, 1.0], [1500, 1500, 0.8], [1700, 1700, 0.7], [1900, 1900, 0.6], [2050, 1900, 0.35]];
export function levelOf(r) {
  if (r <= LEVELS[0][0]) return { net: LEVELS[0][1], temp: LEVELS[0][2] + Math.min(0.8, (LEVELS[0][0] - r) / 250) }; const i = LEVELS.findIndex(l => r <= l[0]); if (i < 0) { const z = LEVELS[LEVELS.length - 1]; return { net: z[1], temp: z[2] }; }
  const [ra, na, ta] = LEVELS[i - 1], [rb, nb, tb] = LEVELS[i], t = (r - ra) / (rb - ra); return na === nb ? { net: na, temp: ta + (tb - ta) * t } : t < 0.5 ? { net: na, temp: ta } : { net: nb, temp: tb };
}
/** Verjetnosti človeških potez: [{ uci, san, p }], od najverjetnejše. hist = FEN-i od najnovejšega nazaj (največ 8). */
export async function humanMoves(hist, rating) {
  const c = new Chess(hist[0]), ms = c.moves({ verbose: true }); if (!ms.length) return [];
  const { net, temp } = levelOf(rating), v = await maia({ r: net, fens: hist.slice(0, 8), moves: ms.map(m => m.from + m.to + (m.promotion || '')), castles: ms.map(m => /[kq]/.test(m.flags)) });
  const mx = Math.max(...v), e = v.map(x => Math.exp((x - mx) / temp)), s = e.reduce((a, b) => a + b, 0);
  return ms.map((m, i) => ({ uci: m.from + m.to + (m.promotion || ''), san: m.san, p: e[i] / s })).sort((a, b) => b.p - a.p);
}
/** Poteza nasprotnika na ravni ratinga chess.com. Nad 2000 igra Stockfish z omejeno močjo. */
export async function botMove(hist, rating, rnd = Math.random) {
  if (rating <= 2050) try { const a = await humanMoves(hist, rating); let x = rnd(); for (const m of a) { x -= m.p; if (x <= 0) return m.uci; } if (a.length) return a[0].uci; } catch (e) { /* mreže ni: Stockfish */ }
  return (await evaluate(hist[0], { depth: 12, prio: 1, elo: Math.max(1320, Math.min(3000, rating + 100)) })).best;
}

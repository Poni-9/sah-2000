// Analiza partije s Stockfishem v brskalniku: poišče poteze, kjer si izgubil največ.
import { Chess } from './vendor/chess.js';
import { inBook, bookName } from './book.js';

export { Chess };

// Stockfish 10 pri plitvi globini daje večje številke kot novejše različice, zato je naklon blažji od Lichessovega (0,0037).
const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.0026 * Math.max(-2000, Math.min(2000, cp)))) - 1);

export function cleanPgn(pgn) {
  // chess.com v PGN zapiše ure in ocene v komentarjih; odstranimo jih, da je branje zanesljivo.
  return (pgn || '').replace(/\{[^}]*\}/g, '').replace(/\$\d+/g, '').replace(/\d+\.\.\./g, '').replace(/[ \t]+/g, ' ');
}

export function movesFromPgn(pgn) {
  const c = new Chess();
  c.loadPgn(cleanPgn(pgn));
  const hist = c.history({ verbose: true });
  const hdr = c.header();
  return { moves: hist, startFen: hdr.FEN || null, white: hdr.White || '', black: hdr.Black || '' };
}

class Engine {
  constructor() {
    this.w = new Worker(new URL('./vendor/stockfish.wasm.js', import.meta.url));
    this.waiters = [];
    this.w.onmessage = e => { const line = typeof e.data === 'string' ? e.data : ''; for (const f of this.waiters.slice()) f(line); };
  }
  send(s) { this.w.postMessage(s); }
  until(pred, onLine) {
    return new Promise(res => {
      const f = line => { if (onLine) onLine(line); if (pred(line)) { this.waiters = this.waiters.filter(x => x !== f); res(line); } };
      this.waiters.push(f);
    });
  }
  async init() { this.send('uci'); await this.until(l => l === 'uciok'); this.send('isready'); await this.until(l => l === 'readyok'); }
  // Ocena pozicije z vidika strani na potezi (stotinke kmeta) in najboljša poteza.
  async eval(fen, depth) {
    let cp = 0, pv = '';
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}`);
    const best = await this.until(l => l.startsWith('bestmove'), l => {
      const m = / score (cp|mate) (-?\d+)/.exec(l);
      if (m && !/ (upperbound|lowerbound)/.test(l)) {
        cp = m[1] === 'cp' ? +m[2] : (+m[2] > 0 ? 10000 - +m[2] * 10 : -10000 - +m[2] * 10);
        const p = / pv (.+)$/.exec(l); if (p) pv = p[1];
      }
    });
    return { cp, best: best.split(' ')[1], pv };
  }
  quit() { try { this.w.terminate(); } catch (e) { /* že ustavljen */ } }
}

const CLS = [['book', 'Otvoritev'], ['best', 'Najboljša'], ['great', 'Odlična'], ['good', 'Dobra'], ['inacc', 'Nenatančnost'], ['mistake', 'Napaka'], ['miss', 'Zamujena priložnost'], ['blunder', 'Groba napaka']];
export const CLASS_NAME = Object.fromEntries(CLS);
const classify = (loss, isBest, book) => book ? 'book' : isBest ? 'best' : loss < 2 ? 'great' : loss < 6 ? 'good' : loss < 12 ? 'inacc' : loss < 22 ? 'mistake' : 'blunder';
// Natančnost partije: harmonična sredina natančnosti potez (slabe poteze štejejo močneje). Parametra sta izbrana na 14 partijah z uradno natančnostjo chess.com (povprečno odstopanje 6 točk).
export function gameAccuracy(moves, color) {
  const w = cp => 100 / (1 + Math.exp(-0.0037 * Math.max(-1500, Math.min(1500, cp)))); let prev = w(20), s = 0, n = 0;
  for (const m of moves) { const now = w(m.cp), loss = Math.max(0, m.c === 'w' ? prev - now : now - prev); prev = now; if (m.c !== color) continue; n++; s += 1 / Math.max(10, Math.min(100, 103.1668 * Math.exp(-0.03 * loss) - 3.1669)); }
  return n ? Math.round(n / s) : null;
}
export const moveAcc = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
const BADC = ['inacc', 'mistake', 'miss', 'blunder'];

// Ure iz PGN ([%clk …]) → koliko sekund je igralec porabil za vsako potezo.
function moveTimes(pgn, n) {
  const clk = [], re = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g; let m;
  while ((m = re.exec(pgn || ''))) clk.push(+m[1] * 3600 + +m[2] * 60 + +m[3]);
  if (clk.length < n) return null;
  const tc = /\[TimeControl "(\d+)(?:\+(\d+))?"\]/.exec(pgn || ''), base = tc ? +tc[1] : clk[0], inc = tc && tc[2] ? +tc[2] : 0;
  return clk.slice(0, n).map((c, i) => Math.max(0, Math.round(((i < 2 ? base : clk[i - 2]) - c + inc) * 10) / 10));
}
function sanLine(fen, uciLine, max = 4) {
  const c = new Chess(fen), out = [];
  for (const u of (uciLine || '').split(' ').filter(Boolean).slice(0, max)) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san); } catch (e) { break; } }
  return out;
}

/**
 * Celoten pregled partije: vsaka poteza z oceno, razredom, boljšo potezo in porabljenim časom,
 * natančnost obeh strani in do `top` največjih napak igralca barve `color` ('w' ali 'b').
 * Ključne poteze igralca se na koncu preverijo še enkrat globlje.
 * onProgress(opravljeno, vseh, faza)
 */
export async function reviewGame(pgn, color, { depth = 11, deep = 14, top = 3, onProgress } = {}) {
  const { moves, startFen } = movesFromPgn(pgn);
  if (moves.length < 8) throw new Error('Partija je prekratka za analizo (manj kot 4 poteze).');
  const game = startFen ? new Chess(startFen) : new Chess();
  const fens = [game.fen()];
  for (const m of moves.slice(0, 160)) { game.move(m.san); fens.push(game.fen()); }
  let bookN = 0, bookTitle = ''; while (!startFen && bookN < fens.length - 1 && inBook(fens[bookN + 1])) { bookN++; bookTitle = bookName(fens[bookN]) || bookTitle; }
  const times = moveTimes(pgn, fens.length - 1);
  const eng = new Engine();
  await eng.init();
  const over = fen => { const c = new Chess(fen); return c.isGameOver() ? { cp: c.isCheckmate() ? -10000 : 0, best: null, pv: '' } : null; };
  const evals = [], list = [];
  const build = (i, e0, e1) => {
    const m = moves[i], before = e0.cp, after = -e1.cp; // oboje z vidika igralca na potezi
    const loss = Math.max(0, winPct(before) - winPct(after));
    const bestUci = e0.best, playedUci = m.from + m.to + (m.promotion || '');
    const line = bestUci ? sanLine(fens[i], e0.pv || bestUci, 7) : [];
    const bestSan = line[0] || '';
    let cls = classify(loss, bestUci === playedUci || !bestSan, i < bookN);
    const prev = list[i - 1];
    if (prev && ['mistake', 'blunder', 'miss'].includes(prev.cls) && ['mistake', 'blunder'].includes(cls) && winPct(after) < 75) cls = 'miss';
    return { n: Math.floor(i / 2) + 1, c: m.color, san: m.san, uci: playedUci, fb: fens[i], fa: fens[i + 1], best: bestSan, bu: bestUci || '', loss: Math.round(loss), cls,
      ww: Math.round(m.color === 'w' ? winPct(after) : 100 - winPct(after)), cp: Math.round(m.color === 'w' ? after : -after), t: times ? times[i] : null,
      pv: BADC.includes(cls) ? line : undefined, mt: before >= 9000 ? 1 : undefined, _b: Math.round(before), _a: Math.round(after), _l: (e0.pv || '').split(' ').slice(0, 6).join(' ') };
  };
  try {
    for (let i = 0; i < fens.length; i++) {
      evals.push(over(fens[i]) || await eng.eval(fens[i], depth));
      if (onProgress) onProgress(i + 1, fens.length, 'prvi pregled');
    }
    for (let i = 0; i < fens.length - 1; i++) list.push(build(i, evals[i], evals[i + 1]));
    // globlje preverjanje igralčevih ključnih potez (manj lažnih napak)
    const key = list.map((m, i) => ({ m, i })).filter(x => x.m.c === color && BADC.includes(x.m.cls) && x.m.loss >= 8).sort((a, b) => b.m.loss - a.m.loss).slice(0, 8);
    let k = 0;
    for (const { i } of key) {
      const e0 = over(fens[i]) || await eng.eval(fens[i], deep), e1 = over(fens[i + 1]) || await eng.eval(fens[i + 1], deep);
      evals[i] = { ...e0, _deep: 1 }; list[i] = build(i, e0, e1);
      if (onProgress) onProgress(++k, key.length, 'preverjam ključne poteze');
    }
  } finally { eng.quit(); }

  const found = [], all = [];
  list.forEach((m, i) => {
    if (m.c === color && BADC.includes(m.cls) && m.best) { const f = { ply: i, moveNo: m.n, fen: m.fb, color, played: m.san, best: m.best, bestUci: m.bu, loss: m.loss, before: m._b, after: m._a, line: m._l, cls: m.cls, pv: m.pv, mate: m.mt ? 1 : undefined }; found.push(f); if (m.loss >= 6 || m.mt) all.push(f); }
    delete m._b; delete m._a; delete m._l;
  });
  found.sort((a, b) => b.loss - a.loss);
  return { found: found.slice(0, top).sort((a, b) => a.ply - b.ply), all, moves: list, accW: gameAccuracy(list, 'w'), accB: gameAccuracy(list, 'b'), bookN, bookTitle };
}
export async function findMistakes(pgn, color, opts) { return (await reviewGame(pgn, color, opts)).found; }

// Sprotna ocena poteze, ki jo uporabnik sam poskusi na šahovnici.
let liveEngine = null, queue = Promise.resolve();
const evalCache = new Map();
function liveEval(fen, depth) {
  if (evalCache.has(fen)) return Promise.resolve(evalCache.get(fen));
  const job = queue.then(async () => {
    if (!liveEngine) { liveEngine = new Engine(); await liveEngine.init(); }
    const r = await liveEngine.eval(fen, depth); evalCache.set(fen, r); return r;
  });
  queue = job.catch(() => {});
  return job;
}
export async function tryMove(fenBefore, uci, depth = 12) {
  const c = new Chess(fenBefore), white = c.turn() === 'w';
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  const e0 = await liveEval(fenBefore, depth);
  const e1 = c.isGameOver() ? null : await liveEval(c.fen(), depth);
  const after = c.isCheckmate() ? 10000 : !e1 ? 0 : -e1.cp; // z vidika igralca, ki je potegnil
  const loss = Math.max(0, winPct(e0.cp) - winPct(after));
  const best = sanLine(fenBefore, e0.best || '', 1)[0] || '';
  const same = e0.best && e0.best.slice(0, 4) === uci.slice(0, 4);
  const reply = e1 && e1.best ? { uci: e1.best, san: sanLine(c.fen(), e1.best, 1)[0] || '' } : null;
  return { san: mv.san, fen: c.fen(), loss: Math.round(loss), cls: classify(loss, same, false), best, bestUci: e0.best || '',
    ww: Math.round(white ? winPct(after) : 100 - winPct(after)), cp: Math.round(white ? after : -after), reply, over: c.isGameOver(), mate: c.isCheckmate() };
}

// Poteza »na ravni igralca z ratingom R«: Stockfish z omejeno močjo (Skill Level) in plitvo globino. Približek, ne posnetek pravega igralca.
let lvlEngine = null, lvlSkill = null, lvlQueue = Promise.resolve();
export const skillFor = rating => Math.max(0, Math.min(20, Math.round(((rating || 1200) - 700) / 90)));
export function levelMove(fen, rating) {
  const skill = skillFor(rating), depth = skill < 5 ? 4 : skill < 10 ? 6 : skill < 15 ? 8 : 10;
  const job = lvlQueue.then(async () => {
    if (!lvlEngine) { lvlEngine = new Engine(); await lvlEngine.init(); }
    if (lvlSkill !== skill) { lvlEngine.send(`setoption name Skill Level value ${skill}`); lvlSkill = skill; }
    return (await lvlEngine.eval(fen, depth)).best;
  });
  lvlQueue = job.catch(() => {});
  return job;
}

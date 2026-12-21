// Analiza partije s Stockfishem v brskalniku: poišče poteze, kjer si izgubil največ.
import { Chess } from './vendor/chess.js';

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

const CLS = [['best', 'Najboljša'], ['great', 'Odlična'], ['good', 'Dobra'], ['inacc', 'Nenatančnost'], ['mistake', 'Napaka'], ['blunder', 'Groba napaka']];
export const CLASS_NAME = Object.fromEntries(CLS);
// Plitva analiza v otvoritvi rada pretirava, zato prvih 5 potez vsake strani šteje kot otvoritev, razen če gre za resno napako.
const classify = (loss, isBest, ply) => isBest ? 'best' : ply < 10 && loss < 25 ? 'book' : loss < 2 ? 'great' : loss < 6 ? 'good' : loss < 12 ? 'inacc' : loss < 22 ? 'mistake' : 'blunder';
const moveAcc = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

/**
 * Celoten pregled partije: vsaka poteza z oceno, razredom in boljšo potezo, natančnost obeh strani
 * in do `top` največjih napak igralca barve `color` ('w' ali 'b').
 * onProgress(opravljeno, vseh)
 */
export async function reviewGame(pgn, color, { depth = 11, top = 3, onProgress } = {}) {
  const { moves, startFen } = movesFromPgn(pgn);
  if (moves.length < 8) throw new Error('Partija je prekratka za analizo (manj kot 4 poteze).');
  const game = startFen ? new Chess(startFen) : new Chess();
  const fens = [game.fen()];
  for (const m of moves.slice(0, 160)) { game.move(m.san); fens.push(game.fen()); }
  const eng = new Engine();
  await eng.init();
  const evals = [];
  try {
    for (let i = 0; i < fens.length; i++) {
      const c = new Chess(fens[i]);
      if (c.isGameOver()) { evals.push({ cp: c.isCheckmate() ? -10000 : 0, best: null, pv: '' }); }
      else evals.push(await eng.eval(fens[i], depth));
      if (onProgress) onProgress(i + 1, fens.length);
    }
  } finally { eng.quit(); }

  const list = [], found = [], acc = { w: [], b: [] };
  for (let i = 0; i < fens.length - 1; i++) {
    const m = moves[i];
    const before = evals[i].cp, after = -evals[i + 1].cp; // oboje z vidika igralca na potezi
    const loss = Math.max(0, winPct(before) - winPct(after));
    const bestUci = evals[i].best, playedUci = m.from + m.to + (m.promotion || '');
    let bestSan = '';
    if (bestUci) { try { bestSan = new Chess(fens[i]).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] || undefined }).san; } catch (e) { bestSan = ''; } }
    const cls = classify(loss, bestUci === playedUci || !bestSan, i);
    if (cls !== 'book') acc[m.color].push(moveAcc(loss));
    const wWin = m.color === 'w' ? winPct(after) : 100 - winPct(after);
    list.push({ n: Math.floor(i / 2) + 1, c: m.color, san: m.san, uci: playedUci, fb: fens[i], fa: fens[i + 1], best: bestSan, bu: bestUci || '', loss: Math.round(loss), cls, ww: Math.round(wWin), cp: Math.round(m.color === 'w' ? after : -after) });
    if (m.color === color && ['inacc', 'mistake', 'blunder'].includes(cls) && bestSan)
      found.push({ ply: i, moveNo: Math.floor(i / 2) + 1, fen: fens[i], color, played: m.san, best: bestSan, bestUci, loss: Math.round(loss), before: Math.round(before), after: Math.round(after), line: evals[i].pv.split(' ').slice(0, 6).join(' ') });
  }
  found.sort((a, b) => b.loss - a.loss);
  const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
  return { found: found.slice(0, top).sort((a, b) => a.ply - b.ply), moves: list, accW: avg(acc.w), accB: avg(acc.b) };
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
  const c = new Chess(fenBefore);
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  const e0 = await liveEval(fenBefore, depth);
  const after = c.isCheckmate() ? 10000 : c.isGameOver() ? 0 : -(await liveEval(c.fen(), depth)).cp;
  const loss = Math.max(0, winPct(e0.cp) - winPct(after));
  let best = ''; try { best = new Chess(fenBefore).move({ from: e0.best.slice(0, 2), to: e0.best.slice(2, 4), promotion: e0.best[4] || undefined }).san; } catch (e) { best = ''; }
  const same = e0.best && e0.best.slice(0, 4) === uci.slice(0, 4);
  return { san: mv.san, fen: c.fen(), loss: Math.round(loss), cls: classify(loss, same, 99), best, bestUci: e0.best || '' };
}

export function fenBoard(fen) {
  const rows = fen.split(' ')[0].split('/'), out = [];
  for (const r of rows) { const row = []; for (const ch of r) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) row.push(''); else row.push(ch); } out.push(row); }
  return out; // out[0] je 8. vrsta
}

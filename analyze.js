// Analiza partije s Stockfishem v brskalniku: poišče poteze, kjer si izgubil največ.
import { Chess } from './vendor/chess.js';

export { Chess };

const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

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

/**
 * Vrne do `top` največjih napak igralca barve `color` ('w' ali 'b').
 * onProgress(opravljeno, vseh)
 */
export async function findMistakes(pgn, color, { depth = 11, top = 3, onProgress } = {}) {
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

  const found = [];
  for (let i = 4; i < fens.length - 1; i++) {
    const m = moves[i];
    if (m.color !== color) continue;
    const before = evals[i].cp, after = -evals[i + 1].cp; // oboje z vidika igralca
    const loss = winPct(before) - winPct(after);
    const bestUci = evals[i].best;
    const playedUci = m.from + m.to + (m.promotion || '');
    if (!bestUci || bestUci === playedUci || loss < 8) continue;
    const c = new Chess(fens[i]);
    let bestSan = bestUci;
    try { bestSan = c.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] || undefined }).san; } catch (e) { continue; }
    found.push({ ply: i, moveNo: Math.floor(i / 2) + 1, fen: fens[i], color, played: m.san, best: bestSan, bestUci,
      loss: Math.round(loss), before: Math.round(before), after: Math.round(after), line: evals[i].pv.split(' ').slice(0, 6).join(' ') });
  }
  found.sort((a, b) => b.loss - a.loss);
  return found.slice(0, top).sort((a, b) => a.ply - b.ply);
}

export function fenBoard(fen) {
  const rows = fen.split(' ')[0].split('/'), out = [];
  for (const r of rows) { const row = []; for (const ch of r) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) row.push(''); else row.push(ch); } out.push(row); }
  return out; // out[0] je 8. vrsta
}

// Hitre šahovske pomožne funkcije nad chess.js (zakonite poteze brez dragih opisov, igranje po UCI, material).
import { Chess } from '../../vendor/chess.js';
export { Chess };
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const F = 'abcdefgh', sq = i => F[i & 15] + (8 - (i >> 4));
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const turnOf = fen => fen.split(' ')[1];
export const other = c => (c === 'w' ? 'b' : 'w');
const asChess = x => (typeof x === 'string' ? new Chess(x) : x);
/** Zakonite poteze: { from, to, piece, captured, promotion, uci, castle }. Približno 50-krat hitreje kot moves({ verbose }). */
export function legal(x) { return asChess(x)._moves({ legal: true }).map(m => { const from = sq(m.from), to = sq(m.to); return { from, to, piece: m.piece, captured: m.captured, promotion: m.promotion, castle: m.flags & 32 ? 'k' : m.flags & 64 ? 'q' : '', uci: from + to + (m.promotion || '') }; }); }
const dc = new Map();
export function dests(fen) { let d = dc.get(fen); if (!d) { d = new Map(); for (const m of legal(fen)) { const a = d.get(m.from); if (!a) d.set(m.from, [m.to]); else if (!a.includes(m.to)) a.push(m.to); } dc.set(fen, d); if (dc.size > 60) dc.delete(dc.keys().next().value); } return d; }
export const sqs = uci => [uci.slice(0, 2), uci.slice(2, 4)];
/** Odigra potezo (UCI) in vrne { uci, san, fen, last, piece, captured, promotion, castle, color, check, mate, over } ali null. */
/** Enoten zapis poteze za vso aplikacijo (rokada, promocija, šah in mat so vedno zraven). */
const norm = m => ({ uci: m.from + m.to + (m.promotion || ''), san: m.san, before: m.before, fen: m.after, last: [m.from, m.to], piece: m.piece, captured: m.captured, promotion: m.promotion, castle: m.flags.includes('k') ? 'k' : m.flags.includes('q') ? 'q' : '', color: m.color, check: /[+#]/.test(m.san), mate: m.san.includes('#') });
export function play(fen, uci) {
  const c = asChess(fen); let m; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch (e) { return null; }
  return { ...norm(m), over: c.isGameOver() };
}
export function sanUci(fen, san) { try { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion || ''); } catch (e) { return ''; } }
/** Niz potez (UCI ali SAN) → odigrane poteze; ustavi se pri prvi nezakoniti. */
export function line(fen, list, max = 99) { const out = []; let f = fen; for (const x of (list || []).slice(0, max)) { const u = /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(x) ? x : sanUci(f, x), m = u && play(f, u); if (!m) break; out.push(m); f = m.fen; } return out; }
export function material(fen) { let w = 0, b = 0; for (const ch of fen.split(' ')[0]) { const v = VAL[ch.toLowerCase()]; if (v) { if (ch === ch.toLowerCase()) b += v; else w += v; } } return { w, b, diff: w - b }; }
/** Pojedene figure: { w: kaj je vzel beli, b: …, diff } */
export function taken(fen) { const init = { q: 1, r: 2, b: 2, n: 2, p: 8 }, n = { w: {}, b: {} }; for (const ch of fen.split(' ')[0]) { const t = ch.toLowerCase(); if (init[t]) { const c = ch === t ? 'b' : 'w'; n[c][t] = (n[c][t] || 0) + 1; } } const lost = c => Object.keys(init).flatMap(t => Array(Math.max(0, init[t] - (n[c][t] || 0))).fill(t)); return { w: lost('b'), b: lost('w'), diff: material(fen).diff }; }
export const pieceCount = fen => (fen.split(' ')[0].match(/[a-zA-Z]/g) || []).length;
export function passTurn(fen) { const p = fen.split(' '); p[1] = other(p[1]); p[3] = '-'; return p.join(' '); }
/** Razlog konca partije z vidika pravil. */
export function endReason(x) { const c = asChess(x); return c.isCheckmate() ? 'mat' : c.isStalemate() ? 'pat' : c.isInsufficientMaterial() ? 'premalo materiala' : c.isThreefoldRepetition() ? 'trikratna ponovitev' : c.isDrawByFiftyMoves?.() ? 'pravilo 50 potez' : ''; }
const ix = s => (8 - +s[1]) * 16 + s.charCodeAt(0) - 97;
function swapC(c, to) { let b = null; for (const m of c._moves({ legal: true })) if (m.to === to && m.captured && m.captured !== 'k' && (!m.promotion || m.promotion === 'q') && (!b || (VAL[m.piece] || 100) < (VAL[b.piece] || 100))) b = m; if (!b) return 0; c._makeMove(b); const r = Math.max(0, VAL[b.captured] + (b.promotion ? 8 : 0) - swapC(c, to)); c._undoMove(); return r; }
/** Statična menjava na polju: koliko dobi stran na potezi, če začne jemati z najcenejšo figuro (točke). */
export const swap = (fen, to) => swapC(new Chess(fen), ix(to));
/** Največja takojšnja grožnja strani na potezi: { mate, uci } ali { gain, uci } ali null. Hitro: brez zapisa potez. */
export function bestShot(fen) {
  const c = new Chess(fen); let best = null; const uci = m => sq(m.from) + sq(m.to) + (m.promotion || '');
  for (const m of c._moves({ legal: true })) { if (m.promotion && m.promotion !== 'q') continue; c._makeMove(m); if (c.isCheck() && !c._moves({ legal: true }).length) { c._undoMove(); return { mate: true, uci: uci(m), gain: 99 }; } if (m.captured && m.captured !== 'k') { const g = VAL[m.captured] - swapC(c, m.to); if (g >= 1 && (!best || g > best.gain)) best = { gain: g, uci: uci(m) }; } c._undoMove(); }
  return best;
}
/** Kaj konkretno jemanje prinese po najboljšem odgovoru na istem polju. */
export const captureGain = (fen, uci) => { const n = play(fen, uci); return n && n.captured ? VAL[n.captured] - swap(n.fen, n.last[1]) : 0; };
export function cleanPgn(p) { return (p || '').replace(/\{[^}]*\}/g, '').replace(/\$\d+/g, '').replace(/\d+\.\.\./g, '').replace(/[ \t]+/g, ' '); }
export const tag = (pgn, n) => (new RegExp(`\\[${n} "([^"]*)"\\]`).exec(pgn || '') || [0, ''])[1];
/** Vse poteze partije iz PGN: [{ uci, san, fen (po potezi), before, color, … }] */
export function pgnMoves(pgn) { const c = new Chess(); c.loadPgn(cleanPgn(pgn)); return c.history({ verbose: true }).map(norm); }
export function clocks(pgn, n) { const out = [], re = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g; let m; while ((m = re.exec(pgn || ''))) out.push(+m[1] * 3600 + +m[2] * 60 + +m[3]); return out.length >= n ? out.slice(0, n) : null; }
/** Žrtev: figura po potezi stoji tam, kjer jo nasprotnik lahko vzame z dobičkom vsaj 2 točk, in v zameno nismo dobili enako. */
export function isSacrifice(fen, uci) { const m = play(fen, uci); if (!m || m.piece === 'p' || m.piece === 'k' || m.promotion || m.over) return false; const got = m.captured ? VAL[m.captured] : 0; return swap(m.fen, m.last[1]) - got >= 2; }

// Šahovnica (chessground, enaka kot na Lichessu): prave figure, vlečenje, puščice, animacije.
import { Chessground } from './vendor/chessground.js';
import { Chess } from './vendor/chess.js';

export function dests(fen) {
  const map = new Map();
  for (const m of new Chess(fen).moves({ verbose: true })) { if (!map.has(m.from)) map.set(m.from, []); map.get(m.from).push(m.to); }
  return map;
}
export const turn = fen => (fen.split(' ')[1] === 'b' ? 'black' : 'white');
export const inCheck = fen => { try { return new Chess(fen).isCheck(); } catch (e) { return false; } };
// Poteza z vlečenjem: kmet na zadnji vrsti postane dama.
export function toUci(fen, orig, dest) {
  const p = new Chess(fen).get(orig);
  return orig + dest + (p && p.type === 'p' && (dest[1] === '8' || dest[1] === '1') ? 'q' : '');
}

export function makeBoard(el, { fen, orientation }) {
  return Chessground(el, {
    fen, orientation, coordinates: globalThis.SAH_COORDS !== false, turnColor: turn(fen),
    animation: { enabled: true, duration: 260 },
    highlight: { lastMove: true, check: true },
    movable: { free: false, color: undefined, dests: new Map(), showDests: true },
    premovable: { enabled: false }, draggable: { enabled: true, showGhost: true }, selectable: { enabled: true },
    drawable: { enabled: false, visible: true },
  });
}
// Postavi pozicijo; `move` = funkcija(orig, dest), če sme uporabnik potegniti potezo.
export function show(cg, fen, { last, shapes = [], move, tint, jump } = {}) {
  // skok čez več potez: brez animacije, da figure ne letijo križem po šahovnici
  if (jump) cg.set({ animation: { enabled: false } });
  cg.set({
    fen, turnColor: turn(fen), lastMove: last || undefined, check: inCheck(fen),
    highlight: { lastMove: true, check: true, custom: new Map(tint && last ? [[last[0], 'c-' + tint], [last[1], 'c-' + tint]] : []) },
    movable: { free: false, color: move ? turn(fen) : undefined, dests: move ? dests(fen) : new Map(), showDests: true, events: { after: move || (() => {}) } },
  });
  cg.setAutoShapes(shapes);
  if (jump) cg.set({ animation: { enabled: true } });
}
export const arrow = (uci, brush) => ({ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush });
export const badge = (sq, text, fill) => ({ orig: sq, label: { text, fill } });
// Pozicije vzdolž variante (SAN poteze), za predvajanje na šahovnici.
export function lineFens(fen, sans) {
  const c = new Chess(fen), out = [];
  for (const s of sans || []) { try { const m = c.move(s); out.push({ fen: c.fen(), last: [m.from, m.to], san: m.san }); } catch (e) { break; } }
  return out;
}
export const circle = (sq, brush) => ({ orig: sq, brush });
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
// Žrtev: figura (ne kmet) po potezi stoji tam, kjer jo nasprotnik lahko vzame z manj vredno figuro ali je nebranjena, in sama ni vzela skoraj enako vrednega.
export function isSacrifice(fenBefore, uci) {
  try {
    const c = new Chess(fenBefore), mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    if (!mv || mv.piece === 'p' || mv.piece === 'k' || mv.promotion || c.isGameOver()) return false;
    const v = VAL[mv.piece], got = mv.captured ? VAL[mv.captured] : 0; if (v - got < 2) return false;
    const caps = c.moves({ verbose: true }).filter(x => x.to === mv.to && x.captured); if (!caps.length) return false;
    const cheapest = Math.min(...caps.map(x => VAL[x.piece] || 10));
    return cheapest < v || c.attackers(mv.to, mv.color).length === 0;
  } catch (e) { return false; }
}
// Pojedene figure in razlika v materialu: { w: [figure, ki jih je vzel beli], b: [...], diff: beli − črni }.
export function material(fen) {
  const init = { q: 1, r: 2, b: 2, n: 2, p: 8 }, cnt = { w: {}, b: {} };
  for (const ch of fen.split(' ')[0]) { const t = ch.toLowerCase(); if (init[t] != null) { const col = ch === t ? 'b' : 'w'; cnt[col][t] = (cnt[col][t] || 0) + 1; } }
  const lost = col => Object.keys(init).flatMap(t => Array(Math.max(0, init[t] - (cnt[col][t] || 0))).fill(t));
  const sum = col => Object.keys(init).reduce((a, t) => a + (cnt[col][t] || 0) * VAL[t], 0);
  return { w: lost('b'), b: lost('w'), diff: sum('w') - sum('b') };
}
// Preostali čas na uri po vsaki potezi (sekunde), če ga PGN ima.
export function clocks(pgn, n) {
  const out = [], re = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g; let m;
  while ((m = re.exec(pgn || ''))) out.push(+m[1] * 3600 + +m[2] * 60 + +m[3]);
  return out.length >= n ? out.slice(0, n) : null;
}

export { Chess as ChessLib };

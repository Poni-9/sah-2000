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
    fen, orientation, coordinates: true, turnColor: turn(fen),
    animation: { enabled: true, duration: 220 },
    highlight: { lastMove: true, check: true },
    movable: { free: false, color: undefined, dests: new Map(), showDests: true },
    premovable: { enabled: false }, draggable: { enabled: true, showGhost: true }, selectable: { enabled: true },
    drawable: { enabled: false, visible: true },
  });
}
// Postavi pozicijo; `move` = funkcija(orig, dest), če sme uporabnik potegniti potezo.
export function show(cg, fen, { last, shapes = [], move } = {}) {
  cg.set({
    fen, turnColor: turn(fen), lastMove: last || undefined, check: inCheck(fen),
    movable: { free: false, color: move ? turn(fen) : undefined, dests: move ? dests(fen) : new Map(), showDests: true, events: { after: move || (() => {}) } },
  });
  cg.setAutoShapes(shapes);
}
export const arrow = (uci, brush) => ({ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush });
export const badge = (sq, text, fill) => ({ orig: sq, label: { text, fill } });
// Pozicije vzdolž variante (SAN poteze), za predvajanje na šahovnici.
export function lineFens(fen, sans) {
  const c = new Chess(fen), out = [];
  for (const s of sans || []) { try { const m = c.move(s); out.push({ fen: c.fen(), last: [m.from, m.to], san: m.san }); } catch (e) { break; } }
  return out;
}

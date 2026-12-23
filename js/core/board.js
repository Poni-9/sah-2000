// Ena šahovnica za vso aplikacijo: chessground + izbira promocije, oznake potez, povratne informacije. Velikosti nikoli ne spremeni sama.
import { Chessground } from '../../vendor/chessground.js';
import { dests, legal, play, START, turnOf, Chess } from './chessx.js';
import { S } from './store.js';
import { calm } from './ui.js';

const long = c => (c === 'w' ? 'white' : 'black');
const BR = { green: '#5fa83c', red: '#d8483c', blue: '#3f8fe0', yellow: '#e2b23a', gray: '#8d939c' };
export const MARKS = { brill: ['!!', '#1f9e98'], great: ['!', '#4a86bd'], best: ['★', '#5fa83c'], exc: ['✓', '#5fa83c'], good: ['✓', '#6f9a5a'], book: ['▤', '#a08364'], inacc: ['?!', '#d9a92b'], mistake: ['?', '#e2822c'], miss: ['✗', '#cf5a86'], blunder: ['??', '#d1423a'], ok: ['✓', '#5fa83c'], no: ['✗', '#d1423a'], hint: ['?', '#3f8fe0'], trap: ['!?', '#8a63d2'] };
export const arrow = (uci, brush = 'green') => ({ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush });
export const ring = (sq, brush = 'green') => ({ orig: sq, brush });

/** Majhna nepremična šahovnica za sezname (brez chessgrounda). */
export function mini(fen, orient = 'w', last = '') {
  const w = orient === 'w', at = (f, r) => `left:${(w ? f : 7 - f) * 12.5}%;top:${(w ? 7 - r : r) * 12.5}%`; let h = ''; const sq = q => at(q.charCodeAt(0) - 97, +q[1] - 1); if (last) h += `<u style="${sq(last.slice(0, 2))}"></u><u style="${sq(last.slice(2, 4))}"></u>`;
  fen.split(' ')[0].split('/').forEach((row, i) => { let c = 0; for (const ch of row) { if (ch >= '1' && ch <= '8') { c += +ch; continue; } h += `<i class="pc ${ch === ch.toLowerCase() ? 'b' : 'w'}${ch.toLowerCase()}" style="${at(c, 7 - i)}"></i>`; c++; } }); return `<span class="mb" aria-hidden="true">${h}</span>`;
}
/** Druga poteza namesto pravkar odigrane: prikazano polje → { o: izvorno polje, d: cilji }. Premaknjena figura stoji že na novem polju, zato jo primeš tam. */
export function altMoves({ fen, last, castle }) {
  const map = new Map(), r = last[0][1], rook = castle === 'k' ? { ['h' + r]: 'f' + r } : castle === 'q' ? { ['a' + r]: 'd' + r } : {};
  for (const m of legal(fen)) { const at = m.from === last[0] ? last[1] : rook[m.from] || m.from; if (at === m.to) continue; const x = map.get(at) || { o: m.from, d: [] }; if (!x.d.includes(m.to)) x.d.push(m.to); map.set(at, x); } return map;
}
export function createBoard(el, { orient = 'w', fen = START } = {}) {
  el.classList.add('cgb'); const host = document.createElement('div'); host.className = 'cgh'; const ov = document.createElement('div'); ov.className = 'ovl'; el.append(host, ov);
  let curFen = fen, cb = null, side = orient, gone = false, alt = null;
  const cg = Chessground(host, {
    fen, orientation: long(orient), coordinates: S.coords !== false, turnColor: long(turnOf(fen)), animation: { enabled: !calm(), duration: 190 }, highlight: { lastMove: true, check: true },
    movable: { free: false, color: undefined, dests: new Map(), showDests: true }, premovable: { enabled: false }, draggable: { enabled: true, showGhost: true, distance: 4 }, selectable: { enabled: true },
    drawable: { enabled: false, visible: true, brushes: Object.fromEntries(Object.entries(BR).map(([k, color]) => [k, { key: k, color, opacity: 0.92, lineWidth: 11 }])) },
  });
  // po premiku ali povečavi strani mora šahovnica na novo izmeriti, kje je
  const fresh = () => cg.state.dom.bounds.clear(); for (const t of ['pointerdown', 'touchstart', 'mousedown']) host.addEventListener(t, fresh, { capture: true, passive: true });
  const xy = q => { const f = q.charCodeAt(0) - 97, r = +q[1] - 1; return side === 'w' ? [f, 7 - r] : [7 - f, r]; };
  const drawMarks = list => { ov.textContent = ''; for (const m of list || []) { const k = MARKS[m.k]; if (!k) continue; const [x, y] = xy(m.sq), e = document.createElement('i'); e.className = `mrk${m.quiet ? '' : ' pop'}`; e.style.cssText = `left:${(x + 1) * 12.5}%;top:${y * 12.5}%;background:${k[1]}`; if (x === 7) e.classList.add('edge'); if (y === 0) e.classList.add('top'); e.textContent = k[0]; ov.append(e); } };
  let marks = [];
  const promote = (color, sq) => new Promise(res => {
    const [x, y] = xy(sq), box = document.createElement('div'); box.className = 'promo'; const down = y === 0;
    box.innerHTML = `<div style="left:${x * 12.5}%;${down ? 'top:0' : 'bottom:0'}">${['q', 'n', 'r', 'b'].map(p => `<button type="button" data-p="${p}" aria-label="${{ q: 'Dama', n: 'Skakač', r: 'Trdnjava', b: 'Lovec' }[p]}"><span class="pc ${color}${p}"></span></button>`).join('')}</div>`;
    box.addEventListener('click', e => { const b = e.target.closest('[data-p]'); box.remove(); res(b ? b.dataset.p : null); }); el.append(box);
  });
  const after = async (orig, dest) => {
    const x = alt?.map.get(orig), f = x ? alt.fen : curFen, h = cb; if (!h) return; let uci = (x ? x.o : orig) + dest;
    if (/[18]/.test(dest[1]) && play(f, uci)?.promotion) { const k = await promote(turnOf(f), dest); if (gone) return; if (!k) { api.set(curFen, { ...lastOpt, jump: true }); return; } uci += k; }
    h(uci, play(f, uci), !!x);
  };
  let lastOpt = {};
  const api = {
    cg, el, get fen() { return curFen; }, get live() { return !!cb; }, get orient() { return side; },
    /** last: 'e2e4' ali [od, do]; shapes: puščice; marks: [{ sq, k }]; tint: razred barve zadnje poteze; move: f(uci, odigrana, namesto); alt: { fen, last, castle } zadnje poteze, ki jo lahko zamenjaš z drugo; jump: brez animacije */
    set(f, o = {}) {
      if (gone) return; curFen = f; cb = o.move || null; lastOpt = o; const t = turnOf(f), last = !o.last || !o.last.length ? undefined : typeof o.last === 'string' ? [o.last.slice(0, 2), o.last.slice(2, 4)] : o.last, who = !o.move ? undefined : o.alt ? 'both' : long(t); alt = o.move && o.alt ? { fen: o.alt.fen, map: altMoves(o.alt) } : null;
      if (o.jump) cg.set({ animation: { enabled: false } });
      let chk = false; if (!o.noCheck) { try { chk = new Chess(f).isCheck(); } catch (e) { chk = false; } }
      cg.cancelMove();
      cg.set({ fen: f, turnColor: long(t), lastMove: last, check: chk ? long(t) : false, selected: undefined, highlight: { lastMove: true, check: true, custom: new Map(o.tint && last ? last.map(q => [q, 'c-' + o.tint]) : []) },
        movable: { free: false, color: who, dests: !o.move ? new Map() : o.only ? new Map([...dests(f)].filter(([k]) => o.only.includes(k))) : alt ? new Map([...dests(f), ...[...alt.map].map(([k, x]) => [k, x.d])]) : dests(f), showDests: true, events: { after: o.move ? after : undefined } } });
      cg.setAutoShapes(o.shapes || []); marks = o.marks || []; drawMarks(marks);
      if (o.jump) requestAnimationFrame(() => { if (!gone) cg.set({ animation: { enabled: !calm() } }); });
    },
    /** Klik na polje (ne na potezo): f(polje); vrne funkcijo za odjavo. */
    pick(f) { const h = e => { const r = host.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); if (x < 0 || x > 7 || y < 0 || y > 7) return; e.preventDefault(); f('abcdefgh'[side === 'w' ? x : 7 - x] + (side === 'w' ? 8 - y : y + 1)); }; host.addEventListener('pointerdown', h); return () => host.removeEventListener('pointerdown', h); },
    shapes(list) { cg.setAutoShapes(list || []); }, marks(list) { marks = list || []; drawMarks(marks); },
    turn(c) { if (c === side) return; side = c; cg.set({ orientation: long(c) }); drawMarks(marks.map(m => ({ ...m, quiet: 1 }))); }, flip() { api.turn(side === 'w' ? 'b' : 'w'); },
    good() { if (!calm()) el.animate([{ boxShadow: '0 0 0 0 rgba(110,180,70,.75)' }, { boxShadow: '0 0 0 14px rgba(110,180,70,0)' }], { duration: 480, easing: 'ease-out' }); },
    bad() { if (!calm()) host.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 300, easing: 'ease-out' }); },
    redraw() { fresh(); cg.redrawAll(); }, destroy() { gone = true; cb = null; try { cg.destroy(); } catch (e) { /* že odstranjena */ } },
  };
  if (globalThis.sahTest) globalThis.sahTest.board = api; api.set(fen, {}); return api;
}

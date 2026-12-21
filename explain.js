// Razlaga poteze brez AI: iz pozicije in variante izpelje, kaj poteza konkretno naredi.
import { Chess } from './vendor/chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ACC = { p: 'kmeta', n: 'skakača', b: 'lovca', r: 'trdnjavo', q: 'damo', k: 'kralja' };
const NOM = { p: 'kmet', n: 'skakač', b: 'lovec', r: 'trdnjava', q: 'dama', k: 'kralj' };
const other = c => (c === 'w' ? 'b' : 'w');
function material(c) { let w = 0, b = 0; for (const row of c.board()) for (const p of row) if (p) { if (p.color === 'w') w += VAL[p.type]; else b += VAL[p.type]; } return { w, b }; }
// Nasprotnikove figure, ki jih figura na polju `sq` napada (pozicija po potezi, na potezi bi bil spet isti igralec).
function attacksFrom(fen, sq, color) {
  const p = fen.split(' '); p[1] = color; p[3] = '-';
  try { return new Chess(p.join(' ')).moves({ square: sq, verbose: true }).filter(m => m.captured).map(m => ({ sq: m.to, type: m.captured })); } catch (e) { return []; }
}
const pts = n => `${n} ${n === 1 ? 'točko' : n === 2 ? 'točki' : n <= 4 ? 'točke' : 'točk'}`;
const listAcc = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' in ' + a[a.length - 1];

export function whyBest(fen, bestUci, pv) {
  const c = new Chess(fen), me = c.turn(), opp = other(me), out = [], before = material(c);
  const from = bestUci.slice(0, 2), to = bestUci.slice(2, 4), piece = c.get(from);
  if (!piece) return ['Računalnik to potezo oceni najvišje.'];
  const wasAttacked = c.isAttacked(from, opp), moveNo = +fen.split(' ')[5] || 1;
  let mv; try { mv = c.move({ from, to, promotion: bestUci[4] || undefined }); } catch (e) { return ['Računalnik to potezo oceni najvišje.']; }
  if (c.isCheckmate()) return ['Mat: nasprotnikov kralj je v šahu in nima več poteze.'];
  if (mv.captured) out.push(`Vzame ${ACC[mv.captured]}${VAL[mv.captured] > VAL[piece.type] ? ', ki je vreden več od figure, s katero jemlješ' : !c.isAttacked(to, opp) ? ', ki ni branjen, torej zastonj' : ''}.`);
  if (mv.promotion) out.push('Kmet pride do zadnje vrste in postane dama.');
  if (mv.flags.includes('k') || mv.flags.includes('q')) out.push('Rokada spravi kralja na varno in aktivira trdnjavo.');
  if (c.isCheck()) out.push('Daje šah, zato nasprotnik nima časa za svoj načrt.');
  const hits = attacksFrom(c.fen(), to, me).filter(h => h.type !== 'k' && (VAL[h.type] > VAL[piece.type] || !c.isAttacked(h.sq, opp)));
  if (hits.length >= 2) out.push(`Hkrati napade ${listAcc(hits.slice(0, 3).map(h => ACC[h.type]))}: nasprotnik lahko reši samo eno (vilice).`);
  else if (hits.length === 1 && c.isCheck()) out.push(`S šahom hkrati napade ${ACC[hits[0].type]}: po umiku kralja jo pobereš.`);
  else if (hits.length === 1) out.push(`Napade ${ACC[hits[0].type]}${c.isAttacked(hits[0].sq, opp) ? ', ki je vreden več od tvoje figure' : ', ki ni branjen'}.`);
  if (wasAttacked && !mv.captured && !c.isAttacked(to, opp)) out.push(`Umakne napadeno figuro (${NOM[piece.type]}) na varno polje.`);
  if (pv && pv.length >= 2) {
    const c2 = new Chess(fen); let ok = 0;
    for (const s of pv.slice(0, 5)) { try { c2.move(s); ok++; } catch (e) { break; } }
    const after = material(c2), gain = me === 'w' ? (after.w - after.b) - (before.w - before.b) : (after.b - after.w) - (before.b - before.w);
    if (c2.isCheckmate()) out.push(`Varianta ${pv.slice(0, ok).join(' ')} se konča z matom.`);
    else if (ok >= 2 && gain >= 1) out.push(`Po nadaljevanju ${pv.slice(0, ok).join(' ')} imaš ${pts(gain)} materiala več kot prej.`);
  }
  if (!out.length) {
    if (moveNo <= 12 && (piece.type === 'n' || piece.type === 'b') && (from[1] === '1' || from[1] === '8')) out.push(`Razvije figuro (${NOM[piece.type]}) z začetnega polja v igro.`);
    else if (moveNo <= 12 && piece.type === 'p' && 'de'.includes(to[0]) && '45'.includes(to[1])) out.push('Zasede center s kmetom in odpre pot figuram.');
    else if (piece.type === 'r' && !c.board().some(row => row.some(p => p && p.type === 'p' && p.square[0] === to[0]))) out.push('Postavi trdnjavo na odprto linijo.');
    out.push('Takojšnjega dobička ni: poteza izboljša postavitev in po oceni računalnika ohrani največ možnosti. Poglej nadaljevanje.');
  }
  return out;
}

export function whyBad(fen, playedUci) {
  const c = new Chess(fen), me = c.turn(), opp = other(me);
  let mv; try { mv = c.move({ from: playedUci.slice(0, 2), to: playedUci.slice(2, 4), promotion: playedUci[4] || undefined }); } catch (e) { return []; }
  const replies = c.moves({ verbose: true }), out = [];
  for (const r of replies) { const t = new Chess(c.fen()); t.move(r.san); if (t.isCheckmate()) return [`Dovoli mat v eni potezi: ${r.san}.`]; }
  const wins = replies.filter(r => r.captured).map(r => { const t = new Chess(c.fen()); t.move(r.san); const recapture = t.isAttacked(r.to, me); return { r, net: VAL[r.captured] - (recapture ? VAL[r.piece] : 0) }; }).filter(x => x.net >= 1).sort((a, b) => b.net - a.net)[0];
  if (wins) out.push(`Po njej nasprotnik z ${wins.r.san} vzame ${ACC[wins.r.captured]}${wins.r.to === mv.to ? ' (figuro, ki si jo pravkar premaknil)' : ''} in je ${pts(wins.net)} materiala na boljšem.`);
  return out;
}

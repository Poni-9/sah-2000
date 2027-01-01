// Pozicijske razlage: kaj poteza naredi, ko ni takojšnjega dobička. Vsaka trditev je preverjena na šahovnici ali v računalnikovi varianti.
import { Chess, legal, passTurn, turnOf, other, VAL, swap, material, pieceCount, bestShot } from './chessx.js';

const NOM = { p: 'kmet', n: 'skakač', b: 'lovec', r: 'trdnjava', q: 'dama', k: 'kralj' }, ACC = { p: 'kmeta', n: 'skakača', b: 'lovca', r: 'trdnjavo', q: 'damo', k: 'kralja' }, FEM = { r: 1, q: 1 }, cap = s => s[0].toUpperCase() + s.slice(1);
const fx = q => q.charCodeAt(0) - 97, ry = q => +q[1] - 1;
export function pcs(fen) { const o = []; fen.split(' ')[0].split('/').forEach((row, i) => { let c = 0; for (const ch of row) { if (ch >= '1' && ch <= '8') { c += +ch; continue; } o.push({ sq: 'abcdefgh'[c] + (8 - i), t: ch.toLowerCase(), c: ch === ch.toLowerCase() ? 'b' : 'w' }); c++; } }); return o; }
/** Kmečka struktura ene barve: dvojni, osamljeni in prosti kmetje. */
export function pawns(P, c) {
  const me = P.filter(p => p.t === 'p' && p.c === c), op = P.filter(p => p.t === 'p' && p.c !== c), cnt = Array(8).fill(0); for (const p of me) cnt[fx(p.sq)]++; const fwd = (a, b) => (c === 'w' ? ry(b) > ry(a) : ry(b) < ry(a));
  return { dbl: cnt.map((n, i) => (n > 1 ? 'abcdefgh'[i] : '')).filter(Boolean), iso: me.filter(p => !cnt[fx(p.sq) - 1] && !cnt[fx(p.sq) + 1]).map(p => p.sq), pass: me.filter(p => !op.some(q => Math.abs(fx(q.sq) - fx(p.sq)) <= 1 && fwd(p.sq, q.sq))).map(p => p.sq) };
}
export const rights = (fen, c) => { const r = fen.split(' ')[2]; return c === 'w' ? /[KQ]/.test(r) : /[kq]/.test(r); };
const reach = (fen, sq, c) => { try { return legal(turnOf(fen) === c ? fen : passTurn(fen)).filter(m => m.from === sq).length; } catch (e) { return 0; } };
export const kingOf = (P, c) => P.find(p => p.t === 'k' && p.c === c)?.sq, mid = q => Math.max(Math.abs(fx(q) - 3.5), Math.abs(ry(q) - 3.5));
export const minorsHome = (P, c) => P.filter(p => p.c === c && 'nb'.includes(p.t) && p.sq[1] === (c === 'w' ? '1' : '8')).length;
const lost = (a, b) => b.filter(x => !a.includes(x));
/** Ali poteza L[i] napade vrednejšo ali nebranjeno figuro, ki se mora potem umakniti (L[i+1])? */
function tempo(L, i = 0) { const m = L[i], n = L[i + 1]; if (!m || !n || m.captured || n.captured || m.check || n.piece === 'p' || n.piece === 'k' || n.castle) return null; const hit = legal(passTurn(m.fen)).some(x => x.from === m.last[1] && x.to === n.last[0]); if (!hit) return null; return VAL[n.piece] > VAL[m.piece] || swap(passTurn(m.fen), n.last[0]) > 0 ? { t: n.piece, sq: n.last[0] } : null; }
/** Kaj se do konca variante spremeni v strukturi in pri kraljih za stran c. */
function changes(fen, L, c, max = 4) {
  const z = L[Math.min(max, L.length) - 1]; if (!z) return {}; const A = pcs(fen), B = pcs(z.fen), a = pawns(A, c), b = pawns(B, c), o = {}, d = lost(a.dbl, b.dbl), i = lost(a.iso, b.iso), p = lost(a.pass, b.pass).filter(q => !a.pass.some(x => x[0] === q[0]));
  if (d.length && B.filter(x => x.t === 'p' && x.c === c).length >= A.filter(x => x.t === 'p' && x.c === c).length - 1) o.dbl = d[0]; if (!o.dbl && i.length && b.iso.length > a.iso.length) o.iso = i[0]; if (p.length) o.pass = p[0]; if (rights(fen, c) && !rights(z.fen, c) && !L.slice(0, max).some(m => m.color === c && m.castle) && !'cg'.includes(kingOf(B, c)?.[0])) o.king = L.slice(0, max).some(m => m.color === c && m.piece === 'k'); return o;
}
const lf = n => `${n === 1 ? 'čaka' : n === 2 ? 'čakata' : 'čakajo'} še ${n} ${n === 1 ? 'lahka figura' : n === 2 ? 'lahki figuri' : 'lahke figure'}`;

/** Dobra poteza brez taktike. said = opis poteze; his = poteza nasprotnika. */
export function ideasGood(fen, m, L, said, his) {
  const out = [], P = pcs(fen), Q = pcs(m.fen), me = m.color, op = other(me), [a, b] = m.last, end = pieceCount(fen) <= 12;
  const t = tempo(L); if (t) out.push(`Napade ${ACC[t.t]} na ${t.sq}, ki se mora umakniti. Tako ${his ? 'pridobi' : 'pridobiš'} potezo.`);
  const th = turnOf(fen) === me && !new Chess(fen).isCheck() ? bestShot(passTurn(fen)) : null; if (th && !th.mate && th.gain >= 1) { const q = th.uci.slice(2, 4), now = m.check ? null : bestShot(m.fen); if (q !== b && (!now || now.gain < th.gain)) { const x = P.find(p => p.sq === q); if (x) out.push(a === q ? `${cap(NOM[x.t])} se umakne z napadenega polja.` : `${his ? 'Brani' : 'Braniš'} ${ACC[x.t]} na ${q}.`); } }
  const ch = changes(fen, L, op), mineC = changes(fen, L, me);
  if (ch.king) out.push(his ? 'Tvoj kralj izgubi rokado.' : 'Nasprotnikov kralj izgubi rokado.'); if (ch.dbl) out.push(`${his ? 'Dobiš dvojna kmeta' : 'Nasprotnik dobi dvojna kmeta'} na liniji ${ch.dbl}, kar je trajna slabost.`); else if (ch.iso) out.push(`${his ? 'Dobiš' : 'Nasprotnik dobi'} osamljenega kmeta na ${ch.iso}, ki ga je težko braniti.`); if (mineC.pass) out.push(`${his ? 'Dobi' : 'Dobiš'} prostega kmeta na liniji ${mineC.pass[0]}.`);
  if (end) {
    const k1 = kingOf(Q, me), k2 = kingOf(Q, op), noP = !Q.some(p => 'nbrq'.includes(p.t)); if (m.piece === 'k' && noP && fx(k1) === fx(k2) && Math.abs(ry(k1) - ry(k2)) === 2) out.push(`${his ? 'Dobi' : 'Dobiš'} opozicijo: kralja si stojita nasproti in umakniti se mora ${his ? 'tvoj' : 'nasprotnikov'}.`); else if (m.piece === 'k' && mid(b) < mid(a)) out.push('Kralj gre v center. V končnici je napadalna figura.'); else if (m.piece === 'k') { const pw = Q.filter(p => p.t === 'p'), d = q => Math.min(...pw.map(p => Math.max(Math.abs(fx(p.sq) - fx(q)), Math.abs(ry(p.sq) - ry(q))))); if (pw.length && d(b) < d(a)) out.push('Kralj gre bliže kmetom.'); }
    if (m.piece === 'p' && pawns(Q, me).pass.includes(b)) out.push('Prosti kmet gre naprej, nasprotnik ga mora ustavljati.'); if (m.piece === 'r') { const ps = pawns(Q, me).pass.concat(pawns(Q, op).pass).find(q => q[0] === b[0]); if (ps) out.push('Trdnjava stoji na liniji prostega kmeta, kjer je najmočnejša.'); }
  }
  if (m.piece === 'r' && b[1] === (me === 'w' ? '7' : '2')) out.push('Trdnjava vdre na predzadnjo vrsto in napada kmete.');
  if (!out.length && m.piece === 'p') { const home = me === 'w' ? '1' : '8', at = (q, tt) => P.some(p => p.sq === q && p.t === tt && p.c === me), castled = 'gh'.includes(kingOf(P, me)?.[0]) && kingOf(P, me)[1] === home; if ((a[0] === 'd' && at('c' + home, 'b')) || (a[0] === 'e' && at('f' + home, 'b'))) out.push(`Odpre pot lovcu na ${a[0] === 'd' ? 'c' : 'f'}${home}${'de'.includes(b[0]) && '45'.includes(b[1]) ? ' in zasede center' : ''}.`); else if ('bg'.includes(a[0]) && at((a[0] === 'b' ? 'c' : 'f') + home, 'b')) out.push('Pripravi lovcu mesto na dolgi diagonali.'); else if ('ah'.includes(a[0]) && '36'.includes(b[1])) out.push(castled && a[0] === 'h' ? 'Kralj dobi okno, zadnja vrsta ni več nevarna.' : `Prepreči, da bi nasprotnikova figura prišla na ${a[0] === 'h' ? 'g' : 'b'}${me === 'w' ? 4 : 5}.`); else if (a[0] === 'c' && '36'.includes(b[1])) out.push(`Podpre kmeta za središče (polje d${me === 'w' ? 4 : 5}).`); else if ('de'.includes(b[0]) && '45'.includes(b[1])) out.push('Vzame prostor v centru.'); }
  if (!out.length && 'nbrq'.includes(m.piece)) { const r0 = reach(fen, a, me), r1 = reach(m.fen, b, me); if (r1 >= r0 + 3) out.push(`${cap(NOM[m.piece])} pride na boljše polje: od tam doseže ${r1} polj namesto ${r0}.`); }
  if (!out.length && m.captured && L[1]?.captured && L[1].last[1] === b) { const d = material(fen).diff * (me === 'w' ? 1 : -1); if (d >= 2) out.push(`${his ? 'Vodi' : 'Vodiš'}, zato ${his ? 'menja' : 'menjaš'} figure.`); }
  if (!out.length && L[2] && !L[2].captured && !L[1]?.check) out.push(`Pripravi naslednjo potezo: ${said(L[2])}.`); return out;
}
/** Slaba poteza brez takojšnje izgube figure. L = varianta nasprotnika po njej. */
export function ideasBad(fen, m, L, said, his) {
  const out = [], P = pcs(fen), me = m.color, op = other(me), n = +fen.split(' ')[5] || 1, [a, b] = m.last, home = me === 'w' ? '1' : '8', mh = minorsHome(P, me), r = L[0]; if (!r) return out;
  // menjava zadnjih figur v izgubljeno kmečko končnico
  if (r.captured && L[1]?.captured && L[1].last[1] === r.last[1] && !pcs(L[1].fen).some(p => 'nbrq'.includes(p.t))) out.push(`Po menjavi ostanejo samo kralja in kmetje. Ta končnica je za ${his ? 'nasprotnika' : 'te'} izgubljena.`);
  const t = tempo(L); if (t) out.push(`${his ? 'Ti odgovoriš' : 'Nasprotnik odgovori'}: ${said(r)} in ${his ? 'napadeš' : 'napade'} ${ACC[t.t]}. Umakniti ${FEM[t.t] ? 'jo' : 'ga'} ${his ? 'mora' : 'moraš'}, ${his ? 'ti pridobiš' : 'on pridobi'} potezo.`);
  const line = [m, ...L], ch = changes(fen, line, me, 5), oc = changes(fen, line, op, 6);
  if (ch.king) out.push(his ? 'Njegov kralj izgubi rokado in ostane v centru.' : 'Tvoj kralj izgubi rokado in ostane v centru.'); if (ch.dbl) out.push(`${his ? 'Nasprotnik dobi' : 'Dobiš'} dvojna kmeta na liniji ${ch.dbl}: ${said(r)}.`); if (oc.pass) out.push(`${his ? 'Dobiš' : 'Nasprotnik dobi'} prostega kmeta na liniji ${oc.pass[0]}.`);
  if (!out.length && n <= 12) {
    if (m.piece === 'q' && mh >= 2) { const kn = P.find(p => p.c === me && p.t === 'n' && p.sq[1] === home && Math.abs(fx(p.sq) - fx(b)) === 1 && 'cf'.includes(b[0]) && '36'.includes(b[1])); out.push(kn ? `Dama zasede najboljše polje ${his ? 'svojemu' : 'tvojemu'} skakaču, razvoj se ustavi.` : `Dama gre ven, doma pa ${lf(mh)}. Nasprotnik se razvija z napadi nanjo.`.replace('Nasprotnik se razvija', his ? 'Ti se razvijaš' : 'Nasprotnik se razvija')); }
    else if (m.piece === 'k') out.push('Kralj se premakne in ne more več rokirati.'); else if ('nb'.includes(m.piece) && a[1] !== home && mh >= 2) out.push(`Ista figura se premakne drugič, doma pa ${lf(mh)}.`); else if (m.piece === 'n' && 'ah'.includes(b[0])) out.push('Skakač na robu nadzira pol manj polj.'); else if (m.piece === 'p' && 'abgh'.includes(a[0]) && mh >= 2) out.push(`Robni kmet ne pomaga razvoju, doma ${lf(mh)}.`);
  }
  if (!out.length && m.piece === 'p' && 'fgh'.includes(a[0]) && 'gh'.includes(kingOf(P, me)?.[0]) && P.filter(p => 'nbrq'.includes(p.t) && p.c === op).length >= 2) out.push(his ? 'Odpre svojega kralja.' : 'Odpreš svojega kralja.');
  if (!out.length && pieceCount(fen) <= 12 && m.piece !== 'k' && L[2]?.piece === 'k') out.push(his ? 'Izgubi čas, tvoj kralj pride do kmetov prvi.' : 'Izgubiš čas, nasprotnikov kralj pride do kmetov prvi.');
  if (!out.length) out.push(`${his ? 'Pobudo dobiš ti' : 'Pobudo dobi nasprotnik'}: ${said(r)}${L[2] && !L[2].captured ? `, nato ${said(L[2])}` : ''}.`); return out;
}

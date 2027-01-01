// Načrt v besedah za katerokoli pozicijo: najprej ideja, ne poteza. Glavna misel izhaja iz najboljše računalnikove variante, nasveti pa iz tega, kar je res na šahovnici.
import { Chess, play, line, legal, turnOf, other, material, pieceCount, passTurn, swap, VAL } from './chessx.js';
import { whyGood, threat, said, NOM, ACC, pvGain } from './words.js';
import { pcs, pawns, rights, kingOf, minorsHome } from './ideas.js';
import { ORDER, FIRST, riskOf, chanceOf, lineMoves } from '../data/lines.js';
import { repAt } from './repertoire.js';
import { npl, W, cap } from './util.js';

const fx = q => q.charCodeAt(0) - 97, ry = q => +q[1] - 1, dist = (a, b) => Math.max(Math.abs(fx(a) - fx(b)), Math.abs(ry(a) - ry(b))), mid = q => Math.max(Math.abs(fx(q) - 3.5), Math.abs(ry(q) - 3.5));
const SEEK = { fork: 'vilice: eno potezo, ki napade dve figuri hkrati', pin: 'vezavo: figuro, ki se ne sme premakniti', skewer: 'raženj: napadi vrednejšo figuro, za njo stoji druga', discoveredAttack: 'odkriti napad: umakni figuro in odpri pot tisti za njo', doubleCheck: 'dvojni šah', hangingPiece: 'nebranjeno figuro, ki jo lahko vzameš', trappedPiece: 'figuro, ki nima več kam', capturingDefender: 'branilca: vzemi figuro, ki brani drugo', exchange: 'menjavo, ki se ti splača', advancedPawn: 'pot za kmeta do konca', sacrifice: 'žrtev, ki odpre kralja' };
/** Faza iz same pozicije (s slike ne vemo, katera poteza je). */
export function phaseAt(fen) { const P = pcs(fen), big = P.filter(p => 'nbrq'.includes(p.t)).length; if (big <= 6) return 'e'; return minorsHome(P, 'w') + minorsHome(P, 'b') >= 3 && P.length >= 24 ? 'o' : 'm'; }
/** Poteza za FEN s slike: približna, da razlage vedo, ali je otvoritev. */
export const withNumber = fen => { const p = fen.split(' '); p[4] = '0'; p[5] = { o: 6, m: 20, e: 40 }[phaseAt(fen)]; return p.join(' '); };

// ---------- otvoritev: ime po postavitvi in kaj je njen načrt ----------
const has = (P, c, t, q) => P.some(p => p.c === c && p.t === t && p.sq === q);
const OPEN = [
  [(w, b) => w('p', 'e4') && b('p', 'e5') && w('b', 'c4'), 'Italijanska postavitev', 'Lovec gleda na f7. Rokiraj, igraj kmeta na c3 in pripravi kmeta na d4.', 'Rokiraj in razvij lovca. Pazi na polje f7: skakač na g5 in dama na h5 sta pogosti grožnji.'],
  [(w, b) => w('p', 'e4') && b('p', 'e5') && w('b', 'b5'), 'Španska postavitev', 'Pritiskaj na skakača na c6, rokiraj in pripravi kmeta na c3 in d4.', 'Poženi lovca s kmetoma a6 in b5, rokiraj in drži kmeta na e5.'],
  [(w, b) => w('p', 'e4') && w('p', 'f4') && b('p', 'e5'), 'Kraljev ali dunajski gambit', 'Odpri linijo f, hitro razvij figure in napadi f7.', 'Ne hlastaj za kmeti. Razvij se in udari v center s kmetom d5.'],
  [(w, b) => w('p', 'e4') && b('p', 'e5'), 'Odprta igra (e4 e5)', 'Skakač na f3, lovec na c4, rokada. Šele potem napad.', 'Brani e5 s skakačem na c6, razvij skakača na f6 in lovca, potem rokada.'],
  [(w, b) => w('p', 'e4') && b('p', 'c5'), 'Sicilijanska obramba', 'Razvij se hitreje, odpri center s kmetom na d4 in napadaj na kraljevi strani.', 'Igraj na damini strani: linija c je tvoja. Kralja spravi na varno, preden napadeš.'],
  [(w, b) => w('p', 'e4') && b('p', 'e6') && b('p', 'd5'), 'Francoska obramba', 'Imaš več prostora. Drži kmeta na d4 in napadaj na kraljevi strani.', 'Rušiš beli center s kmetom na c5. Poišči delo lovcu na c8, ki je zaprt.'],
  [(w, b) => b('p', 'c6') && b('p', 'd5') && w('p', 'e4'), 'Obramba Caro-Kann', 'Zasedi prostor in razvij figure, ne hiti z napadom.', 'Spravi lovca s c8 ven, preden zapreš kmeta na e6. Potem igraj c5.'],
  [(w, b) => w('p', 'e4') && b('q', 'd5'), 'Skandinavska obramba', 'Razvij skakača na c3 in z napadom na damo pridobi potezo.', 'Umakni damo na varno polje (a5 ali d8) in se razvij. Dama naj se ne sprehaja.'],
  [(w, b) => b('b', 'g7') && b('p', 'g6'), 'Postavitev z lovcem na g7', 'Zasedi center s kmeti in ga drži. Menjaj lovca na g7, če lahko.', 'Lovec na g7 pritiska na center. Rokiraj in udari s kmetom e5 ali c5.'],
  [(w, b) => w('p', 'd4') && w('b', 'f4'), 'Londonski sistem', 'Postavi trikotnik c3, d4, e3, razvij lovca na d3 in rokiraj. Skakač gre rad na e5.', 'Udari v center s kmetom c5 in z damo na b6 pritisni na b2.'],
  [(w, b) => w('p', 'd4') && w('p', 'c4'), 'Damin gambit', 'Pritiskaj na d5, razvij skakača na c3 in lovca na g5. Kmeta c4 dobiš nazaj.', 'Drži d5 s kmetom na e6, razvij se in rokiraj. Kasneje igraj c5.'],
  [(w, b) => w('p', 'd4') && b('p', 'e5'), 'Englundov gambit', 'Vzemi na e5, mirno razvij skakača na f3 in c3 in pazi na damo na b4.', 'Skakač na c6, dama na e7, potem dama na b4 s šahom. To je past, ne trdna otvoritev.'],
  [(w, b) => w('p', 'd4') && b('p', 'd5'), 'Zaprta igra (d4 d5)', 'Razvij lovca, preden zapreš kmeta na e3, potem rokada in pritisk v centru.', 'Drži d5, razvij skakača na f6 in rokiraj. Kmet na c5 napade beli center.'],
  [(w, b) => w('p', 'd4') && b('n', 'f6'), 'Indijska obramba', 'Zasedi center s c4 in skakačem na c3.', 'Pusti belemu center in ga potem napadi s kmeti in lovcem.'],
];
// prvi potezi: katero otvoritev izbrati (ista kot v repertoarju)
const PICK = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': ['Italijanska igra', 'To otvoritev vadiš in je najlažja za napad: kraljev kmet v center, skakač na f3, lovec na c4, rokada.'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': ['Odgovor e5', 'Postavi svojega kmeta nasproti belemu, nato skakač na c6, skakač na f6, lovec in rokada.'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b': ['Odgovor d5', 'Trdna izbira: d5, potem e6, skakač na f6, lovec na e7 in rokada. Englundov gambit je past, ne trdna igra.'],
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b': ['Proti c4', 'Beli ni zasedel centra, zato ga vzemi ti s kmetom na e5 in se mirno razvij.'],
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b': ['Proti skakaču na f3', 'Center je prost: postavi kmeta na d5, skakača na f6 in razvij lovca.'],
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w': ['Francoska obramba', 'Vzemi cel center s kmetom na d4. Njegov lovec na c8 bo dolgo zaprt.'],
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w': ['Caro-Kann', 'Vzemi cel center s kmetom na d4. Ko udari na d5, zamenjaj ali zavaruj kmeta.'],
  'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w': ['Skandinavska obramba', 'Zamenjaj na d5. Če vzame z damo, jo napadi s skakačem na c3 in pridobi čas.'],
  'rnbqkbnr/ppp1pppp/3p4/8/4P3/8/PPPP1PPP/RNBQKBNR w': ['Pircova obramba', 'Vzemi cel center s kmetom na d4, potem razvij skakača in lovca.'],
};
export function openingOf(fen, me, name = '') { const P = pcs(fen), pick = PICK[fen.split(' ').slice(0, 2).join(' ')], w = (t, q) => has(P, 'w', t, q), b = (t, q) => has(P, 'b', t, q), o = OPEN.find(x => x[0](w, b)); if (pick && turnOf(fen) === me) return { name: pick[0], text: pick[1] }; return o ? { name: name || o[1], text: o[me === 'w' ? 2 : 3] } : name ? { name, text: '' } : null; }
let idx = null;
const pk = fen => fen.split(' ').slice(0, 2).join(' ');
/** Naučena ali ponujena linija (trik, postavitev), ki gre skozi to pozicijo. */
export function lineAt(fen, me) {
  if (!idx) { idx = new Map(); for (const l of ORDER) lineMoves(l).forEach((m, k, M) => { if (m.color !== l[2] || k < (FIRST.includes(l[0]) ? 1 : 2) || k >= M.length - 1) return; const key = pk(m.before), a = idx.get(key) || []; a.push({ l, k, uci: m.uci }); idx.set(key, a); }); }
  const a = (idx.get(pk(fen)) || []).filter(x => x.l[2] === me); if (!a.length) return null; a.sort((x, y) => (x.l[6]?.f || 400) - (y.l[6]?.f || 400)); const { l, k, uci } = a[0]; return { id: l[0], name: l[1], what: l[3], trick: !!l[6], ready: l[6] && k > l[6].at, risk: riskOf(l), chance: chanceOf(l), uci };
}

// ---------- nasveti iz pozicije ----------
function tips(fen, me, used) {
  const P = pcs(fen), op = other(me), ph = phaseAt(fen), c = new Chess(fen), T = [], add = (k, t) => { if (!used.has(k) && T.length < 3) { used.add(k); T.push(t); } }, mine = pawns(P, me), his = pawns(P, op), k1 = kingOf(P, me), k2 = kingOf(P, op), diff = material(fen).diff * (me === 'w' ? 1 : -1), home = me === 'w' ? '1' : '8';
  const loose = P.filter(p => p.c === me && 'nbrq'.includes(p.t) && !c.isAttacked(p.sq, me) && !(p.sq[1] === home && !c.isAttacked(p.sq, op))), und = P.filter(p => p.c === me && 'nb'.includes(p.t) && p.sq[1] === home);
  const hung = loose.find(p => c.isAttacked(p.sq, op)); if (hung) add('hung', `Pazi na ${ACC[hung.t]} na ${hung.sq}: napaden${hung.t === 'r' || hung.t === 'q' ? 'a' : ''} je in nihče ${hung.t === 'r' || hung.t === 'q' ? 'je' : 'ga'} ne brani.`);
  if (ph !== 'e' && rights(fen, me)) add('castle', 'Čim prej rokiraj, da bo kralj na varnem.');
  if (ph === 'o' && und.length) add('dev', `Doma še čaka: ${und.slice(0, 3).map(p => `${NOM[p.t]} na ${p.sq}`).join(', ')}. Vsako figuro premakni enkrat, damo nazadnje.`);
  if (diff >= 3) add('ahead', 'Vodiš v figurah: menjaj figure, kmetov ne. Vsaka menjava te pripelje bliže zmagi.'); else if (diff <= -3 && !used.has('tac')) add('behind', 'Zaostajaš v figurah: ne menjaj jih. Išči šahe, grožnje in zaplete.');
  if (ph === 'e') {
    if (mid(k1) > 1.5 && !P.some(p => p.c === op && p.t === 'q')) add('king', 'V končnici je kralj napadalec: pripelji ga v center in h kmetom.');
    if (mine.pass.length) add('pass', `Tvoj prosti kmet na ${mine.pass[0]} je adut: poganjaj ga, trdnjava naj stoji za njim.`); if (his.pass.length) add('stop', `Ustavi prostega kmeta na ${his.pass[0]}, najbolje s kraljem ali figuro pred njim.`);
  } else {
    if (!'gbc'.includes(k2[0]) && !'h'.includes(k2[0]) && rights(fen, op) === false) add('hisking', 'Nasprotnikov kralj je obtičal v centru: odpri linije proti njemu, preden se skrije.'); else if (rights(fen, op) && ph === 'm') add('hisking', 'Nasprotnik še ni rokiral: odpri center, dokler je kralj tam.');
    const files = [...'abcdefgh'].filter(f => !P.some(p => p.t === 'p' && p.sq[0] === f)), r = P.filter(p => p.c === me && p.t === 'r'); if (files.length && r.length && !r.some(x => files.includes(x.sq[0]))) add('file', `Linija ${files[0]} je odprta: tja postavi trdnjavo.`);
    if (mine.pass.length && ph === 'm' && (me === 'w' ? ry(mine.pass[0]) >= 3 : ry(mine.pass[0]) <= 4)) add('pass', `Imaš prostega kmeta na ${mine.pass[0]}. Podpri ga in ga počasi premikaj naprej.`);
  }
  const weak = his.iso.find(q => !his.pass.includes(q) && !P.some(p => p.t === 'p' && p.c === me && p.sq[0] === q[0])); if (weak && ph !== 'o') add('weak', `Tarča je kmet na ${weak}: noben drug kmet ga ne more braniti.`);
  if (loose.length && !hung) add('loose', `Brez obrambe ${loose.length === 1 ? 'stoji' : 'so'} ${loose.slice(0, 2).map(p => `${NOM[p.t]} na ${p.sq}`).join(' in ')}. Pazi na vilice.`);
  if (T.length < 2 && ph !== 'o') { const slow = P.filter(p => p.c === me && 'nbr'.includes(p.t)).map(p => ({ p, n: legal(turnOf(fen) === me ? fen : passSafe(fen)).filter(m => m.from === p.sq).length })).sort((a, b) => a.n - b.n)[0]; if (slow && slow.n <= 3) add('slow', `Najslabša figura je ${NOM[slow.p.t]} na ${slow.p.sq}, skoraj nima polj. Najdi ${slow.p.t === 'r' ? 'ji' : 'mu'} boljše mesto.`); }
  return T;
}
const passSafe = fen => { try { return new Chess(fen).isCheck() ? fen : passTurn(fen); } catch (e) { return fen; } };

/**
 * Načrt. e = evaluate(fen, { multi: 3 }). Vrne { head, text, tips, state, motif, kind, best, from } — besedilo nikoli ne izda točne poteze.
 */
export function plan(fen, e, me = turnOf(fen), name = '') {
  const op = other(me), my = turnOf(fen) === me, used = new Set(), ph = phaseAt(fen), cp = my ? e.cp : -e.cp, o = ph === 'o' ? openingOf(fen, me, name) : null, ln = my ? lineAt(fen, me) : null, rp = my ? repAt(me, fen) : null;
  const state = Math.abs(cp) >= 9000 ? (cp > 0 ? 'Zmaguješ.' : 'Težko bo.') : cp >= 300 ? 'Zmaguješ.' : cp >= 90 ? 'Stojiš bolje.' : cp > -90 ? 'Izenačeno.' : cp > -300 ? 'Stojiš slabše.' : 'Stojiš precej slabše.'; let head = '', text = '', motif = '', kind = '';
  if (!e.best) return { head: 'Partija je končana.', text: new Chess(fen).isCheckmate() ? 'Na šahovnici je mat.' : 'Pozicija je remi.', tips: [], state: '', kind: 'over', open: null, line: null };
  const m = play(fen, e.best), L = line(fen, e.pv, 9), w = whyGood(fen, e.best, e.pv, { mate: e.mate > 0 ? e.mate : 0, his: !my }); motif = w.motif;
  if (!my) { const th = threat(fen, op); if (th && (th.mate || th.gain >= 2)) { kind = 'def'; head = 'Pazi, kaj ti grozi.'; text = th.mate ? 'Nasprotnik je na potezi in ima mat v eni potezi.' : `Nasprotnik je na potezi in lahko vzame ${ACC[th.m.captured]} na ${th.m.last[1]}.`; } else { kind = 'wait'; head = 'Na potezi je nasprotnik.'; text = 'Ta čas poišči svoj načrt in premisli, kaj bi najraje odigral on.'; } }
  else {
    const P = pcs(fen), k2 = kingOf(P, op), b = m.last[1], a = m.last[0], home = me === 'w' ? '1' : '8', chk = new Chess(fen).isCheck(), th = chk ? null : threat(fen, op), now = th && !m.mate ? threat(m.fen, op) : null, saved = th && (th.mate || th.gain >= 2) && (!now || (!now.mate && now.gain < th.gain - 1)), pass = pawns(P, me).pass;
    const set = (k, h, t) => { kind = k; head = h; text = t; };
    if (e.mate > 0) set('mate', 'Išči mat.', e.mate === 1 ? 'Mat je v eni potezi. Preveri vsak šah.' : `Obstaja prisiljen mat v ${e.mate}. Začni s šahi in glej, kam lahko kralj sploh gre.`);
    else if (chk) set('check', 'V šahu si.', m.captured ? 'Najbolje je napadalca vzeti.' : m.piece === 'k' ? 'Umakni kralja. Poglej, katero polje je res varno.' : 'Kralja ne premikaj: postavi vmes figuro.');
    else if (saved && w.gain < 3) set('def', 'Najprej se brani.', `${th.mate ? 'Nasprotnik grozi mat v eni potezi.' : `Nasprotnik grozi vzeti ${ACC[th.m.captured]} na ${th.m.last[1]}.`} ${m.captured ? 'Najbolje je, da kaj vzameš in hkrati rešiš grožnjo.' : a === th.m.last[1] ? 'Umakni napadeno figuro, najraje tja, kjer sama kaj napade.' : th.mate ? 'Poišči, kako zavarovati polje, kjer bi te matiral.' : 'Zavaruj jo ali prekini napad, umik ni najboljši.'}`), used.add('hung');
    else if (w.gain >= 2 || (w.gain >= 1 && motif && motif !== 'exchange')) set('tac', 'Tukaj je taktika.', `Išči ${SEEK[motif] || (m.captured || m.check ? 'prisilno potezo: najprej šahe, potem jemanja, potem grožnje' : 'mirno potezo, ki nekaj ujame ali zagrozi dve stvari')}.${w.gain >= 3 ? ' Dobiš vsaj figuro.' : ''}`), used.add('tac');
    else if (m.castle) { set('castle', 'Spravi kralja na varno.', 'Čas je za rokado. Trdnjava pride hkrati v igro.'); used.add('castle'); }
    else if (ph === 'e' && m.piece === 'k') { const ks = L.filter(x => x.color === me && x.piece === 'k').map(x => x.last[1]), goal = ks[ks.length - 1]; set('king', 'Aktiviraj kralja.', `V končnici je kralj močna figura. Pelji ga ${ks.length > 1 && goal !== b && !P.some(p => p.sq === goal) ? `proti polju ${goal}` : mid(b) < mid(a) ? 'proti centru' : 'bliže kmetom'}.`); used.add('king'); }
    else if (m.piece === 'p' && pass.includes(a)) { set('pass', 'Poženi prostega kmeta.', `Kmet na ${a} nima več nasprotnih kmetov pred sabo. Vsak korak nasprotnika veže.`); used.add('pass'); }
    else if (ph !== 'e' && 'nb'.includes(m.piece) && a[1] === home && !m.captured) { const n = P.filter(p => p.c === me && 'nb'.includes(p.t) && p.sq[1] === home).length; set('dev', 'Razvij figure.', `Doma ${n === 1 ? 'čaka še ena lahka figura' : n === 2 ? 'čakata še dve lahki figuri' : `čakajo še ${n} lahke figure`}. ${NOM[m.piece] === 'skakač' ? 'Zdaj je na vrsti skakač, naj gleda v center.' : 'Zdaj je na vrsti lovec, poišči mu odprto diagonalo.'}`); used.add('dev'); }
    else if (m.piece === 'p' && ph !== 'e' && 'cde'.includes(b[0])) set('center', 'Igraj v centru.', m.captured ? 'Odpri center z menjavo kmetov, če so tvoje figure bolj pripravljene.' : 'Kmet v center vzame prostor nasprotniku in odpre pot tvojim figuram.');
    else if (m.piece === 'r' && !P.some(p => p.t === 'p' && p.sq[0] === b[0])) { set('file', 'Daj trdnjavi delo.', `Linija ${b[0]} je odprta. Trdnjava tam pritiska do konca šahovnice.`); used.add('file'); }
    else if (m.captured && swap(m.fen, b) > 0 && material(fen).diff * (me === 'w' ? 1 : -1) >= 2) { set('trade', 'Poenostavi.', 'Vodiš, zato menjaj figure. Manj figur pomeni manj možnosti za nasprotnika.'); used.add('ahead'); }
    else if (ph !== 'e' && m.piece !== 'p' && !m.captured && (m.check || dist(b, k2) <= 2)) set('attack', 'Napadi kralja.', 'Pripelji figure bliže nasprotnikovemu kralju. Za uspešen napad rabiš vsaj tri figure.');
    else if ('fgh'.includes(a[0]) && m.piece === 'p' && ph !== 'e' && 'fgh'.includes(k2[0]) && !'fgh'.includes(kingOf(P, me)[0])) set('storm', 'Poženi kmete proti kralju.', 'Kralja sta na različnih straneh. Kdor prej odpre linijo, prej napada.');
    else if (m.captured) set('trade', 'Razmisli o menjavi.', swap(m.fen, b) ? 'Enakovredna menjava ti tukaj pomaga, ker odstrani dobro nasprotnikovo figuro.' : 'Nekaj lahko varno vzameš.');
    else if ('nbrq'.includes(m.piece)) { const r0 = legal(fen).filter(x => x.from === a).length, r1 = legal(passSafe(m.fen)).filter(x => x.from === b).length, f = m.piece === 'r' || m.piece === 'q'; set('improve', `Izboljšaj ${ACC[m.piece]}.`, r1 > r0 + 1 ? `${cap(NOM[m.piece])} na ${a} ima malo polj. Poišči ${f ? 'ji' : 'mu'} mesto, od koder jih bo imel${f ? 'a' : ''} več.` : `Poišči polje, kjer bo ${f ? 'sodelovala' : 'sodeloval'} z drugimi figurami in ${f ? 'napadala' : 'napadal'} kaj konkretnega.`); used.add('slow'); }
    else if (m.piece === 'k') set('safe', 'Kralj naj bo na varnem.', 'Umakni ga z linije ali diagonale, kjer ga lahko napadejo.');
    else if (ph === 'e') set('pawn', 'Zdaj s kmetom.', 'V končnici odločajo kmetje. Premisli, kateri korak ustavi nasprotnika in kateri ti pozneje ne bo manjkal.');
    else set('pawn', 'Mirna poteza s kmetom.', 'Vzemi prostor ali daj kralju okno. Pred tem preveri, da ne odpreš česa zase.');
  }
  if (o && T0(kind) && /okir|okad/.test(o.text)) used.add('castle');
  const tipL = kind === 'mate' ? [] : tips(fen, me, used); if (o && o.text && T0(kind)) tipL.unshift(`${o.name}: ${o.text}`);
  return { head, text, tips: tipL.slice(0, 3), state, motif, kind, best: e.best, from: e.best.slice(0, 2), open: o, line: ln, rep: rp, why: w.lines, cp };
}
const T0 = k => k !== 'mate' && k !== 'check';
/** Druge dobre poteze (do 2), ki niso bistveno slabše. */
export const others = (fen, e) => (e.lines || []).slice(1).filter(l => l.pv[0] && e.cp - l.cp < 60).map(l => play(fen, l.pv[0])).filter(Boolean);
export { said, npl, W, pieceCount, pvGain, VAL };

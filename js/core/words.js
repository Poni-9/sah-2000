// Poteze in razlage z besedami. Vse je izpeljano iz pozicije in računalnikove variante, brez AI.
import { Chess, legal, play, line, VAL, other, turnOf, material, passTurn, swap, bestShot, sqs } from './chessx.js';
import { S } from './store.js';
import { cap, npl, W, uniq } from './util.js';
import { ideasGood, ideasBad } from './ideas.js';

export const NOM = { p: 'kmet', n: 'skakač', b: 'lovec', r: 'trdnjava', q: 'dama', k: 'kralj' };
export const ACC = { p: 'kmeta', n: 'skakača', b: 'lovca', r: 'trdnjavo', q: 'damo', k: 'kralja' };
export const INS = { p: 's kmetom', n: 's skakačem', b: 'z lovcem', r: 's trdnjavo', q: 'z damo', k: 's kraljem' };
const FEM = { r: 1, q: 1 };
const join = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' in ' + a[a.length - 1]);
const SL = { N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' };
/** Zapis poteze po nastavitvi: figurice, slovenske črke ali angleške črke. */
export function mv(san, note = S.note) {
  const s = String(san || '').replace(/[<>&]/g, ''); if (note === 'abc') return s; if (note === 'slo') return s.replace(/[NBRQK]/g, c => SL[c]);
  return s.replace(/[NBRQK]/g, c => `<i class="fg f${c.toLowerCase()}"></i>`);
}
/** Poteza z besedami: »skakač na f3«, »dama vzame kmeta na e5 s šahom«, »mala rokada«. m je rezultat play(). */
export function said(m, { from } = {}) {
  if (!m) return ''; let t; const amb = from || (m.piece !== 'p' && m.san.replace(/[NBRQK+#x=]/g, '').length > 2) ? ` ${/[szšžcčfkpth]/.test(m.last[0][0]) ? 's' : 'z'} ${m.last[0]}` : '';
  if (m.castle) t = m.castle === 'k' ? 'mala rokada' : 'velika rokada';
  else if (m.captured) t = `${NOM[m.piece]}${amb} vzame ${ACC[m.captured]} na ${m.last[1]}`; else t = `${NOM[m.piece]}${amb} na ${m.last[1]}`;
  if (m.promotion) t += ` in postane ${NOM[m.promotion]}`; if (m.mate) t += ', mat'; else if (m.check) t += ' s šahom'; return t;
}
export const saidUci = (fen, uci) => said(play(fen, uci));
export const saidSan = (fen, san) => said(line(fen, [san])[0]);
/** Varianta z besedami, me = barva uporabnika. */
export function tell(fen, list, me = turnOf(fen), max = 5) { return line(fen, list, max).map(m => ({ who: m.color === me ? 'ti' : 'on', text: said(m), m })); }
export const tellText = (fen, list, me, max) => tell(fen, list, me, max).map(x => `${x.who}: ${x.text}`).join(' → ');

const DIR = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]], xy = q => [q.charCodeAt(0) - 97, +q[1] - 1], at = (x, y) => (x < 0 || x > 7 || y < 0 || y > 7 ? null : 'abcdefgh'[x] + (y + 1));
const hits = (fen, sq, me) => legal(turnOf(fen) === me ? fen : passTurn(fen)).filter(m => m.from === sq && m.captured && !(m.promotion && m.promotion !== 'q')).map(m => ({ sq: m.to, t: m.captured }));
function beyond(c, from, over) { const [a, b] = xy(from), [x, y] = xy(over), dx = Math.sign(x - a), dy = Math.sign(y - b); if (!(dx === 0 || dy === 0 || Math.abs(x - a) === Math.abs(y - b))) return null; for (let k = 1; k < 8; k++) { const q = at(x + dx * k, y + dy * k); if (!q) return null; const p = c.get(q); if (p) return { sq: q, ...p }; } return null; }
export const MOTIF = { mate: 'mat', fork: 'vilice', pin: 'vezava', skewer: 'raženj', discoveredAttack: 'odkriti napad', doubleCheck: 'dvojni šah', hangingPiece: 'nebranjena figura', trappedPiece: 'ujeta figura', capturingDefender: 'odstranitev branilca', backRankMate: 'mat na zadnji vrsti', smotheredMate: 'zadušeni mat', advancedPawn: 'promocija kmeta', sacrifice: 'žrtev', exchange: 'ugodna menjava' };
/** Kaj poteza naredi: motiv in tarče. */
export function motifOf(fen, uci) {
  const m = play(fen, uci); if (!m) return null; const me = m.color, op = other(me), c = new Chess(m.fen), v = VAL[m.piece], to = m.last[1], here = m.promotion || m.piece, loose = q => !c.isAttacked(q, op);
  if (m.mate) { const k = c.findPiece({ type: 'k', color: op })[0], [x, y] = xy(k), own = DIR.every(([a, b]) => { const q = at(x + a, y + b); return !q || c.get(q)?.color === op; }); return { k: m.piece === 'n' && own ? 'smotheredMate' : 'rq'.includes(here) && to[1] === k[1] && /[18]/.test(k[1]) ? 'backRankMate' : 'mate', m, t: [] }; }
  const h = hits(m.fen, to, me), val = here === m.piece ? v : VAL[here], good = h.filter(x => x.t === 'k' || VAL[x.t] > val || loose(x.sq)), safe = swap(m.fen, to) === 0;
  const bc = new Chess(fen), sliders = c.board().flat().filter(p => p && p.color === me && 'brq'.includes(p.type) && p.square !== to), disc = [];
  for (const s of sliders) { const was = new Set(bc.get(s.square)?.type === s.type ? hits(fen, s.square, me).map(x => x.sq) : []); for (const x of hits(m.fen, s.square, me)) if (!was.has(x.sq) && x.sq !== to && (x.t === 'k' || VAL[x.t] > VAL[s.type] || loose(x.sq))) disc.push({ ...x, by: s.square, bt: s.type }); }
  if (disc.some(x => x.t === 'k') && h.some(x => x.t === 'k')) return { k: 'doubleCheck', m, t: h };
  if (good.length >= 2 && (safe || m.check)) return { k: 'fork', m, t: good };
  if (disc.length) return { k: 'discoveredAttack', m, t: disc };
  if (m.captured && bc.isAttacked(to, op) === false && VAL[m.captured] >= 1) return { k: 'hangingPiece', m, t: [{ sq: to, t: m.captured }] };
  if ('brq'.includes(here) && safe) for (const x of h) { const z = beyond(c, to, x.sq); if (!z || z.color !== op) continue; if (x.t !== 'k' && (z.type === 'k' || VAL[z.type] > VAL[x.t]) && VAL[x.t] >= 3) return { k: 'pin', m, t: [x, { sq: z.square, t: z.type }] }; if ((x.t === 'k' || VAL[x.t] > VAL[z.type]) && (x.t === 'k' || VAL[x.t] > val) && VAL[z.type] >= 3) return { k: 'skewer', m, t: [x, { sq: z.square, t: z.type }] }; }
  if (m.captured && VAL[m.captured] - swap(m.fen, to) >= 1) return { k: 'exchange', m, t: [{ sq: to, t: m.captured }] };
  if (!m.check) for (const x of good) if (VAL[x.t] >= 3 && legal(m.fen).filter(q => q.from === x.sq).every(q => { const n = play(m.fen, q.uci); return swap(n.fen, q.to) - (q.captured ? VAL[q.captured] : 0) >= 2; })) return { k: 'trappedPiece', m, t: [x] };
  if (m.promotion) return { k: 'advancedPawn', m, t: [] };
  return { k: '', m, t: good };
}
/** Največja takojšnja grožnja strani `by` (kot da bi bila na potezi): mat v 1 ali dobiček figure. */
export function threat(fen, by) {
  let f = fen; if (turnOf(fen) !== by) { if (new Chess(fen).isCheck()) return null; f = passTurn(fen); } const b = bestShot(f); return b ? { ...b, m: play(f, b.uci) } : null;
}
const pts = n => npl(n, W.ptA);
const CNT = { p: ['kmeta', 'dva kmeta', 'tri kmete', 'štiri kmete'], n: ['skakača', 'dva skakača'], b: ['lovca', 'dva lovca'], r: ['trdnjavo', 'dve trdnjavi'], q: ['damo', 'dve dami'] };
const listOf = o => join(['q', 'r', 'b', 'n', 'p'].filter(t => o[t] > 0).map(t => CNT[t][o[t] - 1] || `${o[t]} kmetov`));
/** Kaj je kdo dobil: »damo za trdnjavo«. g = rezultat pvGain. */
export function gainText(g) { const a = { ...g.got }, b = { ...g.lost }; for (const t of 'qrbnp') { const k = Math.min(a[t] || 0, b[t] || 0); a[t] = (a[t] || 0) - k; b[t] = (b[t] || 0) - k; } if (a.n && b.b) { const k = Math.min(a.n, b.b); a.n -= k; b.b -= k; } if (a.b && b.n) { const k = Math.min(a.b, b.n); a.b -= k; b.n -= k; } const x = listOf(a), y = listOf(b), pr = g.prom ? (x ? ' in novo damo' : 'novo damo') : ''; return (x + pr || pts(g.gain)) + (y ? ` za ${y}` : ''); }
/** Izkupiček variante v točkah z vidika strani na potezi; konča, ko se jemanja umirijo. */
export function pvGain(fen, pv, max = 8) { const L = line(fen, pv, max), s = turnOf(fen) === 'w' ? 1 : -1, d0 = material(fen).diff * s; if (!L.length) return { gain: 0, L, mate: false }; let k = L.length - 1; while (k > 0 && L[k].captured && !L[k].mate && k === L.length - 1 && swap(L[k].fen, L[k].last[1]) > 0) k--; const got = {}, lost = {}; let prom = 0; for (const m of L.slice(0, k + 1)) { const o = m.color === turnOf(fen) ? got : lost; if (m.captured) o[m.captured] = (o[m.captured] || 0) + 1; if (m.promotion && m.color === turnOf(fen)) prom++; } return { got, lost, prom, gain: material(L[k].fen).diff * s - d0, L, mate: L[L.length - 1].mate ? L[L.length - 1].color === turnOf(fen) : null }; }

const STRONG = ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'trappedPiece'];
function motifText(z, mine = true) {
  const T = z.t.map(x => ACC[x.t]), w = NOM[z.m.promotion || z.m.piece];
  switch (z.k) {
    case 'mate': return 'Kralj je napaden in nima nobene poteze: mat.'; case 'backRankMate': return 'Mat na zadnji vrsti: kralja zapirajo lastni kmetje.'; case 'smotheredMate': return 'Zadušeni mat: skakač napade kralja, ki ga zapirajo lastne figure.';
    case 'fork': return `Vilice: ${w} hkrati napade ${join(uniq(T.slice(0, 3)).length < T.slice(0, 3).length ? z.t.slice(0, 3).map(x => `${ACC[x.t]} na ${x.sq}`) : T.slice(0, 3))}. ${mine ? 'Nasprotnik' : 'Ti'} ${mine ? 'reši' : 'rešiš'} samo eno.`;
    case 'doubleCheck': return 'Dvojni šah: napadata dve figuri hkrati, kralj se mora premakniti.';
    case 'discoveredAttack': return `Odkriti napad: ko se ${w} umakne, ${NOM[z.t[0].bt]} z ${z.t[0].by} napade ${ACC[z.t[0].t]}.`;
    case 'hangingPiece': return `${cap(ACC[z.t[0].t])} na ${z.t[0].sq} ne brani nihče, zato ${FEM[z.t[0].t] ? 'jo' : 'ga'} ${mine ? 'vzameš' : 'vzame'} zastonj.`;
    case 'exchange': return `${cap(INS[z.m.piece])} ${mine ? 'vzameš' : 'vzame'} ${ACC[z.t[0].t]}: menjava se ${mine ? 'ti' : 'mu'} splača.`;
    case 'pin': return `Vezava: ${NOM[z.t[0].t]} na ${z.t[0].sq} se ne sme premakniti, ker stoji za ${FEM[z.t[0].t] ? 'njo' : 'njim'} ${NOM[z.t[1].t]}.`;
    case 'skewer': return `Raženj: ko se ${NOM[z.t[0].t]} umakne, ${mine ? 'pobereš' : 'pobere'} ${ACC[z.t[1].t]} za ${FEM[z.t[0].t] ? 'njo' : 'njim'}.`;
    case 'trappedPiece': return `${cap(NOM[z.t[0].t])} na ${z.t[0].sq} nima več varnega polja: ${FEM[z.t[0].t] ? 'ujeta' : 'ujet'} je.`;
    case 'advancedPawn': return `Kmet pride do konca in postane ${NOM[z.m.promotion]}.`; default: return '';
  }
}
/** Zakaj je poteza dobra. pv: UCI ali SAN varianta, ki se začne s to potezo. Vrne { lines, motif, gain, L }. */
export function whyGood(fen, uci, pv, { mate, back, his } = {}) {
  const z = motifOf(fen, uci); if (!z) return { lines: ['Računalnik to potezo oceni najvišje.'], motif: '', gain: 0, L: [] };
  const out = [], mine = !his, me = z.m.color, op = other(me), { m } = z, g = pvGain(fen, pv && pv.length ? pv : [uci]); let motif = z.k;
  if (m.mate) return { lines: [motifText(z, mine)], motif: z.k, gain: 99, L: g.L };
  if (back && m.captured && g.gain - VAL[m.captured] < 2 && !g.mate && !STRONG.includes(z.k)) return { lines: [`${his ? 'Vzame' : 'Vzameš'} nazaj ${ACC[m.captured]}: menjava je izravnana.`], motif: '', gain: 0, L: g.L };
  if (g.mate) out.push(`Vodi v mat v ${Math.ceil(g.L.length / 2)}: ${g.L.length <= 5 ? (his ? 'vse tvoje poteze so prisiljene' : 'vse nasprotnikove poteze so prisiljene') : his ? 'ne moreš ga več preprečiti' : 'nasprotnik ga ne more več preprečiti'}.`); else if (mate > 0) out.push(`Vodi v prisiljen mat v ${mate}.`);
  const big = VAL[m.captured] || 0, before = threat(fen, op), t0 = motifText(z, mine);
  if (t0 && !(z.k === 'hangingPiece' && big < 3 && g.gain < 1) && !(z.k === 'fork' && g.gain < 1 && !g.mate) && !(z.k === 'discoveredAttack' && g.gain < 1 && !g.mate)) out.push(t0); else motif = z.k === 'hangingPiece' || z.k === 'exchange' ? z.k : '';
  // motiv pride šele v drugi potezi variante
  if (!g.mate && g.gain >= 2 && g.L.length >= 3 && !STRONG.includes(motif) && (!t0 || out.length === 0 || g.gain > big)) { const z2 = motifOf(g.L[2].before, g.L[2].uci); if (z2 && z2.k && z2.k !== 'exchange') { if (!motif || motif === 'exchange') motif = z2.k; const cd = z2.m.captured && m.captured && new Chess(fen).attackers(z2.m.last[1], op).includes(m.last[1]); if (cd) { motif = 'capturingDefender'; out.push(`${cap(NOM[m.captured])} na ${m.last[1]} je branil ${ACC[z2.m.captured]} na ${z2.m.last[1]}. Zdaj ${FEM[z2.m.captured] ? 'je nebranjena' : 'je nebranjen'}.`); } else out.push(`Naslednja je ${said(z2.m)}. ${motifText(z2, mine)}`); } }
  if (!out.length && !g.mate && g.gain >= 2 && g.L[2]?.captured && !m.captured) { const q = g.L[2].last[1], x = new Chess(fen).get(q); if (x && hits(m.fen, m.last[1], me).some(h => h.sq === q)) out.push(`Napade ${ACC[x.type]} na ${q}, ki nima dobrega umika.`); }
  if (!g.mate && g.gain >= 1 && !(z.k === 'hangingPiece' && g.gain <= big)) out.push(`Na koncu ${his ? 'dobi' : 'dobiš'} ${gainText(g)}.`);
  // obramba: katera grožnja izgine
  if (before && before.gain >= 2 && !g.mate) { const now = threat(m.fen, op), gone = before.mate ? !(now && now.mate) : !now || now.gain < before.gain - 1; if (gone) out.push(before.mate ? `Prepreči mat: ${his ? 'grozil si' : 'nasprotnik je grozil'}, da ${said(before.m)}.` : `Reši ${ACC[before.m.captured]} na ${before.m.last[1]}, ki ${his ? `si ${FEM[before.m.captured] ? 'jo' : 'ga'} grozil vzeti` : `${FEM[before.m.captured] ? 'jo' : 'ga'} je nasprotnik grozil vzeti`}.`); }
  if (!out.length || (out.length < 2 && !g.mate && g.gain < 1)) {
    const n = +fen.split(' ')[5] || 1, home = me === 'w' ? '1' : '8', [a, b] = m.last, c = new Chess(m.fen);
    if (m.castle) out.push('Rokada: kralj gre na varno, trdnjava pride v igro.'); else if (m.check && !m.captured) out.push(his ? 'S šahom pridobi čas: najprej moraš rešiti kralja.' : 'S šahom pridobiš čas: nasprotnik mora najprej rešiti kralja.');
    else if ('nb'.includes(m.piece) && a[1] === home && !m.captured && n <= 15) out.push(`Razvije ${ACC[m.piece]} v igro.`); else if (m.piece === 'p' && n <= 12 && 'de'.includes(b[0]) && '45'.includes(b[1]) && !m.captured) out.push('Zasede center in odpre pot figuram.');
    else if (m.piece === 'r' && !c.board().flat().some(p => p && p.type === 'p' && p.square[0] === b[0])) out.push('Trdnjava pride na odprto linijo.');
    else if (m.captured && !out.length) out.push(swap(m.fen, b) ? `Zamenja ${ACC[m.piece]} za ${ACC[m.captured]}.` : `Vzame ${ACC[m.captured]}.`); else if (z.t.length && !out.length) out.push(`Napade ${join(z.t.slice(0, 2).map(x => `${ACC[x.t]} na ${x.sq}`))}.`);
    const th = threat(m.fen, me); if (th && (th.mate || th.gain >= 3) && !m.check) out.push(th.mate ? `Grozi mat: ${said(th.m)}.` : `Grozi, da ${said(th.m)}.`);
  }
  if (out.length < 2 && !g.mate && g.gain < 1) for (const t of ideasGood(fen, m, g.L, said, his)) { if (out.length < 2 && !out.some(x => x.slice(0, 14) === t.slice(0, 14) || (/centr|center/i.test(x) && /centr|center/i.test(t)) || (/^Reši/.test(x) && /umakne z napad/.test(t)))) out.push(t); }
  if (!out.length) out.push('Mirna poteza, ki ohrani največ možnosti.');
  return { lines: uniq(out).slice(0, 3), motif: g.mate && !motif ? 'mate' : motif, gain: g.gain, L: g.L };
}
/** Kaj je narobe z odigrano potezo. reply: varianta nasprotnika po njej (UCI), best: najboljša poteza in njena varianta. */
export function whyBad(fen, uci, reply, best, { his } = {}) {
  const m = play(fen, uci); if (!m) return { lines: [], motif: '' }; const me = m.color, out = []; let motif = '';
  if (m.over && !m.mate) return { lines: ['Partija se s tem konča z remijem.'], motif: 'stalemate' };
  if (reply && reply.length) {
    const r = play(m.fen, reply[0]), g = pvGain(m.fen, reply), z = r && motifOf(m.fen, reply[0]);
    if (r) {
      if (r.mate) { out.push(`Dovoli mat v eni potezi: ${said(r)}.`); motif = 'mate'; }
      else if (g.mate) { out.push(`Dovoli mat v ${Math.ceil(g.L.length / 2)}: začne se s potezo ${said(r)}.`); motif = 'mate'; }
      else if (g.gain >= 1) {
        const own = r.captured && r.last[1] === m.last[1]; motif = z?.k && z.k !== 'exchange' ? z.k : r.captured ? 'hangingPiece' : '';
        if (own) out.push(`${cap(NOM[r.captured])} na ${r.last[1]} ni ${FEM[r.captured] ? 'varna' : 'varen'}: ${said(r)}.`);
        else if (r.captured) { const was = new Chess(m.before).attackers(r.last[1], me).includes(m.last[0]); out.push(was ? `${cap(NOM[m.piece])} je branil${FEM[m.piece] ? 'a' : ''} ${ACC[r.captured]} na ${r.last[1]}. Zdaj ${said(r)}.` : `${his ? 'Ti odgovoriš' : 'Nasprotnik odgovori'}: ${said(r)}.`); }
        else out.push(`${his ? 'Ti odgovoriš' : 'Nasprotnik odgovori'}: ${said(r)}.${z?.k ? ' ' + motifText(z, !!his) : ''}`);
        if (g.gain >= 1) out.push(`${his ? 'Izgubi' : 'Izgubiš'} ${gainText(g)}.`);
      }
    }
  }
  if (!out.length && best) { const w = whyGood(fen, best.uci, best.pv, { ...best, his }); if (w.gain >= 1 || /ate$/.test(w.motif) || w.motif === 'mate') { out.push(`${his ? 'Zamudi' : 'Zamudiš'} boljše: ${saidUci(fen, best.uci)}. ${w.lines[0]}`); motif = w.motif; } }
  if (!out.length && reply?.length) out.push(...ideasBad(fen, m, line(m.fen, reply, 7), said, his).slice(0, 2));
  if (!out.length) out.push(his ? 'Po tej potezi stoji slabše.' : 'Po tej potezi stojiš slabše.');
  return { lines: out, motif };
}
export const CLS = { brill: 'Briljantna', great: 'Izjemna', best: 'Najboljša', exc: 'Odlična', good: 'Dobra', book: 'Po teoriji', inacc: 'Nenatančnost', mistake: 'Napaka', miss: 'Zamujena priložnost', blunder: 'Groba napaka' };
export const evalText = (cp, mate) => (mate != null && Math.abs(cp) >= 9000 ? (mate === 0 ? 'mat' : `mat v ${Math.abs(mate)}`) : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1).replace('.', ',')}`);
export { sqs };
/** V razlagah zamenja šahovski zapis (Nxd5, Bd3) z znaki figur. Vhod je navadno besedilo, izhod HTML. */
export const prose = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\b([NBRQK][a-h1-8]?x?[a-h][1-8](?:=[NBRQ])?[+#]?)(?![\w])/g, (_, m) => `<span class="nw">${mv(m)}</span>`);

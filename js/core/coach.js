// Trener: iz tvojih številk pove, kako je šlo, kaj to pomeni in kaj narediti naprej. Brez omrežja; Gemini je dodatek (askCoach).
import { S, today } from './store.js';
import { isoOf, addDays, npl, W, pct, avg, sum } from './util.js';
import { THEMES } from '../data/themes.js';
import * as G from './games.js';
import { pathInfo, dueMist, streaks, phase, weakTheme, minutes } from './plan.js';
import { PHASE, phaseOf, accuracy, BIG } from './review.js';
import { pgnMoves } from './chessx.js';
import { MOTIF } from './words.js';
import { gemini } from './net.js';
export { TIPS, tipFor } from '../data/tips.js';

export const CHECK = ['Kaj grozi njegova zadnja poteza?', 'Ali imam šah, jemanje ali grožnjo?', 'Kaj odgovori na mojo potezo? Ali kaj pustim nebranjeno?'];

/** Zadnjih n dni z nalogami: povprečna uspešnost brez današnjega dne. */
function past(n = 7, iso = isoOf()) { let t = 0, k = 0; for (let i = 1; i <= n; i++) { const d = S.day[addDays(iso, -i)]; if (d?.t) { t += d.t; k += d.tk || 0; } } return t >= 8 ? { t, q: pct(k, t) } : null; }
const FN = new WeakMap();
/** Kako igraš v zadnjih n analiziranih partijah: natančnost po fazah, vrste napak, hitrost. */
export function gameFacts(n = 10) {
  const gs = G.allGames().filter(g => G.analysis(g.url)).slice(0, n); if (!gs.length) return null; const ph = { o: [], m: [], e: [] }, mo = {}; let big = 0, fast = 0, timed = 0, moves = 0;
  for (const g of gs) { const a = G.analysis(g.url); let F = null; try { F = FN.get(a) || pgnMoves(g.pgn).map(m => m.fen.split(' ')[0]); FN.set(a, F); } catch (e) { continue; } a.moves.forEach((m, i) => { if (m.c !== g.color) return; moves++; ph[phaseOf(i, F[i])].push(m.loss); if (BIG.includes(m.cls)) { big++; if (m.t != null) { timed++; if (m.t < 5) fast++; } } }); }
  const urls = new Set(gs.map(g => g.url)); for (const m of S.mistakes) if (m.mo && urls.has(m.url)) mo[m.mo] = (mo[m.mo] || 0) + 1;
  const P = Object.entries(ph).filter(([, x]) => x.length >= 15).map(([k, x]) => [k, accuracy(x)]).sort((a, b) => a[1] - b[1]);
  return { n: gs.length, big, perGame: Math.round(10 * big / gs.length) / 10, fast, timed, weak: P[0] || null, phases: P, motifs: Object.entries(mo).map(([k, v]) => [MOTIF[k] || (k === 'stalemate' ? 'pat' : k), v, k]).sort((a, b) => b[1] - a[1]), moves };
}
export function report(iso = isoOf()) {
  const d = today(iso), went = [], means = [], next = [], gs = G.gamesToday(), pa = past(), gf = gameFacts(); let grade = '';
  if (!d.t && !d.m && !gs.length && !d.l && !d.r && !(G.live.li || []).some(x => x.n && isoOf(new Date(x.start)) === iso)) return { grade: '', head: 'Danes še nisi treniral.', went: [], means: [], next: [dueMist().length ? `Začni s svojimi napakami: ${npl(dueMist().length, W.posA)} čaka.` : `Prvi korak je taktika: ${THEMES[pathInfo().key][0]}.`] };
  if (d.t) {
    const q = pct(d.tk || 0, d.t); went.push(`${npl(d.t, W.puzzle)}, ${d.tk || 0} v prvo (${q} %).`); grade = q >= 65 ? 'good' : q >= 50 ? 'mid' : 'bad';
    if (pa && d.t >= 6) went.push(q > pa.q + 4 ? `Bolje kot zadnji teden (${pa.q} %).` : q < pa.q - 4 ? `Slabše kot zadnji teden (${pa.q} %).` : `Enako kot zadnji teden (${pa.q} %).`);
    if (d.t >= 5) means.push(q >= 85 ? 'Naloge so zate lahke, zato bodo naslednje težje.' : q >= 65 ? 'Težavnost je prava: večino vidiš, ostalo se učiš.' : 'Pri vsaki tretji nalogi ali pogosteje ugibaš prvo potezo.'); if (q < 65 && d.t >= 5) next.push('Pred prvo potezo v glavi povej celo varianto: ti, on, ti. Šele potem premakni.');
    if (d.t > (+S.cap || 45)) means.push(`${d.t} nalog je veliko. Po 30 nalogah zbranost pade.`);
  }
  const li = (G.live.li || []).find(x => isoOf(new Date(x.start)) === iso); if (li?.n) went.push(`Na Lichessu še ${npl(li.n, W.puzzle)}, ${li.ok} pravilno.`);
  if (d.m) went.push(`${npl(d.m, W.pos)} iz tvojih partij, ${d.mk || 0} pravilno.`);
  if (gs.length) { const w = gs.filter(g => g.result === 'win').length, a = gs.map(G.myAcc).filter(v => v != null); went.push(`${npl(gs.length, W.game)}: ${npl(w, W.win)}${a.length ? `, natančnost ${Math.round(avg(a))} %` : ''}.`); }
  if (gf && gf.n >= 2) { if (gf.weak && gf.phases.length > 1) means.push(`V partijah izgubiš največ ${PHASE[gf.weak[0]][1]}.`); if (gf.timed >= 3 && gf.fast * 2 >= gf.timed) { means.push(`${gf.fast} od ${gf.timed} večjih napak si odigral v manj kot 5 sekundah.`); next.push('V partiji pred vsako potezo preštej do tri in preveri, kaj ti grozi.'); } }
  const st = G.stats(G.allGames().filter(g => g.src !== 'app').slice(0, 30)), wo = Object.entries(st.by || {}).map(([k, x]) => [k, x.length, G.stats(x).score]).filter(x => x[1] >= 3 && x[2] < 45).sort((a, b) => a[2] - b[2])[0]; if (wo) means.push(`Najslabše ti gre ${wo[0]}: ${wo[2]} % točk v ${wo[1]} partijah.`); if (st.time >= 25 && st.l >= 4) next.push('Četrtino porazov izgubiš na čas: igraj z dodatkom (10+5).');
  const nr = gs.filter(g => G.analysis(g.url) && !S.reviewed[g.url]).length; if (nr) next.push(`Preglej ${nr === 1 ? 'današnjo partijo' : `${nr} današnje partije`} in popravi napake.`); const week = G.allGames().filter(g => g.when > Date.now() - 7 * 864e5).length; if (!week && G.live.ready && S.user) next.push('Ta teden še nisi igral. Dve počasni partiji (10+0 ali daljši) naredita več kot 50 nalog.');
  if (dueMist().length) next.push(`Še ${npl(dueMist().length, W.pos)} iz tvojih partij čaka na ponovitev.`);
  return { grade, head: grade === 'good' ? 'Dober trening.' : grade === 'bad' ? 'Težko je šlo, a to je del učenja.' : 'Trening zabeležen.', went, means, next: next.slice(0, 3) };
}
/** Ena ali dve povedi za začetni zaslon. */
export function oneLiner() { const r = report(); if (!r.went.length) return r.next[0] || ''; return [r.went[0], r.means[0] || r.next[0]].filter(Boolean).join(' '); }

// ---------- Gemini ----------
const RULES = 'Si izkušen šahovski trener. Piši v slovenščini, tikaj, brez uvoda in brez pretirane hvale. Poteze opisuj z besedami (skakač na f3), ne s šahovskim zapisom. Sklepaj samo iz podanih podatkov; ne izmišljuj si potez, partij ali številk. Nasprotnika imenuj samo nasprotnik.';
const me = () => `Igralec ima rating ${G.rating()} (${S.platform === 'lichess' ? 'Lichess' : 'chess.com'} rapid), cilj 2000, ${minutes()} minut na dan, faza ${phase().name}.`;
export const PROMPT = {
  day: () => `${RULES}\n${me()}\nDanašnji podatki: ${JSON.stringify({ danes: today(), partije: G.gamesToday().map(g => ({ izid: g.result, barva: g.color, natancnost: G.myAcc(g), vecjihNapak: G.bigErrors(g) })), zadnjePartije: gameFacts(), pot: pathInfo() })}\nUgotovitve: ${JSON.stringify(report())}\nNapiši največ 110 besed: kako je šlo, kaj to pomeni, trije konkretni koraki za jutri.`,
  week: () => { const iso = isoOf(), D = Array.from({ length: 7 }, (_, i) => addDays(iso, -i)).map(d => ({ dan: d, ...(S.day[d] || {}), lekcija: S.done[d] || 0 })); return `${RULES}\n${me()}\nZadnjih 7 dni: ${JSON.stringify(D)}\nRating po dneh: ${JSON.stringify(S.hist.slice(-20))}\nPartije: ${JSON.stringify(gameFacts(20))}\nNiz dni: ${JSON.stringify(streaks())}. Najpogostejša luknja: ${JSON.stringify(weakTheme())}.\nNapiši tedenski pregled, največ 160 besed: kaj se je izboljšalo, kaj ne, ena glavna slabost z dokazom iz številk in načrt za naslednji teden v treh točkah.`; },
  move: x => `${RULES}\n${me()}\nPozicija (FEN): ${x.fen}. Na potezi je ${x.fen.split(' ')[1] === 'w' ? 'beli' : 'črni'}. ${x.played ? `Odigrana poteza: ${x.played}. ` : ''}Najboljša poteza po računalniku: ${x.best} z varianto ${x.pv}. ${x.reply ? `Na odigrano potezo nasprotnik odgovori: ${x.reply}. ` : ''}Izračunane ugotovitve: ${x.facts}\nV največ 70 besedah razloži začetniku, zakaj je najboljša poteza dobra${x.played ? ' in kaj je narobe z odigrano' : ''}. Povej tudi splošno pravilo, ki ga lahko uporabi drugič.`,
  plan: x => `${RULES}\n${me()}\nPozicija (FEN): ${x.fen}. Igralec ima ${x.me === 'w' ? 'bele' : 'črne'} figure. Izračunan načrt: ${x.plan.head} ${x.plan.text} Nasveti: ${x.plan.tips.join(' ')} Ocena: ${x.plan.state} Najboljša poteza po računalniku je ${x.best}; te poteze NE izdaj, opiši samo idejo.\nV največ 80 besedah po domače razloži, kaj naj zdaj poskuša in zakaj, kot bi mu trener šepetal ideje.`,
  game: x => `${RULES}\n${me()}\nPartija: ${JSON.stringify(x)}\nNapiši največ 120 besed: kako je partija tekla, kje se je odločila in dve stvari, ki naj ju naslednjič naredi drugače.`,
};
export async function askCoach(prompt) { if (!S.gemKey) throw new Error('nokey'); return (await gemini(S.gemKey, S.gemModel || 'gemini-3.5-flash', prompt)).replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[*-]\s+/gm, '• '); }
export { sum };

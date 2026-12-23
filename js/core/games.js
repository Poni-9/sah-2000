// Partije: branje s chess.com/Lichessa, partije iz aplikacije, analize in njihova vrsta. Pogledi se naročijo na dogodke 'games', 'analysis', 'progress'.
import { S, save } from './store.js';
import * as db from './db.js';
import * as net from './net.js';
import { analyzePgn, BIG, BAD, stopAnalysis } from './review.js';
import { line, pgnMoves } from './chessx.js';
import { addDays, emit, isoOf, midnight, npl, avg } from './util.js';
import { whyBad, whyGood } from './words.js';
import { openName } from '../data/names.js';

export const live = { profile: null, games: [], own: [], li: [], loading: false, at: 0, err: '', missing: 0, ready: false };
const an = new Map(), state = new Map(); // analize; stanje teka { i, n, stage, ww, err }
export const analysis = u => an.get(u) || null; export const running = u => state.get(u) || null;
export const rating = () => live.profile?.rapid || live.profile?.blitz || (S.hist.length ? S.hist[S.hist.length - 1].r : 0) || +S.rating0 || 800;
export const allGames = () => live.games.concat(live.own).sort((a, b) => b.when - a.when);
export const byUrl = u => live.games.find(g => g.url === u) || live.own.find(g => g.url === u) || null;
export const gamesToday = () => { const t = midnight(); return allGames().filter(g => g.when >= t); };
export const liUser = () => S.liUser || (S.platform === 'lichess' ? S.user : '');
export const account = () => (S.user ? `${S.platform}:${S.user.toLowerCase()}` : '');

let booted = null;
/** Najprej zadnji znani podatki iz naprave, da je zaslon poln takoj. */
export function boot() {
  return (booted = booted || (async () => {
    const [g, o, m] = await Promise.all([db.get('kv', 'games'), db.get('kv', 'own'), db.all('an')]);
    if (g && g.acc === account()) { live.games = g.games || []; live.profile = g.profile || null; live.li = g.li || []; live.at = g.at || 0; } live.own = o || []; for (const [k, v] of m) if (v && v.v >= 3) an.set(k, v); live.ready = true; emit('games');
  })());
}
let job = null, missT = 0, missN = 0;
export function refresh(quiet) { return (job = job || run(quiet).finally(() => { job = null; })); }
async function run(quiet) {
  await boot(); if (!S.user && !liUser()) return { fresh: 0 }; if (navigator.onLine === false) { live.err = 'Brez povezave: prikazani so zadnji znani podatki.'; emit('games'); return { fresh: 0, off: true }; }
  live.loading = true; live.err = ''; emit('loading'); const acc = account(), li = liUser(), jobs = []; let fresh = 0;
  if (S.user) {
    const L = S.platform === 'lichess';
    jobs.push((L ? net.liProfile : net.ccProfile)(S.user).then(p => { live.profile = p; const r = p.rapid || p.blitz; if (r) { const iso = isoOf(), h = S.hist.filter(x => x.iso !== iso); h.push({ iso, r }); S.hist = h.slice(-900); save(); } }).catch(e => { live.err = e.status === 404 ? `Uporabnika »${S.user}« na ${L ? 'Lichessu' : 'chess.com'} ni. Preveri ime v nastavitvah.` : 'Podatkov trenutno ni bilo mogoče prebrati. Prikazani so zadnji znani.'; }));
    jobs.push((L ? net.liGames : net.ccGames)(S.user).then(g => { const had = new Set(live.games.map(x => x.url)); fresh = had.size ? g.filter(x => !had.has(x.url)).length : 0; live.games = g; }).catch(e => { if (e.status !== 404) live.err = live.err || 'Partij trenutno ni bilo mogoče prebrati. Prikazane so zadnje shranjene.'; }));
  }
  if (li) jobs.push(net.liDays(li).then(d => { live.li = d; }).catch(() => {}));
  await Promise.all(jobs); live.loading = false; if (acc !== account()) return { fresh: 0 }; live.at = Date.now();
  // profil pove, kdaj si nazadnje igral; če te partije ni na seznamu, chess.com še zamuja
  const last = live.profile?.lastAt || 0, newest = live.games[0]?.when || 0; live.missing = last > newest + 9e4 && last > Date.now() - 1728e5 ? last : 0; clearTimeout(missT);
  if (live.missing && missN < 10) { missN++; missT = setTimeout(() => refresh(true), 6e4); } else if (!live.missing) missN = 0;
  for (const g of live.games) official(g); db.set('kv', 'games', { acc, at: live.at, profile: live.profile, games: live.games, li: live.li }); emit('games', { fresh, quiet }); if (S.autoAn !== false) auto(); return { fresh };
}
export function resetAccount() { live.profile = null; live.games = []; live.li = []; live.at = 0; live.err = ''; live.missing = 0; missN = 0; emit('games'); return refresh(); }

// ---------- partije, odigrane v aplikaciji ----------
export async function addOwn(g) { live.own = [g, ...live.own].slice(0, 80); await db.set('kv', 'own', live.own); emit('games', { fresh: 0 }); return g; }
export async function removeOwn(u) { live.own = live.own.filter(g => g.url !== u); an.delete(u); S.mistakes = S.mistakes.filter(m => m.url !== u); save(); await db.del('an', u); await db.set('kv', 'own', live.own); emit('games'); }

// ---------- analiza ----------
// Uradna natančnost chess.com (objavi jo šele, ko partijo tam pregledaš) ima prednost pred lastnim izračunom.
function official(g) { const a = an.get(g.url); if (!a || !g.acc || g.acc.w == null) return; const w = Math.round(g.acc.w), b = Math.round(g.acc.b); if (a.off && a.accW === w && a.accB === b) return; a.accW = w; a.accB = b; a.off = 1; db.set('an', g.url, a); }
/** Analizira partijo; če že teče, vrne isti obet. prio 2 = uporabnik gleda. */
const jobs = new Map();
export function analyze(g, prio = 1) {
  if (jobs.has(g.url)) return jobs.get(g.url);
  const st = { i: 0, n: 0, stage: 1, ww: [] }; state.set(g.url, st); emit('progress', g.url);
  const p = (async () => {
    try {
      const a = await analyzePgn(g.pgn, g.color, { depth: +S.depth || 12, prio, tag: 'an:' + g.url, onProgress: x => { Object.assign(st, x); emit('progress', g.url); } });
      an.set(g.url, a); official(g); await db.set('an', g.url, a); collect(g, a); state.delete(g.url); emit('analysis', g.url); return a;
    } catch (e) { if (/preklicano/.test(e.message)) state.delete(g.url); else { st.err = e.message; console.warn('analiza', e); } emit('progress', g.url); return null; } finally { jobs.delete(g.url); }
  })(); jobs.set(g.url, p); return p;
}
export const cancelAnalysis = u => stopAnalysis('an:' + u);
export async function dropAnalysis(u) { an.delete(u); await db.del('an', u); }
/** Slabe poteze gredo v vadbo iz lastnih partij. Pri ponovni analizi odpadejo tiste, ki po novem niso več napake. */
function collect(g, a) {
  const M = pgnMoves(g.pgn), now = Date.now(), old = new Map(S.mistakes.map(m => [m.id, m])), ids = new Set();
  const iso = isoOf(), rank = a.moves.filter(m => m.c === g.color && BAD.includes(m.cls)).sort((x, y) => y.loss - x.loss); a.moves.forEach((m, i) => {
    if (m.c !== g.color || !BAD.includes(m.cls) || !m.bu || (m.cls === 'inacc' && m.loss < 7)) return; const fen = M[i].before, id = `${fen}|${m.san}`, sol = line(fen, m.pv, 5); if (!sol.length) return; ids.add(id);
    let mo = ''; try { mo = whyBad(fen, m.u, m.rp, { uci: m.bu, pv: m.pv }).motif || whyGood(fen, m.bu, m.pv).motif; } catch (e) { /* brez motiva */ }
    const x = { id, mo, fen, color: g.color, played: m.san, best: sol[0].san, bu: m.bu, pv: sol.map(q => q.san), loss: Math.round(m.loss), cls: m.cls, mate: m.mate ? 1 : 0, url: g.url, opp: g.opp, n: m.n, rp: (m.rp || []).slice(0, 6) }, o = old.get(id);
    if (o) Object.assign(o, x); else S.mistakes.push({ ...x, added: now, lvl: 0, due: rank.indexOf(m) < 3 ? '' : addDays(iso, 1 + Math.floor((rank.indexOf(m) - 3) / 2)), tries: 0, ok: 0 });
  });
  S.mistakes = S.mistakes.filter(m => m.url !== g.url || ids.has(m.id)).slice(-300); save(); emit('mistakes');
}
// Vse nove partije zadnjih 14 dni (največ 10) analizira sama, eno za drugo, najnovejšo najprej.
let autoOn = false; const failed = new Set();
export async function auto() {
  if (autoOn) return; autoOn = true;
  const next = () => (document.hidden ? null : allGames().filter(g => g.when > Date.now() - 14 * 864e5).slice(0, 10).find(g => !an.has(g.url) && !jobs.has(g.url) && !failed.has(g.url)));
  try { for (let g; (g = next());) if (!(await analyze(g, 0))) failed.add(g.url); } finally { autoOn = false; }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && live.ready && S.autoAn !== false) auto(); });

// ---------- izpeljano ----------
export const resName = g => (g.result === 'win' ? 'Zmaga' : g.result === 'loss' ? 'Poraz' : 'Remi');
export const howName = g => (g.result === 'loss' ? { timeout: 'zmanjkalo ti je časa', checkmated: 'nasprotnik te je matiral', resigned: 'predal si', abandoned: 'zapustil si partijo' } : g.result === 'win' ? { timeout: 'nasprotniku je zmanjkalo časa', checkmated: 'matiral si', resigned: 'nasprotnik je predal', abandoned: 'nasprotnik je odšel' } : { stalemate: 'pat', repetition: 'ponovitev pozicije', agreed: 'dogovor', insufficient: 'premalo materiala', '50move': 'pravilo 50 potez', timevsinsufficient: 'čas proti premalo materiala', draw: 'remi' })[g.how] || '';
export const myAcc = g => { const a = an.get(g.url); return a ? (g.color === 'w' ? a.accW : a.accB) : null; };
export const bigErrors = g => { const a = an.get(g.url); return a ? a.moves.filter(m => m.c === g.color && BIG.includes(m.cls)).length : null; };
export const tcName = g => { const m = /^(\d+)(?:\+(\d+))?$/.exec(g.clock || ''); if (!m) return { rapid: 'rapid', blitz: 'hitropotezno', bullet: 'bullet', daily: 'dopisno', app: 'v aplikaciji' }[g.tc] || ''; const q = +m[1] / 60; return `${Number.isInteger(q) ? q : q.toFixed(1).replace('.', ',')}+${m[2] || 0}`; };
/** Kratek povzetek z besedami. */
export function summary(g) {
  const a = an.get(g.url); if (!a) return ''; const me = a.moves.filter(m => m.c === g.color), big = me.filter(m => BIG.includes(m.cls)), out = [];
  if (g.result === 'draw' && g.how === 'stalemate' && a.moves.length > 1 && (g.color === 'w' ? 1 : -1) * a.moves[a.moves.length - 2].cp > 300) out.push('Dobljeno pozicijo si spustil v pat.');
  if (!big.length) out.push('Brez večjih napak.'); else { const w = big.slice().sort((p, q) => q.loss - p.loss)[0]; out.push(`${npl(big.length, ['večja napaka', 'večji napaki', 'večje napake', 'večjih napak'])}, najdražja v ${w.n}. potezi.`); }
  const t = big.filter(m => m.t != null), f = t.filter(m => m.t < 5).length; if (t.length >= 2 && f * 2 >= t.length) out.push(`${f} od ${t.length} v manj kot 5 sekundah.`); if (g.result === 'loss' && g.how === 'timeout') out.push('Izgubil si na čas.'); return out.join(' ');
}
/** Ime otvoritve po slovensko (iz potez ali iz angleškega imena). */
export const opening = g => (g.osl === undefined ? (g.osl = openName(g.open)) : g.osl);
/** Sprememba ratinga po partiji (glede na prejšnjo partijo istega tempa). */
export function delta(g) { if (!g.my || !/^(cc|li)$/.test(g.src)) return null; const L = live.games, i = L.indexOf(g); if (i < 0) return null; const p = L.slice(i + 1).find(x => x.my && x.tc === g.tc); return p ? g.my - p.my : null; }
/** S kakšnim ratingom si igral: povprečje nasprotnikov ± izid (zadnjih n partij z znanim nasprotnikom). */
export function perf(gs, n = 10) { const a = gs.filter(g => g.or && g.src !== 'app').slice(0, n); if (a.length < 4) return null; const w = a.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'loss' ? -1 : 0), 0); return Math.round(avg(a.map(g => g.or)) + 400 * w / a.length); }
export const bestWin = gs => gs.filter(g => g.result === 'win' && g.or && g.src !== 'app').sort((a, b) => b.or - a.or)[0] || null;
/** Pozicije, v katerih si imel odločilno prednost, partije pa nisi dobil. */
const unc = new WeakMap();
export function unconverted() { const out = []; for (const g of allGames()) { const a = an.get(g.url); if (!a || g.result === 'win') continue; if (unc.has(a)) { const x = unc.get(a); if (x) out.push(x); continue; } unc.set(a, null); const s = g.color === 'w' ? 1 : -1; let b = null; a.moves.forEach((m, i) => { const cp = m.cp * s; if (m.c !== g.color && cp >= 350 && i >= 16 && i < a.moves.length - 3 && (!b || Math.min(cp, 1500) > Math.min(b.cp, 1500) + 40)) b = { i, cp }; }); if (b) { try { const M = pgnMoves(g.pgn), x = { fen: M[b.i].fen, url: g.url, opp: g.opp, or: g.or, color: g.color, n: Math.ceil((b.i + 1) / 2) + 1, cp: b.cp }; unc.set(a, x); out.push(x); } catch (e) { /* neberljiva partija */ } } } return out; }
export function stats(gs = allGames()) {
  const n = gs.length, w = gs.filter(g => g.result === 'win').length, l = gs.filter(g => g.result === 'loss').length, pt = x => (x.length ? Math.round(100 * x.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0) / x.length) : null), by = {}; for (const g of gs) { const o = opening(g); (by[o] = by[o] || []).push(g); }
  const acc = gs.map(myAcc).filter(v => v != null); return { n, w, l, d: n - w - l, score: pt(gs), white: pt(gs.filter(g => g.color === 'w')), black: pt(gs.filter(g => g.color === 'b')), time: l ? Math.round(100 * gs.filter(g => g.result === 'loss' && g.how === 'timeout').length / l) : 0, acc: acc.length ? Math.round(avg(acc)) : null, by };
}

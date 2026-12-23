// Lekcija dneva: določeni koraki s cilji, določeni enkrat na dan. Uporabnik ne izbira tem; vrstni red je vedno isti.
import { S, save, isDue } from './store.js';
import { isoOf, addDays, dayDiff, emit, clamp, npl, W, midnight } from './util.js';
import { THEMES, PATH, PATH_NEED, PATH_OK, PATH_RUN, phaseFor } from '../data/themes.js';
import { rating, allGames } from './games.js';
import * as L from '../data/lines.js';
import { ENDGAMES } from '../data/endgames.js';
import { LESSONS } from '../data/lessons.js';
import { repDue, repNew } from './repertoire.js';

export const EPOCH = '2026-12-21';
export const phase = () => phaseFor(rating(), S.platform);
// ---------- pot taktike ----------
export function pathInfo(p = S.path) {
  const idx = clamp(p.idx || 0, 0, PATH.length - 1), key = PATH[idx][0], h = (p.hist || {})[key] || [], last = h.slice(-PATH_NEED), ok = last.filter(Boolean).length; let run = 0; for (let k = h.length - 1; k >= 0 && h[k]; k--) run++;
  return { idx, key, why: PATH[idx][1], name: THEMES[key][0], total: PATH.length, n: h.length, last: last.length, ok, run, round: p.round || 1, pct: Math.min(1, Math.max(run / PATH_RUN, last.length >= PATH_NEED ? ok / PATH_OK : ok / PATH_NEED)) };
}
/** Zapiše rezultat naloge; vrne { advanced, info }. Po zadnji stopnji se začne nov krog s težjimi nalogami. */
export function pathRecord(theme, ok) {
  const p = S.path; p.hist = p.hist || {}; const h = (p.hist[theme] = p.hist[theme] || []); h.push(ok ? 1 : 0); if (h.length > 60) p.hist[theme] = h.slice(-60);
  const i = pathInfo(); let advanced = false; if (theme === i.key && ((i.last >= PATH_NEED && i.ok >= PATH_OK) || i.run >= PATH_RUN)) { advanced = true; if (i.idx < PATH.length - 1) p.idx = i.idx + 1; else { p.round = i.round + 1; p.idx = 0; p.hist = {}; } } save(); return { advanced, info: pathInfo() };
}
// ---------- sestava lekcije ----------
const PLAN = { 10: { mist: 3, tac: 5, A: 3 }, 20: { mist: 3, tac: 8, A: 5, B: 4 }, 30: { mist: 3, tac: 8, A: 4, game: 12, rev: 3 }, 45: { mist: 4, tac: 10, A: 5, B: 5, game: 16, rev: 5 }, 60: { mist: 5, tac: 12, A: 6, B: 6, jur: 5, game: 20, rev: 6 }, 90: { mist: 6, tac: 15, A: 7, B: 7, C: 6, jur: 5, game: 20, rev: 6, game2: 18 } };
const ROT = { 1: ['safe', 'end', 'les', 'quiz', 'mix', 'les', 'end'], 2: ['safe', 'les', 'end', 'quiz', 'mix', 'end', 'weak'], 3: ['end', 'les', 'mix', 'quiz', 'weak', 'end', 'safe'], 4: ['end', 'mix', 'les', 'weak', 'end', 'quiz', 'safe'], 5: ['end', 'mix', 'weak', 'end', 'les', 'mix', 'quiz'] };
export const dueMist = (iso = isoOf()) => S.mistakes.filter(m => isDue(m, iso)).sort((a, b) => (b.mate || 0) - (a.mate || 0) || b.loss - a.loss);
export const quizPool = () => L.TRICKS.filter(t => S.ol[t[0]]?.n || S.ol[t[0]]?.seen);
export const nextEnd = (ph = phase().id, skip = 0, iso = isoOf()) => { const ok = ENDGAMES.filter(e => e.ph <= Math.max(1, ph)), due = ok.filter(e => S.eg[e.id]?.lvl && isDue(S.eg[e.id], iso)), fresh = ok.filter(e => !S.eg[e.id]?.lvl), a = due.concat(fresh); return a[skip % Math.max(1, a.length)] || null; };
export const nextLesson = (skip = 0) => { const a = LESSONS.filter(l => !S.les[l.id]?.ok); return a[skip % Math.max(1, a.length)] || null; };
/** Motiv, ki ti v partijah največkrat uide, kot tema nalog. */
export function weakTheme() { const c = {}; for (const m of S.mistakes.slice(-80)) if (m.mo) c[m.mo] = (c[m.mo] || 0) + 1; const map = { mate: 'mateIn1', exchange: 'hangingPiece' }; const a = Object.entries(c).map(([k, n]) => [map[k] || k, n]).filter(([k]) => THEMES[k]).sort((a, b) => b[1] - a[1])[0]; return a && a[1] >= 3 ? { key: a[0], n: a[1] } : null; }

function make(kind, min, ctx) {
  const { iso, ph, k } = ctx;
  if (kind === 'mist') { const n = Math.min(dueMist(iso).length, S.pgoal || Math.round(min * 1.3)); return n ? { kind, key: 'mist', icon: 'target', min, goal: n, title: 'Ponovi svoje napake', text: `${npl(n, W.pos)} iz tvojih partij, ki so danes na vrsti.` } : null; }
  if (kind === 'tac') { const i = pathInfo(); return { kind, key: 'tac', icon: 'puzzle', min, goal: clamp(min, 5, 15), theme: i.key, title: `Taktika: ${i.name}`, text: THEMES[i.key][1] }; }
  if (kind === 'mix') { if (S.path.idx < 2 && (S.path.round || 1) === 1) return make('safe', min, ctx); return { kind: 'tac', key: 'mix', icon: 'puzzle', min, goal: clamp(min + 1, 5, 12), theme: 'mix', title: 'Mešana taktika', text: THEMES.mix[1] }; }
  if (kind === 'weak') { const w = weakTheme(); return w ? { kind: 'tac', key: 'weak', icon: 'bug', min, goal: clamp(min + 1, 5, 12), theme: w.key, title: `Tvoja luknja: ${THEMES[w.key][0]}`, text: `V zadnjih partijah ti je to ušlo ${npl(w.n, ['enkrat', 'dvakrat', 'trikrat', 'krat']).replace(/^\d+ (enkrat|dvakrat|trikrat)$/, '$1').replace(/ krat$/, '-krat')}.` } : make('mix', min, ctx); }
  if (kind === 'trick') { const t = L.nextLine(S.ol, iso); return t ? { kind, key: 'trick', icon: 'trick', min, goal: 1, line: t[0], title: `${L.lineDue(S.ol[t[0]], iso) ? 'Ponovi trik' : 'Nov trik'}: ${t[1]}`, text: t[3] } : null; }
  if (kind === 'rep') { const n = repDue(iso).length + repNew(1).length; return n ? { kind, key: 'rep', icon: 'tree', min, goal: 8, title: 'Otvoritev', text: 'Računalnik igra poteze, ki jih igrajo ljudje na tvojem nivoju. Ti odgovarjaš.' } : null; }
  if (kind === 'quiz') { return quizPool().length >= 3 ? { kind, key: 'quiz', icon: 'zap', min, goal: 5, title: 'Prepoznaj past', text: 'Nasprotnik je pravkar naredil napako. Najdi kazen.' } : make('safe', min, ctx); }
  if (kind === 'safe') return { kind, key: 'safe', icon: 'shield', min, goal: 10, title: 'Varna poteza?', text: 'Vidiš potezo in poveš, ali je varna ali izgubi figuro.' };
  if (kind === 'end') { const e = nextEnd(ph, k, iso); return e ? { kind, key: 'end', icon: 'king', min, goal: 1, end: e.id, title: `Končnica: ${e.name}`, text: e.short } : make('safe', min, ctx); }
  if (kind === 'les') { const l = nextLesson(k); return l ? { kind, key: 'les', icon: 'school', min, goal: 1, les: l.id, title: `Šola: ${l.name}`, text: l.short } : make('end', min, ctx); }
  if (kind === 'jur') return { kind, key: 'jur', icon: 'zap', min, goal: 1, title: 'Juriš: 3 minute', text: 'Čim več nalog v treh minutah. Tri napake in je konec.' };
  if (kind === 'game' || kind === 'game2') return { kind: 'game', key: kind, icon: 'play', min, goal: 1, title: `Partija ${min >= 15 ? '10+5 ali 15+10' : '10+0'}`, text: 'Ena počasna partija. Pred vsako potezo preveri, kaj ti grozi.' };
  if (kind === 'rev') return { kind, key: 'rev', icon: 'search', min, goal: 1, title: 'Popravi napake iz partije', text: 'Pri vsaki napaki sam najdeš boljšo potezo.' };
  return null;
}
export function buildLesson(iso, k, mins, ph) {
  const p = PLAN[mins] || PLAN[45], d = Math.max(0, dayDiff(EPOCH, iso)) + k * 3, ctx = { iso, ph, k }, rot = ROT[ph] || ROT[1], out = []; let t = { ...p };
  const A = L.dueLines(S.ol, iso).length ? 'trick' : repDue(iso).length >= 5 ? 'rep' : d % 2 ? 'rep' : 'trick', add = (kind, min) => { const s = make(kind, min, ctx); if (s && !out.some(o => o.key === s.key)) out.push(s); return !!s; };
  if (t.mist && !add('mist', t.mist)) t.tac += t.mist; add('tac', t.tac); if (t.A && !add(A, t.A)) add(A === 'trick' ? 'rep' : 'trick', t.A);
  if (t.B) add(rot[d % rot.length], t.B); if (t.C) add(rot[(d + 1) % rot.length], t.C) || add('safe', t.C); if (t.jur) add('jur', t.jur); if (t.game) add('game', t.game); if (t.rev) add('rev', t.rev); if (t.game2) add('game2', t.game2);
  return out;
}
export const curK = () => (S.cur && S.cur.iso === isoOf() ? S.cur.k : 0);
export const minutes = () => +(S.nowMin && S.nowMin.iso === isoOf() ? S.nowMin.m : S.minutes) || 45;
export function lesson() {
  const iso = isoOf(), k = curK(), mins = minutes(), ph = phase().id; if (!S.prog || S.prog.iso !== iso || S.prog.k !== k) S.prog = { iso, k, at: Date.now(), n: {}, ok: {} };
  const L0 = S.lesson; if (L0 && L0.v === 3 && L0.iso === iso && L0.k === k && L0.mins === mins) return L0;
  S.lesson = { v: 3, iso, k, mins, ph, steps: buildLesson(iso, k, mins, ph) }; save(); return S.lesson;
}
export function stepState(s) {
  const g = S.prog; let n = g.n[s.key] || 0; const since = g.k ? g.at : midnight();
  if (s.kind === 'game') { const c = allGames().filter(x => x.when >= since).length; if (c >= (s.key === 'game2' ? 2 : 1)) n = 1; }
  if (s.kind === 'rev' && n < 1) { const gs = allGames().filter(x => x.when >= since); if (gs.length && gs.every(x => S.reviewed[x.url])) n = 1; }
  return { n: Math.min(n, s.goal), done: g.ok[s.key] === 1 || (g.ok[s.key] !== 0 && n >= s.goal) };
}
export function steps() { return lesson().steps.map(s => ({ s, ...stepState(s) })); }
/** Zabeleži napredek koraka. Vrne { step, just } – just je true, ko je bil korak s tem končan. */
export function stepAdd(key, by = 1) { const l = lesson(), s = l.steps.find(x => x.key === key); if (!s) return { step: null, just: false }; const was = stepState(s).done; S.prog.n[key] = (S.prog.n[key] || 0) + by; if (S.prog.ok[key] === 0) delete S.prog.ok[key]; save(); const now = stepState(s).done; const all = checkLesson(); emit('lesson'); return { step: s, just: now && !was, n: stepState(s).n, all }; }
export function toggleStep(key) { const s = lesson().steps.find(x => x.key === key); if (!s) return; S.prog.ok[key] = stepState(s).done ? 0 : 1; save(); checkLesson(); emit('lesson'); }
export function checkLesson() { const st = steps(), all = st.length > 0 && st.every(x => x.done), iso = isoOf(), k = curK(); if (all && (+S.done[iso] || 0) < k + 1) { S.done[iso] = k + 1; save(); emit('lesson-done', { k }); } return all; }
export const nextStep = () => steps().find(x => !x.done) || null;
export function moreLesson() { S.cur = { iso: isoOf(), k: curK() + 1 }; S.prog = null; S.lesson = null; lesson(); emit('lesson'); }
export function setMinutes(m) { S.nowMin = { iso: isoOf(), m }; save(); lesson(); emit('lesson'); }
export function streaks(iso = isoOf()) {
  let cur = 0, d = S.done[iso] ? iso : addDays(iso, -1); while (S.done[d]) { cur++; d = addDays(d, -1); } const days = Object.keys(S.done).filter(k => S.done[k]).sort(); let best = 0, run = 0, prev = ''; for (const x of days) { run = prev && dayDiff(prev, x) === 1 ? run + 1 : 1; prev = x; best = Math.max(best, run); } return { cur, best: Math.max(best, cur), week: days.filter(x => dayDiff(x, iso) < 7 && dayDiff(x, iso) >= 0).length };
}
/** Dejanski tempo ratinga; računa se šele po 28 dneh podatkov, prej bi bil šum. */
export function pace(hist = S.hist, iso = isoOf(), goal = 2000) {
  const h = hist.filter(x => +x.r > 0).slice().sort((a, b) => (a.iso < b.iso ? -1 : 1)); if (!h.length) return null; const a = h[0], z = h[h.length - 1], days = dayDiff(a.iso, z.iso), o = { start: a.r, from: a.iso, now: z.r, days, change: z.r - a.r }, wk = [...h].reverse().find(x => dayDiff(x.iso, iso) >= 7); if (wk && dayDiff(wk.iso, iso) <= 12) o.week = z.r - wk.r;
  if (days >= 28) { const ref = h.find(x => dayDiff(x.iso, z.iso) <= 60) || a, dd = Math.max(1, dayDiff(ref.iso, z.iso)); o.month = Math.round((z.r - ref.r) / dd * 30); if (z.r < goal && o.month > 0) { o.months = Math.ceil((goal - z.r) / o.month); } } return o;
}

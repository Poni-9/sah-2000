// Kaj se odpre ob kliku in kaj sledi, ko je korak končan. Vsaka vaja je svoj modul in vrne opis strani: { title, build(p), … }.
import { openPage, toast, icon, sound, fadeIn } from '../core/ui.js';
import { S, count, today } from '../core/store.js';
import { lesson, steps, stepState, stepAdd, nextStep, moreLesson } from '../core/plan.js';
import { isoOf, pct } from '../core/util.js';

const M = {
  tac: () => import('./tactics.js'), mist: () => import('./mistakes.js'), trick: () => import('./lines.js'), rep: () => import('./rep.js'), quiz: () => import('./quiz.js'), end: () => import('./endgame.js'), les: () => import('./lesson.js'), safe: () => import('./safe.js'),
  jur: () => import('./rush.js'), coord: () => import('./coords.js'), ten: () => import('./ten.js'), game: () => import('./gamestep.js'), play: () => import('./bot.js'), review: () => import('./review.js'), rev: () => import('./review.js'), photo: () => import('./photo.js'), plan: () => import('./plan.js'),
};
export const preload = ks => Promise.all((ks || Object.keys(M)).map(k => M[k]().catch(() => 0)));
let opening = false;
/** Odpre vajo. from = stran, ki jo nova zamenja (brez vmesnega skoka na začetni zaslon). */
export async function go(kind, opts = {}, from) {
  if (opening) return; opening = true;
  try { const m = await M[kind](), o = await m.page({ kind, ...opts, from }); if (!o) return; return from && from.alive ? from.replace(o) : openPage(o); } catch (e) { console.error(e); toast('Tega dela aplikacije ni bilo mogoče naložiti. Preveri povezavo in poskusi znova.'); } finally { opening = false; }
}
export const startStep = (s, from) => go(s.kind, { key: s.key, goal: s.goal, theme: s.theme, line: s.line, end: s.end, les: s.les, step: s, have: stepState(s).n }, from);
export const startNext = from => { const n = nextStep(); if (n) return startStep(n.s, from); };
export const isStep = key => !!key && lesson().steps.some(s => s.key === key);

/**
 * Zaključek vaje na isti strani: rezultat, kaj pomeni in en gumb naprej.
 * o: { title, lines: [HTML], stats: [[vrednost, oznaka, razred]], key (korak lekcije), again(), extra: HTML, good }
 */
export function endPanel(p, o) {
  p.onKey = null; p.el.classList.remove('bp'); p.el.classList.add('endp'); p.right(''); p.progress(null); const st = o.key && isStep(o.key) ? steps() : null, me = st && st.find(x => x.s.key === o.key), done = me?.done, nx = st && done ? st.find(x => !x.done) : null, all = st && done && !nx, left = st ? st.filter(x => x.done).length : 0;
  if (o.good !== false) sound('done');
  p.title(all ? 'Lekcija končana' : done ? 'Korak narejen' : o.head || 'Konec vaje', st ? `Današnja lekcija: ${left} od ${st.length} korakov` : 'Prosta vaja');
  p.body.innerHTML = `<div class="endw"><div class="endi ${o.good === false ? 'mid' : ''}">${icon(all ? 'trophy' : o.icon || 'check')}</div><h1>${o.title}</h1>${o.stats?.length ? `<div class="sts">${o.stats.map(([v, l, c]) => `<div class="${c || ''}"><b>${v}</b><small>${l}</small></div>`).join('')}</div>` : ''}${(o.lines || []).filter(Boolean).map(t => `<p>${t}</p>`).join('')}${o.extra || ''}${st ? `<div class="mini-steps">${st.map(x => `<i class="${x.done ? 'on' : ''}"></i>`).join('')}</div>` : ''}${all ? daySummary() : ''}</div>`;
  fadeIn(p.body.firstElementChild, 14, 260); fadeIn(p.foot, 0, 220);
  const more = all ? { id: 'more', icon: 'plus', label: 'Še lekcija' } : null;
  p.acts([o.again && { id: 'again', icon: 'redo', label: 'Še enkrat' }, ...(o.acts || []), more, nx ? { id: 'next', go: true, icon: 'go', label: `Naprej: ${nx.s.title.replace(/^(Taktika|Nov trik|Ponovi trik|Šola|Končnica): /, '')}` } : { id: 'fin', go: true, icon: all ? 'check' : 'back', label: all ? 'Končano za danes' : 'Nazaj' }].filter(Boolean));
  p.on('again', () => o.again?.()); p.on('next', () => startStep(nx.s, p)); p.on('fin', () => p.close()); p.on('more', () => { moreLesson(); startNext(p); }); for (const [k, f] of Object.entries(o.on || {})) p.on(k, f);
  return { done, all, nx };
}
/** Kaj si danes naredil, v eni vrstici številk. */
export function dayNumbers(iso = isoOf()) {
  const d = today(iso), out = []; if (d.t) out.push([`${d.tk || 0}/${d.t}`, 'nalog v prvo', pct(d.tk || 0, d.t) >= 70 ? 'up' : '']); if (d.m) out.push([`${d.mk || 0}/${d.m}`, 'napak ponovljenih']); if (d.l) out.push([d.l, 'linij']); if (d.r) out.push([`${d.rk || 0}/${d.r}`, 'otvoritvenih potez']); if (d.s) out.push([`${d.sk || 0}/${d.s}`, 'varnih potez']); if (d.q) out.push([`${d.qk || 0}/${d.q}`, 'pasti']); if (d.e) out.push([d.e, 'končnic']); if (d.c) out.push([d.c, 'šola']); if (d.v) out.push([d.v, 'pregledov']); if (d.sec >= 60) out.push([Math.round(d.sec / 60), 'minut']); return out;
}
const daySummary = () => { const n = dayNumbers(); return n.length ? `<h2 class="mt">Danes skupaj</h2><div class="sts sm">${n.map(([v, l, c]) => `<div class="${c || ''}"><b>${v}</b><small>${l}</small></div>`).join('')}</div>` : ''; };
/** Pripis pod naslovom vaje, ko je del lekcije. */
export const stepSub = o => (o.key && isStep(o.key) ? 'Današnja lekcija' : 'Prosta vaja');
export { stepAdd, count, S };

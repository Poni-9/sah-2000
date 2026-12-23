// Poročila trenerja: današnje in tedensko. Prva stran je izračunana na napravi, Gemini doda besedilo po želji.
import { S } from '../core/store.js';
import { sheet, esc, icon, toast, bar } from '../core/ui.js';
import { report, PROMPT, askCoach, gameFacts } from '../core/coach.js';
import { dayNumbers, startNext } from '../play/flow.js';
import { nextStep, steps } from '../core/plan.js';
import { isoOf, addDays, npl, pl, W, sum, pct } from '../core/util.js';
import * as G from '../core/games.js';
import { PHASE } from '../core/review.js';

const li = a => `<ul class="li">${a.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
async function ai(s, prompt) { const b = s.body.querySelector('[data-ai]'), q = s.body.querySelector('.ait'); if (!S.gemKey) { s.close(); toast('Za trenerjev komentar vpiši Gemini ključ v Jaz → Nastavitve.'); return; } b.disabled = true; q.textContent = 'Trener piše …'; try { q.innerHTML = esc(await askCoach(prompt)).replace(/\n+/g, '<br>'); b.remove(); } catch (e) { q.textContent = e.message; b.disabled = false; } }
/** Štirje dnevni cilji: lekcija, naloge, partija, pozicije iz lastnih partij. */
function goals() { const iso = isoOf(), d = S.day[iso] || {}, st = steps(), ms = st.find(x => x.s.kind === 'mist'), tc = st.filter(x => ['tac', 'mix', 'weak'].includes(x.s.kind)), a = [['Lekcija', st.filter(x => x.done).length, st.length], ['Naloge', d.t || 0, tc.reduce((s, x) => s + x.s.goal, 0) || 10], ['Partija', G.gamesToday().length, 1], ['Moje napake', d.m || 0, S.pgoal || ms?.s.goal || 5]]; return `<div class="gls">${a.map(([t, v, m]) => `<div><span>${t}</span>${bar(Math.min(v, m), m)}<b>${v}/${m}</b></div>`).join('')}</div>`; }
export function openCoach() {
  const r = report(), n = dayNumbers(), nx = nextStep(), s = sheet('Trener', `<h2 class="${r.grade === 'good' ? 'up' : r.grade === 'bad' ? 'dn' : ''}">${esc(r.head)}</h2>${n.length ? `<div class="sts sm">${n.map(([v, l, c]) => `<div class="${c || ''}"><b>${v}</b><small>${l}</small></div>`).join('')}</div>` : ''}<h3 class="mt">Cilji dneva</h3>${goals()}${r.went.length ? `<h3 class="mt">Kako je šlo</h3>${li(r.went)}` : ''}${r.means.length ? `<h3 class="mt">Kaj to pomeni</h3>${li(r.means)}` : ''}${r.next.length ? `<h3 class="mt">Kaj narediti</h3>${li(r.next)}` : ''}<p class="ait"></p><div class="btns">${nx ? `<button type="button" class="go" data-n>${icon('go')}${esc(nx.s.title.replace(/^(Nov trik|Ponovi trik): /, ''))}</button>` : ''}<button type="button" class="sec" data-ai>${icon('sparkle')}Podrobneje</button></div>`);
  s.body.addEventListener('click', e => { if (e.target.closest('[data-n]')) { s.close(); startNext(); } else if (e.target.closest('[data-ai]')) ai(s, PROMPT.day()); });
}
export function openWeek() {
  const iso = isoOf(), D = Array.from({ length: 7 }, (_, i) => S.day[addDays(iso, -i)] || {}), P = Array.from({ length: 7 }, (_, i) => S.day[addDays(iso, -7 - i)] || {}), t = d => sum(d.map(x => x.t || 0)), k = d => sum(d.map(x => x.tk || 0)), gs = G.allGames().filter(g => g.when > Date.now() - 7 * 864e5), f = gameFacts(20), les = sum(Array.from({ length: 7 }, (_, i) => +S.done[addDays(iso, -i)] || 0)), lp = sum(Array.from({ length: 7 }, (_, i) => +S.done[addDays(iso, -7 - i)] || 0)), h = S.hist.filter(x => x.iso >= addDays(iso, -7)), dr = h.length > 1 ? h[h.length - 1].r - h[0].r : null;
  const L = [t(D) ? `Taktika: ${npl(t(D), W.puzzle)}, ${pct(k(D), t(D))} % v prvo${t(P) ? ` (teden prej ${pct(k(P), t(P))} %)` : ''}.` : 'Ta teden nisi reševal nalog.', gs.length ? `Partije: ${gs.length}, od tega ${npl(gs.filter(g => g.result === 'win').length, W.win)}.` : 'Ta teden nisi igral nobene partije.', ...(f && f.n >= 2 ? [`Na partijo narediš ${String(f.perGame).replace('.', ',')} večje napake.`, ...(f.motifs[0] ? [`Najpogosteje ti uide: ${f.motifs[0][0]} (${f.motifs[0][1]}-krat).`] : []), ...(f.weak && f.phases.length > 1 ? [`Najšibkejši si ${PHASE[f.weak[0]][1]}.`] : [])] : [])];
  const s = sheet('Tedenski pregled', `<div class="sts sm"><div><b>${les}</b><small>${pl(les, ['lekcija', 'lekciji', 'lekcije', 'lekcij'])}${lp ? ` (prej ${lp})` : ''}</small></div><div><b>${Math.round(sum(D.map(d => d.sec || 0)) / 60)}</b><small>minut</small></div><div class="${dr > 0 ? 'up' : dr < 0 ? 'dn' : ''}"><b>${dr == null ? '–' : (dr > 0 ? '+' : '') + dr}</b><small>rating</small></div></div>${li(L)}<p class="ait"></p><button type="button" class="sec w" data-ai>${icon('sparkle')}Trenerjev pregled tedna</button>`); s.body.addEventListener('click', e => { if (e.target.closest('[data-ai]')) ai(s, PROMPT.week()); });
}

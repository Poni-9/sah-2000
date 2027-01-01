// Vadba: vse vaje na enem mestu. Vsaka ploščica pove, kje si; klik takoj odpre vajo.
import { S, save, isDue } from '../core/store.js';
import { esc, icon, bar, sheet } from '../core/ui.js';
import * as P from '../core/plan.js';
import * as L from '../data/lines.js';
import { ENDGAMES } from '../data/endgames.js';
import { LESSONS } from '../data/lessons.js';
import { THEMES, PATH } from '../data/themes.js';
import { repStats } from '../core/repertoire.js';
import { go } from '../play/flow.js';
import { unconverted, rating } from '../core/games.js';
import { mini } from '../core/board.js';
import { isoOf, npl, W } from '../core/util.js';

const tile = (id, ic, name, info, v, max, cls = '') => `<button type="button" class="tile ${cls}" data-do="${id}">${icon(ic)}<b>${name}</b><small>${info}</small>${max ? bar(v, max) : ''}</button>`;
export function render() {
  const iso = isoOf(), i = P.pathInfo(), due = P.dueMist().length, L0 = L.ORDER, known = L0.filter(l => L.learned(S.ol, l)).length, ld = L.dueLines(S.ol, iso).length, R = repStats(), E = ENDGAMES.filter(e => S.eg[e.id]?.lvl).length, ed = ENDGAMES.filter(e => S.eg[e.id]?.lvl && isDue(S.eg[e.id], iso)).length, C = LESSONS.filter(l => S.les[l.id]?.ok).length, w = P.weakTheme(), ff = S.fails.filter(f => f.due <= iso).length, un = unconverted();
  return `<div class="hd"><h1>Vadba</h1></div>
  <button type="button" class="card path" data-do="path"><span class="pn">${i.idx + 1}<small>/${i.total}</small></span><span><small>Pot taktike${i.round > 1 ? ` · ${i.round}. krog` : ''}</small><b>${esc(i.name)}</b>${bar(i.pct, 1)}</span>${icon('go')}</button>
  <button type="button" class="row phr" data-do="photo"><span class="dot">${icon('camera')}</span><span><b>Slikaj pozicijo</b><small>${S.shots?.length ? `${npl(S.shots.length, W.pos)} čaka na razlago` : 'Povem ti, kaj je načrt'}</small></span>${icon('next')}</button>
  <div class="tiles">${tile('mist', 'target', 'Moje napake', due ? `<em>${due > 20 ? '20+' : due} na vrsti</em>` : S.mistakes.length ? 'vse ponovljeno' : 'iz tvojih partij', S.mistakes.filter(m => (m.lvl || 0) >= 3).length, S.mistakes.length || 1)}
  ${tile('lines', 'trick', 'Triki in pasti', ld ? `<em>${ld} na vrsti</em>` : `znaš ${known} od ${L0.length}`, known, L0.length)}
  ${tile('rep', 'tree', 'Otvoritev', R.due ? `<em>${R.due} na vrsti</em>` : `pokritost ${R.cover} %`, R.cover, 100)}
  ${tile('end', 'king', 'Končnice', ed ? `<em>${ed} na vrsti</em>` : `${E} od ${ENDGAMES.length}`, E, ENDGAMES.length)}
  ${tile('school', 'school', 'Šola', `${C} od ${LESSONS.length} lekcij`, C, LESSONS.length)}
  ${tile('mix', 'puzzle', 'Mešana taktika', S.tr.r ? `rating nalog ${S.tr.r}` : 'vse teme')}</div>
  <h2 class="mt">Kratke vaje</h2><div class="tiles sm">${tile('jur', 'zap', 'Juriš', S.best.jur3 ? `rekord ${S.best.jur3}` : '3 minute')}${tile('safe', 'shield', 'Varna poteza?', S.best.safe ? `najboljše ${S.best.safe} %` : '10 pozicij')}${tile('quiz', 'flag', 'Prepoznaj past', 'iz naučenih trikov')}${tile('ten', 'train', 'Prvih 10 potez', S.ten.n ? `${S.ten.pass} od ${S.ten.n} uspešno` : 'po načelih')}${tile('coord', 'grid', 'Koordinate', S.best.sqw ? `rekord ${S.best.sqw}` : 'beri šahovnico')}${un.length ? tile('win', 'crown', 'Dobi dobljeno', `<em>${npl(un.length, W.pos)}</em>`) : ''}${tile('theme', 'list', 'Izberi temo', `${Object.keys(THEMES).length} tem`)}</div>
  ${w ? `<button type="button" class="row mt" data-do="weak"><span class="dot">${icon('bug')}</span><span><b>Tvoja luknja: ${esc(THEMES[w.key][0])}</b><small>V zadnjih partijah ti je to ušlo ${w.n}-krat.</small></span>${icon('next')}</button>` : ''}${ff ? `<button type="button" class="row mt" data-do="fails"><span class="dot">${icon('redo')}</span><span><b>Ponovi zgrešene naloge</b><small>${npl(ff, W.puzzle)} na vrsti</small></span>${icon('next')}</button>` : ''}`;
}
export const actions = {
  path() { const i = P.pathInfo(), s = sheet('Pot taktike', `<p class="sub">Teme gredo po vrsti. Stopnja je opravljena pri 8 od zadnjih 10 v prvo ali pri 6 zapored.</p><button type="button" class="go w mt" data-go>${icon('go')}Vadi: ${esc(i.name)}</button><ol class="pth">${PATH.map(([k, why], n) => `<li class="${n < i.idx ? 'done' : n === i.idx ? 'now' : ''}"><i>${n < i.idx ? icon('check') : n + 1}</i><span><b>${esc(THEMES[k][0])}</b><small>${n === i.idx ? `${i.ok} od zadnjih ${i.last || 0} v prvo` : esc(why)}</small></span></li>`).join('')}</ol>`); s.body.addEventListener('click', e => { if (e.target.closest('[data-go]')) { s.close(); go('tac', { theme: 'path' }); } }); },
  photo() { go('photo'); }, mist() { go('mist', { list: 1 }); }, lines() { go('trick', { list: 1 }); }, rep() { go('rep', { goal: 10 }); }, end() { go('end', { list: 1 }); }, school() { go('les', { list: 1 }); }, mix() { go('tac', { theme: 'mix' }); }, jur() { go('jur'); }, safe() { go('safe', {}); }, quiz() { go('quiz', {}); }, ten() { go('ten', {}); }, coord() { go('coord', {}); },
  win() { const a = unconverted(), s = sheet('Dobi dobljeno', `<p class="sub">V teh pozicijah iz tvojih partij si imel odločilno prednost, zmage pa ni bilo. Pripelji jih do konca proti nasprotniku na isti ravni.</p><div class="mgrid">${a.slice(0, 9).map((x, i) => `<button type="button" data-i="${i}">${mini(x.fen, x.color)}<b>Proti ${esc(x.opp)}</b><small>${x.n}. poteza</small></button>`).join('')}</div>`, { wide: true }); s.body.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = a[+b.dataset.i]; s.close(); go('play', { fen: x.fen, color: x.color, level: x.or || rating(), note: 'Dobi dobljeno' }); }); },
  weak() { const w = P.weakTheme(); if (w) go('tac', { theme: w.key }); }, async fails() { const { dueFails } = await import('../core/bank.js'), a = await dueFails('', isoOf(), 12); if (a.length) go('tac', { theme: 'mix', goal: a.length, queue0: a }); },
  theme() { const s = sheet('Izberi temo', `<div class="thl">${Object.entries(THEMES).map(([k, t]) => `<button type="button" data-t="${k}"><b>${esc(t[0])}</b><small>${esc(t[1])}</small></button>`).join('')}</div>`, { wide: true }); s.body.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { s.close(); go('tac', { theme: b.dataset.t }); } }); },
};
export { save };

// Igraj: partija proti človeškemu nasprotniku na izbrani ravni, nadaljevanje začete partije ali igra na chess.com.
import { S, save } from '../core/store.js';
import { esc, icon, seg, toast } from '../core/ui.js';
import * as G from '../core/games.js';
import { go } from '../play/flow.js';
import { levelName } from '../play/bot.js';
import { gameRow } from './rows.js';
import { relDay, hm } from '../core/util.js';

const B = () => (S.bot = S.bot || { level: 0, color: 'r', clock: '' }), lev = () => B().level || Math.max(400, Math.min(2300, Math.round(G.rating() / 50) * 50));
export function render() {
  const b = B(), p = S.play, own = G.live.own.slice(0, 5), r = G.rating(), l = lev(), d = l - r;
  return `<div class="hd"><h1>Igraj</h1></div>
  ${p ? `<section class="hero"><div class="ht"><span class="dot big">${icon('play')}</span><div><small>${relDay(p.at)} ob ${hm(p.at)}</small><b>Nadaljuj partijo</b><p>Nasprotnik ${p.level}, ${Math.ceil(p.moves.length / 2)}. poteza${p.note ? `, ${esc(p.note)}` : ''}</p></div></div><div class="btns"><button type="button" class="go" data-do="resume">${icon('go')}Nadaljuj</button><button type="button" class="sec" data-do="drop">Opusti</button></div></section>` : ''}
  <section class="card"><h2>Proti računalniku, ki igra kot človek</h2><p class="sub">Dela napake, ki jih delajo ljudje s tem ratingom. Partija gre v analizo kot vsaka druga.</p>
  <div class="lvl"><b data-lv>${l}</b><span data-ln>${b.level ? levelName(l) : 'tvoja raven'}</span><button type="button" class="chip" data-do="mine" ${Math.abs(d) < 26 ? 'disabled' : ''}>Moja raven</button></div><input type="range" min="400" max="2300" step="50" value="${l}" data-r="level" aria-label="Raven nasprotnika">
  <label class="f">Barva</label>${seg('color', [['r', 'Naključno'], ['w', 'Bele'], ['b', 'Črne']], b.color)}<label class="f">Čas</label>${seg('clock', [['', 'Brez ure'], ['5+0', '5+0'], ['10+0', '10+0'], ['10+5', '10+5'], ['15+10', '15+10']], b.clock)}<label class="f">Pomoč trenerja</label>${seg('help', [[0, 'Brez'], [1, 'Opozori me'], [2, 'In grožnje']], S.help ?? 1)}
  <button type="button" class="go w mt" data-do="start">${icon('play')}Začni partijo</button></section>
  <button type="button" class="row mt" data-do="photo"><span class="dot">${icon('camera')}</span><span><b>Slikaj pozicijo</b><small>Načrt z besedami ali igra od tam naprej</small></span>${icon('next')}</button>
  <a class="row" target="_blank" rel="noopener" href="${S.platform === 'lichess' ? 'https://lichess.org/' : 'https://www.chess.com/play/online'}"><span class="dot">${icon('ext')}</span><span><b>Igraj na ${S.platform === 'lichess' ? 'Lichessu' : 'chess.com'}</b><small>Partija se tu pokaže sama in se analizira.</small></span>${icon('next')}</a>
  ${own.length ? `<h2 class="mt">Partije v aplikaciji</h2>${own.map(gameRow).join('')}` : ''}`;
}
export const actions = {
  photo() { go('photo'); },
  start() { const b = B(); if (S.play && S.play.moves.length > 6) toast('Prejšnja začeta partija je opuščena.'); S.play = null; save(); go('play', { level: lev(), color: b.color, clock: b.clock }); }, resume() { go('play', { resume: 1 }); }, drop() { S.play = null; save(); dispatchEvent(new CustomEvent('page-closed')); }, mine() { B().level = 0; save(); dispatchEvent(new CustomEvent('page-closed')); }, game(b) { go('review', { url: b.dataset.u }); },
};
function seg_(n, v) { if (n === 'help') S.help = +v; else B()[n] = v; save(); dispatchEvent(new CustomEvent('page-closed')); }
export { seg_ as seg };
export function input(t) { if (t.dataset.r === 'level') { B().level = +t.value; save(); const c = t.closest('.card'); c.querySelector('[data-lv]').textContent = t.value; c.querySelector('[data-ln]').textContent = levelName(+t.value); const m = c.querySelector('[data-do=mine]'); m.disabled = Math.abs(+t.value - G.rating()) < 26; } }

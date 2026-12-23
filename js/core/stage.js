// Postavitev strani s šahovnico: trak ocene, trakova igralcev, šahovnica, oblaček trenerja. Vse višine so stalne, zato se zaslon nikoli ne premakne.
import { createBoard, MARKS } from './board.js';
import { evalText } from './words.js';
import { taken } from './chessx.js';
import { winPct } from './review.js';
import { $, esc, put } from './util.js';
import { icon } from './icons.js';

const AV = { think: ['bot', ''], info: ['info', ''], hint: ['hint', ''], book: ['book', ''] };
export const mk = k => (MARKS[k] ? `<i class="mk" style="background:${MARKS[k][1]}">${MARKS[k][0]}</i>` : '');
/** strips: trakova igralcev; evb: trak ocene; extra: HTML nad oblačkom z višino extraH (px); say: najmanjša višina oblačka. */
export function stage(p, { orient = 'w', fen, strips = false, evb = false, extra = '', extraH = 0, say = 104 } = {}) {
  p.el.classList.add('bp'); const st = p.el.style; st.setProperty('--strips', `${(strips ? 60 : 0) + (evb ? 16 : 0)}px`); st.setProperty('--extra', `${extraH}px`); st.setProperty('--say', `${say}px`);
  p.body.innerHTML = `<div class="bcol">${evb ? '<div class="evb" aria-hidden="true"><i></i><span></span></div>' : ''}${strips ? '<div class="pls"></div>' : ''}<div class="bd"></div>${strips ? '<div class="pls"></div>' : ''}</div><div class="icol">${extra ? `<div class="xt" style="height:${extraH}px">${extra}</div>` : ''}<div class="say" aria-live="polite"><div class="av"></div><div class="bub"></div></div></div>`;
  const board = createBoard($('.bd', p.body), { orient, fen }), av = $('.av', p.body), bub = $('.bub', p.body), sayEl = $('.say', p.body), ps = p.body.querySelectorAll('.pls'), ev = $('.evb', p.body);
  p.off(() => board.destroy());
  const s = {
    board, bub, sayEl, xt: $('.xt', p.body), alive: () => p.alive,
    /** k: think | info | hint | book ali razred poteze (ok, no, best, blunder …) */
    say(html, k = 'think') { const m = MARKS[k], a = AV[k]; av.style.background = m ? m[1] : ''; av.style.color = m ? '#fff' : ''; put(av, m ? m[0] : icon(a ? a[0] : 'bot')); if (put(bub, html)) { sayEl.scrollTop = 0; bub.classList.remove('fade'); void bub.offsetWidth; bub.classList.add('fade'); } },
    /** Trak igralca: i 0 = zgoraj, 1 = spodaj. */
    strip(i, { name, sub, fen: f, color, clock, on }) { const e = ps[i]; if (!e) return; const t = f ? taken(f) : null, mine = t ? t[color] : [], d = t ? (color === 'w' ? t.diff : -t.diff) : 0; put(e, `<b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<span class="tk"><span class="tp">${mine.map((q, k) => { const g = mine[k + 1] !== q ? ' gp' : ''; return `<i class="pc ${color === 'w' ? 'b' : 'w'}${q}${g}"></i>`; }).join('')}</span>${d > 0 ? `<em>+${d}</em>` : ''}</span>${clock != null ? `<span class="ck">${clock}</span>` : ''}`); e.classList.toggle('on', !!on); },
    ev(cp, mate) { if (!ev) return; const w = winPct(cp); $('i', ev).style.transform = `scaleX(${(board.orient === 'w' ? w : 100 - w) / 100})`; const lead = cp === 0 ? board.orient : cp > 0 ? 'w' : 'b'; ev.classList.toggle('b', lead !== board.orient); ev.classList.toggle('flip', board.orient === 'b'); $('span', ev).textContent = evalText(Math.abs(cp), mate); },
  };
  return s;
}

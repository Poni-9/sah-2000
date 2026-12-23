// Zapis potez: na telefonu ena vrstica, na širokem zaslonu tabela v dveh stolpcih. Uporabljata ga pregled in partija.
import { mv } from './words.js';
import { MARKS } from './board.js';
import { calm } from './ui.js';

const QUIET = ['best', 'exc', 'good', 'book'];
export const movesHtml = '<div class="mvs" aria-label="Poteze"></div>';
/** M: poteze z before, san in color; cls: razred vsake poteze (po želji). */
export function moveStrip(el) {
  let last = 0;
  return {
    set(M, cls = []) { el.innerHTML = M.map((m, i) => `${m.color === 'w' || !i ? `<em>${m.before.split(' ')[5]}.</em>${m.color === 'b' ? '<i></i>' : ''}` : ''}<button type="button" data-i="${i + 1}">${mv(m.san)}${cls[i] && !QUIET.includes(cls[i]) ? `<u style="background:${MARKS[cls[i]][1]}"></u>` : ''}</button>`).join(''); },
    at(k) { const on = el.querySelector('.on'), b = el.querySelector(`[data-i="${k}"]`); if (on !== b) { on?.classList.remove('on'); b?.classList.add('on'); } el.scrollTo(b ? { left: b.offsetLeft - el.clientWidth / 2 + b.offsetWidth / 2, top: b.offsetTop - el.clientHeight / 2 + b.offsetHeight / 2, behavior: calm() || Math.abs(k - last) > 4 ? 'auto' : 'smooth' } : { left: 0, top: 0 }); last = k; },
  };
}

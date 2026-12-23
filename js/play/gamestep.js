// Korak »Partija«: igraš na chess.com (šteje se sama) ali v aplikaciji proti človeškemu nasprotniku na svoji ravni.
import { sheet, icon, esc } from '../core/ui.js';
import { go, S } from './flow.js';
import { CHECK } from '../core/coach.js';
import { rating } from '../core/games.js';

export function page({ key, step, from }) {
  const li = S.platform === 'lichess', s = sheet(step?.title || 'Partija', `<p>Ena počasna partija. Pred vsako potezo:</p><ol class="li">${CHECK.map(t => `<li>${t}</li>`).join('')}</ol><div class="btns col"><a class="go" target="_blank" rel="noopener" href="${li ? 'https://lichess.org/?any#hook' : 'https://www.chess.com/play/online'}">${icon('ext')}Igraj na ${li ? 'Lichessu' : 'chess.com'}</a><button type="button" class="sec" data-g>${icon('bot')}Igraj v aplikaciji (rating ${esc(rating())})</button></div><p class="sub mt">Partijo s ${li ? 'Lichessa' : 'chess.com'} aplikacija najde sama, korak se odkljuka in analiza se začne.</p>`);
  s.body.addEventListener('click', e => { if (e.target.closest('[data-g]')) { s.close(); go('play', { key }, from); } else if (e.target.closest('a')) { s.close(); from?.close(); } }); return null;
}

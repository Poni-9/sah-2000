// Vrstica partije: izid, nasprotnik, natančnost, stanje analize. Uporabljata jo Danes in Partije.
import { S } from '../core/store.js';
import { esc, icon, bar } from '../core/ui.js';
import * as G from '../core/games.js';
import { relDay, hm } from '../core/util.js';

export function gameRow(g) {
  const a = G.analysis(g.url), r = G.running(g.url), acc = G.myAcc(g), big = G.bigErrors(g), d = G.delta(g), nw = a && !S.reviewed[g.url] && Date.now() - g.when < 2 * 864e5; let right;
  if (a) right = `<span class="gr"><b>${acc == null ? '–' : acc + ' %'}</b><small>${big ? `<i class="${big >= 3 ? 'dn' : 'am'}">${big} ${big === 1 ? 'napaka' : big === 2 ? 'napaki' : big < 5 ? 'napake' : 'napak'}</i>` : '<i class="up">brez napak</i>'}</small></span>`;
  else if (r) right = r.err ? `<span class="gr"><small class="dn">napaka</small></span>` : `<span class="gr"><b>${r.n ? Math.round(100 * (r.stage === 2 ? 0.8 + 0.2 * r.i / r.n : 0.8 * r.i / r.n)) : 0} %</b><small>analiza</small></span>`;
  else right = `<span class="gr"><small>analiziraj</small></span>`;
  return `<button type="button" class="row gm ${g.result}" data-do="game" data-u="${esc(g.url)}" data-k="${esc(g.url)}"><i class="gc ${g.color}" title="${g.color === 'w' ? 'Igral si z belimi' : 'Igral si s črnimi'}"></i><span><b>${nw ? '<u title="Še nepregledana"></u>' : ''}${G.resName(g)} proti ${esc(g.opp)}${g.or ? ` <em>${g.or}</em>` : ''}</b><small>${d ? `<i class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</i> · ` : ''}${relDay(g.when)} ${hm(g.when)} · ${G.tcName(g)} · ${esc(G.opening(g))}</small>${r && !r.err ? bar(r.stage === 2 ? 0.8 + 0.2 * (r.i / (r.n || 1)) : 0.8 * (r.i / (r.n || 1)), 1) : ''}</span>${right}</button>`;
}
export { icon };

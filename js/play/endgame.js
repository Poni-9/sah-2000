// Končnice proti Stockfishu: pravilo, nato igra do konca. Ko poteza izpusti zmago ali remi, to takoj poveš in potezo vrneš.
import { stage } from '../core/stage.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { save, srs, isDue } from '../core/store.js';
import { ENDGAMES, endById, GOALS } from '../data/endgames.js';
import { play, Chess, endReason, material } from '../core/chessx.js';
import { evaluate, warm } from '../core/engine.js';
import { said, whyBad } from '../core/words.js';
import { arrow, mini } from '../core/board.js';
import { esc, moveSound, sound, buzz } from '../core/ui.js';
import { isoOf, dueText } from '../core/util.js';
import { wait } from './solver.js';

export function page({ key = '', end, list }) { return list || !end ? listPage() : trainer(endById(end), key); }
function trainer(e, key, variant) {
  const prog = S.eg[e.id] || { lvl: 0, n: 0 }, fen0 = e.fens[(variant ?? prog.n ?? 0) % e.fens.length], me = e.side, draw = e.goal === 'draw', limit = draw ? Math.min(14, e.max) : e.max;
  return { id: 'end', title: e.name, sub: stepSub({ key }), build(p) {
    warm(); const st = stage(p, { orient: me, fen: fen0, say: 132 }); let hist = [{ fen: fen0, last: '' }], busy = true, over = false, slips = 0, hints = 0, moves = 0, tok = 0; p.off(() => { tok++; });
    const cur = () => hist[hist.length - 1], acts = () => p.acts([{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'how', icon: 'book', label: 'Kako' }, { id: 'undo', icon: 'undo', label: 'Vrni', off: hist.length < 3 }, { id: 'redo', icon: 'redo', label: 'Znova' }]);
    const how = `<b>${GOALS[e.goal]}</b><ol class="li">${e.how.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`, status = () => `${GOALS[e.goal]} ${draw ? `Zdrži ${limit} potez (${moves}).` : `Poteza ${moves + 1}.`}`;
    const put = o => st.board.set(cur().fen, { last: cur().last, move: busy || over ? null : onMove, ...o });
    function begin() { st.say(how, 'book'); p.acts([{ id: 'start', go: true, icon: 'go', label: 'Začni' }]); st.board.set(fen0, {}); }
    p.on('start', () => { acts(); if (cur().fen.split(' ')[1] !== me) reply(); else { busy = false; put(); st.say(status()); } });
    async function onMove(uci, m) {
      if (busy || over) return; busy = true; const t = ++tok; hist.push({ fen: m.fen, last: m.last }); moves++; put(); moveSound(m); if (m.mate) return win('Mat.'); if (m.over) return draw ? win(cap1(endReason(m.fen))) : lost(m, endReason(m.fen) === 'pat' ? 'To je pat: partija je remi.' : `Partija je remi (${endReason(m.fen)}).`);
      const r = await evaluate(m.fen, { depth: 15, ms: 900, tag: 'end' }).catch(() => null); if (!r || t !== tok || !p.alive) return; const v = -r.cp;
      if (draw ? v < -220 : v < 220) return slip(m, r);
      if (!draw && m.promotion && !(r.best && r.best.slice(2, 4) === m.last[1])) { if (e.goal === 'promote' || material(m.fen).diff * (me === 'w' ? 1 : -1) >= 5) return win('Kmet je dama, zmaga je tvoja.'); }
      if (e.goal === 'win' && v >= 1100 && material(m.fen).diff * (me === 'w' ? 1 : -1) >= 8) return win('Prednost je odločilna.'); if (draw && moves >= limit) return win('Remi je držal.'); if (!draw && moves >= limit * 1.5) return win('Predolgo traja, a zmago še držiš.', true);
      await answer(r, t);
    }
    async function answer(r, t) { await wait(260); if (t !== tok || !p.alive) return; const o = r.best && play(cur().fen, r.best); if (!o) return win('Nasprotnik nima več poteze.'); hist.push({ fen: o.fen, last: o.last }); busy = false; if (o.over) { put(); moveSound(o); return o.mate ? lost(null, 'Nasprotnik te je matiral.') : draw ? win('Remi.') : lost(null, 'Partija je remi.'); } put(); moveSound(o); acts(); st.say(`${status()} <span class="mu">Nasprotnik: ${esc(said(o))}.</span>`); }
    async function reply() { busy = true; const t = ++tok, r = await evaluate(cur().fen, { depth: 14, ms: 800, tag: 'end' }).catch(() => null); if (r && t === tok) answer(r, t); }
    // Poteza, ki izpusti rezultat: pokaži zakaj in jo vrni.
    async function slip(m, r) { slips++; sound('bad'); buzz([40, 40, 40]); st.board.set(m.fen, { last: m.last, tint: 'no', marks: [{ sq: m.last[1], k: 'no' }], shapes: r.best ? [arrow(r.best, 'red')] : [] }); const w = whyBad(m.before, m.uci, r.pv); st.say(`<b class="cl no">${draw ? 'S tem izgubiš remi.' : 'S tem izpustiš zmago.'}</b> ${w.motif ? esc(w.lines[0]) : `Nasprotnik odgovori: ${esc(said(play(m.fen, r.best)))}.`} Potezo ti vračam.`, 'no'); const t = tok; await wait(2300); if (t !== tok || !p.alive) return; hist.pop(); moves--; busy = false; put(); acts(); }
    function lost(m, txt) { over = true; if (m) slips++; sound('bad'); put(); st.say(`<b class="cl no">${esc(txt)}</b> Poskusi znova.`, 'no'); p.acts([{ id: 'how', icon: 'book', label: 'Kako' }, m && { id: 'undo', icon: 'undo', label: 'Vrni potezo' }, { id: 'redo', go: true, icon: 'redo', label: 'Znova' }].filter(Boolean)); }
    const cap1 = t => (t ? t[0].toUpperCase() + t.slice(1) + '.' : 'Remi.');
    async function win(txt, slow) {
      over = true; put(); sound('good'); st.board.good(); const ok = !slips && !hints && !slow, iso = isoOf(), q = (S.eg[e.id] = S.eg[e.id] || { lvl: 0, n: 0 }); q.n = (q.n || 0) + 1; if (q.day !== iso || !ok) srs(q, ok || slips + hints <= 1, iso); q.day = iso; if (!draw && ok) q.best = Math.min(q.best || 999, moves); save(); count('e'); if (key) stepAdd(key); st.say(`<b class="cl ok">${esc(txt)}</b>`, 'ok'); await wait(1100); if (!p.alive) return;
      const fast = !draw && e.goal === 'mate' && moves > e.max; endPanel(p, { key, icon: 'king', good: ok, title: ok ? 'Končnico znaš' : 'Pripeljano do konca', stats: [[moves, 'tvojih potez'], [slips, 'izpuščenih priložnosti', slips ? 'dn' : 'up'], [dueText(q.due, iso), 'spet na vrsti']], lines: [fast ? `Gre hitreje: cilj je največ ${e.max} potez.` : ok ? 'Brez pomoči in brez napake.' : 'Ponovi jo iz druge začetne postavitve, da se tehnika usede.', esc(e.how[0])], again: () => p.replace(trainer(e, '', (variant ?? prog.n ?? 0) + 1)) });
    }
    p.on('hint', async () => { if (busy || over) return; const r = await evaluate(cur().fen, { depth: 16, ms: 900, tag: 'end' }).catch(() => null); if (!r?.best || busy) return; hints++; put({ shapes: [arrow(r.best, 'blue')] }); st.say(`<b>Namig.</b> ${esc(said(play(cur().fen, r.best)))}. <span class="mu">${esc(e.how[Math.min(2, Math.floor(moves / 4))])}</span>`, 'hint'); });
    p.on('how', () => st.say(how, 'book')); p.on('undo', () => { if (hist.length < 2) return; tok++; over = false; hist.pop(); if (hist.length > 1 && cur().fen.split(' ')[1] !== me) hist.pop(); moves = Math.max(0, moves - 1); slips++; busy = false; put(); acts(); st.say(status()); }); p.on('redo', () => p.replace(trainer(e, key, variant)));
    p.onKey = ev => { if (ev.key === 'Enter') p.foot.querySelector('.go')?.click(); }; begin();
  } };
}
function listPage() {
  const iso = isoOf(); return { id: 'ends', title: 'Končnice', build(p) {
    const draw = () => { const n = ENDGAMES.filter(e => S.eg[e.id]?.lvl).length, nx = ENDGAMES.find(e => S.eg[e.id]?.lvl && isDue(S.eg[e.id], iso)) || ENDGAMES.find(e => !S.eg[e.id]?.lvl); p.title('Končnice', `Opravljenih ${n} od ${ENDGAMES.length}`); p.body.innerHTML = `<div class="lst">${ENDGAMES.map(e => { const q = S.eg[e.id]; return `<button type="button" class="row ln" data-e="${e.id}">${mini(e.fens[0], e.side)}<span><b>${esc(e.name)}</b><small>${esc(e.short)}</small></span><span class="ds">${q?.lvl ? `<em class="${isDue(q, iso) ? '' : 'ok'}">${isDue(q, iso) ? 'ponovi' : dueText(q.due, iso)}</em>` : ''}</span></button>`; }).join('')}</div>`; p.acts([nx && { id: 'go', go: true, icon: 'go', label: `${S.eg[nx.id]?.lvl ? 'Ponovi' : 'Naslednja'}: ${nx.name}` }].filter(Boolean)); p.on('go', () => go('end', { end: nx.id })); };
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) go('end', { end: b.dataset.e }); }); const h = () => p.alive && draw(); addEventListener('page-closed', h); p.off(() => removeEventListener('page-closed', h)); draw();
  } };
}
export { Chess };

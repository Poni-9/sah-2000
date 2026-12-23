// Prepoznaj past: nasprotnik je pravkar naredil napako iz naučenega trika. Najdi kazen, brez napovedi, za kateri trik gre.
import { stage } from '../core/stage.js';
import { solver } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { quizPool } from '../core/plan.js';
import { quizItem, TRICKS, lineMoves } from '../data/lines.js';
import { prose } from '../core/words.js';
import { esc } from '../core/ui.js';
import { shuffle, pct } from '../core/util.js';

export function page({ key = '', goal = 6 }) {
  const pool = quizPool(), pick = shuffle(pool.length >= 3 ? pool : TRICKS.slice(0, 6)).sort((a, b) => (S.ol[a[0]]?.qz || 0) - (S.ol[b[0]]?.qz || 0)).slice(0, goal);
  return { id: 'quiz', title: 'Prepoznaj past', sub: stepSub({ key }), build(p) {
    const st = stage(p, { orient: pick[0][2], fen: quizItem(pick[0]).fen }), res = [], missed = []; let i = -1, sv = null, cur = null, bad = false, timer = 0; p.off(() => { clearTimeout(timer); sv?.stop(); });
    const acts = d => p.acts(d ? [{ id: 'learn', icon: 'eye', label: 'Cel trik' }, { id: 'next', go: true, icon: 'next', label: i + 1 < pick.length ? 'Naslednja' : 'Zaključi' }] : [{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'show', icon: 'eye', label: 'Rešitev' }]);
    function next() { clearTimeout(timer); sv?.stop(); i++; if (i >= pick.length) return finish(); cur = pick[i]; bad = false; const q = quizItem(cur), at = cur[6].at, M = lineMoves(cur), prev = at > 0 ? M[at - 1].fen : M[0].before; st.board.turn(cur[2]); acts(); st.say(`<b>Igraš ${cur[2] === 'w' ? 'bele' : 'črne'}.</b> Nasprotnik je naredil napako. Kako jo kaznuješ?`, 'trap'); sv = solver(st, { fen: q.fen, preFen: prev, pre: M[at].uci, sol: q.sol, onTry(ok) { if (!ok) { bad = true; st.say('<b class="cl no">Ne.</b> Poišči šah, jemanje ali grožnjo z matom.', 'no'); } }, onEnd: end }); }
    function end(e) { const ok = e.clean && !bad; res.push(ok ? 1 : 0); if (!ok) missed.push(cur[0]); p.pips(res, pick.length); const o = (S.ol[cur[0]] = S.ol[cur[0]] || { clean: 0, n: 0, seen: 1 }); o.qz = (o.qz || 0) + 1; count('q'); if (ok) count('qk'); if (key) stepAdd(key); acts(true); st.say(`<b class="cl ${ok ? 'ok' : ''}">${esc(cur[1])}.</b> ${prose(cur[6].hook || cur[3])}`, ok ? 'ok' : 'hint'); if (ok && S.autoMs > 0) timer = setTimeout(next, S.autoMs + 1400); }
    p.on('hint', () => { const h = sv?.hint(); if (h) { bad = true; st.say(h === 1 ? '<b>Namig.</b> Premakni označeno figuro.' : '<b>Namig.</b> Odigraj potezo s puščico.', 'hint'); } }); p.on('show', () => { bad = true; sv?.solve(); }); p.on('next', next); p.on('learn', () => { clearTimeout(timer); go('trick', { line: cur[0], again: 1 }); });
    p.onKey = e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { const b = p.foot.querySelector('[data-a=next]'); if (b) { e.preventDefault(); b.click(); } } };
    function finish() { const ok = res.filter(Boolean).length; endPanel(p, { key, icon: 'trick', good: ok * 2 >= res.length, title: `${ok} od ${res.length} pasti`, stats: [[`${pct(ok, res.length)} %`, 'v prvo', ok === res.length ? 'up' : '']], lines: [ok === res.length ? 'V partiji jih boš prepoznal.' : 'Zgrešene trike ponovi iz glave, potem jih boš v partiji videl.'], again: () => p.replace(page({ goal })), acts: missed.length ? [{ id: 'm', icon: 'trick', label: 'Ponovi trik' }] : [], on: { m: () => go('trick', { line: missed[0], again: 1 }, p) } }); }
    p.pips([], pick.length); next();
  } };
}

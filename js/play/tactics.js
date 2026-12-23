// Taktika: ena tema naenkrat, vsaka naloga enkrat, naslednja pride sama.
import { stage } from '../core/stage.js';
import { solver } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S } from './flow.js';
import { load, pick, target, result, dueFails, fenOf } from '../core/bank.js';
import { pathInfo, pathRecord } from '../core/plan.js';
import { evaluate } from '../core/engine.js';
import { whyGood, whyBad } from '../core/words.js';
import { THEMES, PATH_OK, PATH_NEED } from '../data/themes.js';
import { avg, pct } from '../core/util.js';
import { esc } from '../core/ui.js';

export function page({ key = '', theme = 'path', goal = 10, have = 0, queue0 }) {
  const info = pathInfo(), th = theme === 'path' ? info.key : theme, T = THEMES[th] || THEMES.mix, onPath = th === info.key, n0 = have >= goal ? 0 : have;
  return { id: 'tac', title: T[0], sub: onPath ? `Stopnja ${info.idx + 1} od ${info.total}` : stepSub({ key }), build(p) {
    const st = stage(p, { say: 112 }), res = [], times = [], used = new Set(); let list = null, queue = [], cur = null, sv = null, t0 = 0, adv = false, timer = 0, r0 = S.tr.r || 0, r1 = r0, failed = false, over = false;
    p.off(() => { clearTimeout(timer); sv?.stop(); });
    const acts = mode => p.acts(mode === 'done' ? [{ id: 'why', icon: 'why', label: 'Zakaj' }, { id: 'next', go: true, icon: 'next', label: 'Naslednja' }] : [{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'show', icon: 'eye', label: 'Rešitev' }]);
    const pips = () => p.pips(res, goal - n0);
    const task = () => (/^mateIn(\d)$/.test(th) ? `Mat v ${th.slice(-1)}.` : th === 'defensiveMove' ? 'Najdi edino obrambo.' : 'Najdi najboljšo potezo.');
    async function next() {
      clearTimeout(timer); sv?.stop(); if (!p.alive) return; if (res.length >= goal - n0) return finish(); if (!queue.length) queue.push(pick(list, target(th), used)); cur = queue.shift(); used.add(cur.id); failed = false; const f = fenOf(cur); if (!f) return next();
      const turn = f.split(' ')[1]; st.board.turn(turn); acts(); p.right(S.tr.r ? `<span class="rt">${S.tr.r}</span>` : ''); st.say(res.length ? `<b>${turn === 'w' ? 'Beli' : 'Črni'} na potezi.</b> ${task()}${cur.again ? ' <span class="mu">To si zadnjič zgrešil.</span>' : ''}` : `<b>${turn === 'w' ? 'Beli' : 'Črni'} na potezi.</b> ${task()}<br><span class="mu">${esc(T[1])}</span>`);
      sv = solver(st, { fen: f, preFen: cur.start, pre: cur.pre, sol: cur.sol, onReady() { t0 = performance.now(); if (res.length < goal - n0 - 1 && !queue.length) queue.push(pick(list, target(th), used)); }, onTry(ok, m, i) { if (!ok) miss(m, i); else if (i + 2 < cur.sol.length) st.say('<b class="cl ok">Tako je.</b> Kaj sledi?', 'ok'); }, onEnd: end });
    }
    // Napačna poteza: takoj povej, zakaj ne gre.
    async function miss(m) {
      const mine = cur; failed = true; if (res.length === n()) { res.push(0); pips(); } st.say('<b class="cl no">Ni prava.</b> Poskusi še enkrat.', 'no');
      try { const e = await evaluate(m.fen, { depth: 10, prio: 2, tag: 'tac' }); if (!p.alive || cur !== mine || sv.over || sv.fen !== m.before) return; const w = m.over && !m.mate ? { lines: ['To je pat: partija bi bila remi.'], motif: 'x' } : whyBad(m.before, m.uci, e.pv); const t = w.motif && e.cp > -120 ? w.lines[0] : 'Premalo dobiš: obstaja močnejša poteza.'; st.say(`<b class="cl no">Ni prava.</b> ${esc(t)}`, 'no'); } catch (e) { /* zaprto */ }
    }
    const n = () => times.length;
    function end(e) {
      const clean = e.clean && !failed; times.push((performance.now() - t0) / 1000); if (res.length < times.length) { res.push(clean ? 1 : 0); } pips(); const r = result(cur, clean); r1 = r.r; p.right(`<span class="rt">${r.r}</span><span class="${r.d >= 0 ? 'up' : 'dn'}">${r.d > 0 ? '+' : ''}${r.d}</span>`);
      count('t'); if (clean) count('tk'); if (onPath && !cur.again) { const q = pathRecord(th, clean); if (q.advanced) adv = q.info; } if (key) stepAdd(key);
      const w = whyGood(fenOf(cur), cur.sol[0], cur.sol); acts('done');
      if (clean) { st.say(`<b class="cl ok">Pravilno.</b> ${esc(w.lines[0])}`, 'ok'); if (S.autoMs > 0) timer = setTimeout(next, Math.max(S.autoMs, 500) + Math.min(900, w.lines[0].length * 8)); }
      else st.say(`<b>${e.shown ? 'Rešitev.' : 'Zdaj je prav.'}</b> ${w.lines.map(esc).join(' ')} <span class="mu">Naloga se vrne jutri.</span>`, e.shown ? 'hint' : 'ok');
    }
    p.on('hint', () => { const h = sv?.hint(); if (h) { failed = true; st.say(h === 1 ? `<b>Namig.</b> Premakni označeno figuro. ${esc(T[2])}` : '<b>Namig.</b> Odigraj potezo s puščico.', 'hint'); } }); p.on('show', () => { failed = true; st.say('<b>Rešitev.</b> Glej poteze.', 'hint'); sv?.solve(); }); p.on('next', next);
    p.on('why', () => { clearTimeout(timer); const w = whyGood(fenOf(cur), cur.sol[0], cur.sol); st.say(`${w.lines.map(t => `<p>${esc(t)}</p>`).join('')}<p class="mu">${esc(T[2])}</p>`, 'info'); });
    p.onKey = e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { const b = p.foot.querySelector('[data-a=next]'); if (b) { e.preventDefault(); b.click(); } } else if (e.key === 'h') p.foot.querySelector('[data-a=hint]')?.click(); };
    // Dotik šahovnice po rešeni nalogi ustavi samodejni prehod.
    st.board.el.addEventListener('pointerdown', () => { if (sv?.over) clearTimeout(timer); });
    function finish() {
      if (over) return; over = true; const ok = res.filter(Boolean).length, N = res.length, q = pct(ok, N), sec = Math.round(avg(times) || 0), i = pathInfo(), d = r1 - r0, L = [];
      L.push(q >= 85 ? 'Ta motiv že vidiš. Naslednje naloge bodo težje.' : q >= 65 ? 'Dobro območje: naloge so dovolj težke, da se učiš, in jih večino rešiš.' : sec < 12 ? `Na nalogo porabiš ${sec} s. Prehitro. Pred potezo v glavi najdi še njegov najboljši odgovor.` : 'Težko je šlo. Zgrešene naloge se vrnejo jutri, nove bodo lažje.');
      if (adv) L.unshift(`<b class="up">Stopnja opravljena.</b> Naslednja tema: ${THEMES[adv.key][0]}.`); else if (onPath) L.push(`Do naslednje stopnje: ${PATH_OK} od ${PATH_NEED} v prvo. Zdaj imaš ${i.ok} od ${i.last || 0}.`);
      endPanel(p, { key, icon: 'puzzle', title: q >= 65 ? `${ok} od ${N} v prvo` : `${ok} od ${N} v prvo`, good: q >= 50, stats: [[`${q} %`, 'v prvo', q >= 65 ? 'up' : ''], [`${sec} s`, 'na nalogo'], [r1 || '–', `rating nalog${r0 ? ` (${d > 0 ? '+' : ''}${d})` : ''}`]], lines: L, again: () => p.replace(page({ theme, goal: 10 })) });
    }
    st.say('Nalagam naloge …', 'info'); p.pips([], goal - n0);
    (async () => { try { list = await load(th); queue = queue0 ? queue0.slice() : await dueFails(th); if (p.alive) next(); } catch (e) { st.say(`${esc(e.message)} Preveri povezavo.`, 'no'); p.acts([{ id: 'retry', go: true, icon: 'refresh', label: 'Poskusi znova' }]); p.on('retry', () => p.replace(page({ key, theme, goal, have }))); } })();
  } };
}

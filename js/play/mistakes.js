// Moje napake: pozicije iz lastnih partij, kjer sem igral slabo. Najti je treba boljšo potezo; ponavljajo se v razmikih.
import { stage } from '../core/stage.js';
import { solver } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { srs, save } from '../core/store.js';
import { dueMist } from '../core/plan.js';
import { evaluate } from '../core/engine.js';
import { winPct } from '../core/review.js';
import { play, line, material } from '../core/chessx.js';
import { whyGood, whyBad, said, saidSan, CLS } from '../core/words.js';
import { arrow, mini } from '../core/board.js';
import { esc, toast, icon } from '../core/ui.js';
import { isoOf, npl, W, pct, dueText } from '../core/util.js';
import { byUrl } from '../core/games.js';
import { PROMPT, askCoach } from '../core/coach.js';

/** Koliko potez rešitve zahtevam: do mata ali do trenutka, ko je dobiček na šahovnici (največ 3 moje poteze). */
export function solutionOf(m) {
  const L = line(m.fen, m.pv, m.mate ? 9 : 5); if (!L.length) return m.bu ? [m.bu] : []; if (L.some(x => x.mate)) { const k = L.findIndex(x => x.mate); return k <= 4 && L[k].color === m.color ? L.slice(0, k + 1).map(x => x.uci) : [L[0].uci]; }
  const s = m.color === 'w' ? 1 : -1, d0 = material(m.fen).diff * s, G = L.map(x => material(x.fen).diff * s - d0); let k = 0; for (let i = 2; i < L.length; i += 2) if (G[i] >= G[k] + 1 && (L[i + 1] ? G[i + 1] >= G[k] + 1 : true)) k = i; return L.slice(0, k + 1).map(x => x.uci);
}
/** Druga dobra poteza je tudi prav (izguba pod 3 odstotne točke). */
export async function acceptFix(fen, uci, k, m) { try { const a = await evaluate(fen, { depth: 12, tag: 'mist' }), b = m.over ? { cp: m.mate ? -10000 : 0 } : await evaluate(m.fen, { depth: 11, tag: 'mist' }); return a.cp >= 9000 ? -b.cp >= 9000 : winPct(a.cp) - winPct(-b.cp) < 3; } catch (e) { return false; } }
/** Zakaj poskus ni dober: pove takoj, z izračunom nato dopolni. live(m) pove, ali je pozicija še ista. */
export async function tellWrong(st, cur, m, live) {
  const same = m.san === cur.played, H = `<b class="cl no">${same ? 'To si odigral že v partiji.' : 'Tudi ta ni dobra.'}</b>`; st.say(`${H} ${same && cur.rp?.length ? esc(whyBad(m.before, m.uci, cur.rp).lines[0]) : same ? 'Poišči drugo.' : 'Poskusi še enkrat.'}`, 'no'); if (same) return;
  try { const e = await evaluate(m.fen, { depth: 10, tag: 'mist' }); if (!live(m)) return; const q = whyBad(m.before, m.uci, e.pv); if (q.motif) st.say(`${H} ${esc(q.lines[0])}`, 'no'); } catch (e) { /* zaprto */ }
}
const SEEK = { mate: 'mat', fork: 'vilice', pin: 'vezavo', skewer: 'raženj', discoveredAttack: 'odkriti napad', hangingPiece: 'nebranjeno figuro', trappedPiece: 'ujeto figuro', capturingDefender: 'branilca, ki ga lahko vzameš', exchange: 'ugodno menjavo' };
export const hintText = (h, motif) => (h === 1 ? `<b>Namig.</b> Premakni označeno figuro.${motif ? ` Išči: ${SEEK[motif] || 'prisilno potezo'}.` : ''}` : '<b>Namig.</b> Odigraj potezo s puščico.');
/** Zapiše poskus: števec dneva in naslednja ponovitev v razmikih. */
export function practiced(cur, ok) { cur.tries = (cur.tries || 0) + 1; if (ok) cur.ok = (cur.ok || 0) + 1; srs(cur, ok); save(); count('m'); if (ok) count('mk'); }
const KINDS = [['due', 'Na vrsti'], ['mate', 'Mati'], ['fig', 'Izgubljene figure'], ['open', 'Otvoritev'], ['new', 'Najnovejše'], ['all', 'Vse']];
export const filterMist = k => { const a = S.mistakes.slice().sort((p, q) => q.added - p.added || q.loss - p.loss); return k === 'due' ? dueMist() : k === 'mate' ? a.filter(m => m.mate || m.mo === 'mate' || /ate$/.test(m.mo || '')) : k === 'fig' ? a.filter(m => !m.mate && m.mo && !/ate$/.test(m.mo)) : k === 'open' ? a.filter(m => m.n <= 10) : k === 'new' ? a.slice(0, 12) : a; };

export function page({ key = '', goal = 0, have = 0, url, ids, kind2, list, rev }) {
  if (list) return listPage();
  let pool = ids ? S.mistakes.filter(m => ids.includes(m.id)) : url ? S.mistakes.filter(m => m.url === url).sort((a, b) => b.loss - a.loss).slice(0, 8).sort((a, b) => a.n - b.n) : filterMist(kind2 || 'due'); if (key) pool = pool.slice(0, Math.max(1, goal - (have >= goal ? 0 : have))); else pool = pool.slice(0, goal || 12);
  return { id: 'mist', title: 'Moje napake', sub: stepSub({ key }), build(p) {
    if (!pool.length) return endPanel(p, { key, head: 'Moje napake', good: false, icon: 'target', title: 'Danes ni ničesar na vrsti', lines: [S.mistakes.length ? 'Vse tvoje napake so ponovljene. Naslednje se vrnejo po urniku.' : 'Napake se naberejo same, ko so tvoje partije analizirane.'], acts: S.mistakes.length ? [{ id: 'all', icon: 'list', label: 'Vse napake' }] : [], on: { all: () => p.replace(listPage()) } });
    const st = stage(p, { orient: pool[0].color, fen: pool[0].fen, say: 124 }), res = []; let i = -1, sv = null, cur = null, failed = false, timer = 0, w = null, wb = null; p.off(() => { clearTimeout(timer); sv?.stop(); });
    const acts = done => p.acts(done ? [{ id: 'why', icon: 'why', label: 'Zakaj' }, { id: 'game', icon: 'swords', label: 'Partija' }, { id: 'next', go: true, icon: 'next', label: i + 1 < pool.length ? 'Naslednja' : 'Zaključi' }] : [{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'show', icon: 'eye', label: 'Rešitev' }]);
    function next() {
      clearTimeout(timer); sv?.stop(); i++; if (i >= pool.length) return finish(); cur = pool[i]; failed = false; w = wb = null; const sol = solutionOf(cur), pm = line(cur.fen, [cur.played])[0]; if (!sol.length) return next();
      st.board.turn(cur.color); acts(); p.title('Moje napake', `Proti ${cur.opp || 'nasprotniku'}, ${cur.n}. poteza`); const pl = pm ? said(pm) : '';
      st.say(`<b>Odigral si: ${esc(pl)}.</b> To je bila ${esc((CLS[cur.cls] || 'napaka').toLowerCase())}. Najdi boljšo potezo${sol.length > 1 ? ` (${npl(Math.ceil(sol.length / 2), W.move)})` : ''}.`, cur.cls);
      sv = solver(st, { fen: cur.fen, sol, base: pm ? [arrow(pm.uci, 'red')] : [], accept: acceptFix, onTry(ok, m, k) { if (!ok) miss(m); else if (k + 2 < sol.length) st.say('<b class="cl ok">Tako je.</b> Nadaljuj do dobička.', 'ok'); }, onEnd: end });
    }
    function miss(m) { failed = true; const mine = cur; tellWrong(st, cur, m, q => p.alive && cur === mine && !sv.over && sv.fen === q.before); }
    const why = () => { w = w || whyGood(cur.fen, cur.bu || line(cur.fen, cur.pv)[0]?.uci, cur.pv, { mate: 0 }); const pm = line(cur.fen, [cur.played])[0]; wb = wb || (pm && cur.rp?.length ? whyBad(cur.fen, pm.uci, cur.rp, { uci: cur.bu, pv: cur.pv }) : null); return { w, wb }; };
    function end(e) {
      const ok = e.clean && !failed; res.push(ok ? 1 : 0); p.pips(res, pool.length); practiced(cur, ok); if (key) stepAdd(key); acts(true); const x = why();
      const head = ok ? (e.alt ? '<b class="cl ok">Tudi to je dobra poteza.</b>' : '<b class="cl ok">Pravilno.</b>') : `<b>${e.shown ? 'Rešitev' : 'Zdaj je prav'}: ${esc(saidSan(cur.fen, cur.best))}.</b>`;
      st.say(`${head} ${esc(x.w.lines[0])}${!ok && x.wb?.lines[0] ? `<br><span class="mu">V partiji: ${esc(x.wb.lines[0])}</span>` : ''}`, ok ? 'ok' : 'hint'); if (ok && S.autoMs > 0) timer = setTimeout(next, Math.max(S.autoMs, 900) + 900);
    }
    p.on('hint', () => { const h = sv?.hint(); if (h) { failed = true; st.say(hintText(h, why().w.motif), 'hint'); } });
    p.on('show', () => { failed = true; st.say('<b>Rešitev.</b> Glej poteze.', 'hint'); sv?.solve(); }); p.on('next', next); p.on('game', () => { clearTimeout(timer); if (byUrl(cur.url)) go('review', { url: cur.url, at: cur.n, color: cur.color }); else toast('Te partije ni več na seznamu.'); });
    p.on('why', async () => { clearTimeout(timer); const x = why(); st.say(`${x.w.lines.map(t => `<p>${esc(t)}</p>`).join('')}${x.wb ? `<p class="mu">Kaj je bilo narobe: ${x.wb.lines.map(esc).join(' ')}</p>` : ''}${S.gemKey ? `<button type="button" class="sec sm" data-a="ai">${icon('sparkle')}Vprašaj trenerja</button>` : ''}`, 'info'); });
    p.on('ai', async b => { b.disabled = true; b.lastChild.textContent = 'Trener piše …'; const x = why(), pm = line(cur.fen, [cur.played])[0]; try { const t = await askCoach(PROMPT.move({ fen: cur.fen, played: pm ? said(pm) : '', best: saidSan(cur.fen, cur.best), pv: line(cur.fen, cur.pv).map(said).join(', '), reply: cur.rp?.length && pm ? line(pm.fen, cur.rp, 3).map(said).join(', ') : '', facts: [...x.w.lines, ...(x.wb?.lines || [])].join(' ') })); st.say(esc(t).replace(/\n+/g, '<br>'), 'info'); } catch (e) { st.say(esc(e.message), 'no'); } });
    p.onKey = e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { const b = p.foot.querySelector('[data-a=next]'); if (b) { e.preventDefault(); b.click(); } } }; st.board.el.addEventListener('pointerdown', () => { if (sv?.over) clearTimeout(timer); });
    function finish() { if (url) { S.reviewed[url] = 1; count('v'); save(); if (rev) stepAdd(rev); } const ok = res.filter(Boolean).length, miss = pool.filter((_, k) => !res[k]).map(m => m.id), left = dueMist().length; endPanel(p, { key: key || rev || '', icon: 'target', good: ok * 2 >= res.length, title: `${ok} od ${res.length} pravilno`, stats: [[`${pct(ok, res.length)} %`, 'v prvo', ok * 3 >= res.length * 2 ? 'up' : ''], [left, 'še na vrsti'], [S.mistakes.filter(m => (m.lvl || 0) >= 3).length, 'že znaš']], lines: [ok === res.length ? 'Vse si našel. Te pozicije se vrnejo šele čez nekaj dni.' : `${miss.length === 1 ? 'Zgrešena pozicija se vrne' : 'Zgrešene pozicije se vrnejo'} jutri.`], acts: miss.length ? [{ id: 'miss', icon: 'redo', label: 'Zgrešene' }] : [], on: { miss: () => p.replace(page({ ids: miss })) } }); }
    p.pips([], pool.length); next();
  } };
}
function listPage() {
  const D = Object.values(S.day), t = D.reduce((s, d) => s + (d.m || 0), 0), k0 = D.reduce((s, d) => s + (d.mk || 0), 0);
  return { id: 'mistlist', title: 'Moje napake', sub: `${npl(S.mistakes.length, W.pos)} iz tvojih partij${t >= 5 ? `, v prvo rešiš ${pct(k0, t)} %` : ''}`, build(p) {
    let k = dueMist().length ? 'due' : 'new'; const iso = isoOf();
    const draw = () => { const a = filterMist(k); p.body.innerHTML = `<div class="seg" role="group">${KINDS.map(([v, t]) => { const n = filterMist(v).length; return `<button type="button" data-fk="${v}" aria-pressed="${v === k}">${t}${v === 'all' || v === 'new' ? '' : ` <small>${n}</small>`}</button>`; }).join('')}</div>${a.length ? `<div class="mgrid">${a.slice(0, 60).map(m => `<button type="button" data-m="${esc(m.id)}">${mini(m.fen, m.color)}<b>${esc(CLS[m.cls] || '')}</b><small>${m.lvl >= 5 ? 'naučeno' : m.due ? `spet ${dueText(m.due, iso)}` : 'nova'}</small></button>`).join('')}</div>` : `<p class="sub mt">${S.mistakes.length ? 'V tej skupini ni pozicij.' : 'Napake se naberejo same, ko so tvoje partije analizirane.'}</p>`}`; p.acts([{ id: 'start', go: true, icon: 'go', label: a.length ? `Vadi ${Math.min(12, a.length)} ${a.length === 1 ? 'pozicijo' : 'pozicij'}` : 'Vadi', off: !a.length }]); };
    p.body.addEventListener('click', e => { const f = e.target.closest('[data-fk]'), m = e.target.closest('[data-m]'); if (f) { k = f.dataset.fk; draw(); } else if (m) go('mist', { ids: [m.dataset.m] }); }); p.on('start', () => go('mist', { kind2: k })); p.off(on2(draw)); draw();
  } };
}
// Seznam se osveži, ko se vrneš z vaje.
function on2(f) { const h = () => f(); addEventListener('page-closed', h); return () => removeEventListener('page-closed', h); }
export { play };

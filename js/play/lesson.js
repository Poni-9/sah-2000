// Šola: kratka interaktivna lekcija. Vsak korak je ena misel in ena poteza na šahovnici.
import { stage } from '../core/stage.js';
import { solver } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { save } from '../core/store.js';
import { LESSONS, lessonById } from '../data/lessons.js';
import { START, line, play } from '../core/chessx.js';
import { arrow, ring, mini } from '../core/board.js';
import { evaluate } from '../core/engine.js';
import { winPct } from '../core/review.js';
import { whyBad } from '../core/words.js';
import { esc, sound, buzz } from '../core/ui.js';
import { PHASES } from '../data/themes.js';
import { isoOf } from '../core/util.js';

// {N} v besedilu je znak figure
const T = t => String(t).replace(/\{([NBRQK])\}/g, (_, k) => `<i class="fg f${k.toLowerCase()}"></i>`);
export function page({ key = '', les, list }) { return list || !les ? listPage() : lesson(lessonById(les), key); }
function lesson(l, key) {
  return { id: 'les', title: l.name, sub: stepSub({ key }), build(p) {
    const fen = s => (s.fen === 'start' ? START : s.fen), side = s => s.o || (s.t === 'info' || s.t === 'quiz' || s.t === 'pick' ? s.o || 'w' : fen(s).split(' ')[1]), st = stage(p, { orient: side(l.steps[0]), fen: fen(l.steps[0]), say: 168 }), res = []; let i = -1, sv = null, off = null, miss = false; p.off(() => { sv?.stop(); off?.(); });
    const done = n => Array.from({ length: n }, (_, k) => res[k] ?? 1), goN = label => p.acts([i > 0 && { id: 'prev', icon: 'prev', label: 'Nazaj' }, { id: 'next', go: true, icon: 'next', label: label || (i + 1 < l.steps.length ? 'Naprej' : 'Zaključi') }].filter(Boolean)), hintA = () => p.acts([i > 0 && { id: 'prev', icon: 'prev', label: 'Nazaj' }, { id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'show', icon: 'eye', label: 'Rešitev' }].filter(Boolean));
    const ok = s => { st.say(`<b class="cl ok">Tako je.</b> ${T(s.ok || '')}`, 'ok'); res[i] = miss ? 0 : 1; p.pips(done(i + 1), l.steps.length); goN(); };
    function next(d = 1) {
      sv?.stop(); off?.(); off = null; sv = null; i += d; if (i >= l.steps.length) return finish(); const s = l.steps[i], f = fen(s), shapes = [...(s.rings || []).map(q => ring(q, 'yellow')), ...(s.arrows || []).map(a => arrow(a, 'red'))]; miss = false; st.board.turn(side(s)); p.pips(done(i), l.steps.length);
      if (s.t === 'info') { st.board.set(f, { shapes, jump: true }); st.say(T(s.text), 'book'); return goN(i ? '' : 'Začni'); }
      if (s.t === 'quiz') { st.board.set(f, { shapes, jump: true }); st.say(`<b>${T(s.text)}</b><div class="opts">${s.opts.map((o, k) => `<button type="button" data-o="${k}">${T(o)}</button>`).join('')}</div>`, 'think'); return p.acts([i > 0 && { id: 'prev', icon: 'prev', label: 'Nazaj' }].filter(Boolean)); }
      if (s.t === 'pick') { st.board.set(f, { shapes, jump: true }); st.say(T(s.text), 'think'); hintA(); off = st.board.pick(q => { if (s.sq.includes(q)) { off?.(); off = null; st.board.marks([{ sq: q, k: 'ok' }]); sound('good'); ok(s); } else { miss = true; st.board.marks([{ sq: q, k: 'no' }]); sound('bad'); buzz(40); st.say(`<b class="cl no">To je ${q}.</b> ${T(s.text)}`, 'no'); } }); return; }
      const sol = s.t === 'seq' ? line(f, s.line).map(m => m.uci) : s.sol ? [s.sol[0]] : ['']; st.say(T(s.text), 'think'); hintA();
      sv = solver(st, { fen: f, sol, base: shapes, jump: true, accept: async (g, u, k, m) => { if (s.t === 'move' && s.sol) return s.sol.includes(u); if (s.ev) { const a = await evaluate(g, { depth: 13 }), b = m.over ? { cp: m.mate ? -10000 : 0 } : await evaluate(m.fen, { depth: 12 }); return winPct(a.cp) - winPct(-b.cp) < 8; } return false; }, onTry(good, m) { if (!good) { miss = true; wrong(s, m); } else if (s.t === 'seq') st.say('<b class="cl ok">Tako je.</b> Naprej.', 'ok'); }, onEnd: e => { if (e.shown || !e.clean) miss = true; ok(s); } });
    }
    async function wrong(s, m) { const k = i; st.say(`<b class="cl no">Ne še.</b> ${T(s.no || s.text)}`, 'no'); if (s.no) return; try { const e = m.over && !m.mate ? null : await evaluate(m.fen, { depth: 10 }); if (!p.alive || k !== i || sv?.over) return; if (!e) return st.say('<b class="cl no">To je pat.</b> Partija bi bila remi.', 'no'); const w = whyBad(m.before, m.uci, e.pv); if (w.motif) st.say(`<b class="cl no">Ne še.</b> ${esc(w.lines[0])}`, 'no'); } catch (e) { /* nič */ } }
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b || res[i] != null && b.disabled) return; const s = l.steps[i], k = +b.dataset.o; if (k === s.a) { for (const x of p.body.querySelectorAll('[data-o]')) x.disabled = true; sound('good'); ok(s); } else { miss = true; b.classList.add('no'); b.disabled = true; sound('bad'); buzz(40); } });
    p.on('next', () => next()); p.on('prev', () => { if (i > 0) next(-1); }); p.on('hint', () => { miss = true; const s = l.steps[i]; if (s.t === 'pick') return st.board.shapes([ring(s.sq[0], 'blue')]); if (s.ev) return evaluate(fen(s), { depth: 14 }).then(r => { if (p.alive && sv && !sv.over) st.board.shapes([arrow(r.best, 'blue')]); }); sv?.hint(); });
    p.on('show', async () => { miss = true; const s = l.steps[i]; if (s.t === 'pick') { off?.(); off = null; st.board.marks([{ sq: s.sq[0], k: 'ok' }]); return ok(s); } if (s.ev) { const r = await evaluate(fen(s), { depth: 14 }); sv?.stop(); const m = play(fen(s), r.best); st.board.set(m.fen, { last: m.last, tint: 'ok' }); return ok(s); } sv?.solve(); });
    p.onKey = e => { if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') { const b = p.foot.querySelector('[data-a=next]'); if (b) { e.preventDefault(); b.click(); } } else if (e.key === 'ArrowLeft') p.foot.querySelector('[data-a=prev]')?.click(); };
    function finish() { const q = (S.les[l.id] = S.les[l.id] || {}), g = res.filter(x => x != null).length, r = res.filter(x => x === 1).length; q.ok = isoOf(); q.n = (q.n || 0) + 1; save(); count('c'); if (key) stepAdd(key); const nx = LESSONS.find(x => !S.les[x.id]?.ok); endPanel(p, { key, icon: 'school', title: 'Lekcija predelana', stats: [[`${r}/${g}`, 'v prvo', r === g ? 'up' : ''], [`${LESSONS.filter(x => S.les[x.id]?.ok).length}/${LESSONS.length}`, 'lekcij šole']], lines: [esc(l.short), !key && nx ? `Naslednja: ${esc(nx.name)}.` : ''], again: () => p.replace(lesson(l, '')), acts: !key && nx ? [{ id: 'nx', icon: 'school', label: 'Naslednja' }] : [], on: { nx: () => p.replace(lesson(nx, '')) } }); }
    next();
  } };
}
function listPage() {
  return { id: 'school', title: 'Šola', build(p) {
    const draw = () => { const n = LESSONS.filter(l => S.les[l.id]?.ok).length, nx = LESSONS.find(l => !S.les[l.id]?.ok); p.title('Šola', `Predelanih ${n} od ${LESSONS.length}`); p.body.innerHTML = [1, 2, 3, 4].map(ph => { const a = LESSONS.filter(l => l.ph === ph); return a.length ? `<h2 class="mt">${PHASES[ph - 1].name}</h2>${a.map(l => `<button type="button" class="row ln" data-l="${l.id}">${mini(l.steps[0].fen === 'start' ? START : l.steps[0].fen, l.steps[0].o || 'w')}<span><b>${esc(l.name)}</b><small>${esc(l.short)}</small></span><span class="ds">${S.les[l.id]?.ok ? '<i class="on"></i>' : ''}</span></button>`).join('')}` : ''; }).join(''); p.acts([nx && { id: 'go', go: true, icon: 'go', label: `Naslednja: ${nx.name}` }].filter(Boolean)); p.on('go', () => go('les', { les: nx.id })); };
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) go('les', { les: b.dataset.l }); }); const h = () => p.alive && draw(); addEventListener('page-closed', h); p.off(() => removeEventListener('page-closed', h)); draw();
  } };
}

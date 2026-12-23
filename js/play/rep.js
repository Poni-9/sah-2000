// Otvoritev: računalnik igra poteze, ki jih igrajo ljudje na tvojem nivoju, in to tako pogosto kot oni. Ti odgovarjaš iz glave.
import { stage } from '../core/stage.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import * as R from '../core/repertoire.js';
import { play, START } from '../core/chessx.js';
import { arrow, ring, mini } from '../core/board.js';
import { said, mv } from '../core/words.js';
import { esc, moveSound, sound, buzz, seg, icon, bar } from '../core/ui.js';
import { isoOf, isoOf as iso0, npl, W, cap } from '../core/util.js';
import { isDue } from '../core/store.js';
import { wait } from './solver.js';

export function page({ key = '', goal = 10, have = 0, browse, color, fen }) { return browse ? browser(color, fen) : trainer({ key, goal: Math.max(1, have >= goal ? goal : goal - have), color }); }
function trainer({ key, goal, color }) {
  return { id: 'rep', title: 'Otvoritev', sub: stepSub({ key }), build(p) {
    const st = stage(p, { orient: 'w', fen: START, say: 116 }), iso = isoOf(), done = new Set(), res = [], redo = []; let cur = null, tok = 0, hint = 0, wrong = 0, fresh = 0, f = START, last = '', busy = true, stopT = 0; p.off(() => { tok++; clearTimeout(stopT); });
    const want = x => !done.has(x.id) && (!S.rep[x.id] || isDue(S.rep[x.id], iso)), acts = a => p.acts(a || [{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'map', icon: 'tree', label: 'Drevo' }]);
    async function run() {
      const t = ++tok; if (res.length >= goal) return finish(); let x = redo.length && (res.length + redo.length >= goal || redo[0].wait-- <= 0) ? redo.shift().x : R.repTarget(done, color, iso); if (!x) { if (redo.length) x = redo.shift().x; else return finish(); }
      st.board.turn(x.c); st.board.set(START, { jump: true }); f = START; last = ''; p.title('Otvoritev', `Igraš ${x.c === 'w' ? 'bele' : 'črne'}`); st.say(`<b>Nova partija.</b> Igraš ${x.c === 'w' ? 'bele' : 'črne'}.`, 'think'); acts([]); const P = R.pathTo(x); await wait(P.length ? 350 : 120);
      for (const s of P) { if (t !== tok || !p.alive) return; if (s.node && s.node !== x && want(s.node)) { ask(s.node, x); return; } const m = play(f, s.uci); f = m.fen; last = m.last; st.board.set(f, { last }); moveSound(m); await wait(P.length > 6 ? 230 : 330); }
      if (t === tok && p.alive) ask(x);
    }
    function ask(x) {
      cur = x; hint = 0; wrong = 0; fresh = S.rep[x.id] ? 0 : 1; busy = false; acts(); const lm = x.u.length ? play(prevFen(x), x.u[x.u.length - 1]) : null, his = lm ? `Nasprotnik: ${said(lm)}.` : '';
      if (fresh) st.say(`<b>Novo.</b> ${esc(his)} Odgovori: <b>${esc(said(play(x.fen, x.m)))}</b>. ${esc(x.note)}`, 'book'); else st.say(`<b>Kaj odgovoriš?</b> ${esc(his)}`, 'think'); put();
    }
    const prevFen = x => { let g = START; for (const u of x.u.slice(0, -1)) g = play(g, u).fen; return g; };
    const put = () => st.board.set(cur.fen, { last: cur.u[cur.u.length - 1] || '', move: onMove, shapes: fresh || hint > 1 ? [arrow(cur.m, fresh ? 'green' : 'blue')] : hint === 1 ? [ring(cur.m.slice(0, 2), 'blue')] : [] });
    async function onMove(uci, m) {
      if (busy) return; busy = true; const x = cur; moveSound(m);
      if (uci !== x.m) { wrong++; st.board.set(m.fen, { last: m.last, tint: 'no', marks: [{ sq: m.last[1], k: 'no' }] }); st.board.bad(); sound('bad'); buzz([40, 40, 40]); st.say(`<b class="cl no">V tvojem načrtu je druga poteza.</b> ${wrong > 1 || hint ? `Igraj: ${esc(said(play(x.fen, x.m)))}.` : esc(x.note)}`, 'no'); await wait(800); if (!p.alive || cur !== x) return; if (wrong > 1) hint = 2; busy = false; return put(); }
      const clean = !wrong && !hint; if (!done.has(x.id) || !fresh) { if (fresh) { S.rep[x.id] = { lvl: 0, n: 0, ok: 0, due: iso, day: '' }; redo.push({ x, wait: 2 }); } else { R.repMark(x, clean, iso); done.add(x.id); if (!clean) redo.push({ x, wait: 1 }); } }
      res.push(clean ? 1 : 0); p.pips(res, goal); count('r'); if (clean) count('rk'); if (key) stepAdd(key); st.board.set(m.fen, { last: m.last, tint: 'ok', marks: [{ sq: m.last[1], k: 'ok' }] }); if (!fresh) st.say(`<b class="cl ok">Prav.</b> ${esc(x.note)}`, 'ok'); f = m.fen;
      const t = tok; await wait(fresh ? 420 : 620); if (t !== tok || !p.alive) return; if (res.length >= goal) return finish(); const r = R.pickReply(x, want); if (!r) { await wait(500); return run(); } const o = play(f, r.u); f = o.fen; st.board.set(f, { last: o.last }); moveSound(o); await wait(260); if (t === tok && p.alive) ask(r.node);
    }
    p.on('hint', () => { if (busy || fresh) return; hint = Math.min(2, hint + 1); st.say(hint === 1 ? `<b>Namig.</b> ${esc(cur.note)}` : `<b>Namig.</b> ${esc(cap(said(play(cur.fen, cur.m))))}.`, 'hint'); put(); }); p.on('map', () => go('rep', { browse: 1, color: cur?.c || 'w', fen: cur?.fen }));
    let fin = false; function finish() { if (fin) return; fin = true; tok++; const ok = res.filter(Boolean).length, q = R.repStats(); if (!res.length) return endPanel(p, { key, head: 'Otvoritev', icon: 'tree', good: false, title: 'Danes je vse ponovljeno', lines: ['Nove pozicije dobiš jutri ali v prosti vaji.'] }); endPanel(p, { key, icon: 'tree', title: `${ok} od ${res.length} potez pravilno`, good: ok * 2 >= res.length, stats: [[q.n, 'pozicij znaš'], [`${q.cover} %`, 'pokritost otvoritve', 'up'], [q.due, 'še na vrsti']], lines: ['Pokritost pove, v kolikšnem delu otvoritvenih pozicij, ki jih igrajo ljudje na tvojem nivoju, že veš, kaj odgovoriti.'], again: () => p.replace(trainer({ key: '', goal: 10, color })), acts: [{ id: 'map', icon: 'tree', label: 'Drevo' }], on: { map: () => go('rep', { browse: 1, color: cur?.c || 'w' }) } }); }
    p.pips([], goal); run();
  } };
}
/** Drevo otvoritve: moja poteza in odgovori nasprotnikov z odstotki. */
function browser(color = 'w', fen0) {
  return { id: 'reptree', title: 'Moja otvoritev', build(p) {
    const st = stage(p, { orient: color, fen: START, extraH: 0, say: 200 }); let c = color, stack = [];
    const root = () => (c === 'w' ? { fen: START, last: '' } : { fen: START, last: '' }); const cur = () => stack[stack.length - 1];
    function rows() {
      const f = cur().fen, x = R.repAt(c, f); const turn = f.split(' ')[1];
      if (x) { const m = play(f, x.m), k = S.rep[x.id]; st.board.set(f, { last: cur().last, shapes: [arrow(x.m, 'green')], move: go1 }); st.say(`<b>Ti: ${esc(said(m))}.</b> ${esc(x.note)}<div class="btns"><button type="button" class="sec sm" data-r="${x.m}">${mv(m.san)} ${icon('next')}</button></div><p class="mu">${k ? (k.lvl >= 1 ? 'To pozicijo že znaš.' : 'V učenju.') : 'Še nova.'} Do sem pride ${x.p >= 100 ? `${Math.round(x.p / 100)} %` : 'manj kot 1 %'} partij.</p>`, 'book'); }
      else if (turn !== c) { const prev = [...stack].reverse().map(q => R.repAt(c, q.fen)).find(Boolean), rep = c === 'b' && f === START ? firstMoves() : prev && play(prev.fen, prev.m)?.fen === f ? prev.rep : []; st.board.set(f, { last: cur().last, move: go1 }); st.say(rep.length ? `<b>Kaj igrajo nasprotniki?</b><div class="rl">${rep.map(([u, w]) => { const m = play(f, u), n = R.repAt(c, m.fen), k = n && S.rep[n.id]; return `<button type="button" data-r="${u}"><span class="nw">${mv(m.san)}</span>${bar(w, 100, 'blu')}<b>${w} %</b>${n ? `<i class="${k?.lvl ? 'on' : ''}"></i>` : '<i class="x"></i>'}</button>`; }).join('')}</div>` : '<b>Konec načrta.</b> Od tu naprej igraš po načelih: razvoj, rokada, center.', 'info'); }
      else { st.board.set(f, { last: cur().last, move: go1 }); st.say('<b>Te pozicije v načrtu ni.</b> Igraj po načelih: razvoj, rokada, center.', 'info'); }
      const q = R.repStats()[c]; p.title('Moja otvoritev', `${c === 'w' ? 'Beli' : 'Črni'}: znaš ${q.n} od ${q.all}, pokritost ${q.cover} %`); p.acts([{ id: 'back', icon: 'prev', label: 'Nazaj', off: stack.length < 2 }, { id: 'start', icon: 'first', label: 'Začetek', off: stack.length < 2 }, { id: 'side', icon: 'flip', label: c === 'w' ? 'Za črne' : 'Za bele' }, { id: 'drill', go: true, icon: 'go', label: 'Vadi' }]);
    }
    const firstMoves = () => { const t = {}; for (const x of R.repNodes('b')) if (x.u.length === 1) t[x.u[0]] = Math.round(x.p / 100); return Object.entries(t).sort((a, b) => b[1] - a[1]); };
    function go1(u, m) { const r = m || play(cur().fen, u); if (!r) return; moveSound(r); stack.push({ fen: r.fen, last: r.last.join('') }); rows(); }
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) go1(b.dataset.r); }); p.on('back', () => { if (stack.length > 1) { stack.pop(); rows(); } }); p.on('start', () => { stack = [root()]; rows(); }); p.on('side', () => { c = c === 'w' ? 'b' : 'w'; st.board.turn(c); stack = [root()]; rows(); }); p.on('drill', () => go('rep', { color: c })); p.onKey = e => { if (e.key === 'ArrowLeft') p.foot.querySelector('[data-a=back]')?.click(); };
    stack = [root()]; const x = fen0 && R.repAt(c, fen0); if (x) for (const s of R.pathTo(x)) { const m = play(cur().fen, s.uci); stack.push({ fen: m.fen, last: m.last.join('') }); } rows();
  } };
}
export { mini, seg, npl, W, iso0 };

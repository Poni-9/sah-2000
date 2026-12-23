// Prvih 10 potez: igraš proti nasprotniku na svojem nivoju, po vsaki potezi dobiš oceno po načelih otvoritve.
import { stage } from '../core/stage.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { save } from '../core/store.js';
import { START, play, Chess, legal } from '../core/chessx.js';
import { botMove, evaluate } from '../core/engine.js';
import { said, whyBad } from '../core/words.js';
import { rating } from '../core/games.js';
import { esc, moveSound } from '../core/ui.js';
import { clamp } from '../core/util.js';
import { wait } from './solver.js';

/** Ocena poteze po načelih. st = { moved: { polje: kolikokrat }, castled } */
export function judge(m, st, attacked) {
  const home = m.color === 'w' ? '1' : '8', c = new Chess(m.before), minors = c.board().flat().filter(p => p && p.color === m.color && 'nb'.includes(p.type) && p.square[1] === home).length, times = st.moved[m.last[0]] || 0, lf = n => `${n === 1 ? 'čaka' : n === 2 ? 'čakata' : 'čakajo'} še ${n} ${n === 1 ? 'lahka figura' : n === 2 ? 'lahki figuri' : 'lahke figure'}`; delete st.moved[m.last[0]]; st.moved[m.last[1]] = times + 1;
  if (m.castle) { st.castled = true; return [1, 'Rokada: kralj na varnem, trdnjava v igri.']; } if (m.captured) return [1, 'Pri jemanjih velja izračun, ne načela.']; if (m.piece === 'q') return attacked || !minors ? [1, 'Dama gre na varno polje.'] : [0, 'Dama gre ven prezgodaj. Nasprotnik se bo razvijal z napadi nanjo.']; if (m.piece === 'k') return [0, 'Kralj se je premaknil brez rokade. Rokirati ne moreš več.'];
  if (m.piece === 'p') { const f = m.last[0][0]; if ('de'.includes(f)) return [1, 'Kmet v center: prostor in pot lovcu.']; if (f === 'c') return [1, 'Kmet c podpira center.']; if ('bg'.includes(f) && Math.abs(+m.last[1][1] - +m.last[0][1]) === 1) return [1, 'Lovec bo prišel na dolgo diagonalo.']; return minors ? [0, `Robni kmet ne pomaga razvoju. Doma ${lf(minors)}.`] : [1, 'Razvoj je končan, okno za kralja je koristno.']; }
  if (times >= 1 && !attacked && minors > 0) return [0, `Isto figuro premikaš drugič, doma ${lf(minors)}.`]; if (m.piece === 'n') return 'ah'.includes(m.last[1][0]) ? [0, 'Skakač na robu nadzira pol manj polj. Bolje proti centru.'] : [1, 'Skakač se razvije proti centru.']; if (m.piece === 'b') return [1, 'Lovec v igri, pot za rokado se odpira.']; if (m.piece === 'r') return minors ? [0, 'Trdnjava pred lahkimi figurami. Najprej skakači in lovci.'] : [1, 'Trdnjava v igro po končanem razvoju.']; return [1, 'V redu.'];
}
export function page({ key = '', color = S.tenC || 'w' }) {
  const N = 10; return { id: 'ten', title: 'Prvih 10 potez', sub: stepSub({ key }), build(p) {
    const st = stage(p, { orient: color, fen: START, say: 128 }), log = [], ps = { moved: {}, castled: false }, H = [START]; let fen = START, last = '', busy = true, tok = 0; p.off(() => { tok++; }); const r = clamp(rating(), 600, 1600);
    const listen = () => { busy = false; st.board.set(fen, { last, move: onMove }); };
    function intro() { st.say('<b>Center, razvoj, rokada.</b> Po vsaki potezi ti povem, ali je po načelih in ali je varna.', 'think'); p.acts([{ id: 'side', icon: 'flip', label: color === 'w' ? 'Igraj črne' : 'Igraj bele' }, { id: 'go', go: true, icon: 'go', label: 'Začni' }]); }
    p.on('side', () => { S.tenC = color === 'w' ? 'b' : 'w'; save(); p.replace(page({ key, color: S.tenC })); }); p.on('go', () => { p.acts([]); if (color === 'w') { listen(); st.say('Tvoja poteza: začni v centru.', 'think'); } else reply(); });
    async function reply() { busy = true; const t = ++tok; const u = await botMove(H.slice().reverse().slice(0, 8), r).catch(() => legal(fen)[0]?.uci); await wait(280); if (t !== tok || !p.alive) return; const m = play(fen, u); if (!m) return finish(); fen = m.fen; last = m.last; H.push(fen); moveSound(m); if (m.over) return finish(); listen(); }
    async function onMove(uci, m) {
      if (busy) return; busy = true; const t = ++tok, att = new Chess(m.before).isAttacked(m.last[0], color === 'w' ? 'b' : 'w'), [ok, txt] = judge(m, ps, att); fen = m.fen; last = m.last; H.push(fen); moveSound(m); let safe = 1, why = ''; st.board.set(fen, { last });
      try { const e = await evaluate(m.fen, { depth: 10 }); if (e.cp > 150) { const w = whyBad(m.before, m.uci, e.pv); if (w.motif) { safe = 0; why = w.lines[0]; } } } catch (e) { /* brez preverjanja */ } if (t !== tok || !p.alive) return;
      const good = ok && safe; log.push({ san: m.san, ok: good, castle: !!m.castle }); p.pips(log.map(x => (x.ok ? 1 : 0)), N); st.board.set(fen, { last, tint: good ? 'ok' : 'inacc', marks: [{ sq: m.last[1], k: good ? 'ok' : 'inacc' }] }); st.say(safe ? `<b class="cl ${ok ? 'ok' : 'inacc'}">${ok ? 'Po načelih.' : 'Proti načelom.'}</b> ${esc(txt)}` : `<b class="cl no">Ni varno.</b> ${esc(why)}`, good ? 'ok' : safe ? 'inacc' : 'no'); if (log.length >= N || m.over) { await wait(1200); return p.alive && finish(); } await wait(350); reply();
    }
    function finish() { if (!p.alive || p.__f) return; p.__f = 1; tok++; const ok = log.filter(x => x.ok).length, pass = ok >= 9 && ps.castled; S.ten.n++; if (pass) S.ten.pass++; save(); count('o'); if (key) stepAdd(key); endPanel(p, { key, icon: 'flag', good: pass, title: `${ok} od ${log.length} potez po načelih`, stats: [[ps.castled ? 'da' : 'ne', 'rokada', ps.castled ? 'up' : 'dn'], [`${S.ten.pass}/${S.ten.n}`, 'uspešnih poskusov']], lines: [pass ? 'Tako začni tudi pravo partijo.' : ps.castled ? 'Uspešno je devet dobrih potez in rokada.' : 'Nisi rokiral do 10. poteze. To je najpogostejša napaka v otvoritvi.'], again: () => p.replace(page({ color })), acts: [{ id: 'on', icon: 'play', label: 'Igraj naprej' }], on: { on: () => go('play', { fen, color, note: 'Po otvoritvi' }, p) } }); }
    p.pips([], N); p.onKey = e => { if (e.key === 'Enter') p.foot.querySelector('.go')?.click(); }; intro(); void said;
  } };
}

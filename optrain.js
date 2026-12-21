// Vadnica načel otvoritve: odigraš prvih 10 potez proti računalniku na svojem nivoju, aplikacija po vsaki potezi preveri načela.
import { Chess } from './vendor/chess.js';
const NOM = { p: 'kmeta', n: 'skakača', b: 'lovca', r: 'trdnjavo', q: 'damo', k: 'kralja' };
// Ocena ene poteze po načelih. st = { moved: {polje figure: kolikokrat}, castled }
export function judge(before, mv, st) {
  const n = +before.split(' ')[5], home = mv.color === 'w' ? '1' : '8', c = new Chess(before), attacked = c.isAttacked(mv.from, mv.color === 'w' ? 'b' : 'w');
  const minorsHome = c.board().flat().filter(p => p && p.color === mv.color && (p.type === 'n' || p.type === 'b') && p.square[1] === home).length;
  const times = st.moved[mv.from] || 0; delete st.moved[mv.from]; st.moved[mv.to] = times + 1;
  if (mv.flags.includes('k') || mv.flags.includes('q')) { st.castled = true; return { ok: 1, txt: 'Rokada: kralj je na varnem, trdnjava pride v igro.' }; }
  if (mv.captured) return { ok: 1, txt: `Jemanje (${NOM[mv.captured]}). Pri jemanjih načela ne veljajo, velja izračun.` };
  if (mv.piece === 'q') return { ok: 0, txt: 'Dama gre ven prezgodaj. Nasprotnik se bo razvijal z napadi nanjo, ti pa boš izgubljal poteze.' };
  if (mv.piece === 'k') return { ok: 0, txt: 'Kralj se je premaknil brez rokade. Zdaj ne moreš več rokirati.' };
  if (mv.piece === 'p') {
    if ('de'.includes(mv.from[0])) return { ok: 1, txt: 'Kmet v center: zasede prostor in odpre pot lovcu.' };
    if (mv.from[0] === 'c') return { ok: 1, txt: 'Kmet c podpira center. V redu.' };
    if ('bg'.includes(mv.from[0]) && Math.abs(+mv.to[1] - +mv.from[1]) === 1) return { ok: 1, txt: 'Priprava fianketa: lovec pride na dolgo diagonalo.' };
    return { ok: 0, txt: `Robni kmet (${mv.san}) v otvoritvi ne pomaga razvoju${minorsHome ? `. Doma imaš še ${minorsHome} ${minorsHome === 1 ? 'lahko figuro' : 'lahke figure'}` : ''}.` };
  }
  if (times >= 1 && !attacked && minorsHome > 0) return { ok: 0, txt: `Isto figuro premikaš drugič, doma pa čaka še ${minorsHome} ${minorsHome === 1 ? 'lahka figura' : 'lahke figure'}.` };
  if (mv.piece === 'n') return 'ah'.includes(mv.to[0]) ? { ok: 0, txt: 'Skakač na robu nadzira pol manj polj. Bolje proti centru (f3, c3, f6, c6).' } : { ok: 1, txt: 'Razvoj skakača proti centru.' };
  if (mv.piece === 'b') return { ok: 1, txt: 'Razvoj lovca. Sprosti se tudi pot za rokado.' };
  if (mv.piece === 'r') return minorsHome ? { ok: 0, txt: 'Trdnjava pred lahkimi figurami. Najprej skakači in lovci.' } : { ok: 1, txt: 'Trdnjava v igro po končanem razvoju.' };
  return { ok: 1, txt: 'V redu.' };
}
export async function mountOpening(el, { rating, esc, tick, onDone }) {
  const B = await import('./board.js'), A = await import('./analyze.js');
  let color = 'w', c, st, log, busy, N = 10;
  el.innerHTML = `<div class="optop"><b>Vadnica: prvih ${N} potez</b><span class="pick"><button type="button" data-oc="w" aria-pressed="true">Beli</button><button type="button" data-oc="b" aria-pressed="false">Črni</button></span></div>
    <details class="more"><summary>Recept: kaj igrati</summary><p class="how"><b>Beli:</b> 1. e4, 2. Nf3 (skakač), 3. Bc4 (lovec), 4. rokada, 5. d3, 6. Nc3. <b>Črni proti e4:</b> e5, Nc6, Bc5 ali Nf6, rokada, d6. <b>Črni proti d4:</b> d5, Nf6, e6, Be7, rokada. Če nasprotnik kaj visi ali grozi, ima to prednost pred receptom.</p></details><div class="cgb"></div><p class="msg"></p><ol class="oplog"></ol><div class="actions"><button type="button" class="go second" data-oc="re">Začni znova</button></div>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: new Chess().fen(), orientation: 'white' });
  const say = h => { el.querySelector('.msg').innerHTML = h; }, $log = el.querySelector('.oplog');
  const mine = () => log.length;
  const finish = () => { const ok = log.filter(x => x.ok).length, cast = st.castled;
    say(`<b>Konec: ${ok} od ${log.length} potez po načelih.</b> ${cast ? 'Rokiral si.' : 'Nisi rokiral do 10. poteze: to je najpogostejša napaka v otvoritvi.'} ${ok >= 9 && cast ? 'Odlično, to prenesi v partijo.' : 'Poglej rdeče vrstice spodaj in poskusi znova.'}`);
    B.show(cg, c.fen(), {}); if (tick) tick('good'); if (onDone && log.length >= N) { const t = onDone(ok, cast); if (t) el.querySelector('.msg').insertAdjacentHTML('beforeend', ' ' + t); } };
  const reply = async () => { if (c.isGameOver()) return finish(); busy = true; let u = null; try { u = await A.levelMove(c.fen(), Math.max(600, Math.min(1600, rating || 800))); } catch (e) { /* brez računalnika naključna poteza */ }
    if (!el.isConnected) return; let mv = null; try { mv = u ? c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) : null; } catch (e) { mv = null; } if (!mv) { const ms = c.moves(); mv = c.move(ms[Math.floor(Math.random() * ms.length)]); }
    if (tick) tick(!!mv.captured); busy = false; B.show(cg, c.fen(), { last: [mv.from, mv.to], move: onMove }); if (c.isGameOver()) finish(); };
  const onMove = async (orig, dest) => { if (busy) return; const before = c.fen(); let mv; try { mv = c.move({ from: orig, to: dest, promotion: 'q' }); } catch (e) { return B.show(cg, before, { move: onMove }); }
    const j = judge(before, mv, st); log.push({ san: mv.san, ...j }); if (tick) tick(!!mv.captured);
    B.show(cg, c.fen(), { last: [orig, dest], shapes: [B.badge(dest, j.ok ? '✓' : '!', j.ok ? '#2e9e5b' : '#c8342b')] });
    $log.insertAdjacentHTML('beforeend', `<li class="${j.ok ? 'ok' : 'no'}"><b>${esc(mv.san)}</b> ${esc(j.txt)}</li>`);
    say(`<span class="cls ${j.ok ? 'best' : 'blunder'}">${j.ok ? 'Po načelih.' : 'Proti načelom.'}</span> ${esc(j.txt)} <small>(${mine()} od ${N})</small>`);
    if (mine() >= N || c.isGameOver()) return finish(); await reply(); };
  const start = async () => { c = new Chess(); st = { moved: {}, castled: false }; log = []; busy = false; $log.innerHTML = ''; cg.set({ orientation: color === 'w' ? 'white' : 'black' });
    say(`Igraj ${color === 'w' ? 'bele' : 'črne'}. Po vsaki potezi dobiš oceno: center, razvoj, rokada.`); B.show(cg, c.fen(), { move: color === 'w' ? onMove : undefined }); if (color === 'b') await reply(); };
  el.addEventListener('click', e => { const k = e.target.closest('[data-oc]')?.dataset.oc; if (!k || busy) return; if (k !== 're') { color = k; el.querySelectorAll('.optop [data-oc]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.oc === k))); } start(); });
  start();
}

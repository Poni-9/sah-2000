// Šola otvoritev: hitri mati, pasti in zdrave postavitve. Vsako linijo najprej odigraš z vodenjem, potem iz glave.
import { Chess } from './vendor/chess.js';
// [id, ime, barva, kaj je to, poteze (SAN), razlage za TVOJE poteze po vrsti]
export const LINES = [
  ['scholar', 'Šolski mat (napad)', 'w', 'Mat v 4 potezah. Deluje samo proti začetnikom, a moraš ga poznati, ker ga bodo igrali proti tebi.', 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
    ['Kmet v center, odpre pot lovcu in dami.', 'Lovec cilja polje f7, ki ga brani samo kralj.', 'Dama grozi mat na f7 in hkrati napada kmeta e5.', 'Črni ni branil f7: dama vzame, lovec jo krije. Mat.']],
  ['scholarDef', 'Obramba pred šolskim matom', 'b', 'Ko beli zgodaj pripelje damo in lovca na f7, se braniš mirno in pri tem razvijaš figure.', 'e4 e5 Bc4 Nc6 Qh5 g6 Qf3 Nf6 Ne2 Bg7',
    ['Kmet v center.', 'Razviješ skakača in braniš kmeta e5.', 'Zapreš dami pot do f7 in jo napadeš. To je edina dobra poteza.', 'Spet braniš f7 in razviješ skakača. Beli je z damo izgubil čas.', 'Lovec na dolgo diagonalo, naslednja poteza je rokada.']],
  ['fool', 'Norčev mat', 'b', 'Najhitrejši možni mat: 2 potezi. Pokaže, zakaj se kmetov f in g pred kraljem ne premika.', 'f3 e5 g4 Qh4#',
    ['Kmet v center, odpre pot dami.', 'Beli je odprl diagonalo do kralja. Dama da mat, ker nič ne more vmes.']],
  ['italian', 'Italijanska postavitev', 'w', 'Tvoja glavna otvoritev z belimi: hiter razvoj, rokada, trden center.', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1',
    ['Kmet v center.', 'Skakač napade kmeta e5 in se razvije.', 'Lovec na najboljšo diagonalo, cilja f7.', 'Pripraviš d4 in vzameš polje b4 in d4 črnim figuram.', 'Braniš kmeta e4, lovec c1 dobi pot.', 'Kralj na varno, trdnjava v igro.', 'Trdnjava za kmeta e. Razvoj je končan, zdaj Nbd2 in načrt.']],
  ['fried', 'Ocvrta jetra (napad na f7)', 'w', 'Če črni po Ng5 vzame na d5 s skakačem, žrtvuješ skakača na f7 in kralj mora v center.', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3',
    ['Kmet v center.', 'Razvoj in napad na e5.', 'Lovec cilja f7.', 'Drugi napadalec na f7: skakač in lovec skupaj.', 'Vzameš kmeta, lovec zdaj napada d5.', 'Žrtev: vilice na damo in trdnjavo, kralj mora vzeti.', 'Šah in hkrati drugi napad na skakača d5, ki je vezan.', 'Tretji napadalec na d5. Kralj črnega stoji sredi šahovnice.']],
  ['friedDef', 'Obramba proti Ng5', 'b', 'Proti napadu na f7 ne jemlješ na d5 s skakačem. Skakača umakneš na a5 in napadeš lovca.', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6',
    ['Kmet v center.', 'Razvoj in obramba e5.', 'Razvoj in napad na e4.', 'Edina dobra obramba f7: zapreš diagonalo lovcu.', 'Ne Nxd5. Skakač napade lovca, ki mora stran.', 'Zapreš šah in napadeš lovca.', 'Vzameš nazaj. Dal si kmeta, imaš pa razvoj in pobudo.']],
  ['legal', 'Légalov mat', 'w', 'Past: navidezno izgubiš damo, v resnici daš mat s tremi lahkimi figurami.', 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
    ['Kmet v center.', 'Razvoj in napad na e5.', 'Lovec cilja f7.', 'Razvoj. Skakač bo kasneje skočil na d5.', 'Skakač ni zares vezan: če lovec vzame damo, sledi mat.', 'Šah, kralj ima samo polje e7.', 'Mat: skakača in lovec pokrijejo vsa polja.']],
  ['petrov', 'Past v ruski obrambi', 'w', 'Če črni po Nxe5 takoj vzame na e4, izgubi damo.', 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+',
    ['Kmet v center.', 'Razvoj in napad na e5.', 'Vzameš kmeta.', 'Dama napade skakača in stoji nasproti kralju na liniji e.', 'Odkriti šah: dama daje šah, skakač pa napade damo. Dama pade.']],
  ['london', 'Londonski sistem', 'w', 'Postavitev, ki jo igraš skoraj proti vsemu. Malo teorije, trdna pozicija.', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2',
    ['Kmet v center.', 'Lovec ven, preden zapreš diagonalo s kmetom e3.', 'Podpreš d4 in odpreš pot drugemu lovcu.', 'Razvoj, nadzor nad e5.', 'Trikotnik kmetov c3, d4, e3 drži center.', 'Skakač na d2, da ne zapre kmeta c. Naslednje Bd3 in rokada.']],
  ['qgd', 'Črni proti 1.d4', 'b', 'Trdna postavitev proti damskemu gambitu: center držiš s kmeti, razviješ figure, rokiraš.', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O',
    ['Kmet v center.', 'Podpreš d5. Kmeta c4 ne jemlji.', 'Razvoj in obramba d5.', 'Odvežeš skakača in pripraviš rokado.', 'Kralj na varno. Kasneje c5 ali Nbd7.']],
];
export const CLEAN_NEED = 3;
export function lineData(l) { const c = new Chess(), steps = []; for (const san of l[4].split(' ')) { const m = c.move(san); steps.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), fen: c.fen(), color: m.color }); } return steps; }
export function unlocked(prog, k) { return k === 0 || ((prog || {})[LINES[k - 1][0]]?.clean || 0) >= 1; }
export async function mountLine(el, l, o) {
  const B = await import('./board.js'), steps = lineData(l), side = l[2], start = new Chess().fen();
  let k = 0, errs = 0, guided = !((o.prog?.clean || 0) >= 1), busy = false, mineN = 0;
  el.innerHTML = `<div class="tachead"><b>${o.esc(l[1])}</b><span class="tr">igraš ${side === 'w' ? 'bele' : 'črne'}</span></div><p class="how">${o.esc(l[3])}</p><div class="cgb"></div><p class="msg"></p>
    <div class="actions pzact"><button type="button" class="go second" data-l="hint">Namig</button><button type="button" class="go second" data-l="restart">Znova</button><button type="button" class="go" data-l="memory" hidden>Zdaj iz glave</button></div><p class="tprog"></p>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: start, orientation: side === 'w' ? 'white' : 'black' });
  const $ = q => el.querySelector(q), say = h => { $('.msg').innerHTML = h; }, fenAt = i => (i ? steps[i - 1].fen : start), note = () => l[5][mineN] || '';
  if (o.softSwap) o.softSwap($('.msg'), $('.tprog'));
  const ask = () => { const st = steps[k]; B.show(cg, fenAt(k), { last: k ? [steps[k - 1].uci.slice(0, 2), steps[k - 1].uci.slice(2, 4)] : undefined, move: onMove, shapes: guided ? [B.arrow(st.uci, 'green')] : [] });
    say(guided ? `Odigraj <b>${o.esc(st.san)}</b> (zelena puščica). ${o.esc(note())}` : `Tvoja ${mineN + 1}. poteza. Odigraj jo iz glave.`); };
  const end = () => { const clean = !guided && errs === 0; $('[data-l="memory"]').hidden = !guided; $('[data-l="hint"]').hidden = true;
    say(guided ? '<span class="cls best">Linija odigrana z vodenjem.</span> Zdaj jo odigraj še iz glave.' : clean ? '<span class="cls best">Brez napake iz glave.</span>' : `<span class="cls mistake">Končano z ${errs} ${errs === 1 ? 'napako' : 'napakami'}.</span> Pritisni Znova in poskusi brez napake.`);
    o.feedback?.($('.cgb'), true); o.tick?.('good'); if (!guided && o.onDone) $('.tprog').innerHTML = o.onDone(clean) || ''; };
  const opp = async () => { if (k >= steps.length) return end(); busy = true; await new Promise(r => setTimeout(r, 480)); if (!el.isConnected) return; const st = steps[k]; k++; o.tick?.(st.san.includes('x'));
    B.show(cg, st.fen, { last: [st.uci.slice(0, 2), st.uci.slice(2, 4)] }); busy = false; if (k >= steps.length) return end(); ask(); };
  const onMove = (orig, dest) => { if (busy) return; const st = steps[k];
    if (orig + dest !== st.uci.slice(0, 4)) { errs++; o.feedback?.($('.cgb'), false); o.tick?.('bad'); B.show(cg, fenAt(k), { move: onMove, last: [orig, dest], shapes: [B.badge(dest, '✗', '#c8342b')] }); say(`<span class="cls blunder">V tej liniji ni ta poteza.</span> ${guided ? `Odigraj ${o.esc(st.san)}.` : 'Poskusi še enkrat ali pritisni Namig.'}`); setTimeout(() => { if (el.isConnected && steps[k] === st) B.show(cg, fenAt(k), { move: onMove, shapes: guided ? [B.arrow(st.uci, 'green')] : [] }); }, 700); return; }
    const why = note(); mineN++; k++; o.tick?.(st.san.includes('x')); B.show(cg, st.fen, { last: [orig, dest], shapes: [B.badge(dest, '✓', '#2e9e5b')] }); say(`<b>${o.esc(st.san)}</b>: ${o.esc(why)}`); opp(); };
  const startRun = () => { k = 0; errs = 0; mineN = 0; busy = false; $('[data-l="memory"]').hidden = true; $('[data-l="hint"]').hidden = false; $('.tprog').textContent = ''; cg.set({ orientation: side === 'w' ? 'white' : 'black' }); B.show(cg, start, { jump: true }); if (steps[0].color === side) ask(); else opp(); };
  el.addEventListener('click', e => { const a = e.target.closest('[data-l]')?.dataset.l; if (!a) return;
    if (a === 'restart') startRun(); else if (a === 'memory') { guided = false; startRun(); }
    else if (a === 'hint' && k < steps.length && !busy) { errs++; const st = steps[k]; B.show(cg, fenAt(k), { move: onMove, shapes: [B.arrow(st.uci, 'green')] }); say(`Namig: <b>${o.esc(st.san)}</b>. ${o.esc(note())} Ta poskus se ne šteje kot čist.`); } });
  startRun();
}

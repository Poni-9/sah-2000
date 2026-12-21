// Šola otvoritev: hitri mati, pasti in zdrave postavitve. Vsako linijo najprej odigraš z vodenjem, potem iz glave.
import { Chess } from './vendor/chess.js';
import { TRICKS, riskOf } from './tricks.js';
export { TRICKS, riskOf };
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
// Vrstni red učenja: triki in postavitve izmenično
export const ORDER = (() => { const a = LINES.slice(), b = TRICKS.slice(), out = []; while (a.length || b.length) { if (b.length) out.push(b.shift()); if (a.length) out.push(a.shift()); } return out; })();
export const byId = id => ORDER.find(l => l[0] === id);
const STEPS = [1, 3, 7, 21, 60], addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const isDue = (p, iso) => !!(p && p.due && p.due <= iso);
// Čista ponovitev šteje enkrat na dan; potem linija pride spet čez 1, 3, 7, 21 in 60 dni. Napaka jo vrne na jutri.
export function record(p, clean, iso) { p = p || { clean: 0, n: 0 }; p.n++; if (clean) { if (p.day === iso) return { p, counted: false }; p.clean++; p.day = iso; p.lvl = Math.min(STEPS.length, (p.lvl ?? 0) + 1); p.due = addDays(iso, STEPS[p.lvl - 1]); return { p, counted: true }; } if (p.clean && p.day !== iso) { p.lvl = Math.max(0, (p.lvl || 1) - 1); p.due = addDays(iso, 1); } return { p, counted: false }; }
export const nextLine = (prog, iso) => ORDER.find(l => isDue(prog[l[0]], iso)) || ORDER.find(l => !(prog[l[0]]?.clean));
export function lineData(l) { const c = new Chess(), steps = []; for (const san of l[4].split(' ')) { const m = c.move(san); steps.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), fen: c.fen(), color: m.color }); } return steps; }
export async function mountLine(el, l, o) {
  const B = await import('./board.js'), steps = lineData(l), side = l[2], start = new Chess().fen(), x = l[6] || {}, risk = riskOf(l), seen = !!o.prog?.n || !!o.prog?.seen;
  // način: watch = predvajanje, guided = z zeleno puščico, memory = iz glave
  let mode = o.prog?.clean ? 'memory' : seen ? 'guided' : 'watch', k = 0, errs = 0, busy = false, mineN = 0, run = 0, timer = null;
  el.innerHTML = `<div class="olsteps" role="group" aria-label="Način"><button type="button" data-l="watch">1. Poglej</button><button type="button" data-l="guided">2. Vodeno</button><button type="button" data-l="memory">3. Iz glave</button></div><div class="cgb"></div><p class="msg"></p>
    <div class="actions pzact olact"><button type="button" class="go" data-l="go" hidden></button><button type="button" class="go second" data-l="skip">Naprej ›</button><button type="button" class="go second" data-l="hint">Namig</button><button type="button" class="go second" data-l="restart">Znova</button></div><p class="tprog"></p>
    <div class="olinfo"><p class="how">${o.esc(l[3])} Igraš ${side === 'w' ? 'bele' : 'črne'}.</p>${x.hook ? `<p class="how"><b>Zapomni si:</b> ${o.esc(x.hook)}</p>` : ''}${risk ? `<p class="how"><b class="accb ${risk[1] === 'ok' ? 'hi' : risk[1]}">${risk[0][0].toUpperCase() + risk[0].slice(1)}.</b> ${risk[2]}${x.best ? ` Pravilen odgovor bi bil <b>${o.esc(x.best)}</b> namesto ${o.esc(steps[x.at].san)}.` : ''}</p>` : ''}<small>N skakač, B lovec, R trdnjava, Q dama, K kralj, x jemanje, + šah, # mat.</small></div>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: start, orientation: side === 'w' ? 'white' : 'black' });
  const $ = q => el.querySelector(q), say = h => { $('.msg').innerHTML = h; }, fenAt = i => (i ? steps[i - 1].fen : start), note = () => l[5][mineN] || '', sq = u => [u.slice(0, 2), u.slice(2, 4)];
  if (o.softSwap) o.softSwap($('.msg'), $('.tprog'));
  const ui = done => { el.querySelectorAll('.olsteps button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === mode))); $('[data-l="skip"]').hidden = mode !== 'watch' || done; $('[data-l="hint"]').hidden = mode !== 'memory' || done;
    const go = $('[data-l="go"]'); go.hidden = !done || mode === 'memory'; go.textContent = mode === 'watch' ? 'Zdaj ti, z vodenjem' : 'Zdaj iz glave'; };
  const ask = () => { const st = steps[k], g = mode === 'guided'; B.show(cg, fenAt(k), { last: k ? sq(steps[k - 1].uci) : undefined, move: onMove, shapes: g ? [B.arrow(st.uci, 'green')] : [] });
    say(g ? `Odigraj <b>${o.esc(st.san)}</b> (zelena puščica). ${o.esc(note())}` : `Tvoja ${mineN + 1}. poteza. Odigraj jo iz glave.`); };
  const end = () => { const clean = mode === 'memory' && errs === 0; ui(true);
    say(mode === 'watch' ? '<b>To je cela linija.</b> Zdaj jo odigraj sam, puščica ti kaže pot.' : mode === 'guided' ? '<span class="cls best">Odigrano z vodenjem.</span> Zdaj jo odigraj še iz glave.' : clean ? '<span class="cls best">Brez napake iz glave.</span>' : `<span class="cls mistake">Končano z ${errs} ${errs === 1 ? 'napako' : 'napakami'}.</span> Pritisni Znova in poskusi brez napake.`);
    if (mode !== 'watch') { o.feedback?.($('.cgb'), true); o.tick?.('good'); } else o.onSeen?.(); if (mode === 'memory' && o.onDone) $('.tprog').innerHTML = o.onDone(clean) || ''; };
  const oppNote = i => (i === x.at ? ` <b class="cls blunder">Tu nasede.</b>` : '');
  const opp = async () => { if (k >= steps.length) return end(); const my = run; busy = true; await new Promise(r => setTimeout(r, 480)); if (!el.isConnected || my !== run) return; const st = steps[k]; k++; o.tick?.(st.san.includes('x'));
    B.show(cg, st.fen, { last: sq(st.uci) }); busy = false; if (k >= steps.length) return end(); ask(); };
  const onMove = (orig, dest) => { if (busy) return; const st = steps[k], g = mode === 'guided';
    if (orig + dest !== st.uci.slice(0, 4)) { errs++; o.feedback?.($('.cgb'), false); o.tick?.('bad'); B.show(cg, fenAt(k), { move: onMove, last: [orig, dest], shapes: [B.badge(dest, '✗', '#c8342b')] }); say(`<span class="cls blunder">V tej liniji ni ta poteza.</span> ${g ? `Odigraj ${o.esc(st.san)}.` : 'Poskusi še enkrat ali pritisni Namig.'}`); setTimeout(() => { if (el.isConnected && steps[k] === st && !busy) B.show(cg, fenAt(k), { move: onMove, shapes: g ? [B.arrow(st.uci, 'green')] : [] }); }, 700); return; }
    const why = note(); mineN++; k++; o.tick?.(st.san.includes('x')); B.show(cg, st.fen, { last: [orig, dest], shapes: [B.badge(dest, '✓', '#2e9e5b')] }); say(`<b>${o.esc(st.san)}</b>: ${o.esc(why)}`); opp(); };
  // predvajanje: tvoje poteze z razlago, nasprotnikove krajše; »Naprej« preskoči čakanje
  const play = () => { clearTimeout(timer); if (!el.isConnected || mode !== 'watch') return; if (k >= steps.length) return end(); const st = steps[k], me = st.color === side, trap = k === x.at; k++; o.tick?.(st.san.includes('x'));
    B.show(cg, st.fen, { last: sq(st.uci), shapes: [B.arrow(st.uci, me ? 'green' : trap ? 'red' : 'yellow')].concat(trap ? [B.badge(st.uci.slice(2, 4), '?', '#c8342b')] : []) });
    say(me ? `<b>Ti: ${o.esc(st.san)}</b>. ${o.esc(l[5][mineN++] || '')}` : `Nasprotnik: <b>${o.esc(st.san)}</b>.${oppNote(k - 1)}`); timer = setTimeout(play, me ? 1500 + 38 * (l[5][mineN - 1] || '').length : trap ? 1900 : 1000); };
  const startRun = m => { if (m) mode = m; run++; clearTimeout(timer); k = 0; errs = 0; mineN = 0; busy = false; $('.tprog').textContent = ''; ui(false); B.show(cg, start, { jump: true }); if (mode === 'watch') { say('Poglej potek. Zelena puščica je tvoja poteza, rumena nasprotnikova.'); timer = setTimeout(play, 900); } else if (steps[0].color === side) ask(); else opp(); };
  el.addEventListener('click', e => { const a = e.target.closest('[data-l]')?.dataset.l; if (!a) return;
    if (a === 'restart') startRun(); else if (a === 'watch' || a === 'guided' || a === 'memory') startRun(a); else if (a === 'go') startRun(mode === 'watch' ? 'guided' : 'memory'); else if (a === 'skip') play();
    else if (a === 'hint' && k < steps.length && !busy) { errs++; const st = steps[k]; B.show(cg, fenAt(k), { move: onMove, shapes: [B.arrow(st.uci, 'green')] }); say(`Namig: <b>${o.esc(st.san)}</b>. ${o.esc(note())} Ta poskus se ne šteje kot čist.`); } });
  startRun();
}

// Taktične naloge v aplikaciji. Naloge izbere klicatelj (o.load), privzeto iz vgrajene zbirke pzbank.js; Lichessov API je samo za stare ponovitve po id.
import { Chess } from './vendor/chess.js';
const API = 'https://lichess.org/api/puzzle';
function normalize(j) {
  const p = j.puzzle; let fen = p.fen, last = p.lastMove;
  if (!fen) { const c = new Chess(); let mv = null; for (const s of j.game.pgn.split(/\s+/).filter(Boolean)) mv = c.move(s); fen = c.fen(); last = mv ? mv.from + mv.to : null; }
  return { id: p.id, rating: p.rating, themes: p.themes || [], sol: p.solution, fen, last };
}
export async function fetchPuzzle({ angle, id, token, difficulty }) {
  const url = id ? `${API}/${id}` : `${API}/next?angle=${encodeURIComponent(angle)}${difficulty ? '&difficulty=' + difficulty : ''}`;
  const get = h => fetch(url, { headers: { Accept: 'application/json', ...h }, cache: 'no-store' });
  let r = await get(token ? { Authorization: 'Bearer ' + token } : {});
  if ((r.status === 401 || r.status === 403) && token) r = await get({});
  if (r.status === 429) throw new Error('Lichess trenutno omejuje število zahtev. Počakaj minuto in poskusi znova.');
  if (!r.ok) throw new Error(`Naloge ni bilo mogoče naložiti (napaka ${r.status}).`);
  return normalize(await r.json());
}
// pick() vrne { angle | id, label }; onResult(pz, firstTry) vrne besedilo o napredku (HTML)
export async function mountTactics(el, o) {
  const B = await import('./board.js');
  let pz = null, k = 0, fen = '', failed = false, done = false, busy = false, next = null, req = null, count = 0, autoT = null;
  const stopAuto = () => { if (autoT) { clearTimeout(autoT); autoT = null; el.querySelector('.tbar')?.classList.remove('run'); } };
  el.innerHTML = `<div class="tachead"><b class="tt"></b><span class="tr"></span></div><div class="cgb"></div><p class="msg"></p><div class="tbar"><i></i></div><p class="tprog"></p>
    <div class="actions pzact"><button type="button" class="go" data-t="next" hidden>Naslednja naloga</button><button type="button" class="go second" data-t="hint">Namig</button><button type="button" class="go second" data-t="show">Rešitev</button><button type="button" class="go second" data-t="why">Zakaj?</button></div><div class="ai"></div>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: new Chess().fen(), orientation: 'white' });
  const $ = q => el.querySelector(q), say = h => { $('.msg').innerHTML = h; };
  if (o.softSwap) o.softSwap($('.msg'), $('.ai'), $('.tprog'));
  const preload = () => { req = o.pick(count + 1); next = o.load(req).catch(e => ({ error: e })); };
  const sanLine = () => { const c = new Chess(pz.fen), out = []; for (const u of pz.sol) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch (e) { break; } } return out; };
  const finish = (first, auto) => { done = true; $('[data-t="next"]').hidden = false; $('[data-t="hint"]').hidden = true; $('[data-t="show"]').hidden = true;
    const prog = o.onResult ? o.onResult(pz, first, cur.label) : ''; $('.tprog').innerHTML = prog || '';
    // rešeno s potezo: naslednja naloga pride sama (po ogledu rešitve ne, da jo lahko pogledaš)
    if (auto && o.autoNext !== false && !o.stop?.()) { const ms = o.okMs || (first ? 650 : 1300); const bar = $('.tbar'); bar.style.setProperty('--ms', ms + 'ms'); bar.classList.remove('run'); void bar.offsetWidth; bar.classList.add('run'); autoT = setTimeout(() => { autoT = null; bar.classList.remove('run'); if (el.isConnected && done) load(); }, ms); } };
  let cur = null;
  const onMove = async (orig, dest) => {
    if (busy || done) return; busy = true;
    const exp = pz.sol[k], uci = orig + dest; let ok = uci === exp.slice(0, 4), c = new Chess(fen), mv = null;
    try { mv = c.move({ from: orig, to: dest, promotion: ok && exp[4] ? exp[4] : 'q' }); } catch (e) { busy = false; return B.show(cg, fen, { move: onMove }); }
    if (!ok && c.isCheckmate()) ok = true; // vsak mat velja
    if (!ok) { failed = true; B.show(cg, c.fen(), { last: [orig, dest], shapes: [B.badge(dest, '✗', '#c8342b')] }); o.feedback?.($('.cgb'), false); o.tick?.('bad'); say('<span class="cls blunder">Ni prava poteza.</span> Poskusi še enkrat. Naloga se ne šteje več kot rešena v prvo.');
      setTimeout(() => { if (el.isConnected && !done) B.show(cg, fen, { last: lastMv, move: onMove }); busy = false; }, 800); return; }
    fen = c.fen(); lastMv = [orig, dest]; o.tick?.(!!mv.captured);
    if (k + 1 >= pz.sol.length || c.isGameOver()) { B.show(cg, fen, { last: lastMv, shapes: [B.badge(dest, '✓', '#2e9e5b')] }); o.feedback?.($('.cgb'), true); o.tick?.('good'); say(`<span class="cls best">${failed ? 'Rešeno, a ne v prvo.' : 'Pravilno, v prvo.'}</span>`); busy = false; finish(!failed, true); return; }
    B.show(cg, fen, { last: lastMv, shapes: [B.badge(dest, '✓', '#2e9e5b')] }); say('<span class="cls best">Pravilno.</span> Nasprotnik odgovori, potem si spet ti.');
    await new Promise(r => setTimeout(r, 550)); if (!el.isConnected) return;
    const r = pz.sol[k + 1], c2 = new Chess(fen), m2 = c2.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] }); fen = c2.fen(); lastMv = [m2.from, m2.to]; k += 2; o.tick?.(!!m2.captured);
    B.show(cg, fen, { last: lastMv, move: onMove }); say(`Nasprotnik je odigral <b>${o.esc(m2.san)}</b>. Najdi naslednjo potezo.`); busy = false;
  };
  let lastMv;
  const load = async () => {
    stopAuto(); done = false; failed = false; k = 0; busy = true; $('.ai').textContent = ''; $('[data-t="next"]').hidden = true; $('[data-t="hint"]').hidden = false; $('[data-t="show"]').hidden = false; say('Nalagam nalogo…');
    if (!next) preload(); const got = await next, r = req; next = null;
    if (!el.isConnected) return;
    if (got.error) { say(`<span class="cls blunder">${o.esc(got.error.message || 'Napaka pri nalaganju.')}</span> Preveri povezavo. <button type="button" class="mini" data-t="retry">Poskusi znova</button>`); busy = false; return; }
    pz = got; cur = r; count++; o.onShow?.(pz); fen = pz.fen; lastMv = pz.last ? [pz.last.slice(0, 2), pz.last.slice(2, 4)] : undefined;
    const white = fen.split(' ')[1] === 'w'; cg.set({ orientation: white ? 'white' : 'black' });
    $('.tt').textContent = `${cur.label}${cur.id ? ' (ponovitev zgrešene)' : ''}`; $('.tr').textContent = o.sub ? o.sub(pz, count) : `naloga ${count} · težavnost ${pz.rating}`;
    B.show(cg, fen, { last: lastMv, move: onMove, jump: true }); say(`<b>${white ? 'Beli' : 'Črni'} na potezi.</b> ${pz.sol.length > 1 ? `Rešitev ima ${Math.ceil(pz.sol.length / 2)} ${Math.ceil(pz.sol.length / 2) === 2 ? 'tvoji potezi' : 'tvoje poteze'}.` : 'Ena poteza.'} Izračunaj v glavi do konca, šele potem premakni.`);
    busy = false; preload();
  };
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return;
    if (t === 'next' || t === 'retry') { if (t === 'retry') next = null; load(); }
    else if (!pz) return;
    else if (t === 'hint' && !done) { failed = true; B.show(cg, fen, { last: lastMv, shapes: [B.badge(pz.sol[k].slice(0, 2), '?', '#3b82f6')], move: onMove }); say('Namig: premakni označeno figuro. Naloga se ne šteje več kot rešena v prvo.'); }
    else if (t === 'show' && !done) { failed = true; const u = pz.sol[k]; B.show(cg, fen, { last: lastMv, shapes: [B.arrow(u, 'green')] }); say(`Rešitev: <b>${o.esc(sanLine().join(' '))}</b>. Zelena puščica je poteza v tej poziciji.`); finish(false); }
    else if (t === 'why') { stopAuto(); if (!done) failed = true; const X = await import('./explain.js'), line = sanLine(), why = X.whyBest(pz.fen, pz.sol[0], line);
      $('.ai').innerHTML = `<b>Zakaj ${o.esc(line[0] || '')}</b><ul>${why.map(x => `<li>${o.esc(x)}</li>`).join('')}</ul><small>N skakač, B lovec, R trdnjava, Q dama, K kralj, x jemanje.${o.sub ? '' : ` <a href="https://lichess.org/training/${o.esc(pz.id)}" target="_blank" rel="noopener">Ista naloga na Lichessu</a>`}</small>`; }
  });
  load();
}

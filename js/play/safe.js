// Varna poteza?: vidiš potezo in poveš, ali je varna. Vadi navado, da pred vsako potezo preveriš, kaj odgovori nasprotnik.
import { stage } from '../core/stage.js';
import { endPanel, stepAdd, stepSub, count, S } from './flow.js';
import { load, pick } from '../core/bank.js';
import { evaluate, humanMoves } from '../core/engine.js';
import { winPct } from '../core/review.js';
import { play, Chess } from '../core/chessx.js';
import { said, whyBad, whyGood } from '../core/words.js';
import { arrow } from '../core/board.js';
import { esc, moveSound, sound, buzz } from '../core/ui.js';
import { save, seen } from '../core/store.js';
import { cap, clamp, pct, avg } from '../core/util.js';
import { wait } from './solver.js';

const TH = ['hangingPiece', 'fork', 'mateIn1', 'pin', 'capturingDefender', 'skewer', 'trappedPiece'];
const lvl = () => S.tr.safe ?? 700;
/** Pozicija z nevarno potezo iz prave partije ali z varno človeško potezo iz iste pozicije. */
async function item(used) {
  for (let k = 0; k < 6; k++) {
    const th = TH[Math.floor(Math.random() * TH.length)], x = pick(await load(th), lvl(), used); used.add(x.id); const bad = Math.random() < 0.5; if (new Chess(x.start).isCheck()) continue;
    if (bad) return { x, fen: x.start, uci: x.pre, safe: false, reply: x.sol };
    try { const best = await evaluate(x.start, { depth: 11, prio: 1 }), H = (await humanMoves([x.start], 1300)).filter(m => m.uci !== x.pre).slice(0, 5); if (Math.abs(best.cp) > 600) continue; for (const m of H) { const n = play(x.start, m.uci); if (!n || n.over) continue; const e = await evaluate(n.fen, { depth: 11, prio: 1 }); if (winPct(best.cp) - winPct(-e.cp) < 3) return { x, fen: x.start, uci: m.uci, safe: true, reply: e.pv }; } } catch (e) { return { x, fen: x.start, uci: x.pre, safe: false, reply: x.sol }; }
  } return null;
}
export function page({ key = '', goal = 10, have = 0 }) {
  const N = have >= goal ? goal : goal - have;
  return { id: 'safe', title: 'Varna poteza?', sub: stepSub({ key }), build(p) {
    const st = stage(p, { say: 118 }), res = [], used = new Set(), times = []; let cur = null, nxt = null, t0 = 0, tok = 0, timer = 0; p.off(() => { tok++; clearTimeout(timer); });
    async function next() {
      clearTimeout(timer); const t = ++tok; if (res.length >= N) return finish(); p.acts([]); let q = nxt; nxt = null; if (!q) q = item(used); try { cur = await q; } catch (e) { st.say(`${esc(e.message)}`, 'no'); return; } if (t !== tok || !p.alive || !cur) return; if (res.length < N - 1) { nxt = item(used); nxt.catch(() => {}); }
      const c = cur.fen.split(' ')[1], m = play(cur.fen, cur.uci); st.board.turn(c); st.board.set(cur.fen, { jump: true, shapes: [arrow(cur.uci, 'yellow')] }); st.say(`<b>${cap(said(m))}.</b> Je to varno?${res.length ? '' : '<br><span class="mu">Poglej, kaj lahko nasprotnik po tej potezi vzame ali napade.</span>'}`, 'think'); p.acts([{ id: 'no', icon: 'close', label: 'Ni varno' }, { id: 'yes', icon: 'check', label: 'Varno' }]); p.foot.classList.add('yn'); t0 = performance.now();
    }
    async function answer(safe) {
      if (!cur || res.length >= N) return; const c = cur; cur = null; const t = tok, ok = safe === c.safe, m = play(c.fen, c.uci); times.push((performance.now() - t0) / 1000); res.push(ok ? 1 : 0); p.pips(res, N); S.tr.safe = clamp(lvl() + (ok ? 15 : -30), 450, 1900); seen.add(c.x.id); save(); count('s'); if (ok) count('sk'); if (key) stepAdd(key); p.foot.classList.remove('yn'); p.acts([]);
      sound(ok ? 'good' : 'bad'); if (!ok) buzz([40, 40, 40]); const w = c.safe ? null : whyBad(c.fen, c.uci, c.reply), g = c.safe ? whyGood(c.fen, c.uci, [c.uci]) : null; st.board.set(m.fen, { last: m.last, tint: c.safe ? 'ok' : 'no', marks: [{ sq: m.last[1], k: c.safe ? 'ok' : 'no' }] }); moveSound(m);
      st.say(c.safe ? `<b class="cl ${ok ? 'ok' : 'no'}">${ok ? 'Prav, varna je.' : 'Bila je varna.'}</b> Nasprotnik nima dobrega odgovora.${g && !/Takojšnjega/.test(g.lines[0]) ? ' ' + esc(g.lines[0]) : ''}` : `<b class="cl ${ok ? 'ok' : 'no'}">${ok ? 'Prav, ni varna.' : 'Ta poteza izgubi.'}</b> ${esc(w.lines.slice(0, 2).join(' '))}`, ok ? 'ok' : 'no');
      if (!c.safe) { await wait(650); if (t !== tok || !p.alive) return; const r = play(m.fen, c.reply[0]); if (r) { st.board.set(r.fen, { last: r.last, shapes: [] }); moveSound(r); } }
      p.acts([{ id: 'next', go: true, icon: 'next', label: res.length < N ? 'Naslednja' : 'Zaključi' }]); if (ok && S.autoMs > 0) timer = setTimeout(next, Math.max(S.autoMs, 900) + (c.safe ? 200 : 900));
    }
    p.on('yes', () => answer(true)); p.on('no', () => answer(false)); p.on('next', next); p.onKey = e => { if (e.key === 'ArrowRight' || e.key === 'v') { if (cur) answer(true); else next(); } else if (e.key === 'ArrowLeft' || e.key === 'n') { if (cur) answer(false); } else if ((e.key === 'Enter' || e.key === ' ') && !cur) { e.preventDefault(); next(); } };
    function finish() { const ok = res.filter(Boolean).length, q = pct(ok, res.length), s = Math.round(avg(times) || 0); S.best.safe = Math.max(S.best.safe || 0, q); save(); endPanel(p, { key, icon: 'shield', good: q >= 60, title: `${ok} od ${res.length} prav`, stats: [[`${q} %`, 'pravilnih', q >= 70 ? 'up' : ''], [`${s} s`, 'na potezo']], lines: [q >= 85 ? 'Nevarnosti vidiš. Naslednje bodo težje.' : q >= 60 ? 'Dobro. V partiji naredi isto: pred potezo poglej njegov najboljši odgovor.' : s < 5 ? 'Odgovarjaš prehitro. Vsakič preveri: kaj lahko vzame, kje je šah?' : 'Pri vsaki potezi preveri tri stvari: ima šah, ima jemanje, kaj sem pustil brez obrambe.'], again: () => p.replace(page({ goal: 10 })) }); }
    st.say('Pripravljam pozicije …', 'info'); p.pips([], N); next();
  } };
}

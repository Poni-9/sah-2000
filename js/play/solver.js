// Reševanje niza potez na šahovnici: naloge, napake iz partij, pasti, zaporedja v šoli. Skrbi za prikaz, zvok, namig in rešitev; pove samo, kaj se je zgodilo.
import { play, sqs, Chess } from '../core/chessx.js';
import { arrow, ring } from '../core/board.js';
import { sound, moveSound, buzz, calm } from '../core/ui.js';
import { S } from '../core/store.js';

const wait = ms => new Promise(r => setTimeout(r, calm() ? Math.min(ms, 140) : ms));
/**
 * o: { fen, sol: [UCI] (moje poteze na 0, 2, 4 …), pre: UCI nasprotnikove poteze pred nalogo, last: UCI zadnje poteze, guide: vodeno s puščico,
 *      accept(fen, uci, i) → true | false | Promise (druga dobra poteza), onReady(), onTry(ok, move, i), onReply(move, i), onEnd({ clean, tries, alt }) }
 */
export function solver(st, o) {
  const b = st.board; let i = 0, fen = o.fen, last = o.last || '', tries = 0, bad = 0, helped = 0, busy = false, over = false, dead = false, tok = 0; const me = () => fen.split(' ')[1];
  const alive = () => !dead && st.alive();
  const shapes = () => (!o.sol[i] ? [] : o.guide ? [arrow(o.sol[i], 'green')] : helped === 1 ? [ring(o.sol[i].slice(0, 2), 'blue')] : helped >= 2 ? [arrow(o.sol[i], 'blue')] : i === 0 && !tries ? o.base || [] : []);
  const listen = extra => b.set(fen, { last, move: onMove, shapes: shapes(), ...extra });
  async function begin() {
    const t = ++tok; if (o.pre) { const m = play(o.preFen || o.fen, o.pre); b.set(o.preFen || o.fen, { jump: true }); await wait(420); if (!alive() || t !== tok) return; fen = m.fen; last = m.last; moveSound(m); listen(); await wait(200); } else listen({ jump: !!o.jump });
    if (alive() && t === tok) o.onReady?.();
  }
  async function onMove(uci, m) {
    if (busy || over) return; busy = true; const t = ++tok, cur = () => alive() && t === tok, at = i, need = o.sol[i]; let ok = uci === need || (need && uci.slice(0, 4) === need.slice(0, 4) && uci[4] === need[4]), alt = false;
    if (!ok && m.mate) { ok = true; alt = true; }
    b.set(m.fen, { last: m.last, tint: ok ? 'ok' : undefined, marks: ok ? [{ sq: m.last[1], k: 'ok' }] : [] }); moveSound(m);
    if (!ok && o.accept) { const r = await o.accept(fen, uci, i, m); if (!cur()) return; if (r) { ok = true; alt = true; b.set(m.fen, { last: m.last, tint: 'ok', marks: [{ sq: m.last[1], k: 'ok' }] }); } }
    if (!ok) {
      tries++; bad++; b.set(m.fen, { last: m.last, tint: 'no', marks: [{ sq: m.last[1], k: 'no' }] }); b.bad(); sound('bad'); buzz([40, 40, 40]); o.onTry?.(false, m, at); await wait(620); if (!cur() || over) return; if (bad >= 2 && !helped && S.hints !== false) helped = 1; busy = false; return listen();
    }
    buzz(12); o.onTry?.(true, m, at); fen = m.fen; last = m.last; i++; bad = 0; const h = helped; helped = 0;
    if (alt || i >= o.sol.length || m.over) return finish({ alt, helped: h });
    await wait(o.gap ?? 430); if (!cur()) return; const r = play(fen, o.sol[i]); if (!r) return finish({}); fen = r.fen; last = r.last; i++; b.set(fen, { last }); moveSound(r); o.onReply?.(r, i - 1);
    if (i >= o.sol.length || r.over) return finish({}); await wait(210); if (!cur()) return; busy = false; listen();
  }
  function finish(x) { over = true; busy = false; const clean = !tries && !s.used; if (!o.quiet) { sound('good'); b.good(); } o.onEnd?.({ clean, tries, ...x }); }
  const s = {
    used: 0, get fen() { return fen; }, get index() { return i; }, get over() { return over; },
    /** Prvič označi figuro, drugič pokaže potezo. */
    hint() { if (over || busy) return 0; helped = Math.min(2, helped + 1); s.used = Math.max(s.used, helped); listen(); return helped; },
    /** Odigra rešitev do konca. each(m, i) se pokliče pred vsako potezo. */
    async solve(each) { if (over) return; s.used = 3; busy = true; const t = ++tok; b.set(fen, { last }); while (i < o.sol.length) { const m = play(fen, o.sol[i]); if (!m) break; each?.(m, i); fen = m.fen; last = m.last; const mine = i % 2 === 0; i++; b.set(fen, { last, tint: mine ? 'ok' : undefined, shapes: [] }); moveSound(m); await wait(i < o.sol.length ? 950 : 350); if (!alive() || t !== tok) return; } over = true; busy = false; o.onEnd?.({ clean: false, tries, shown: true }); },
    stop() { dead = true; tok++; }, restart() { tok++; i = 0; fen = o.pre ? play(o.preFen || o.fen, o.pre).fen : o.fen; last = o.pre ? sqs(o.pre) : o.last || ''; tries = bad = helped = 0; s.used = 0; busy = over = false; listen({ jump: true }); },
    resume() { listen(); }, check: () => new Chess(fen).isCheck(), me,
  };
  if (window.sahTest) window.sahTest.solver = { o, s }; begin(); return s;
}
export { wait };

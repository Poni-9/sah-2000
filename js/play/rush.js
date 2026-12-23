// Juriš: čim več nalog, tri napake in je konec. Naloge postajajo težje.
import { stage } from '../core/stage.js';
import { solver } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S } from './flow.js';
import { load, pick, fenOf } from '../core/bank.js';
import { save, seen, addFail } from '../core/store.js';
import { mmss, pct } from '../core/util.js';
import { icon, seg, sound, sheet } from '../core/ui.js';

const MODES = [['3', '3 minute'], ['5', '5 minut'], ['0', 'Brez ure']], TH = ['mateIn1', 'hangingPiece', 'fork', 'mix', 'mix', 'mix', 'pin', 'backRankMate', 'mateIn2', 'skewer'];
export function page({ key = '', mode = S.rushMode || '3', start }) {
  return { id: 'jur', title: 'Juriš', sub: stepSub({ key }), build(p) {
    const st = stage(p, { say: 96 }); let score = 0, lives = 3, end = 0, left = +mode * 60, tick = 0, sv = null, cur = null, used = new Set(), over = false, best = S.best['jur' + mode] || 0, run = 0, top = 0, missed = [], n = 0, tok = 0; p.off(() => { clearInterval(tick); sv?.stop(); tok++; });
    const head = () => p.right(`<span class="lv">${[1, 2, 3].map(k => icon('heart', k <= lives ? 'on' : '')).join('')}</span>${left > 0 || +mode ? `<span class="tm ${left <= 20 ? 'dn' : ''}">${mmss(left)}</span>` : ''}`), level = () => 480 + score * 32 + (score > 15 ? (score - 15) * 14 : 0);
    function intro() { head(); st.say(`<b>${+mode ? `${mode === '3' ? 'Tri minute' : 'Pet minut'}, tri življenja.` : 'Tri življenja, brez ure.'}</b> Rešuj hitro, a ne ugibaj: vsaka napaka stane življenje.${best ? `<br><span class="mu">Tvoj rekord: ${best}.</span>` : ''}`, 'think'); p.acts([{ id: 'mode', icon: 'clock', label: MODES.find(m => m[0] === mode)[1] }, { id: 'start', go: true, icon: 'zap', label: 'Začni' }]); }
    p.on('mode', () => { const s = sheet('Dolžina', seg('m', MODES, mode)); s.body.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { S.rushMode = b.dataset.v; save(); s.close(); p.replace(page({ key, mode: b.dataset.v })); } }); });
    async function begin() { p.acts([]); st.say('Pripravi se …', 'info'); await Promise.all([...new Set(TH)].map(load)).catch(() => {}); if (!p.alive) return; end = Date.now() + left * 1000; if (+mode) tick = setInterval(() => { left = (end - Date.now()) / 1000; if (left <= 0) { left = 0; head(); return finish('Čas je potekel.'); } head(); if (left < 10 && Math.ceil(left) !== Math.ceil(left + 0.25)) sound('tick'); }, 250); next(); }
    p.on('start', begin);
    async function next() { if (over) return; const t = ++tok; sv?.stop(); const th = TH[Math.floor(Math.random() * TH.length)]; let l; try { l = await load(th); } catch (e) { return finish('Nalog ni bilo mogoče naložiti.'); } if (t !== tok || over) return; cur = pick(l, level(), used); used.add(cur.id); const f = fenOf(cur), w = f.split(' ')[1] === 'w'; st.board.turn(w ? 'w' : 'b'); st.say(`<b class="big">${score}</b> <b>${w ? 'Beli' : 'Črni'} na potezi</b>`, 'think'); let failed = false; n++; sv = solver(st, { fen: f, preFen: cur.start, pre: cur.pre, sol: cur.sol, gap: 240, quiet: true, onTry(ok) { if (!ok && !failed) { failed = true; miss(); } }, onEnd() { if (failed) return; score++; run++; top = Math.max(top, run); seen.add(cur.id); sound('good'); count('t'); count('tk'); setTimeout(next, 260); } }); }
    function miss() { lives--; run = 0; missed.push(cur); seen.add(cur.id); addFail(cur, false); count('t'); head(); sv.stop(); if (lives <= 0) return setTimeout(() => finish('Tri napake.'), 650); setTimeout(next, 700); }
    function finish(why) { if (over) return; over = true; clearInterval(tick); sv?.stop(); const rec = score > best; if (rec) S.best['jur' + mode] = score; count('j'); save(); if (key) stepAdd(key); endPanel(p, { key, icon: 'zap', good: score >= 8 || rec, title: rec && best ? 'Nov rekord' : `Rešenih ${score}`, stats: [[score, 'rešenih', rec ? 'up' : ''], [Math.max(best, score), 'rekord'], [top, 'zapored']], lines: [why, missed.length ? 'Zgrešene naloge dobiš jutri v taktiki še enkrat.' : 'Brez napake.', n > 4 && pct(score, n) < 70 ? 'Upočasni: raje manj nalog in brez ugibanja.' : ''], again: () => p.replace(page({ mode })) }); }
    if (start) begin(); else intro();
  } };
}

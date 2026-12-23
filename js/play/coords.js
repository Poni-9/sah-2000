// Koordinate: pol minute, klikni imenovano polje; ali preberi zapis in odigraj potezo.
import { stage } from '../core/stage.js';
import { endPanel, stepSub, count, S } from './flow.js';
import { save } from '../core/store.js';
import { play, START, Chess } from '../core/chessx.js';
import { mv, said } from '../core/words.js';
import { sound, buzz, seg, moveSound } from '../core/ui.js';
import { mmss, shuffle } from '../core/util.js';

const SQ = () => 'abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8));
// Naključna poteza figure, ki se da zapisati nedvoumno.
function task() { for (;;) { const c = new Chess(START), n = 6 + Math.floor(Math.random() * 16); for (let k = 0; k < n && !c.isGameOver(); k++) { const m = c.moves(); c.move(m[Math.floor(Math.random() * m.length)]); } if (c.isGameOver()) continue; const M = shuffle(c.moves({ verbose: true })).sort((a, b) => (b.piece !== 'p') - (a.piece !== 'p')); const m = M[Math.floor(Math.random() * Math.min(8, M.length))]; if (m && !m.promotion) return { fen: c.fen(), san: m.san, uci: m.from + m.to }; } }
export function page({ mode = 'sq', side = 'w' }) {
  return { id: 'coord', title: mode === 'sq' ? 'Koordinate' : 'Beri zapis', sub: stepSub({}), build(p) {
    const st = stage(p, { orient: side, fen: START, say: 120 }), T = mode === 'sq' ? 30 : 60, bk = mode + side; let score = 0, bad = 0, cur = '', t = null, end = 0, tick = 0, off = null, over = false; p.off(() => { clearInterval(tick); off?.(); });
    const head = l => p.right(`<span class="tm ${l <= 5 ? 'dn' : ''}">${mmss(Math.ceil(l))}</span>`);
    const intro = () => { head(T); st.board.set(START, {}); st.say(`${seg('cm', [['sq', 'Najdi polje'], ['san', 'Beri zapis']], mode)}<div class="mt8">${seg('cs', [['w', 'Kot beli'], ['b', 'Kot črni']], side)}</div><p class="mu mt8">${mode === 'sq' ? 'Klikni polje, ki ga vidiš napisano. 30 sekund.' : 'Odigraj zapisano potezo. 60 sekund.'}${S.best[bk] ? ` Rekord: ${S.best[bk]}.` : ''}</p>`, 'info'); p.acts([{ id: 'go', go: true, icon: 'go', label: 'Začni' }]); };
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (b) p.replace(page({ mode: b.dataset.seg === 'cm' ? b.dataset.v : mode, side: b.dataset.seg === 'cs' ? b.dataset.v : side })); });
    function ask() { if (over) return; if (mode === 'sq') { let q; do q = SQ(); while (q === cur); cur = q; st.say(`<b class="huge">${q}</b><span class="mu">${score}</span>`, 'think'); } else { t = task(); st.board.set(t.fen, { jump: true, move: onMove }); st.board.turn(side); st.say(`<b class="huge">${mv(t.san)}</b><span class="mu">${t.fen.split(' ')[1] === 'w' ? 'beli' : 'črni'} · ${score}</span>`, 'think'); } }
    function onMove(u, m) { if (over) return; if (u.slice(0, 4) === t.uci) { score++; moveSound(m); st.board.set(m.fen, { last: m.last, tint: 'ok' }); setTimeout(ask, 260); } else { bad++; sound('bad'); buzz(40); st.board.bad(); st.board.set(t.fen, { move: onMove, jump: true }); st.say(`<b class="huge">${mv(t.san)}</b><span class="mu">${said(play(t.fen, t.uci))}</span>`, 'no'); } }
    p.on('go', () => { p.acts([]); end = Date.now() + T * 1000; tick = setInterval(() => { const l = (end - Date.now()) / 1000; head(Math.max(0, l)); if (l <= 0) finish(); }, 200); if (mode === 'sq') { st.board.cg.set({ coordinates: false }); off = st.board.pick(q => { if (over) return; if (q === cur) { score++; sound('tick'); st.board.marks([{ sq: q, k: 'ok' }]); ask(); } else { bad++; sound('bad'); buzz(40); st.board.marks([{ sq: q, k: 'no' }]); } }); } ask(); });
    function finish() { if (over) return; over = true; clearInterval(tick); off?.(); const rec = score > (S.best[bk] || 0); if (rec) S.best[bk] = score; save(); count('k'); endPanel(p, { icon: 'grid', title: rec ? 'Nov rekord' : `${score} pravilno`, stats: [[score, 'pravilno', 'up'], [bad, 'napačno'], [S.best[bk] || score, 'rekord']], lines: [mode === 'sq' ? (score >= 20 ? 'Koordinate obvladaš.' : 'Cilj je 20 v pol minute. Potem zapis bereš brez razmišljanja.') : 'Ko zapis bereš hitro, lahko slediš vsaki analizi in knjigi.'], again: () => p.replace(page({ mode, side })) }); }
    p.onKey = e => { if (e.key === 'Enter') p.foot.querySelector('.go')?.click(); }; intro();
  } };
}

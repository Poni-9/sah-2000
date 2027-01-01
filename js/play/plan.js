// Načrt v tej poziciji: najprej ideja z besedami, nato katera figura, šele potem poteza. Figure lahko premikaš in igraš naprej.
import { stage } from '../core/stage.js';
import { go, S } from './flow.js';
import { esc, icon, sheet, copy, toast, moveSound } from '../core/ui.js';
import { evaluate, botMove, warm, cancel } from '../core/engine.js';
import { plan, others, phaseAt } from '../core/advice.js';
import { classify, winPct } from '../core/review.js';
import { play, Chess, turnOf, passTurn } from '../core/chessx.js';
import { said, whyGood, whyBad, CLS } from '../core/words.js';
import { arrow, ring } from '../core/board.js';
import { openName } from '../data/names.js';
import * as G from '../core/games.js';
import { askCoach, PROMPT } from '../core/coach.js';
import { cap } from '../core/util.js';

/** Besedilo načrta; uporablja ga tudi partija proti računalniku. */
export const planHtml = (x, { line = true } = {}) => `<div class="tl"><b>${esc(x.head)}</b>${x.state ? `<span class="mu">${esc(x.state)}</span>` : ''}</div>${esc(x.text)}${x.tips.length ? `<ul class="pt">${x.tips.slice(0, line && x.line ? 2 : 3).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${line && x.line ? `<button type="button" class="sec sm" data-a="line">${icon(x.line.trick ? 'trick' : 'tree')}${x.line.trick ? 'Tu lahko nastaviš past' : 'Tu lahko igraš'}: ${esc(x.line.name)}</button>${x.line.risk && x.line.risk[1] !== 'ok' ? `<small class="mu"> ${esc(x.line.risk[0])}</small>` : ''}` : ''}`;
export async function planFor(fen, me, o = {}) { const e = await evaluate(fen, { depth: 14, multi: 3, ms: 3000, tag: 'plan', ...o }); let n = ''; if (phaseAt(fen) === 'o') { const { bookName } = await import('../../data/book.js').catch(() => ({ bookName: () => '' })); n = bookName(fen); if (n) n = openName(n); } return { e, x: plan(fen, e, me, n) }; }

export function page({ fen, me, title }) {
  me = me || turnOf(fen);
  return { id: 'plan', title: title || 'Načrt', sub: `Igraš ${me === 'w' ? 'z belimi' : 's črnimi'}`, build(p) {
    warm(); p.el.classList.add('pln'); const st = stage(p, { orient: me, fen, evb: true, say: 176 }); let H = [{ fen, last: '' }], tok = 0, lvl = 0, cur = null; p.off(() => { tok++; cancel('plan'); cancel('bot'); });
    const at = () => H[H.length - 1], my = () => turnOf(at().fen) === me, over = () => new Chess(at().fen).isGameOver(), white = e => (turnOf(at().fen) === 'w' ? e.cp : -e.cp);
    const acts = () => { const back = { id: 'undo', icon: 'undo', label: 'Nazaj', off: H.length < 2 }, more = { id: 'more', icon: 'more', label: 'Več' }; if (over()) return p.acts([back, more]); if (!my()) return p.acts([back, more, { id: 'rep', go: true, icon: 'bot', label: 'Naj odgovori' }]); p.acts([back, more, cur ? [{ id: 'fig', go: true, icon: 'target', label: 'Katera figura?' }, { id: 'mv', go: true, icon: 'eye', label: 'Pokaži potezo' }, { id: 'do', go: true, icon: 'go', label: 'Odigraj' }][lvl] : { id: 'x', go: true, icon: 'route', label: 'Razmišljam …', off: true }]); };
    const set = (q = {}) => st.board.set(at().fen, { last: at().last, move: onMove, ...q });
    async function think(pre = '') {
      const t = ++tok; cancel('plan'); cur = null; lvl = 0; set(); acts(); if (!pre) st.say('<span class="mu">Gledam pozicijo …</span>', 'think'); let r; try { r = await planFor(at().fen, me); } catch (e) { if (t === tok && p.alive) { st.say('Računalnik se ni zagnal. Poskusi znova.', 'info'); p.acts([{ id: 'retry', go: true, icon: 'refresh', label: 'Poskusi znova' }]); } return; }
      if (t !== tok || !p.alive) return; cur = r; st.ev(white(r.e), r.e.mate); st.say(pre + planHtml(r.x), r.x.kind === 'def' || r.x.kind === 'check' ? 'inacc' : 'think'); acts();
    }
    p.on('retry', () => think()); p.on('fig', () => { if (!cur) return; lvl = 1; st.board.shapes([ring(cur.x.from, 'blue')]); const m = play(at().fen, cur.e.best); st.say(`<b>Premakni to figuro.</b> ${m.castle ? 'Kralj gre na varno.' : `Kam naj gre ${esc(({ p: 'kmet', n: 'skakač', b: 'lovec', r: 'trdnjava', q: 'dama', k: 'kralj' })[m.piece])} z ${m.last[0]}?`} Poskusi na šahovnici.`.replace(/ z ([cčfhkpsštCF])/, ' s $1'), 'hint'); acts(); });
    p.on('mv', () => { if (!cur) return; lvl = 2; const f = at().fen, w = whyGood(f, cur.e.best, cur.e.pv, { mate: cur.e.mate > 0 ? cur.e.mate : 0 }), o = others(f, cur.e); st.board.shapes([arrow(cur.e.best, 'green'), ...o.map(m => arrow(m.uci, 'blue'))]); st.say(`<b>${esc(cap(said(play(f, cur.e.best))))}.</b> ${esc(w.lines.slice(0, 2).join(' '))}${o.length ? `<br><span class="mu">Skoraj enako dobro: ${esc(o.map(m => said(m)).join(' ali '))}.</span>` : ''}`, 'best'); acts(); });
    p.on('do', () => cur && onMove(cur.e.best, play(at().fen, cur.e.best)));
    p.on('line', () => cur?.x.line && go('trick', { line: cur.x.line.id }));
    async function onMove(uci, m) {
      if (!m) return; const mine = m.color === me, c0 = cur, f = m.before, t = ++tok; cancel('plan'); cancel('bot'); H.push({ fen: m.fen, last: m.last }); moveSound(m); cur = null; lvl = 0;
      if (m.over) { set({ move: null }); acts(); st.ev(m.mate ? (m.color === 'w' ? 10000 : -10000) : 0, m.mate ? 0 : null); return st.say(m.mate ? (mine ? '<b class="cl ok">Mat. Zmaga.</b>' : '<b>Mat.</b> Vrni potezo in poišči obrambo.') : '<b>Remi.</b>', mine && m.mate ? 'ok' : 'info'); }
      if (!mine) return think(); set(); acts(); st.say('<span class="mu">Preverjam potezo …</span>', 'think');
      try { const a = c0?.e || await evaluate(f, { depth: 12, tag: 'plan' }), b = await evaluate(m.fen, { depth: 12, tag: 'plan' }); if (t !== tok || !p.alive) return; const loss = Math.max(0, winPct(a.cp) - winPct(-b.cp)), k = classify(loss, a.best === uci), bad = loss >= 5, w = bad ? whyBad(f, uci, b.pv, { uci: a.best, pv: a.pv }) : whyGood(f, uci, [uci, ...b.pv]); st.ev(white(b), b.mate); set({ tint: bad ? k : undefined, marks: [{ sq: m.last[1], k }] }); st.say(`<b class="cl ${k}">${CLS[k]}: ${esc(said(m))}.</b> ${esc(w.lines.slice(0, 2).join(' '))}<br><span class="mu">Zdaj premakni nasprotnikovo figuro ali pusti, da odgovori računalnik.</span>`, k); } catch (e) { /* zaprto */ }
    }
    p.on('rep', async () => { const t = ++tok; st.say('<span class="mu">Nasprotnik razmišlja …</span>', 'think'); let u; try { u = await botMove(H.map(h => h.fen).reverse().slice(0, 8), G.rating()); } catch (e) { u = null; } if (!u || t !== tok || !p.alive) return; const m = play(at().fen, u); onMove(u, m); });
    p.on('undo', () => { if (H.length < 2) return; H.pop(); if (!my() && H.length > 1) H.pop(); think(); });
    p.on('more', () => {
      const s = sheet('Pozicija', `<div class="mn">${[['play', 'play', 'Igraj od tu'], ['swap', 'refresh', 'Na potezi je drugi'], ['flip', 'flip', 'Obrni'], ['fen', 'copy', 'Kopiraj pozicijo'], ...(S.gemKey ? [['ai', 'sparkle', 'Razloži bolj po domače']] : [])].map(([i, c, t]) => `<button type="button" data-m="${i}">${icon(c)}<span>${t}</span></button>`).join('')}</div>`);
      s.body.addEventListener('click', async e => { const b = e.target.closest('[data-m]')?.dataset.m; if (!b) return; s.close(); const f = at().fen;
        if (b === 'play') go('play', { fen: f, color: me, note: 'Iz pozicije' }); else if (b === 'flip') st.board.flip(); else if (b === 'fen') copy(f, 'Pozicija je kopirana (FEN).'); else if (b === 'swap') { if (new Chess(f).isCheck()) return toast('Kralj je v šahu, zato poteze ni mogoče zamenjati.'); H = [{ fen: passTurn(f), last: '' }]; think(); }
        else if (b === 'ai') { if (!cur) return toast('Počakaj, da računalnik konča.'); const t = tok; st.say('<span class="mu">Trener piše …</span>', 'think'); try { const x = await askCoach(PROMPT.plan({ fen: f, me, plan: cur.x, best: said(play(f, cur.e.best)) })); if (t === tok && p.alive) st.say(esc(x).replace(/\n+/g, '<br>'), 'book'); } catch (err) { if (t === tok && p.alive) st.say(esc(err.message), 'info'); } } });
    });
    p.onKey = e => { if (e.key === 'ArrowLeft') p.h.undo(); else if (e.key === 'Enter') p.foot.querySelector('.go:not(:disabled)')?.click(); };
    if (over()) { acts(); set({ move: null }); st.say(new Chess(fen).isCheckmate() ? '<b>Na šahovnici je mat.</b>' : '<b>Pozicija je remi.</b>', 'info'); } else think();
  } };
}

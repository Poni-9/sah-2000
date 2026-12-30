// Triki in postavitve: pogledaš, odigraš z vodenjem, odigraš iz glave. Potem se linija vrača čez 1, 3, 7, 21 in 60 dni.
import { stage } from '../core/stage.js';
import { solver, wait } from './solver.js';
import { endPanel, stepAdd, stepSub, count, S, go } from './flow.js';
import { save } from '../core/store.js';
import * as L from '../data/lines.js';
import { START } from '../core/chessx.js';
import { said, prose, saidSan } from '../core/words.js';
import { mini, arrow } from '../core/board.js';
import { esc, icon, moveSound, seg, fold } from '../core/ui.js';
import { isoOf, dueText, npl, W } from '../core/util.js';

const byId = L.byId; const trick = l => !!l[6];
/** Razlaga k moji n-ti potezi. */
const notes = l => { const out = {}; let k = 0; L.lineMoves(l).forEach((m, i) => { if (m.color === l[2]) out[i] = l[5][k++] || ''; }); return out; };
export function page({ key = '', line, list, again }) { if (list || !line) return listPage(); return trainer(byId(line), key, again); }

function trainer(l, key, again) {
  const M = L.lineMoves(l), N = notes(l), me = l[2], p0 = S.ol[l[0]], known = !again && (p0?.clean > 0), meta = l[6] || {};
  return { id: 'line', title: l[1], sub: `${trick(l) ? 'Trik' : 'Otvoritev'} za ${me === 'w' ? 'bele' : 'črne'}`, build(p) {
    const st = stage(p, { orient: me, fen: START, say: 124 }); let sv = null, i = -1, playing = 0, timer = 0, phase = '', errs = 0; p.off(() => { clearTimeout(timer); sv?.stop(); });
    const show = (k, o = {}) => { i = k; const m = M[k]; st.board.set(m ? m.fen : START, { last: m?.last, tint: m && k === meta.at ? 'mistake' : undefined, marks: m && k === meta.at ? [{ sq: m.last[1], k: 'mistake' }] : [], ...o }); p.progress(k + 1, M.length); };
    // ---- 1. poglej ----
    function intro() { phase = 'watch'; const c = L.chanceOf(l), r = L.riskOf(l); show(-1, { jump: true }); st.say(`${prose(l[3])}${c ? `<br><span class="mu">${esc(c.long)}${r && r[1] !== 'ok' ? ` <b class="am">${esc(r[2])}</b>` : ''}</span>` : ''}`, 'book'); p.acts([{ id: 'mem', icon: 'skip', label: 'Že znam' }, { id: 'watch', go: true, icon: 'go', label: 'Pokaži' }]); }
    const watchActs = () => p.acts([{ id: 'back', icon: 'prev', label: 'Nazaj', off: i < 0 }, { id: 'pp', icon: playing ? 'pause' : 'go', label: playing ? 'Ustavi' : 'Predvajaj', off: i >= M.length - 1 }, { id: 'fwd', icon: 'next', label: 'Naprej', off: i >= M.length - 1 }, { id: 'guide', go: true, icon: 'edit', label: 'Zdaj ti' }]);
    function tellMove(k) { const m = M[k], mine = m.color === me; st.say(mine ? `<b>Ti: ${esc(said(m))}.</b> ${prose(N[k])}` : k === meta.at ? `<b class="cl mistake">Nasprotnik naredi napako: ${esc(said(m))}.</b> ${meta.best ? `Boljše bi bilo: ${esc(saidSan(M[k].before, meta.best))}.` : ''}` : `<b>Nasprotnik: ${esc(said(m))}.</b>`, mine ? 'think' : k === meta.at ? 'mistake' : 'info'); }
    function step(d) { const k = i + d; if (k < -1 || k >= M.length) return; if (d > 0) moveSound(M[k]); show(k); if (k >= 0) tellMove(k); else st.say('Začetna postavitev.', 'info'); watchActs(); }
    async function run() { playing = 1; watchActs(); const tick = () => { if (!playing || !p.alive) return; if (i >= M.length - 1) { playing = 0; watchActs(); st.say(`<b>To je vse.</b> ${meta.hook ? prose(meta.hook) : 'Zdaj poskusi sam, puščice ti kažejo pot.'}`, 'ok'); return; } step(1); const mine = M[i].color === me; timer = setTimeout(tick, mine ? 1500 + (N[i] || '').length * 22 : i === meta.at ? 2300 : 950); }; timer = setTimeout(tick, i < 0 ? 350 : 60); }
    const stop = () => { playing = 0; clearTimeout(timer); };
    p.on('watch', () => { p0 || (S.ol[l[0]] = { clean: 0, n: 0 }); S.ol[l[0]].seen = 1; save(); if (i >= M.length - 1) show(-1); run(); }); p.on('back', () => { stop(); step(-1); }); p.on('fwd', () => { stop(); step(1); }); p.on('pp', () => { if (playing) { stop(); watchActs(); } else run(); }); p.on('guide', () => { stop(); drill(true); }); p.on('mem', () => { stop(); drill(false); }); p.on('look', () => { sv?.stop(); intro(); });
    // ---- 2. z vodenjem, 3. iz glave ----
    function drill(guide) {
      phase = guide ? 'guide' : 'mem'; sv?.stop(); errs = 0; S.ol[l[0]] = S.ol[l[0]] || { clean: 0, n: 0 }; S.ol[l[0]].seen = 1; const pre = me === 'b' ? M[0].uci : undefined, sol = (me === 'b' ? M.slice(1) : M).map(m => m.uci), off = me === 'b' ? 1 : 0; p.progress(0, M.length);
      const prompt = k => { if (guide) st.say(`<b>${esc(said(M[k])).replace(/^./, c => c.toUpperCase())}.</b> ${prose(N[k])}`, 'think'); else st.say(k === meta.at + 1 ? '<b class="cl ok">Past je nastavljena.</b> Kaznuj napako.' : `<b>Tvoja poteza.</b> ${k <= 1 ? 'Odigraj linijo iz glave.' : `Nasprotnik: ${esc(said(M[k - 1]))}.`}`, k === meta.at + 1 ? 'trap' : 'think'); };
      p.acts(guide ? [{ id: 'look', icon: 'eye', label: 'Poglej spet' }, { id: 'mem', icon: 'skip', label: 'Iz glave' }] : [{ id: 'hint', icon: 'hint', label: 'Namig' }, { id: 'look', icon: 'eye', label: 'Poglej spet' }]);
      sv = solver(st, { fen: START, pre, sol, guide, quiet: guide, gap: 480, onReady: () => prompt(off), onTry(ok, m, k) { if (ok) p.progress(off + k + 1, M.length); else { errs++; st.say(`<b class="cl no">V tej liniji igraš drugače.</b> ${errs > 1 ? 'Pomagaj si z namigom.' : prose(N[off + k])}`, 'no'); } }, onReply(m, k) { p.progress(off + k + 1, M.length); if (off + k + 1 < M.length) prompt(off + k + 1); }, onEnd: async e => { if (guide) { st.say(`<b class="cl ok">Odlično.</b> Zdaj še enkrat, brez puščic.`, 'ok'); await wait(1300); if (p.alive && phase === 'guide') drill(false); } else done(e.clean && !errs); } });
    }
    p.on('hint', () => { const h = sv?.hint(); if (h) { errs++; const k = sv.index + (me === 'b' ? 1 : 0); st.say(h === 1 ? `<b>Namig.</b> ${prose(N[k])}` : `<b>Namig.</b> ${esc(said(M[k])).replace(/^./, c => c.toUpperCase())}.`, 'hint'); } });
    async function done(clean) {
      const iso = isoOf(), r = L.record(S.ol[l[0]], clean, iso); S.ol[l[0]] = r.p; save(); count('l'); if (key) stepAdd(key); await wait(700); if (!p.alive) return; const c = L.chanceOf(l), n = r.p.clean || 0;
      endPanel(p, { key, icon: trick(l) ? 'trick' : 'tree', good: clean, title: clean ? (n >= L.CLEAN_NEED ? 'Linijo znaš' : 'Iz glave, brez napake') : 'Odigrano s pomočjo', stats: [[`${Math.min(n, L.CLEAN_NEED)}/${L.CLEAN_NEED}`, 'čistih ponovitev', clean ? 'up' : ''], ...(r.p.due ? [[dueText(r.p.due, iso), 'spet na vrsti']] : [])], lines: [meta.hook ? `<b>Zapomni si:</b> ${prose(meta.hook)}` : l[7]?.end || 'Po teh potezah imaš zdravo pozicijo. Naprej igraš po načelih.', c ? esc(c.long) : '', clean ? '' : 'Poskusi še enkrat iz glave, da se usede.'], again: () => p.replace(trainer(l, key, true)), acts: [{ id: 'vs', icon: 'play', label: 'Odigraj' }], on: { vs: () => go('play', { fen: M[Math.max(0, (meta.at ?? M.length) - 1)].fen, moves: M.slice(0, Math.max(1, meta.at ?? M.length)).map(m => m.uci), color: me, note: l[1] }) } });
    }
    p.onKey = e => { if (phase !== 'watch') return; if (e.key === 'ArrowRight') { stop(); step(1); } else if (e.key === 'ArrowLeft') { stop(); step(-1); } else if (e.key === ' ') { e.preventDefault(); playing ? (stop(), watchActs()) : run(); } };
    if (known) drill(false); else intro();
  } };
}

let filt = 'all';
function listPage() {
  const iso = isoOf();
  return { id: 'lines', title: 'Triki in otvoritve', build(p) {
    const row = l => { const q = S.ol[l[0]], c = L.chanceOf(l), r = L.riskOf(l), M = L.lineMoves(l), at = l[6]?.at ?? M.length - 1, due = L.lineDue(q, iso), n = Math.min(3, q?.clean || 0); return `<button type="button" class="row ln" data-l="${l[0]}">${mini(M[at].fen, l[2], M[at].last.join(''))}<span><b>${esc(l[1])}</b><small>${c ? esc(c.short) : l[7]?.tag || 'postavitev'}${l[2] === 'w' ? ' · beli' : ' · črni'}${r && r[1] !== 'ok' ? ` · <i class="${r[1] === 'lo' ? 'dn' : 'am'}">${esc(r[0])}</i>` : ''}</small></span><span class="ds" aria-label="${n} od 3 čistih ponovitev">${due ? '<em>ponovi</em>' : ''}<i class="${n > 0 ? 'on' : ''}"></i><i class="${n > 1 ? 'on' : ''}"></i><i class="${n > 2 ? 'on' : ''}"></i></span></button>`; };
    const draw = () => {
      const all = L.ORDER, ok = all.filter(l => L.learned(S.ol, l)).length, nx = L.nextLine(S.ol, iso), A = (filt === 'all' ? all : all.filter(l => l[2] === filt)), due = A.filter(l => L.lineDue(S.ol[l[0]], iso)), mine = A.filter(l => !due.includes(l) && L.FIRST.includes(l[0])), rest = A.filter(l => !due.includes(l) && !mine.includes(l)), T = rest.filter(trick), P = rest.filter(l => !trick(l)); p.title('Triki in otvoritve', `Znaš ${ok} od ${all.length}`);
      const g = [0, 1, 2, 3].map(k => [L.CHANCE[k], T.filter(l => L.chanceOf(l)?.g === k)]).filter(x => x[1].length);
      p.body.innerHTML = `${seg('lf', [['all', 'Vse'], ['w', 'Za bele'], ['b', 'Za črne']], filt)}${due.length ? `<h2 class="mt">Na vrsti za ponovitev</h2>${due.map(row).join('')}` : ''}${mine.length ? `<h2 class="mt">Englundov gambit</h2>${mine.map(row).join('')}` : ''}<h2 class="mt">Postavitve</h2>${P.map(row).join('')}${g.map(([n, a]) => `<h2 class="mt">Triki: ${n}</h2>${a.map(row).join('')}`).join('')}${fold('lhow', 'Kako si jih zapomniš', `<ol class="li"><li>Poglej: linija se odigra sama, vsaka poteza ima razlago.</li><li>Zdaj ti: odigraš jo po puščicah.</li><li>Iz glave: brez pomoči. Čista ponovitev šteje enkrat na dan.</li></ol><p class="mt8">Linija se vrne čez 1, 3, 7, 21 in 60 dni. Naučena je po treh čistih dneh. En nov trik na dan je dovolj.</p>`)}${fold('lsrc', 'Kako je izmerjena pogostost', `<p>Preštel sem ${L.TRICK_GAMES.toLocaleString('sl-SI')} partij igralcev z ratingom 800–1300 (zbirka Lichess). Številka pove, v koliko partijah te barve se past res zgodi, če vedno igraš to linijo.</p>`)}`;
      p.acts([nx && { id: 'go', go: true, icon: 'go', label: `${L.lineDue(S.ol[nx[0]], iso) ? 'Ponovi' : 'Naslednji'}: ${nx[1]}` }].filter(Boolean)); p.on('go', () => go('trick', { line: nx[0] }));
    };
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-l]'), s = e.target.closest('[data-seg]'); if (s) { filt = s.dataset.v; draw(); } else if (b) go('trick', { line: b.dataset.l }); }); const h = () => p.alive && draw(); addEventListener('page-closed', h); p.off(() => removeEventListener('page-closed', h)); draw();
  } };
}
export { icon, arrow, npl, W, stepSub };

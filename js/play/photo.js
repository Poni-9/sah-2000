// Slikaj pozicijo: slika → šahovnica (popraviš s klikom) → načrt z besedami. Združena aplikacija Šahtrener.
// Med partijo proti človeku načrta ne pokaže: pozicijo shrani in jo razloži po partiji.
import { S, save } from '../core/store.js';
import { go } from './flow.js';
import { esc, icon, seg, toast, buzz, sound } from '../core/ui.js';
import { Chess, passTurn, pgnMoves } from '../core/chessx.js';
import { withNumber } from '../core/advice.js';
import { mini } from '../core/board.js';
import * as G from '../core/games.js';
import { relDay, hm } from '../core/util.js';

const START_B = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR', NAMES = { K: 'beli kralj', Q: 'bela dama', R: 'bela trdnjava', B: 'beli lovec', N: 'beli skakač', P: 'beli kmet', k: 'črni kralj', q: 'črna dama', r: 'črna trdnjava', b: 'črni lovec', n: 'črni skakač', p: 'črni kmet' };
const open = b => b.split('/').map(r => [...r.replace(/\d/g, d => '.'.repeat(+d))]), close = g => g.map(r => r.join('').replace(/\.+/g, m => m.length)).join('/');
const castling = g => { let c = ''; if (g[7][4] === 'K') c += (g[7][7] === 'R' ? 'K' : '') + (g[7][0] === 'R' ? 'Q' : ''); if (g[0][4] === 'k') c += (g[0][7] === 'r' ? 'k' : '') + (g[0][0] === 'r' ? 'q' : ''); return c || '-'; };
/** Kaj je s pozicijo narobe; prazno, če je zakonita. */
export function problem(g, turn) {
  const all = g.flat().join(''), n = c => all.split(c).length - 1; if (n('K') !== 1) return n('K') ? 'Bela kralja sta dva. Odstrani enega.' : 'Manjka beli kralj.'; if (n('k') !== 1) return n('k') ? 'Črna kralja sta dva. Odstrani enega.' : 'Manjka črni kralj.'; if (/[pP]/.test(g[0].join('') + g[7].join(''))) return 'Kmet ne more stati na prvi ali zadnji vrsti.'; if (n('P') > 8 || n('p') > 8) return 'Kmetov je preveč.';
  try { const f = `${close(g)} ${turn} - - 0 1`; new Chess(f); if (new Chess(passTurn(f)).isCheck()) return `${turn === 'w' ? 'Črni' : 'Beli'} kralj je v šahu, na potezi pa je ${turn === 'w' ? 'beli' : 'črni'}. Zamenjaj, kdo je na potezi.`; } catch (e) { return 'Pozicija ni mogoča.'; } return '';
}
/** Poišče pozicijo med končanimi partijami: { g, k } (k = število odigranih potez). */
export function findGame(board, max = 60) { for (const g of G.allGames().slice(0, max)) { let M; try { M = pgnMoves(g.pgn); } catch (e) { continue; } for (let i = M.length - 1; i >= 7; i--) if (M[i].fen.split(' ')[0] === board) return { g, k: i + 1 }; } return null; }

export function page({ file, demo } = {}) {
  return { id: 'photo', title: 'Slikaj pozicijo', sub: 'Povem ti, kaj je načrt', cls: 'pho', build(p) {
    let url = '', tok = 0; p.off(() => { tok++; if (url) URL.revokeObjectURL(url); });
    const pick = cam => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.capture = 'environment'; i.onchange = () => i.files[0] && read(i.files[0]); i.click(); };
    const onPaste = e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f && p.alive) { e.preventDefault(); read(f); } }; addEventListener('paste', onPaste); p.off(() => removeEventListener('paste', onPaste));
    p.on('cam', () => pick(true)).on('gal', () => pick(false)).on('set', () => edit({ board: START_B, turn: 'w', bottom: 'w', hand: true }));
    // ---- začetek ----
    function start(msg = '') {
      tok++; const L = S.shots || []; p.title('Slikaj pozicijo', 'Povem ti, kaj je načrt');
      p.body.innerHTML = `<div class="phw">${msg ? `<p class="warn">${esc(msg)}</p>` : ''}<div class="phi">${icon('camera')}</div><p>Slikaj zaslon ali izberi posnetek zaslona. Šahovnico preberem v telefonu, slika ne gre na internet.</p><button type="button" class="go w" data-a="cam">${icon('camera')}Slikaj</button><div class="btns"><button type="button" class="sec" data-a="gal">${icon('image')}Izberi sliko</button><button type="button" class="sec" data-a="set">${icon('grid')}Postavi sam</button></div>
      ${L.length ? `<h2 class="mt">Shranjeno za po partiji</h2>${L.map((x, i) => `<button type="button" class="row ln" data-s="${i}">${mini(x.b, x.me)}<span><b>${relDay(x.at)} ob ${hm(x.at)}</b><small>igraš z ${x.me === 'w' ? 'belimi' : 'črnimi'}</small></span>${icon('next')}</button>`).join('')}` : ''}</div>`; p.acts([]);
    }
    // ---- branje ----
    async function read(f) {
      const t = ++tok; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); p.acts([]); p.body.innerHTML = `<div class="phw"><img class="shot" alt="Tvoja slika" src="${url}"><p class="busy" aria-live="polite">Berem šahovnico …</p></div>`;
      try { await new Promise(r => setTimeout(r, 60)); const { readBoard } = await import('../core/vision.js'), r = await readBoard(f, { key: S.gemKey, model: S.gemModel, onState: () => { const b = p.body.querySelector('.busy'); if (b) b.textContent = 'Slika je težja, pomaga Gemini …'; } }); if (t !== tok || !p.alive) return; buzz(15); edit(r); } catch (e) { if (t !== tok || !p.alive) return; console.warn(e); start(`${e.message} Slikaj bolj naravnost, da so vidni vsi štirje robovi in ni odseva, ali pa postavi pozicijo sam.`); }
    }
    // ---- preverjanje in popravljanje ----
    function edit(r) {
      let g = open(r.board), turn = r.turn, me = r.bottom, sel = '', found = null; const t = ++tok; p.title('Je prav?', r.hand ? 'Izberi figuro in klikni polje' : 'Če kaj ni, klikni polje in popravi');
      p.body.innerHTML = `<div class="phw ed"><div class="edb" role="grid" aria-label="Šahovnica"></div><div class="pal" role="toolbar" aria-label="Figure">${[...'KQRBNP.', ...'kqrbnpx'].map(c => `<button type="button" data-p="${c}" aria-label="${c === '.' ? 'Prazno polje' : c === 'x' ? 'Počisti vse' : NAMES[c]}">${c === '.' ? icon('eraser') : c === 'x' ? icon('trash') : `<i class="pc ${c === c.toLowerCase() ? 'b' : 'w'}${c.toLowerCase()}"></i>`}</button>`).join('')}</div><p class="ednt" aria-live="polite"></p><div class="two"><div><label class="f">Na potezi</label>${seg('turn', [['w', 'Beli'], ['b', 'Črni']], turn)}</div><div><label class="f">Ti igraš z</label>${seg('me', [['w', 'belimi'], ['b', 'črnimi']], me)}</div></div><div class="fnd"></div></div>`;
      const bd = p.body.querySelector('.edb'), note = p.body.querySelector('.ednt'); let brush = null;
      const draw = () => {
        let h = ''; for (let i = 0; i < 64; i++) { const r0 = me === 'w' ? i >> 3 : 7 - (i >> 3), c0 = me === 'w' ? i & 7 : 7 - (i & 7), x = g[r0][c0], q = 'abcdefgh'[c0] + (8 - r0); h += `<button type="button" data-q="${q}" class="${q === sel ? 'sel' : ''}" aria-label="${q}: ${NAMES[x] || 'prazno'}">${x === '.' ? '' : `<i class="pc ${x === x.toLowerCase() ? 'b' : 'w'}${x.toLowerCase()}"></i>`}</button>`; } bd.innerHTML = h;
        for (const b of p.body.querySelectorAll('.pal button')) b.setAttribute('aria-pressed', b.dataset.p === brush); const e = problem(g, turn); note.textContent = e || (!r.hand && r.sure === false ? 'Nekaterih figur nisem videl dobro. Preveri jih.' : 'Partija proti človeku še teče? Izberi »Še igram«: med njo načrta ne dajem, ker chess.com za pomoč zapre račun.'); note.classList.toggle('warn', !!e);
        p.acts([{ id: 'again', icon: 'camera', label: 'Nova slika' }, { id: 'turn180', icon: 'flip', label: 'Zasukaj' }, { id: 'live', icon: 'clock', label: 'Še igram', off: !!e }, { id: 'plan', go: true, icon: 'route', label: 'Povej načrt', off: !!e }]);
      };
      const put = (q, c) => { g[8 - +q[1]][q.charCodeAt(0) - 97] = c; sound('move'); found = null; draw(); };
      bd.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; const q = b.dataset.q; if (brush) return put(q, g[8 - +q[1]][q.charCodeAt(0) - 97] === brush ? '.' : brush); sel = sel === q ? '' : q; draw(); });
      p.body.querySelector('.pal').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; const c = b.dataset.p; if (c === 'x') { g = open('8/8/8/8/8/8/8/8'); sel = ''; return draw(); } if (sel) { const q = sel; sel = ''; return put(q, c); } brush = brush === c ? null : c; draw(); });
      p.body.querySelector('.two').addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (!b) return; if (b.dataset.seg === 'turn') turn = b.dataset.v; else me = b.dataset.v; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b); draw(); });
      p.on('again', () => start()).on('turn180', () => { g = g.slice().reverse().map(x => x.slice().reverse()); me = me === 'w' ? 'b' : 'w'; for (const x of p.body.querySelectorAll('[data-seg=me]')) x.setAttribute('aria-pressed', x.dataset.v === me); draw(); });
      p.on('live', () => { S.shots = [{ b: close(g), turn, me, at: Date.now() }, ...(S.shots || [])].slice(0, 12); save(); start(); toast('Shranjeno. Razložim ti jo, ko bo partije konec.', { ms: 4200 }); });
      p.on('plan', () => go('plan', { fen: withNumber(`${close(g)} ${turn} ${castling(g)} - 0 1`), me })); p.on('open', () => found && go('review', { url: found.g.url, at: found.k, color: found.g.color })); draw();
      if (!r.hand) setTimeout(() => { if (t !== tok || !p.alive) return; found = findGame(close(g)); if (found) p.body.querySelector('.fnd').innerHTML = `<button type="button" class="row" data-a="open"><span class="dot">${icon('games')}</span><span><b>Iz tvoje partije proti ${esc(found.g.opp)}</b><small>${Math.ceil(found.k / 2)}. poteza, odpri v pregledu</small></span>${icon('next')}</button>`; }, 350);
    }
    p.body.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const x = S.shots[+b.dataset.s]; S.shots.splice(+b.dataset.s, 1); save(); edit({ board: x.b, turn: x.turn, bottom: x.me, sure: true }); });
    if (demo) edit(demo); else if (file) read(file); else start();
  } };
}

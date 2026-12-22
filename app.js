import * as P from './plan.js';
import * as D from './data.js';
import { coachReport, coachPrompt } from './coach.js';
import { toast, cache, relDay, fmtTc, lineChart, bars, heat, fmtClock } from './ux.js';
import * as X from './extra.js';
import * as OP from './openings.js';

const VERSION = '2026.12.22-4';

const KEY = 'sah2000';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Pon', 'Tor', 'Sre', 'Čet', 'Pet', 'Sob', 'Ned'];
const SHORT = { T: 'Takt.', R: 'Račun.', K: 'Konč.', S: 'Strat.', O: 'Otv.', P: 'Partija', A: 'Analiza' };

const S = Object.assign({ platform: 'chesscom', user: '', liUser: '', liToken: '', manualRating: 800, minutes: 45, gemKey: '', gemModel: 'gemini-3.5-flash', done: {}, mistakes: [], notes: {} }, load());
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
if (S.minutes === 'auto' || !+S.minutes) S.minutes = 45;
// Stara različica je lahko isto nalogo dala večkrat zapored in s tem prehitro zaključila prvo stopnjo: ta stopnja se ponovi enkrat, s pravimi nalogami.
if (!S.pzSeen) { S.pzSeen = []; if (S.path?.idx === 1 && (S.path.round || 1) === 1) { S.path.idx = 0; S.path.hist = {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* brez shrambe aplikacija še vedno dela */ } }

const live = { profile: null, games: [], stats: null, weak: [], today: null, days: [], pz: null, error: '', loading: true, at: 0 };
let CFG = {};
const liName = () => S.liUser || (S.platform === 'lichess' ? S.user : '') || CFG.lichessUser || '';
const todayIso = () => P.isoInLjubljana();
const minutesFor = () => +S.nowMin || +S.minutes || 45;
const calm = () => !!S.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.22,.8,.3,1)';
const reMeasure = () => document.dispatchEvent(new Event('scroll')); // šahovnica po premiku znova izmeri svoj položaj
const anim = (el, frames, ms = 220) => { if (el && el.animate && !calm()) { const a = el.animate(frames, { duration: ms, easing: EASE }); a.finished.then(reMeasure, () => {}); return a; } };
const slideIn = (el, dx = 0, dy = 8, ms = 240) => anim(el, [{ opacity: 0, transform: `translate(${dx}px,${dy}px)` }, { opacity: 1, transform: 'none' }], ms);
const stagger = (sel, dx = 0, dy = 10) => { if (calm()) return; let last = null; document.querySelectorAll(sel).forEach((e, k) => { if (k >= 10) return; const fixed = e.matches('.dock') || e.querySelector('.dock'); // element s pritrjeno vrstico samo zbledi, sicer bi vrstica skočila
    last = e.animate(fixed ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translate(${dx}px,${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, delay: k * 30, easing: EASE, fill: 'backwards' }); }); if (last) last.finished.then(reMeasure, () => {}); };
// mehka menjava besedila: ko se vsebina elementa zamenja, kratko zbledi noter (brez premika postavitve)
const softSwap = (...els) => { if (!window.MutationObserver) return; for (const e of els) { if (!e) continue; let t = 0; new MutationObserver(() => { const now = performance.now(); if (now - t < 120) return; t = now; anim(e, [{ opacity: .35 }, { opacity: 1 }], 200); }).observe(e, { childList: true }); } };
const feedback = (boardEl, ok) => { if (!boardEl || calm()) return; if (ok) boardEl.animate([{ boxShadow: '0 0 0 0 rgba(120,190,80,.9)' }, { boxShadow: '0 0 0 10px rgba(120,190,80,0)' }], { duration: 520, easing: 'ease-out' }); else boardEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }).finished.then(reMeasure, () => {}); };
const vib = p => { if (S.haptic !== false && navigator.vibrate) navigator.vibrate(p); };
const pdayN = iso => +(S.pday || {})[iso] || 0;
const doneCount = iso => S.done[iso] === true ? 1 : (+S.done[iso] || 0);
const curK = () => (S.cur && S.cur.iso === todayIso() ? S.cur.k : 0);
const rating = () => live.profile?.rapid || live.profile?.blitz || +S.manualRating || 800;
const phase = () => P.phaseFor(rating(), S.platform);
const ctx = () => ({ platform: S.platform, weakThemes: live.weak.map(w => w.key) });

// Ob odprtju se takoj pokažejo zadnji znani podatki, sveži se naložijo v ozadju.
(() => { const c = cache.get(); if (c && c.user === S.user && c.platform === S.platform) { Object.assign(live, c.live); live.stats = live.games.length ? D.summarize(live.games) : null; live.cached = c.at; } })();
let refreshing = null, missT = null, missN = 0;
// Profil pove, kdaj si nazadnje igral. Če te partije ni na seznamu, to povej in vsako minuto poskusi znova (največ 10-krat).
function checkMissing() {
  const last = live.profile?.lastAt || 0, newest = live.games[0]?.when || 0; live.missing = last > newest + 90000 && last > Date.now() - 2 * 86400000 ? last : 0;
  clearTimeout(missT); if (live.missing && missN < 10) { missN++; missT = setTimeout(() => refresh(true), 60000); } else if (!live.missing) missN = 0;
}
async function refresh(quiet) {
  if (refreshing) return refreshing;
  live.loading = true; live.error = ''; setLoading(true); if (!quiet) render();
  let fresh = 0; const had = live.games.length;
  refreshing = (async () => {
    if (!navigator.onLine) { live.loading = false; setLoading(false); if (!quiet) render(); return; }
    const jobs = [];
    if (S.user) {
      const prof = S.platform === 'lichess' ? D.lichessProfile : D.chesscomProfile;
      const games = S.platform === 'lichess' ? D.lichessGames : D.chesscomGames;
      jobs.push(prof(S.user).then(p => { live.profile = p; }).catch(() => { if (!live.profile) live.error = `Ne najdem uporabnika »${S.user}« ali ni povezave. Uporabljam ročno vpisan rating.`; }));
      jobs.push(games(S.user, 30).then(g => { live.gerr = ''; fresh = g.filter(x => !live.games.some(y => y.url === x.url)).length; live.games = g; live.stats = D.summarize(g); }).catch(() => { live.gerr = 'Partij trenutno ni bilo mogoče prebrati. Prikazane so zadnje shranjene.'; }));
    }
    const li = liName();
    if (li) jobs.push(D.lichessToday(li).then(t => { live.today = t.today; live.days = t.days; }).catch(() => {}));
    if (S.liToken) jobs.push(D.lichessPuzzleToday(S.liToken).then(x => { live.pz = x; }).catch(() => {}));
    if (S.liToken) jobs.push(D.lichessWeakThemes(S.liToken).then(w => { live.weak = w.filter(x => P.THEMES[x.key]); }).catch(() => {}));
    await Promise.all(jobs);
    // en zapis ratinga na dan (samo iz profila, ne ročno vpisan): iz tega se računa dejanski tempo
    if (live.profile && (live.profile.rapid || live.profile.blitz)) { const iso = todayIso(), r = rating(); S.hist = (S.hist || []).filter(x => x.iso !== iso).concat({ iso, r }).slice(-800); save(); }
    live.loading = false; live.at = Date.now(); live.cached = 0; setLoading(false); let ch = false; for (const g of live.games) if (officialAcc(g)) ch = true; if (ch) save(); checkLesson();
    checkMissing();
    if (!quiet && S.user) toast(live.gerr || (had && fresh ? `${fresh} ${pl(fresh, ['nova partija', 'novi partiji', 'nove partije', 'novih partij'])}.` : live.missing ? 'Zadnje partije chess.com še ni objavil.' : 'Osveženo, novih partij ni.'));
    cache.set({ user: S.user, platform: S.platform, at: live.at, live: { profile: live.profile, games: live.games.slice(0, 20), today: live.today, days: live.days, pz: live.pz, weak: live.weak } });
    if (!(quiet && busyView())) render();
    if (S.autoAn !== false) autoAnalyze();
    coachAi(true); // novo AI poročilo samo, ko so se številke spremenile
  })();
  try { await refreshing; } finally { refreshing = null; }
}
const setLoading = on => { const b = $('#loading'); if (b) b.classList.toggle('on', !!on); document.querySelectorAll('#fbRefresh').forEach(x => { x.setAttribute('aria-busy', on ? 'true' : 'false'); }); };

/* ---------- pogledi ---------- */
let timer = null; // { key, left, end, run }
const timerKey = (b, i) => `${todayIso()}|${curK()}|${i}|${b.min}`;
function timerText(key, min) { return timer && timer.key === key ? fmtClock(timer.run ? Math.max(0, (timer.end - Date.now()) / 1000) : timer.left) : fmtClock(min * 60); }
setInterval(() => {
  if (!timer || !timer.run) return;
  const left = (timer.end - Date.now()) / 1000;
  document.querySelectorAll(`[data-tm="${CSS.escape(timer.key)}"]`).forEach(x => { x.textContent = fmtClock(Math.max(0, left)); });
  if (left <= 0) { timer.run = false; timer.left = 0; tick('good'); vib([120, 80, 120]); toast('Čas za ta blok je potekel.'); document.querySelectorAll('[data-tgo]').forEach(x => { x.innerHTML = TGO(false); }); }
}, 500);
const TGO = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M7 5v14l10-7z'}"/></svg>`;
// Klik na vajo sam zažene uro tega bloka
const startClock = btn => { const t = btn.closest('.block')?.querySelector('[data-tgo]'); if (t && !(timer && timer.run && timer.key === t.dataset.tgo)) t.click(); };
function blockHtml(x, i, cur) {
  const b = x.b;
  let extra = '';
  if (b.usesOpeningStats && live.stats?.openings?.length) {
    const o = live.stats.openings[0];
    extra = `<p class="note">Iz tvojih zadnjih partij: najslabše ti gre <b>${esc(o.name)}</b> (${o.score} % točk v ${o.n} partijah). Danes poglej najprej to.</p>`;
  }
  if (b.analyzer) extra = `<div id="analyzer"></div>`;
  const tacBtn = b.theme && P.THEMES[b.theme] ? `<button type="button" class="go" data-tac="${esc(b.theme)}">Reši naloge</button>` : b.trainer === 'opening' ? `<button type="button" class="go" data-optrain>Vadi prvih 10 potez</button>` : b.ol ? `<button type="button" class="go" data-ol="${esc(b.ol)}">Nauči se trik</button>` : b.quiz ? `<button type="button" class="go" data-quiz>Začni</button>` : b.mist ? `<button type="button" class="go" data-mist="${b.mist}">Začni ponavljanje</button>` : '';
  if (b.path) extra += `<p class="note pathl">${pathLine(pathNow())}</p>`;
  const links = (b.links || []).map((l, j) => `<a class="${tacBtn ? 'lnk2' : 'go' + (j ? ' second' : '')}" href="${esc(l[0])}" ${l[0][0] === '#' ? '' : 'target="_blank" rel="noopener"'}>${esc(l[1])}</a>`).join('');
  const key = timerKey(b, i), on = timer && timer.key === key && timer.run;
  const more = `${b.spot ? `<p class="spot"><b>Kako opaziš:</b> ${esc(b.spot)}</p>` : ''}${b.task ? `<p class="spot"><b>Naloga za partijo:</b> ${esc(b.task)}</p>` : ''}<p class="how">${esc(b.how)}</p>`;
  const mark = `<button type="button" class="stepc" data-step="${esc(b.key)}" aria-pressed="${x.done}" aria-label="${x.done ? 'Označi kot nenarejeno' : 'Označi kot narejeno'}">${x.done ? '✓' : i + 1}</button>`, cnt = b.goal > 1 ? `${x.n} / ${b.goal}` : `${b.min} min`;
  if (x.done || !cur) return `<li class="block stepm${x.done ? ' isdone' : ''}" data-bi="${i}"><div class="row">${mark}<h2>${esc(b.title)}</h2><span class="min">${x.done ? 'narejeno' : cnt}</span></div>${x.done ? '' : `<div class="actions" hidden>${tacBtn}${links}</div>`}</li>`;
  return `<li class="block k${b.kind} iscur" data-bi="${i}">
    <div class="row">${mark}<h2>${esc(b.title)}</h2><span class="tm"><b data-tm="${esc(key)}">${timerText(key, b.min)}</b><button type="button" class="mini" data-tgo="${esc(key)}" data-min="${b.min}" aria-label="Ura koraka: zaženi ali ustavi" title="Ura koraka">${TGO(on)}</button></span></div>
    <p>${esc(b.text)}</p>
    ${b.goal > 1 ? `<div class="stepbar"><div class="bar"><i style="width:${Math.round(100 * x.n / b.goal)}%"></i></div><b>${x.n} / ${b.goal}</b></div>` : ''}
    ${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}
    <div class="actions">${tacBtn}${links}</div>
    <details class="more" data-fold="blk${i}" ${folds.has('blk' + i) ? 'open' : ''}><summary>Kako to delaš</summary>${more}${extra}</details></li>`;
}

// Skupni vzorci iz analiziranih partij (za trenerja).
function gamesInsight() {
  const an = live.games.filter(g => S.gan?.[g.url]?.moves).map(g => gameInsights(g, S.gan[g.url])); if (!an.length) return null;
  const avg = k => { const v = an.map(k).filter(n => n != null); return v.length ? Math.round(v.reduce((p, q) => p + q, 0) / v.length) : null; };
  const ph = [['v otvoritvi', avg(x => x.ph.o)], ['v središčnici', avg(x => x.ph.m)], ['v končnici', avg(x => x.ph.e)]].filter(e => e[1] != null).sort((p, q) => p[1] - q[1]);
  return { n: an.length, acc: avg(x => x.acc), weak: ph.length > 1 ? ph[0] : null, fast: an.reduce((p, o) => p + o.fast, 0), badTimed: an.reduce((p, o) => p + o.badTimed, 0) };
}
function coachFacts() {
  const t = live.today || {}, now = Date.now(), dayMs = 86400000;
  const prev = live.days.filter(d => d.end <= now && d.puzzles >= 5)[0] || null;
  const gToday = live.games.filter(g => g.when >= new Date().setHours(0, 0, 0, 0)).length + 0;
  const liGames7 = live.days.filter(d => d.start >= now - 7 * dayMs).reduce((a, d) => a + d.games, 0);
  const games7 = live.games.filter(g => g.when >= now - 7 * dayMs).length + liGames7;
  return { puzzles: t.puzzles || 0, wins: t.wins || 0, pct: t.pct, before: t.before, after: t.after, medianSec: live.pz?.medianSec ?? null, activeMin: live.pz?.activeMin ?? null,
    themes: (live.pz?.themes || []).filter(x => P.THEMES[x.key]).slice(0, 12), avgRating: live.pz?.avgRating ?? null, gamesToday: gToday + (t.games || 0), games7: (S.user || liName()) ? games7 : null,
    prev: prev ? { puzzles: prev.puzzles, pct: prev.pct } : null, planMin: +S.minutes || 45, done: doneCount(todayIso()), cap: +S.cap || 25, game: gamesInsight() };
}
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const folds = new Set();
const fold = (key, title, inner) => `<details class="fold" data-fold="${key}" ${folds.has(key) ? 'open' : ''}><summary>${title}</summary>${inner}</details>`;
function coachHtml() {
  const li = liName();
  if (!li) return `<section class="panel"><h2>Trener</h2><p class="note">Vpiši Lichess uporabniško ime v <a href="#nastavitve">Nastavitvah</a>, da trener vidi tvoje naloge.</p></section>`;
  const t = live.today;
  if (!t) return `<section class="panel"><div class="row"><h2>Trener</h2><button type="button" class="mini" id="fbRefresh">Osveži</button></div><p class="how">${live.loading ? 'Berem podatke…' : 'Podatkov z Lichessa ni bilo mogoče prebrati.'}</p></section>`;
  const f = coachFacts(), r = coachReport(f), sig = `${todayIso()}|${f.puzzles}|${f.wins}|${f.gamesToday}`;
  const ai = S.coach && S.coach.sig === sig ? S.coach.text : '';
  const diff = t.before != null && t.after != null ? t.after - t.before : null;
  const list = (title, arr) => arr.length ? `<h3>${title}</h3><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const th = (live.pz?.themes || []).filter(x => P.THEMES[x.key]).slice(0, 6);
  const when = live.at ? new Date(live.at).toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' }) : '';
  const line = [`<b>${t.puzzles}</b> nalog`, t.pct == null ? '' : `<b class="${r.grade}">${t.pct} %</b> pravilnih`, f.medianSec != null ? `<b>${f.medianSec} s</b> na nalogo` : '', t.after != null ? `rating <b>${t.after}</b>${diff != null ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}` : ''].filter(Boolean).join(' · ');
  const aiBtn = S.gemKey ? `<div class="actions"><button type="button" class="go second" id="coachAi">${ai ? 'Osveži AI poročilo' : 'AI poročilo trenerja'}</button></div>` : '';
  const more = `${fold('coachAi', 'AI poročilo', (ai ? `<div class="ai">${md(ai)}</div>` : `<p class="how">${S.gemKey ? 'Še ni narejeno.' : 'Za AI poročilo vpiši Gemini ključ v Nastavitvah.'}</p>`) + aiBtn)}
    ${fold('coachNum', 'Razlaga številk', `${list('Kako je šlo', r.went)}${list('Kaj to pomeni', r.means)}<small>Lichess šteje dan po času UTC (od 1.00 do 1.00 po našem zimskem času).${S.liToken ? '' : ' Z Lichess žetonom v Nastavitvah trener vidi še tempo in teme.'}</small>`)}
    ${th.length ? fold('coachTh', 'Teme danes', `<table><thead><tr><th>Tema</th><th>Nalog</th><th>Pravilnih</th></tr></thead><tbody>${th.map(x => `<tr><td>${esc(P.THEMES[x.key][0])}</td><td>${x.n}</td><td>${x.pct} %</td></tr>`).join('')}</tbody></table>`) : ''}`;
  const tips = r.improve.slice(1, 3);
  return `<section class="panel coach ${r.grade}" data-sig="${esc(sig)}"><div class="row"><h2>Trener: ${esc(r.headline)}</h2><button type="button" class="mini" id="fbRefresh">Osveži${when ? ' ' + when : ''}</button></div>
    <p class="statline">${line}</p>
    ${tips.length ? `<ul>${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.next ? `<div class="actions"><a class="go second" href="${esc(r.next.url)}" target="_blank" rel="noopener">${esc(r.next.label)}</a></div>` : ''}
    <p class="msg" id="coachMsg"></p>
    ${more}</section>`;
}
async function coachAi(auto) {
  const el = document.querySelector('.coach'); if (!el || !S.gemKey || !live.today) return;
  const f = coachFacts(), sig = el.dataset.sig;
  if (auto && (S.coach?.sig === sig || (!f.puzzles && !f.gamesToday))) return;
  const msg = $('#coachMsg'); if (msg) msg.textContent = 'Trener piše poročilo…';
  try { const text = await D.askGemini(S.gemKey, S.gemModel, coachPrompt(f, coachReport(f), rating(), P.GOAL)); if (text) { S.coach = { sig, text }; save(); folds.add('coach'); render(); } }
  catch (err) { const m = $('#coachMsg'); if (m) m.textContent = err.message; }
}

// Vadnica se odpre čez cel zaslon, da lekcija ostane kratka; zapre jo ✕ ali gumb nazaj na telefonu
let sheetClose = null;
function openSheet(title, cls) {
  document.querySelector('#sheet')?.remove();
  const sh = document.createElement('div'); sh.id = 'sheet'; sh.innerHTML = `<div class="shead"><b>${esc(title)}</b><button type="button" class="mini" data-shx aria-label="Zapri">Zapri ✕</button></div><div class="sbody"><div class="${cls}" data-on="1"></div></div>`;
  document.body.appendChild(sh); document.body.classList.add('sheeted'); slideIn(sh, 0, 24, 220);
  let closed = false; const close = fromPop => { if (closed) return; closed = true; sheetClose = null; if (cls === 'gp') openGame = ''; sh.remove(); document.body.classList.remove('sheeted'); if (!fromPop && history.state?.sheet) history.back(); render(); };
  sheetClose = close; sh.addEventListener('click', e => { if (e.target.closest('[data-shx],[data-shdone]')) close(false); });
  try { history.pushState({ sheet: 1 }, ''); } catch (e) { /* brez zgodovine */ }
  return sh.querySelector('.sbody > div');
}
addEventListener('popstate', () => { if (sheetClose) sheetClose(true); });
const tacToday = () => (S.tac || {})[todayIso()] || { n: 0, ok: 0 };
const pathNow = () => P.pathInfo(S.path);
const pathLine = i => `Stopnja ${i.idx + 1} od ${i.total}${i.round > 1 ? `, krog ${i.round}` : ''}: <b>${esc(P.THEMES[i.key][0])}</b>${i.last ? ` · v prvo ${i.ok} od zadnjih ${i.last}, zapored ${i.run}` : ''}. Nova tema pri ${i.needOk} od ${i.need} ali ${P.PATH_RUN} zapored.`;
// Dnevna lekcija po poti: taktika je vedno trenutna stopnja, ne naključna tema; na dneve brez taktike pride kratko ogrevanje.
function withPath(day, mins) {
  const i = pathNow(), t = P.THEMES[i.key], blocks = day.blocks.map(b => ({ ...b }));
  const mk = min => ({ kind: 'T', min, title: `Taktika: ${t[0]}`, text: t[1], spot: t[2], note: '', how: 'Rešuj počasi. Rešitev izračunaj v glavi do konca, šele potem premakni. Štejejo samo naloge, rešene v prvo.', links: [[`https://lichess.org/training/${i.key}`, 'Na Lichessu']], theme: i.key, path: true });
  const at = blocks.findIndex(b => b.kind === 'T'); let title = day.title;
  if (at >= 0) { blocks[at] = mk(blocks[at].min); if (/^Taktika/.test(title)) title = `Taktika: ${t[0]}`; }
  else if (mins >= 30 && blocks.length && !curK()) { const w = 10; blocks[0].min = Math.max(5, blocks[0].min - w); blocks.unshift({ ...mk(w), title: `Ogrevanje: ${t[0]}` }); }
  for (const b of blocks) if (/^Mešana taktika/.test(b.title) && !b.theme) b.theme = 'mix';
  // otvoritev: dokler je ne obvladaš, pred vsako partijo 5 minut vadnice prvih 10 potez
  const gi = blocks.findIndex(b => /^Partija/.test(b.title)), op = S.op || { pass: 0, n: 0 };
  if (gi >= 0 && op.pass < 5 && !blocks.some(b => b.trainer) && blocks[gi].min >= 15) { blocks[gi].min -= 5;
    blocks.splice(gi, 0, { kind: 'O', min: 5, title: 'Otvoritev: prvih 10 potez', text: 'Kmet v center, skakača in lovca ven, rokada.', how: 'Šteje 9 ali 10 potez po načelih in rokada; po 5 opravljenih ta blok izgine. Dame ne vodi ven, iste figure ne premikaj dvakrat. Odigraj prvih 10 potez proti računalniku. Po vsaki potezi dobiš oceno. Enkrat z belimi, enkrat s črnimi, potem pojdi igrat partijo in naredi isto.', note: `Opravljeno ${op.pass} od 5.`, links: [['#otvoritve', 'Vsi triki']], trainer: 'opening' }); }
  // trik dneva: zapadla ponovitev ali naslednja nova linija, en na dan
  const ol = OP.nextLine(olProg(), todayIso()), gj = blocks.findIndex(b => /^Partija/.test(b.title)), big = blocks.slice().sort((a, b) => b.min - a.min)[0];
  if (ol && blocks.length && mins >= 20 && big.min >= 15 && (S.olDay !== todayIso() || OP.isDue(olProg()[ol[0]], todayIso()))) { big.min -= 5; blocks.splice(gj >= 0 ? gj : 1, 0, { kind: 'O', min: 5, title: `${OP.isDue(olProg()[ol[0]], todayIso()) ? 'Ponovi' : 'Trik dneva'}: ${ol[1]}`, text: ol[3], how: 'Poglej, odigraj z vodenjem, potem iz glave. V partiji ga uporabi, če gre nasprotnik v to smer.', note: '', links: [['#otvoritve', 'Vsi triki']], ol: ol[0] }); }
  // prepoznavanje: ko poznaš vsaj 3 trike, 5 pozicij takoj po nasprotnikovi napaki
  const qn = OP.quizPool(olProg()).length, b2 = blocks.slice().sort((a, b) => b.min - a.min)[0], oi = blocks.findIndex(b => b.ol);
  if (qn >= 3 && mins >= 20 && b2.min >= 13 && !curK()) { b2.min -= 3; blocks.splice(oi >= 0 ? oi + 1 : 1, 0, { kind: 'O', min: 3, title: 'Prepoznaj past', text: 'Nasprotnik je pravkar naredil napako. Najdi kazen.', how: 'Pozicije so iz trikov, ki si jih že vadil. V partiji ti nihče ne pove, da je past tu, zato to vadiš posebej.', note: '', links: [['#otvoritve', 'Vsi triki']], quiz: Math.min(5, qn) }); }
  return { ...day, title, blocks };
}
// ---------- Lekcija dneva: koraki so določeni enkrat na dan, vsak ima cilj in se odkljuka sam ----------
const plSteps = n => pl(n, ['korak', 'koraka', 'koraki', 'korakov']);
function lesson() {
  const iso = todayIso(), k = curK(), mins = minutesFor(), ph = phase().id;
  if (!S.prog || S.prog.iso !== iso || S.prog.k !== k) S.prog = { iso, k, n: {}, ok: {}, at: Date.now() };
  const L = S.lesson; if (L && L.v === 1 && L.iso === iso && L.k === k && L.mins === mins && (L.ph === ph || Object.keys(S.prog.n).length || Object.keys(S.prog.ok).length)) return L;
  const day = withPath(P.buildDay(iso, ph, mins, ctx(), k ? k + 1 : 0), mins), blocks = day.blocks.map(b => ({ ...b })), due = P.dueMistakes(S.mistakes, iso).length;
  if (due) { const n = Math.min(due, mins <= 20 ? 5 : 10); blocks.unshift({ kind: 'M', min: 5, title: 'Ponovi svoje napake', text: `${n} ${pl(n, ['pozicija', 'poziciji', 'pozicije', 'pozicij'])} iz tvojih partij.`, how: 'Najdi potezo, ki bi jo moral odigrati. Rešene pridejo spet čez nekaj dni, zgrešene že jutri.', links: [], mist: n }); }
  const seen = {};
  for (const b of blocks) {
    b.key = b.mist ? 'mist' : b.quiz ? 'quiz' : b.path ? 'path' : b.ol ? 'ol' : b.trainer ? 'op' : b.theme && P.THEMES[b.theme] ? 'tac:' + b.theme : /^Partija/.test(b.title) ? 'game' : 'x:' + b.title; if (seen[b.key]) b.key += '#' + seen[b.key]; seen[b.key] = (seen[b.key] || 0) + 1;
    b.goal = b.mist || b.quiz || (b.path || b.key.startsWith('tac:') ? Math.max(5, Math.min(15, Math.round(b.min / 2))) : 1);
  }
  S.lesson = { v: 1, iso, k, mins, ph, title: day.title, blocks }; save(); return S.lesson;
}
function stepState(b) {
  const g = S.prog; let n = g.n[b.key] || 0;
  if (b.key === 'game' && live.games.some(x => x.when >= (g.k ? g.at : new Date().setHours(0, 0, 0, 0)))) n = 1;
  if (b.ol && S.ol?.[b.ol]?.day === g.iso) n = 1;
  return { n: Math.min(n, b.goal), done: g.ok[b.key] === 1 || (g.ok[b.key] !== 0 && n >= b.goal) };
}
const lessonSteps = () => lesson().blocks.map(b => ({ b, ...stepState(b) }));
// Zabeleži napredek koraka; ko so vsi narejeni, je lekcija končana in se šteje v niz.
function stepAdd(key, by = 1) { lesson(); S.prog.n[key] = (S.prog.n[key] || 0) + by; save(); return checkLesson(); }
function checkLesson() {
  const st = lessonSteps(), all = st.length > 0 && st.every(x => x.done), iso = todayIso(), had = doneCount(iso), k = curK();
  if (all && had < k + 1) { S.done[iso] = k + 1; save(); vib([20, 60, 20]); toast('Lekcija je končana.'); }
  return all;
}
const stepDoneNote = key => { const st = lessonSteps(), me = st.find(x => x.b.key === key); if (!me || !me.done) return ''; const nx = st.find(x => !x.done); return `<button type="button" class="go" data-shdone>${nx ? `Korak narejen ✓ Naprej: ${esc(nx.b.title)}` : 'Lekcija končana ✓ Zapri'}</button>`; };
function pathHtml() {
  const i = pathNow();
  return `<ol class="path">${P.PATH.map((p, k) => { const h = (S.path?.hist || {})[p[0]] || [], l = h.slice(-P.PATH_NEED), pc = l.length ? Math.round(100 * l.filter(Boolean).length / l.length) : null, st = k < i.idx ? 'done' : k === i.idx ? 'now' : 'lock';
    return `<li class="${st}"><b>${k + 1}. ${esc(P.THEMES[p[0]][0])}</b><span>${st === 'done' ? `opravljeno${pc != null ? ` · ${pc} %` : ''}` : st === 'now' ? `zdaj · ${l.length} od ${P.PATH_NEED}${pc != null ? ` · ${pc} %` : ''}` : 'zaklenjeno'}</span>${st === 'now' ? `<small>${esc(p[1])}</small>` : ''}</li>`; }).join('')}</ol>
    <small>Ena tema naenkrat, po vrsti. Naslednja se odpre pri ${Math.ceil(P.PATH_NEED * P.PATH_PCT / 100)} od zadnjih ${P.PATH_NEED} v prvo ali pri ${P.PATH_RUN} zapored v prvo. Vsaka peta naloga je ponovitev. Po ${P.PATH.length}. stopnji gre pot od začetka s težjimi nalogami.</small>`;
}
function goalsHtml() {
  const t = live.today, cap = +S.cap || 25, pz = (t ? t.puzzles : 0) + tacToday().n, cnt = doneCount(todayIso());
  const gToday = live.games.filter(g => g.when >= new Date().setHours(0, 0, 0, 0)).length + (t?.games || 0);
  const pg = +S.pgoal || 10, pd = pdayN(todayIso());
  const g = (label, v, max, txt, over) => `<div class="goal${over ? ' over' : v >= max ? ' done' : ''}"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, Math.round(100 * v / max))}%"></i></div><b>${txt}</b></div>`;
  return `<section class="goals" aria-label="Dnevni cilji">${g('Lekcija', cnt, 1, cnt ? `${cnt} ✓` : '0 / 1')}${g('Naloge', pz, cap, `${pz} / ${cap}`, pz > cap * 1.6)}${g('Partija', gToday, 1, gToday ? `${gToday} ✓` : '0 / 1')}${g('Vadba pozicij', pd, pg, `${pd} / ${pg}`)}</section>`;
}
const nextUp = d => { const i = pathNow(), t = `taktika ${P.THEMES[i.key][0]}`, x = d.title.startsWith('Taktika') ? '' : d.title, ol = OP.ORDER.find(l => OP.isDue(olProg()[l[0]], new Date(P.parseIso(todayIso()) + 86400000).toISOString().slice(0, 10))) || OP.ORDER.find(l => !olProg()[l[0]]?.clean); return [t, x, ol ? `trik ${ol[1]}` : ''].filter(Boolean).join(' · ') + '.'; };
function viewToday() {
  const iso = todayIso(), ph = phase(), k = curK(), mins = minutesFor(), les = lesson(), steps = lessonSteps(), nd = steps.filter(x => x.done).length, all = steps.length > 0 && nd === steps.length, ci = steps.findIndex(x => !x.done), left = steps.filter(x => !x.done).reduce((a, x) => a + x.b.min, 0);
  const cnt = doneCount(iso), due = P.dueMistakes(S.mistakes, iso).length;
  const week = P.weekOverview(iso, ph.id, +S.minutes || 45, ctx());
  const date = new Date(P.parseIso(iso)).toLocaleDateString('sl-SI', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  const tomorrow = P.buildDay(new Date(P.parseIso(iso) + 86400000).toISOString().slice(0, 10), ph.id, +S.minutes || 45, ctx());
  const weekDone = week.filter(d => S.done[d.iso]).length, st = streaks();
  const focus = live.today ? coachReport(coachFacts()).improve[0] : '';
  const prevWeek = [...Array(7)].reduce((a, _, i) => a + doneCount(new Date(P.parseIso(week[0].iso) - (i + 1) * 86400000).toISOString().slice(0, 10)), 0), thisWeek = week.reduce((a, d) => a + doneCount(d.iso), 0);
  const cont = S.lastOpen && S.lastOpen !== live.games.find(x => x.pgn)?.url && S.gan?.[S.lastOpen]?.moves ? live.games.find(x => x.url === S.lastOpen) : null;
  const age = live.at ? Math.max(0, Math.round((Date.now() - live.at) / 60000)) : null;
  const pi = pathNow();
  return `<header class="top">
      <div class="date">${esc(date)} · rating ${rating()}${live.profile ? '' : ' (ročno)'}${age != null ? ` · <button type="button" class="lnk" id="fbRefresh">osveženo ${age ? `pred ${age} min` : 'pravkar'}</button>` : ''}</div>
      <h1>${k ? `Dodatna lekcija ${k}` : 'Današnja lekcija'}</h1>
      ${all ? '' : `<div class="pick" role="group" aria-label="Koliko časa imaš zdaj">${[10, 20, 30, 45, 60, 90].map(m => `<button type="button" data-min="${m}" aria-pressed="${m === mins}">${m}′</button>`).join('')}</div>`}
      <div class="stepbar big"><div class="bar"><i style="width:${steps.length ? Math.round(100 * nd / steps.length) : 0}%"></i></div><b>${nd} od ${steps.length}${all ? '' : ` · še ${left} min`}</b></div>
      ${live.error ? `<p class="err">${esc(live.error)}</p>` : ''}
    </header>
    <div class="cols"><div class="colmain">
      ${all ? `<section class="panel lesdone"><h2>Končano za danes ✓</h2><p>${tacToday().n ? `Rešil si ${tacToday().n} ${pl(tacToday().n, ['nalogo', 'nalogi', 'naloge', 'nalog'])}, ${tacToday().ok} v prvo. ` : ''}Niz: <b>${st.cur} ${pl(st.cur, ['dan', 'dneva', 'dni', 'dni'])}</b>. Naslednja lekcija pride jutri.</p><p class="how"><b>Jutri:</b> ${esc(nextUp(tomorrow))}</p><div class="actions"><button type="button" class="go second" id="moreLes">Imam še čas: dodatna lekcija</button></div></section>` : ''}
      <ol class="blocks">${steps.map((x, i) => blockHtml(x, i, i === ci)).join('')}</ol>
      ${fold('path', `Tvoja pot: stopnja ${pi.idx + 1} od ${pi.total} (${esc(P.THEMES[pi.key][0])})`, pathHtml())}
      ${fold('btnhelp', 'Zakaj tak plan?', `<p class="how">Na ratingu ${rating()} partije odločajo zastonj figure in spregledani mati, ne otvoritve ali strategija. Zato je plan vsak dan enak po zgradbi: 1) ponovitev svojih napak, 2) taktika ene teme po vrsti, dokler je ne obvladaš, 3) ena počasna partija in njen pregled. Tem ne izbiraš sam in jih ne preskakuješ, ker se vsaka naslanja na prejšnjo. Otvoritve in končnice pridejo ob določenih dnevih v majhnih odmerkih.</p><p class="how">Koraki se odkljukajo sami, ko dosežeš cilj. Če kaj narediš drugje (npr. na Lichessu), klikni številko koraka in ga odkljukaj ročno. Ko so vsi narejeni, je lekcija za danes končana.</p>`)}
    </div><div class="colside">
      ${goalsHtml()}
      ${gameCardHtml()}
      ${cont ? `<a class="gamecard ${cont.result}" href="#partije" data-cont="${esc(cont.url)}"><b>Nadaljuj pregled: ${esc(cont.oppName)}</b><span>Zadnjič odprta partija, ki je nisi pregledal do konca.</span><i>Odpri ›</i></a>` : ''}
      ${S.mistakes.length ? `<div class="actions"><button type="button" class="go second" data-quick="5">Vadi 5 pozicij iz svojih partij</button></div>` : ''}
      <a class="gamecard" href="#otvoritve"><b>Triki in otvoritve</b><span>Triki ${olDone(OP.TRICKS)} od ${OP.TRICKS.length}, otvoritve ${olDone(OP.LINES)} od ${OP.LINES.length}.</span><i>Odpri ›</i></a>
      ${coachHtml()}
      ${focus ? `<p class="focus"><b>Fokus danes:</b> ${esc(focus)}</p>` : ''}
      <p class="tip"><b>Načelo dneva:</b> ${esc(X.tipFor(iso))}</p>
      ${live.games.length ? `<p class="forma"><span>Forma</span>${X.formDots(live.games)}</p>` : ''}
      ${fold('week', `Ta teden: ${weekDone} od 7 dni · niz ${st.cur} (najdaljši ${st.best})`, `<div class="week">${week.map((d, i) => `<button type="button" data-day="${d.iso}" data-title="${esc(d.title)}" class="${d.iso === iso ? 'today ' : ''}${S.done[d.iso] ? 'full' : ''}"><b>${DAYS[i]}</b><span>${esc(SHORT[d.type])}</span><i>${d.minutes}′</i></button>`).join('')}</div><small>Ta teden ${thisWeek} lekcij, prejšnji ${prevWeek}. <b>Jutri:</b> ${esc(nextUp(tomorrow))}</small>`)}
      ${fold('check', 'Seznam pred vsako potezo', `<ol class="steps"><li>Kaj grozi njegova zadnja poteza?</li><li>Vsi šahi, moji in njegovi.</li><li>Vsa jemanja, moja in njegova.</li><li>Je katera moja figura nebranjena?</li><li>Šele zdaj izberi potezo in jo še enkrat preveri.</li></ol>`)}
    </div></div>
    ${all ? '' : `<div class="dock"><button type="button" class="go" id="goStep">${nd ? 'Naprej' : 'Začni'}: ${esc(steps[ci]?.b.title || '')}</button></div>`}`;
}

function streak() { return streaks().cur; }
function streaks() {
  let cur = 0, t = P.parseIso(todayIso());
  if (!S.done[todayIso()]) t -= 86400000;
  for (;;) { const iso = new Date(t).toISOString().slice(0, 10); if (!S.done[iso]) break; cur++; t -= 86400000; }
  const days = Object.keys(S.done).filter(k => S.done[k]).sort(); let best = 0, run = 0, prev = 0;
  for (const d of days) { const ts = P.parseIso(d); run = ts - prev === 86400000 ? run + 1 : 1; prev = ts; if (run > best) best = run; }
  return { cur, best: Math.max(best, cur) };
}

// ---- Napredek: grafi, mejniki, koledar, rekordi, varnostna kopija ----
function progressTop() {
  const hist = (S.hist || []).slice(-120), fmt = iso => iso.slice(8) + '. ' + (+iso.slice(5, 7)) + '.';
  const pz = live.days.filter(d => d.after != null).slice(0, 30).reverse();
  const an = live.games.filter(g => S.gan?.[g.url]?.moves).slice(0, 8).reverse();
  const r = rating(), cc = P.toChessCom(r, S.platform), ph = phase();
  return `${hist.length >= 2 ? `<section class="panel"><h2>Rating v partijah</h2>${lineChart(hist.map(h => ({ x: fmt(h.iso), y: h.r })))}</section>` : ''}
    ${pz.length >= 2 ? `<section class="panel"><h2>Rating nalog (Lichess)</h2>${lineChart(pz.map(d => ({ x: new Date(d.start).toLocaleDateString('sl-SI', { day: 'numeric', month: 'numeric', timeZone: 'UTC' }), y: d.after })))}</section>` : ''}
    ${an.length ? `<section class="panel"><h2>Natančnost po partijah</h2>${bars(an.map(g => { const a = S.gan[g.url], v = g.color === 'w' ? a.accW : a.accB; return { label: esc(g.oppName).slice(0, 12), v: v ?? 0, cls: g.result }; }))}<small>Od starejše proti novejši. Zelena je zmaga, rdeča poraz.</small></section>` : ''}
    <section class="panel"><h2>Mejniki do 2000</h2><ol class="miles">${P.PHASES.map(p => `<li class="${cc >= p.to ? 'ok' : p.id === ph.id ? 'cur' : ''}"><b>${p.to}</b><span>${esc(p.name)}</span><i>${cc >= p.to ? 'doseženo' : p.id === ph.id ? `še ${p.to - cc} točk` : ''}</i></li>`).join('')}</ol></section>`;
}
function progressExtra() {
  const kinds = {}; for (const m of S.mistakes) kinds[KIND(m)] = (kinds[KIND(m)] || 0) + 1;
  const kr = Object.entries(kinds).sort((a, b) => b[1] - a[1]), kmax = Math.max(1, ...kr.map(e => e[1]));
  const days = [...Array(14)].map((_, i) => new Date(P.parseIso(todayIso()) - (13 - i) * 86400000).toISOString().slice(0, 10)), pd = days.map(d => pdayN(d)), pmax = Math.max(1, ...pd);
  const wk = days.slice(7), gW = live.games.filter(g => g.when >= P.parseIso(wk[0])), hist = S.hist || [], h0 = hist.find(h => h.iso >= wk[0]), h1 = hist[hist.length - 1];
  const tcs = {}; for (const g of live.games) { const k = g.timeClass || 'drugo'; (tcs[k] = tcs[k] || []).push(g); }
  return `<section class="panel"><h2>Ta teden</h2><div class="chips"><span class="chip">Lekcij <b>${wk.reduce((a, d) => a + doneCount(d), 0)}</b></span><span class="chip">Partij <b>${gW.length}</b> (${gW.filter(g => g.result === 'win').length} zmag, ${gW.filter(g => g.result === 'loss').length} porazov)</span><span class="chip">Rešenih pozicij <b>${pd.slice(7).reduce((a, b) => a + b, 0)}</b></span>${h0 && h1 && h0 !== h1 ? `<span class="chip">Rating <b>${h1.r - h0.r >= 0 ? '+' : ''}${h1.r - h0.r}</b></span>` : ''}</div></section>
    ${kr.length ? `<section class="panel"><h2>Kakšne napake delaš</h2>${bars(kr.map(e => ({ label: e[0], v: e[1] })), { max: kmax, unit: '' })}<small>Vse pozicije v vadbi, po vrsti. Največja vrstica pove, kaj vaditi najprej.</small></section>` : ''}
    ${pd.some(Boolean) ? `<section class="panel"><h2>Rešene pozicije (14 dni)</h2>${bars(days.map((d, i) => ({ label: d.slice(8) + '.', v: pd[i] })).filter((x, i) => i >= 7 || pd[i]), { max: pmax, unit: '' })}</section>` : ''}
    ${Object.keys(tcs).length ? `<section class="panel"><h2>Po tempu igre</h2><table><thead><tr><th>Tempo</th><th>Partij</th><th>Točke</th></tr></thead><tbody>${Object.entries(tcs).sort((a, b) => b[1].length - a[1].length).map(e => `<tr><td>${esc(e[0])}</td><td>${e[1].length}</td><td>${X.score(e[1])} %</td></tr>`).join('')}</tbody></table></section>` : ''}`;
}
function progressBottom() {
  const st = streaks(), bestDay = live.days.filter(d => d.puzzles >= 10).sort((a, b) => b.pct - a.pct)[0];
  const an = live.games.filter(g => S.gan?.[g.url]?.moves).map(g => ({ g, v: g.color === 'w' ? S.gan[g.url].accW : S.gan[g.url].accB })).sort((a, b) => b.v - a.v)[0];
  const total = Object.keys(S.done).reduce((a, k) => a + doneCount(k), 0), mastered = S.mistakes.filter(m => (m.lvl || 0) >= 3).length;
  return `<section class="panel"><h2>Koledar lekcij (10 tednov)</h2>${heat(S.done, todayIso())}<small>Temnejše polje pomeni več lekcij tisti dan.</small></section>
    <section class="panel"><h2>Rekordi</h2><div class="chips"><span class="chip">Najdaljši niz <b>${st.best} dni</b></span><span class="chip">Vseh lekcij <b>${total}</b></span><span class="chip">Utrjenih napak <b>${mastered}</b></span>${bestDay ? `<span class="chip">Najnatančnejši dan nalog <b>${bestDay.pct} %</b></span>` : ''}${an ? `<span class="chip">Najnatančnejša partija <b>${an.v} %</b> (${esc(an.g.oppName)})</span>` : ''}</div></section>`;
}

function viewProgress() {
  const r = rating(), ph = phase(), cc = P.toChessCom(r, S.platform), st = live.stats;
  const pct = Math.max(0, Math.min(100, Math.round(100 * (cc - 400) / (P.GOAL - 400))));
  const doneDays = Object.keys(S.done).reduce((a, k) => a + doneCount(k), 0);
  const rows = [[20, '1400–1500, potem stagnacija'], [30, 'okoli 1500–1600 v 2 letih'], [45, '1700–1900 v 2–3 letih'], [75, '2000 mogoč v 3–5 letih']];
  return `<header class="top"><h1>Napredek</h1>
      <div class="chips"><span class="chip">Rating <b>${r}</b>${live.profile ? '' : ' (ročno)'}</span><span class="chip">Do cilja še <b>${Math.max(0, P.GOAL - r)}</b></span><span class="chip">Opravljenih lekcij <b>${doneDays}</b></span></div>
    </header>
    ${progressTop()}
    <section class="panel"><h2>Faza ${ph.id} od 5: ${esc(ph.name)}</h2>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="phases">${P.PHASES.map(p => `<span class="${p.id === ph.id ? 'cur' : p.id < ph.id ? 'past' : ''}">${p.id}. ${esc(p.name)}<small>${p.from || 0}–${p.to}</small></span>`).join('')}</div>
      <p>${esc(ph.goal)}</p>
      <small>Meje faz so na lestvici chess.com rapid. Lichess rapid je približno 150–250 točk višji, aplikacija to preračuna sama.</small>
    </section>
    ${st && st.n ? `<section class="panel"><h2>Zadnjih ${st.n} partij</h2>
      <div class="chips"><span class="chip">Zmage <b>${st.w}</b></span><span class="chip">Remiji <b>${st.d}</b></span><span class="chip">Porazi <b>${st.l}</b></span><span class="chip">Porazi na čas <b>${st.timeoutPct} %</b></span>
      ${st.white != null ? `<span class="chip">Beli <b>${st.white} %</b></span>` : ''}${st.black != null ? `<span class="chip">Črni <b>${st.black} %</b></span>` : ''}</div>
      ${st.openings.length ? `<table><thead><tr><th>Otvoritev</th><th>Partij</th><th>Točke</th></tr></thead><tbody>${st.openings.slice(0, 6).map(o => `<tr><td>${esc(o.name)}</td><td>${o.n}</td><td>${o.score} %</td></tr>`).join('')}</tbody></table>` : ''}
      ${st.timeoutPct >= 25 ? `<p class="note">Več kot četrtino porazov izgubiš na čas. Igraj daljši tempo (z dodatkom) in v otvoritvi ne porabi več kot 2 minuti.</p>` : ''}
      <div class="actions"><button class="go second" id="aiReview" type="button">AI pregled tedna</button></div><div id="aiOut" class="ai"></div>
    </section>` : ''}
    ${(() => { const p = P.ratingPace(S.hist, todayIso()); if (!p.n) return `<section class="panel" id="pace"><h2>Tvoj dejanski tempo</h2><p>Še ni podatkov. Vpiši uporabniško ime v Nastavitvah: aplikacija si potem vsak dan zapiše rating in po 4 tednih pokaže, kako hitro res napreduješ.</p></section>`;
      const sign = v => (v > 0 ? '+' : '') + v;
      return `<section class="panel" id="pace"><h2>Tvoj dejanski tempo</h2><div class="chips"><span class="chip">Začetek <b>${p.start}</b> (${p.startIso})</span><span class="chip">Zdaj <b>${p.now}</b></span><span class="chip">Sprememba <b>${sign(p.change)}</b> v ${p.days} dneh</span>${p.change30 != null ? `<span class="chip">Zadnjih 30 dni <b>${sign(p.change30)}</b></span>` : ''}</div>
        <p>${p.reached ? 'Cilj 2000 je dosežen.' : p.perMonth == null ? `Tempo bo izračunan po 28 dneh podatkov (zdaj ${p.days}). Prej bi bil rezultat naključen.` : p.perMonth > 0 ? `Tempo: <b>${sign(p.perMonth)} točk na mesec</b>. Pri tem tempu je 2000 čez približno <b>${p.months} mesecev</b> (${p.eta}). Z višjim ratingom gre počasneje, zato bo v resnici trajalo dlje.` : `Tempo: <b>${sign(p.perMonth)} točk na mesec</b>. Rating ne raste. Poglej zavihek Napake in najslabšo otvoritev zgoraj; brez analize svojih partij se to ne premakne.`}</p></section>`; })()}
    ${(() => { const an = live.games.filter(g => S.gan?.[g.url]?.moves).map(g => ({ g, x: gameInsights(g, S.gan[g.url]) })); if (!an.length) return '';
      const avg = k => { const v = an.map(o => k(o.x)).filter(n => n != null); return v.length ? Math.round(v.reduce((p, q) => p + q, 0) / v.length) : null; };
      const ph = { 'v otvoritvi': avg(x => x.ph.o), 'v središčnici': avg(x => x.ph.m), 'v končnici': avg(x => x.ph.e) }, w = Object.entries(ph).filter(e => e[1] != null).sort((p, q) => p[1] - q[1])[0];
      const fast = an.reduce((p, o) => p + o.x.fast, 0), bt = an.reduce((p, o) => p + o.x.badTimed, 0);
      return `<section class="panel"><h2>Tvoje partije (${an.length} analiziranih)</h2>
        <div class="chips"><span class="chip">Povprečna natančnost <b>${avg(x => x.acc)} %</b></span><span class="chip">Otvoritev <b>${ph['v otvoritvi'] ?? '–'} %</b></span><span class="chip">Središčnica <b>${ph['v središčnici'] ?? '–'} %</b></span><span class="chip">Končnica <b>${ph['v končnici'] ?? '–'} %</b></span></div>
        <p>${w ? `Najšibkejši si ${w[0]} (${w[1]} %).` : ''}${bt ? ` ${fast} od ${bt} napak si odigral v manj kot 5 sekundah.` : ''}</p>
        <table><thead><tr><th>Partija</th><th>Izid</th><th>Natančnost</th><th>Napake</th></tr></thead><tbody>${an.slice(0, 8).map(o => `<tr><td>${esc(o.g.oppName)}</td><td>${resName(o.g)}</td><td>${o.x.acc} %</td><td>${o.x.bad}</td></tr>`).join('')}</tbody></table>
        <small>Natančnost je izračunana s plitvo analizo v brskalniku, zato je za nekaj točk manj zanesljiva kot na chess.com. Primerjaj jo med svojimi partijami, ne z drugimi.</small></section>`; })()}
    ${live.days.length ? `<section class="panel"><h2>Naloge po dnevih</h2>
      <table><thead><tr><th>Dan</th><th>Nalog</th><th>Natančnost</th><th>Rating</th></tr></thead><tbody>${live.days.filter(d => d.puzzles).slice(0, 10).map(d => `<tr><td>${new Date(d.start).toLocaleDateString('sl-SI', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })}</td><td>${d.puzzles}</td><td>${d.pct} %</td><td>${d.after ?? '–'}</td></tr>`).join('')}</tbody></table>
      <small>Rating nalog se prvih nekaj dni hitro premika, ker Lichess šele išče tvojo raven. Primerjaj ga po tednih, ne po dnevih.</small></section>` : ''}
    <section class="panel"><h2>Pot: taktika po vrsti</h2>${pathHtml()}</section>
    ${progressExtra()}
    ${progressBottom()}
    ${(S.hist || []).length ? `<div class="actions"><button type="button" class="go second" id="csvOut">Izvozi zgodovino ratinga (CSV)</button></div>` : ''}
    <section class="panel"><h2>Koliko časa za kakšen rezultat</h2>
      <table><thead><tr><th>Na dan</th><th>Realen doseg (Lichess rapid)</th></tr></thead><tbody>${rows.map(x => `<tr><td>${x[0]} min</td><td>${x[1]}</td></tr>`).join('')}</tbody></table>
      <small>To so ocene, ne meritve. Privzeto je 45 min na dan, pri vsaki lekciji pa lahko izbereš, koliko časa imaš.</small>
    </section>`;
}

const newMz = (f, o = {}) => ({ idx: 0, all: f !== 'due', first: 0, seen: 0, order: null, f, lim: f === 'due' ? 10 : 0, run: 0, bestRun: 0, times: [], t0: 0, solved: {}, missed: [], ...o });
let mz = newMz('due');
const MZF = [['due', 'Danes na vrsti', m => P.dueMistakes([m], todayIso()).length > 0], ['mate', 'Zamujeni mati', m => !!m.mate], ['miss', 'Zamujene priložnosti', m => m.cls === 'miss'], ['blunder', 'Grobe napake', m => m.cls === 'blunder' || (!m.cls && m.loss >= 20)], ['mistake', 'Napake', m => m.cls === 'mistake'], ['inacc', 'Nenatančnosti', m => m.cls === 'inacc'], ['all', 'Vse (naključno)', () => true]];
function mistakeList() {
  const f = MZF.find(x => x[0] === mz.f) || MZF[0];
  if (!mz.order) { let src = mz.g ? S.mistakes.filter(m => m.gurl === mz.g).sort((a, b) => a.moveNo - b.moveNo) : mz.f === 'due' ? P.dueMistakes(S.mistakes, todayIso()).sort((a, b) => (b.mate || 0) - (a.mate || 0) || b.loss - a.loss) : S.mistakes.filter(f[2]).sort(() => Math.random() - 0.5); if (mz.lim) src = src.slice(0, mz.lim); mz.order = src.map(m => m.id); }
  return mz.order.map(id => S.mistakes.find(m => m.id === id)).filter(Boolean);
}
function viewMistakes() {
  const list = mistakeList(), n = list.length, due = P.dueMistakes(S.mistakes, todayIso()).length;
  const tries = S.mistakes.reduce((a, m) => a + (m.tries || 0), 0), ok = S.mistakes.reduce((a, m) => a + (m.ok || 0), 0), mastered = S.mistakes.filter(m => (m.lvl || 0) >= 3).length;
  mz.idx = Math.max(0, Math.min(mz.idx, n));
  const m = list[mz.idx], doneAll = n > 0 && mz.idx >= n;
  const head = `<header class="top"><h1>Vadba iz tvojih partij</h1>
    <div class="chips"><span class="chip">Danes rešenih <b>${pdayN(todayIso())} / ${+S.pgoal || 10}</b></span><span class="chip">${MZF.find(x => x[0] === mz.f)[1]}</span>${mz.g ? `<button type="button" class="chip" data-mzf="all">${esc(mz.gname || '')} ✕</button>` : ''}${tries ? `<span class="chip">Uspešnost <b>${Math.round(100 * ok / tries)} %</b></span>` : ''}</div></header>`;
  let body;
  if (!S.mistakes.length) body = `<p class="note">Tu še ni ničesar. Napake se dodajo same, ko aplikacija analizira tvojo partijo (zavihek Partije).</p>`;
  else if (doneAll) body = `<section class="panel"><h2>Končano</h2><p>${mz.seen ? `V prvo si rešil <b>${mz.first} od ${mz.seen}</b>.` : 'Preskočil si vse, nobene nisi rešil.'} Pravilno rešene pridejo spet čez 1, 3, 7, 21 in 60 dni, napačne že jutri.</p>
      <div class="chips">${mz.times.length ? `<span class="chip">Povprečno <b>${Math.round(mz.times.reduce((a, b) => a + b, 0) / mz.times.length)} s</b> na pozicijo</span>` : ''}<span class="chip">Najdaljši niz v prvo <b>${mz.bestRun}</b></span><span class="chip">Zgrešenih ali preskočenih <b>${mz.missed.length}</b></span>${(() => { const c = {}; for (const id of mz.missed) { const x = S.mistakes.find(q => q.id === id); if (x) c[KIND(x)] = (c[KIND(x)] || 0) + 1; } return Object.entries(c).map(e => `<span class="chip">${e[0]} <b>${e[1]}</b></span>`).join(''); })()}</div>
      <div class="actions">${mz.les ? '<a class="go" href="#danes">Nazaj na lekcijo</a>' : ''}${mz.missed.length ? `<button type="button" class="go second" data-mz="redo">Ponovi zgrešene (${mz.missed.length})</button>` : ''}<button type="button" class="go second" data-mz="all">Vadi vse napake (naključno)</button></div></section>`;
  else if (!n) body = `<section class="panel"><p>${mz.f === 'due' ? 'Za danes si vse ponovil. Naslednje pridejo po razmiku.' : 'V tej skupini še ni pozicij. Analiziraj več partij v zavihku Partije.'}</p><div class="actions"><button type="button" class="go second" data-mz="all">Vadi vse pozicije (naključno)</button></div></section>`;
  else body = `<section class="panel one"><div class="row"><h2>Pozicija ${mz.idx + 1} od ${n}</h2><span class="min">${m.opp ? esc(m.opp) + ' · ' : ''}${m.moveNo}. poteza${m.loss ? ` · −${m.loss} %` : ''}</span></div>
      <div class="bar"><i style="width:${Math.round(100 * mz.idx / n)}%"></i></div>
      <div class="puzzle" data-id="${esc(m.id)}"></div>
      <div class="pznav"><button type="button" class="go second" data-mz="prev" ${mz.idx ? '' : 'disabled'}>Prejšnja</button><button type="button" class="go" data-mz="next">Naslednja</button></div>
      <div class="actions">${m.gurl && S.gan?.[m.gurl]?.moves && live.games.some(x => x.url === m.gurl) ? `<button type="button" class="mini" data-goto="${esc(m.gurl)}" data-ply="${m.ply}">Odpri partijo na tej potezi</button>` : ''}<button type="button" class="mini" data-mz="del" data-id="${esc(m.id)}">Izbriši to napako</button></div><small class="kbd">Tipke: N naslednja, H namig, R rešitev, Z zakaj.</small></section>`;
  const all = S.mistakes.slice().sort((a, b) => (a.due || '') < (b.due || '') ? -1 : 1);
  return `${head}${body}
    ${S.mistakes.length ? fold('mzset', 'Izberi vrsto in dolžino vadbe', `<div class="pick filt" role="group" aria-label="Vrsta pozicij">${MZF.map(x => `<button type="button" data-mzf="${x[0]}" aria-pressed="${mz.f === x[0]}">${x[1]} <b>${S.mistakes.filter(x[2]).length}</b></button>`).join('')}</div>
    <div class="pick filt" role="group" aria-label="Dolžina vadbe"><span>Naenkrat</span>${[[5, '5'], [10, '10'], [20, '20'], [0, 'vse']].map(x => `<button type="button" data-mzl="${x[0]}" aria-pressed="${(mz.lim || 0) === x[0]}">${x[1]}</button>`).join('')}${mz.g ? `<button type="button" data-mzf="all" aria-pressed="true">Samo partija: ${esc(mz.gname || '')} ✕</button>` : ''}</div><p class="how">Vseh pozicij ${S.mistakes.length}, utrjenih ${mastered}. Zaporedoma v prvo: ${mz.run}.</p>`) : ''}
    ${all.length ? fold('mzall', `Vse napake (${all.length})`, `<table><thead><tr><th>Odigral</th><th>Vrsta</th><th>Stopnja</th><th>Pride</th></tr></thead><tbody>${all.map(x => `<tr><td>${x.moveNo}. ${esc(x.played)}</td><td>${KIND(x)}</td><td>${x.lvl || 0} / 5</td><td>${esc(x.due || 'danes')}</td></tr>`).join('')}</tbody></table>`) : ''}
    ${fold('mzpgn', 'Analiziraj partijo iz PGN', `<div id="analyzer"></div>`)}`;
}

const secret = (id, val, ph) => `<div class="secret"><input id="${id}" type="password" value="${esc(val)}" placeholder="${ph}" autocomplete="off" spellcheck="false"><button type="button" class="mini" data-show="${id}">Pokaži</button></div>`;
function viewSettings() {
  const sel = (v, cur) => v === String(cur) ? 'selected' : '';
  return `<header class="top"><h1>Nastavitve</h1></header>
    <form id="settings" autocomplete="off">
    <section class="panel"><h2>Račun</h2>
      <label for="platform">Kje igraš partije</label>
      <select id="platform"><option value="chesscom" ${sel('chesscom', S.platform)}>chess.com</option><option value="lichess" ${sel('lichess', S.platform)}>Lichess</option></select>
      <label for="user">Uporabniško ime tam</label><div class="secret"><input id="user" value="${esc(S.user)}" placeholder="npr. blaz05" inputmode="text" autocapitalize="off"><button type="button" class="mini" data-check="user">Preveri</button></div><p class="msg" id="ckUser"></p>
      <label for="manualRating">Rating, če uporabniškega imena ni (rapid)</label><input id="manualRating" type="number" min="100" max="2800" value="${esc(S.manualRating)}">
      <label for="liUser">Lichess uporabniško ime za naloge</label><input id="liUser" value="${esc(S.liUser)}" placeholder="${esc(CFG.lichessUser || 'neobvezno')}" autocapitalize="off">
      <label for="liToken">Lichess žeton (tempo in teme nalog)</label>${secret('liToken', S.liToken, 'lip_…')}<div class="actions"><button type="button" class="mini" data-check="li">Preveri žeton</button><a class="mini" href="https://lichess.org/account/oauth/token/create?scopes[]=puzzle:read&description=Sah+2000" target="_blank" rel="noopener">Ustvari žeton</a></div><p class="msg" id="ckLi"></p>
    </section>
    <section class="panel"><h2>Trening</h2>
      <label for="minutes">Privzeto minut za lekcijo</label>
      <select id="minutes">${[10, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${sel(String(m), S.minutes)}>${m} min</option>`).join('')}</select>
      <label for="cap">Največ nalog na dan (trener opozori, ko jih je preveč)</label>
      <select id="cap">${[15, 20, 25, 30, 40, 50].map(m => `<option value="${m}" ${sel(String(m), +S.cap || 25)}>${m}</option>`).join('')}</select>
      <label for="pgoal">Dnevni cilj vadbe pozicij iz partij</label>
      <select id="pgoal">${[5, 10, 15, 20, 30].map(m => `<option value="${m}" ${sel(String(m), +S.pgoal || 10)}>${m}</option>`).join('')}</select>
      <label for="depth">Analiza partij</label>
      <select id="depth"><option value="10" ${sel('10', S.depth || 11)}>hitra</option><option value="11" ${sel('11', S.depth || 11)}>običajna</option><option value="13" ${sel('13', S.depth || 11)}>natančna (počasnejša)</option></select>
      <label for="autoAn">Novo partijo analiziraj samodejno</label>
      <select id="autoAn"><option value="1" ${sel('1', S.autoAn === false ? 0 : 1)}>da</option><option value="0" ${sel('0', S.autoAn === false ? 0 : 1)}>ne</option></select>
    </section>
    <section class="panel"><h2>AI trener</h2>
      <label for="gemKey">Gemini API ključ</label>${secret('gemKey', S.gemKey, 'AIza…')}
      <label for="gemModel">Gemini model</label><input id="gemModel" value="${esc(S.gemModel)}" autocapitalize="off">
      <div class="actions"><button type="button" class="mini" data-check="gem">Preveri ključ</button><a class="mini" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Ustvari ključ</a></div><p class="msg" id="ckGem"></p>
      <small>Ključi in žetoni ostanejo samo v tem brskalniku.</small>
    </section>
    <section class="panel"><h2>Videz in zvok</h2>
      <label for="look">Videz</label><select id="look"><option value="dark" ${sel('dark', S.look || 'dark')}>temen</option><option value="light" ${sel('light', S.look || 'dark')}>svetel</option></select>
      <label for="theme">Šahovnica</label><select id="theme">${THEMES.map(t => `<option value="${t[0]}" ${sel(t[0], S.theme || 'green')}>${t[1]}</option>`).join('')}</select>
      <label for="sound">Zvok potez</label><select id="sound"><option value="1" ${sel('1', S.sound === false ? 0 : 1)}>vklopljen</option><option value="0" ${sel('0', S.sound === false ? 0 : 1)}>izklopljen</option></select>
    
      <label for="coords">Oznake polj na šahovnici (a–h, 1–8)</label><select id="coords"><option value="1" ${sel('1', S.coords === false ? 0 : 1)}>prikazane</option><option value="0" ${sel('0', S.coords === false ? 0 : 1)}>skrite</option></select>
      <label for="haptic">Vibriranje ob napaki in koncu časa</label><select id="haptic"><option value="1" ${sel('1', S.haptic === false ? 0 : 1)}>vklopljeno</option><option value="0" ${sel('0', S.haptic === false ? 0 : 1)}>izklopljeno</option></select>
      <label for="calm">Animacije</label><select id="calm"><option value="0" ${sel('0', S.calm ? 1 : 0)}>vklopljene</option><option value="1" ${sel('1', S.calm ? 1 : 0)}>izklopljene (mirnejši zaslon)</option></select>
    </section>
    <div class="dock"><button class="go" type="submit">Shrani nastavitve</button></div>
    </form>
    <section class="panel"><h2>Obvestila</h2>
      <p>Obvestilo za šah pride iz StudyLocka ob začetku bloka »Šah« in odpre to aplikacijo. Gumb spodaj je za ročni preizkus obvestil iz te aplikacije.</p>
      <div class="actions"><button class="go second" id="pushOn" type="button">Vklopi obvestila na tej napravi</button></div>
      <div id="pushOut"></div>
    </section>
    <section class="panel"><h2>Podatki in naprave</h2>
      <p>Nastavitve, napake in analize so shranjene samo na tej napravi. S kodo jih preneseš na drugo. Zasedeno: ${Math.round(JSON.stringify(S).length / 1024)} kB od približno 5000 kB.</p>
      <div class="actions"><button type="button" class="go second" id="bkExport">Kopiraj varnostno kodo</button><button type="button" class="go second" id="bkImportBtn">Uvozi kodo</button></div>
      <textarea id="bkIn" rows="3" placeholder="Sem prilepi kodo z druge naprave" hidden></textarea>
      <div class="actions"><button type="button" class="go second" id="bkImport" hidden>Uvozi in zamenjaj podatke</button><button type="button" class="mini" id="wipe">Izbriši vse podatke na tej napravi</button></div>
      <p class="msg" id="bkMsg"></p>
    </section>
    <section class="panel"><h2>Aplikacija</h2>
      <p>Različica ${VERSION}.${live.at ? ` Podatki osveženi ob ${new Date(live.at).toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' })}.` : ''}</p>
      <div class="actions"><button type="button" class="go second" id="updNow">Preveri posodobitev</button><button type="button" class="go second" id="shareApp">Deli aplikacijo</button><button type="button" class="go second" id="install" hidden>Namesti na domači zaslon</button></div>
      <small class="kbd">Tipke na računalniku: 1–5 zavihki, ? pomoč. V pregledu partije ← → poteze. V vadbi N naslednja, H namig, R rešitev, Z zakaj.</small>
    </section>`;
}

/* ---------- šahovnica ---------- */
const KIND = m => (m.mate ? 'Zamujen mat' : m.cls === 'miss' ? 'Zamujena priložnost' : m.cls === 'blunder' ? 'Groba napaka' : m.cls === 'mistake' ? 'Napaka' : m.cls === 'inacc' ? 'Nenatančnost' : 'Napaka');
async function mountPuzzle(el, m, onSolved) {
  const B = await import('./board.js');
  // varianta: tvoje poteze so na sodih mestih (0, 2, 4), vmes odgovarja nasprotnik; največ 3 tvoje poteze
  const steps = B.lineFens(m.fen, m.pv && m.pv.length ? m.pv.slice(0, 5) : [m.best]);
  const mineN = Math.max(1, Math.ceil(steps.length / 2));
  el.innerHTML = `<div class="cgb"></div>
    <p class="how"><b>${KIND(m)}.</b> ${m.color === 'w' ? 'Beli' : 'Črni'} na potezi. Odigral si <b>${esc(m.played)}</b>. ${m.mate ? 'Tu je bil forsiran mat: najdi ga.' : mineN > 1 ? `Najdi najboljše nadaljevanje (${mineN} ${mineN === 2 ? 'tvoji potezi' : 'tvoje poteze'}).` : 'Najdi boljšo potezo.'}</p>
    <p class="msg"></p>
    <div class="actions pzact"><button type="button" class="go second" data-a="hint">Namig</button><button type="button" class="go second" data-a="show">Pokaži rešitev</button><button type="button" class="go second" data-a="why">Zakaj?</button>
    ${S.gemKey ? '<button type="button" class="go second" data-a="ai">AI razlaga</button>' : ''}</div><div class="ai"></div>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: m.fen, orientation: m.color === 'b' ? 'black' : 'white' });
  const say = h => { el.querySelector('.msg').innerHTML = h; };
  softSwap(el.querySelector('.msg'), el.querySelector('.ai'));
  let missed = false, shown = false, k = 0, fen = m.fen, busy = false;
  const miss = () => { if (!missed) { missed = true; Object.assign(m, P.mistakeAnswered(m, false, todayIso())); save(); } };
  const solved = (txt) => { shown = true; if (!missed) Object.assign(m, P.mistakeAnswered(m, true, todayIso())); m.seen = Date.now(); save(); say(`<span class="cls best">${txt}</span> ${missed ? 'Ker ni šlo v prvo, pride spet jutri.' : `Spet pride ${m.due}.`}`); tick('good'); if (onSolved) onSolved(!missed); };
  const onMove = async (orig, dest) => {
    if (busy || shown) return; busy = true;
    const uci = B.toUci(fen, orig, dest), exp = steps[k];
    if (exp && uci.slice(0, 4) === exp.last.join('')) {
      const last = k + 2 >= steps.length || !steps[k + 1];
      B.show(cg, exp.fen, { last: exp.last, shapes: [B.badge(dest, '✓', '#2e9e5b')] }); tick(exp.san.includes('x')); feedback(el.querySelector('.cgb'), true);
      if (last) solved(`Pravilno: <b>${esc(steps.filter((x, i) => i % 2 === 0 && i <= k).map(x => x.san).join(', '))}</b>.`);
      else { say(`<span class="cls best">Pravilno: <b>${esc(exp.san)}</b>.</span> Nasprotnik odgovori, potem si spet ti.`);
        const rep = steps[k + 1]; await new Promise(r => setTimeout(r, 650));
        if (!el.isConnected) return; fen = rep.fen; k += 2; B.show(cg, fen, { last: rep.last, move: onMove }); tick(rep.san.includes('x')); say(`Nasprotnik je odigral <b>${esc(rep.san)}</b>. Najdi naslednjo potezo (${k / 2 + 1}. od ${mineN}).`); }
    } else {
      // druga poteza je lahko tudi dobra: preveri z računalnikom
      say('Preverjam tvojo potezo…');
      let ok = false, san = ''; try { const A = await import('./analyze.js'), r = await A.tryMove(fen, uci, 11); ok = !BAD.includes(r.cls); san = r.san; if (ok) B.show(cg, r.fen, { last: [orig, dest], shapes: [B.badge(dest, '✓', '#2e9e5b')] }); } catch (e) { ok = false; }
      if (ok) solved(`Tudi <b>${esc(san)}</b> je dobra poteza${exp ? ` (računalnik bi igral ${esc(exp.san)})` : ''}.`);
      else { miss(); B.show(cg, cg.getFen(), { last: [orig, dest], shapes: [B.arrow(uci, 'red'), B.badge(dest, '✗', '#c8342b')] }); say('<span class="cls blunder">To ni dobra poteza.</span> Poskusi še enkrat.'); vib(30); tick('bad'); feedback(el.querySelector('.cgb'), false);
        setTimeout(() => { if (!shown && el.isConnected) B.show(cg, fen, { move: onMove }); }, 900); }
    }
    busy = false;
  };
  B.show(cg, m.fen, { move: onMove });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, exp = steps[k];
    if (a === 'hint' && !shown && exp) { miss(); B.show(cg, fen, { shapes: [B.badge(exp.last[0], '?', '#3b82f6')], move: onMove }); say('Namig: premakni označeno figuro. Ker si rabil namig, pride pozicija spet jutri.'); }
    else if (a === 'show' && exp) {
      shown = true; miss();
      const rest = steps.slice(k).map(x => x.san).join(' ');
      B.show(cg, fen, { shapes: [B.arrow(exp.last.join(''), 'green')] });
      say(`Rešitev: <b>${esc(rest)}</b> (zelena puščica je prva poteza). Pozicija pride spet jutri.`);
    } else if (a === 'why') { const X = await import('./explain.js'), out = el.querySelector('.ai'); const good = X.whyBest(m.fen, m.bestUci, m.pv), bad = X.whyBad(m.fen, (() => { try { const c = new B.ChessLib(m.fen), mv = c.move(m.played); return mv.from + mv.to + (mv.promotion || ''); } catch (err) { return ''; } })());
      if (!shown) miss();
      out.innerHTML = `<b>Zakaj je ${esc(m.best)} najboljša</b><ul>${good.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${bad.length ? `<b>Kaj je narobe z ${esc(m.played)}</b><ul>${bad.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`; }
    else if (a === 'ai') {
      const out = el.querySelector('.ai'); out.textContent = 'AI razmišlja…';
      try { out.innerHTML = md(await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Odgovori v slovenščini, največ 5 kratkih stavkov, brez uvoda in brez markdowna. Pozicija (FEN): ${m.fen}. Igralec z ratingom ${rating()} je odigral ${m.played}. Stockfish pravi, da je najboljša ${m.best}${m.pv ? ' z nadaljevanjem ' + m.pv.join(' ') : ''}. Razloži idejo najboljše poteze in kateri vzorec naj si igralec zapomni. Ne izmišljuj si drugih variant, drži se podane.`)); }
      catch (err) { out.textContent = err.message; }
    }
  });
}

// Partije: aplikacija jih prebere s chess.com ali Lichessa, zadnjo analizira sama, ostale na dotik.
const anState = {}; let openGame = '';
const pl = (n, f) => f[n % 100 === 1 ? 0 : n % 100 === 2 ? 1 : n % 100 === 3 || n % 100 === 4 ? 2 : 3];
const plNap = n => pl(n, ['napaka', 'napaki', 'napake', 'napak']);
const resName = g => g.result === 'win' ? 'Zmaga' : g.result === 'loss' ? 'Poraz' : 'Remi';
const howName = g => g.result === 'loss' ? ({ timeout: 'izgubil na čas', checkmated: 'mat', resigned: 'predal', abandoned: 'zapustil partijo' }[g.how] || '') : g.result === 'win' ? ({ timeout: 'nasprotniku je zmanjkalo časa', checkmated: 'matiral si', resigned: 'nasprotnik je predal' }[g.how] || '') : ({ stalemate: 'pat', repetition: 'ponovitev pozicije', agreed: 'dogovor', insufficient: 'premalo materiala', '50move': 'pravilo 50 potez', timevsinsufficient: 'čas proti premalo materiala' }[g.how] || '');
function gameSummary(g, found) {
  const a0 = S.gan?.[g.url];
  const extra = a0?.moves ? (() => { const x = gameInsights(g, a0); return (x.badTimed >= 2 && x.fast * 2 >= x.badTimed ? ` ${x.fast} od ${x.badTimed} napak si odigral v manj kot 5 s: igraš prehitro.` : ''); })() : '';
  const how = g.result === 'loss' && g.how === 'timeout' ? ' Izgubil si na čas: v otvoritvi porabi največ 2 minuti in igraj tempo z dodatkom.' : '';
  const stale = g.result === 'draw' && g.how === 'stalemate' && a0?.moves?.length > 1 && (g.color === 'w' ? 1 : -1) * a0.moves[a0.moves.length - 2].cp > 300 ? 'Dobljeno pozicijo si spustil v pat. ' : '';
  if (!found.length) return stale + 'Brez večjih napak s tvoje strani.' + extra + how;
  const ph = m => m.moveNo <= 12 ? 'v otvoritvi' : m.moveNo <= 35 ? 'v središčnici' : 'v končnici';
  const cnt = {}; for (const m of (a0?.moves ? a0.moves.filter(m => m.c === g.color && ['mistake', 'miss', 'blunder'].includes(m.cls)).map(m => ({ moveNo: m.n })) : found).concat(found.slice(0, 1))) cnt[ph(m)] = (cnt[ph(m)] || 0) + 1;
  const where = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], big = found.slice().sort((a, b) => b.loss - a.loss)[0];
  const nb = a0 ? badN(g, a0) || found.length : found.length;
  return `${stale}${nb} ${pl(nb, ['večja napaka', 'večji napaki', 'večje napake', 'večjih napak'])}, največ ${where}. Najdražja: ${big.moveNo}. poteza ${big.played}, ki te je stala ${big.loss} % možnosti za zmago.` + extra + how;
}
async function analyzeGame(g) {
  if (anState[g.url]?.status === 'run') return;
  anState[g.url] = { status: 'run', msg: 'Nalagam računalnik…' };
  const say = (t, pct) => { const st = anState[g.url]; st.msg = t; if (pct != null) st.pct = pct;
    document.querySelectorAll(`[data-ga="${CSS.escape(g.url)}"]`).forEach(m => { m.textContent = t; });
    document.querySelectorAll(`[data-gabar="${CSS.escape(g.url)}"] i`).forEach(b => { b.style.width = (st.pct || 0) + '%'; }); };
  try {
    const A = await import('./analyze.js');
    const rv = await A.reviewGame(g.pgn, g.color, { depth: +S.depth || 11, onProgress: (i, n, f) => (f === 'prvi pregled' ? say(`Računalnik analizira potezo ${i} od ${n}…`, Math.round(88 * i / n)) : say(`Globlje preverjam tvoje ključne poteze (${i} od ${n})…`, 88 + Math.round(12 * i / n))) });
    const found = rv.found;
    // v vadbo gredo vse tvoje slabe poteze te partije (grobe napake, napake, zamujene priložnosti, zamujeni mati, večje nenatančnosti), z variantami
    for (const f of (rv.all && rv.all.length ? rv.all : found)) { f.id = `${f.fen}|${f.played}`; const old = S.mistakes.find(x => x.id === f.id); if (old) Object.assign(old, { cls: f.cls, pv: f.pv, mate: f.mate, gurl: g.url, opp: g.oppName }); else S.mistakes.push({ ...f, gurl: g.url, opp: g.oppName, added: Date.now() }); }
    for (const f of found) f.id = `${f.fen}|${f.played}`;
    S.mistakes = S.mistakes.slice(-160);
    S.gan = S.gan || {}; S.gan[g.url] = { v: 2, found, moves: rv.moves, accW: rv.accW, accB: rv.accB, bookN: rv.bookN, bookTitle: rv.bookTitle, at: Date.now() }; officialAcc(g);
    const keys = Object.keys(S.gan).sort((a, b) => S.gan[b].at - S.gan[a].at); for (const k of keys.slice(40)) delete S.gan[k];
    S.lastAnalyzed = g.url; save(); anState[g.url] = { status: 'done', msg: '' };
  } catch (err) { anState[g.url] = { status: 'err', msg: 'Analiza ni uspela: ' + err.message }; }
  if (['danes', 'partije', ''].includes(location.hash.slice(1)) && !(busyView() && openGame !== g.url)) render();
}
// Uradna natančnost chess.com (objavi jo šele, ko partijo tam pregledaš) ima prednost pred lastnim izračunom.
function officialAcc(g) { const a = S.gan?.[g.url]; if (!a || !g.acc || g.acc.w == null) return false; if (a.off && a.accW === Math.round(g.acc.w) && a.accB === Math.round(g.acc.b)) return false; a.accW = Math.round(g.acc.w); a.accB = Math.round(g.acc.b); a.off = 1; return true; }
// Vse partije zadnjih 7 dni (največ 6) analizira sama, eno za drugo, najnovejšo najprej; analize stare različice naredi na novo.
let autoRun = false;
async function autoAnalyze() {
  if (autoRun || allQueue) return; autoRun = true;
  const next = () => live.games.filter(g => g.pgn && g.when > Date.now() - 7 * 86400000).slice(0, 6).find(g => !(S.gan?.[g.url]?.moves && S.gan[g.url].v >= 2) && !anState[g.url] && openGame !== g.url);
  try { for (let g; !document.hidden && (g = next());) await analyzeGame(g); } finally { autoRun = false; }
}
const badN = (g, a) => (a.moves ? a.moves.filter(m => m.c === g.color && ['mistake', 'miss', 'blunder'].includes(m.cls)).length : a.found.length);
function gameCardHtml() {
  if (!S.user) return `<p class="note">Da aplikacija vidi in analizira tvoje partije, <a href="#partije">vpiši uporabniško ime s chess.com</a>.</p>`;
  const g = live.games.find(x => x.pgn); if (!g || g.when < Date.now() - 3 * 86400000) return '';
  const a = S.gan?.[g.url], st = anState[g.url];
  return `<a class="gamecard ${g.result}" href="#partije"><b>${resName(g)} proti ${esc(g.oppName)}${a?.accW != null ? ` · natančnost ${g.color === 'w' ? a.accW : a.accB} %` : ''}</b>${a ? `<span>${esc(gameSummary(g, a.found))}</span>` : `<span data-ga="${esc(g.url)}">${esc(st?.msg || 'Analiziram…')}</span><div class="bar" data-gabar="${esc(g.url)}"><i style="width:${st?.pct || 0}%"></i></div>`}<i>${a ? 'Odpri pregled partije ›' : 'Analiza teče …'}</i></a>`;
}
const PGN_FOLD = () => fold('pgn', 'Partije ni na seznamu? Prilepi PGN', `<p class="how">Partije proti računalniku ali z drugega računa: na chess.com odpri partijo, Share → PGN → Copy, in prilepi sem.</p><div id="analyzer"></div>`);
function openReview() {
  const g = live.games.find(x => x.url === openGame), a = S.gan?.[openGame]; if (!g || !a?.moves || document.querySelector('#sheet')) { if (!document.querySelector('#sheet')) openGame = ''; return; }
  const el = openSheet(`${resName(g)} proti ${g.oppName}`, 'gp'); el.dataset.gp = g.url; mountReview(el, g, a);
}
let gf = { res: 'all', more: false, sort: 'new', col: 'all' };
function ratingDelta(g) { const older = live.games.slice(live.games.indexOf(g) + 1).find(x => x.timeClass === g.timeClass && x.myRating); return older && g.myRating ? g.myRating - older.myRating : null; }
function viewGames() {
  if (!S.user) return `<header class="top"><h1>Partije</h1><p>Vpiši, kje igraš, in aplikacija bo vsako odigrano partijo sama prebrala in analizirala.</p></header>
    <form class="panel" id="quickUser" autocomplete="off"><label for="quPlatform">Kje igraš</label><select id="quPlatform"><option value="chesscom">chess.com</option><option value="lichess">Lichess</option></select>
    <label for="quUser">Uporabniško ime tam</label><input id="quUser" placeholder="točno tako, kot je v profilu" autocapitalize="off">
    <div class="actions"><button class="go" type="submit">Shrani in preberi partije</button></div></form>`;
  const all = live.games.filter(g => g.pgn);
  if (!all.length) return `<header class="top"><h1>Partije</h1><p>${live.loading ? 'Berem partije…' : `Za uporabnika »${esc(S.user)}« ni najdenih partij v zadnjih dveh mesecih. Partije proti računalniku (botom) chess.com ne objavi, zato jih prilepi spodaj.`}</p></header><div class="actions"><button type="button" class="go second" id="fbRefresh">Osveži</button></div>${PGN_FOLD()}`;
  const isAn = g => !!S.gan?.[g.url]?.moves;
  const flt = g => (gf.col === 'all' || g.color === gf.col) && (gf.res === 'all' || (gf.res === 'todo' ? !isAn(g) : g.result === gf.res));
  const myAcc = g => (isAn(g) ? (g.color === 'w' ? S.gan[g.url].accW : S.gan[g.url].accB) : null);
  const shown = all.filter(flt);
  if (gf.sort === 'acc') shown.sort((a, b) => (myAcc(a) ?? 999) - (myAcc(b) ?? 999)); else if (gf.sort === 'err') shown.sort((a, b) => (S.gan?.[b.url]?.found?.length ?? -1) - (S.gan?.[a.url]?.found?.length ?? -1));
  const games = shown.slice(0, gf.more ? 30 : 10);
  const losses = shown.filter(g => g.result === 'loss'), lr = k => losses.filter(g => g.how === k).length;
  const pf = X.perf(shown), bestWin = shown.filter(g => g.result === 'win' && g.oppRating).sort((a, b) => b.oppRating - a.oppRating)[0];
  const sw = X.score(shown.filter(g => g.color === 'w')), sb = X.score(shown.filter(g => g.color === 'b'));
  const w = shown.filter(g => g.result === 'win').length, l = shown.filter(g => g.result === 'loss').length, accs = shown.filter(isAn).map(g => (g.color === 'w' ? S.gan[g.url].accW : S.gan[g.url].accB)).filter(v => v != null);
  const chip = (k, t, c) => `<button type="button" data-gf="${k}" aria-pressed="${gf.res === k}">${t} <b>${c}</b></button>`;
  const todo = all.filter(g => !isAn(g)).length;
  let lastDay = '';
  const many = all.length > 6;
  return `<header class="top"><div class="row"><h1>Partije</h1><button type="button" class="mini" id="fbRefresh">Osveži</button></div>
      ${live.missing ? `<p class="note">chess.com pravi, da si igral ob ${new Date(live.missing).toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' })}, te partije pa še ni objavil. Vsako minuto poskusim znova.</p>` : ''}${live.gerr ? `<p class="err">${esc(live.gerr)}</p>` : ''}
      <p class="statline"><b>${w}</b> ${pl(w, ['zmaga', 'zmagi', 'zmage', 'zmag'])} · <b>${l}</b> ${pl(l, ['poraz', 'poraza', 'porazi', 'porazov'])} · <b>${shown.length - w - l}</b> ${pl(shown.length - w - l, ['remi', 'remija', 'remiji', 'remijev'])}${accs.length ? ` · povprečna natančnost <b>${Math.round(accs.reduce((a, b) => a + b, 0) / accs.length)} %</b>` : ''}</p>
      ${many ? `<div class="pick filt" role="group" aria-label="Filter partij">${chip('all', 'Vse', all.length)}${chip('win', 'Zmage', all.filter(g => g.result === 'win').length)}${chip('loss', 'Porazi', all.filter(g => g.result === 'loss').length)}${chip('draw', 'Remiji', all.filter(g => g.result === 'draw').length)}${chip('todo', 'Neanalizirane', todo)}</div>
      <div class="pick filt" role="group" aria-label="Barva in razvrstitev">${[['all', 'Obe barvi'], ['w', 'Beli'], ['b', 'Črni']].map(x => `<button type="button" data-gcol="${x[0]}" aria-pressed="${gf.col === x[0]}">${x[1]}</button>`).join('')}<select id="gsort" aria-label="Razvrsti"><option value="new" ${gf.sort === 'new' ? 'selected' : ''}>Najnovejše</option><option value="acc" ${gf.sort === 'acc' ? 'selected' : ''}>Najslabša natančnost</option><option value="err" ${gf.sort === 'err' ? 'selected' : ''}>Največ napak</option></select></div><input id="gq" type="search" placeholder="Išči nasprotnika ali otvoritev" aria-label="Išči partije" autocapitalize="off">` : ''}
      ${many || todo ? `<div class="actions anall">${todo ? `<button type="button" class="go second" id="anAll">${allQueue ? `Analiziram ${allQueue.done + 1} od ${allQueue.total} · Prekliči` : `Analiziraj vse neanalizirane (${Math.min(todo, 8)})`}</button>` : ''}</div>` : ''}</header>
    <ol class="blocks one glist">${games.map(g => {
      const a = S.gan?.[g.url], st = anState[g.url], day = relDay(g.when), dh = gf.sort === 'new' && day !== lastDay ? `<li class="dayh">${day}</li>` : ''; lastDay = day;
      const acc = a?.moves ? (g.color === 'w' ? a.accW : a.accB) : null, dl = ratingDelta(g), tc = fmtTc(/\[TimeControl "([^"]+)"\]/.exec(g.pgn)?.[1], g.timeClass);
      const oppUrl = S.platform === 'lichess' ? `https://lichess.org/@/${encodeURIComponent(g.oppName)}` : `https://www.chess.com/member/${encodeURIComponent(g.oppName)}`;
      return `${dh}<li class="block game ${g.result}" data-search="${esc((g.oppName + ' ' + g.opening).toLowerCase())}">
        <div class="grow"><span class="rb ${g.result}" title="${resName(g)}">${g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}</span>
          <div class="gmain"><b>${esc(g.oppName)}${g.oppRating ? ` <small>(${g.oppRating})</small>` : ''}</b><span>${esc(g.opening)}</span><span>${g.color === 'w' ? 'beli' : 'črni'} · ${esc(tc)}${howName(g) ? ' · ' + howName(g) : ''}${g.myRating ? ` · ${g.myRating}${dl ? ` <em class="${dl > 0 ? 'up' : 'down'}">${dl > 0 ? '+' : ''}${dl}</em>` : ''}` : ''}</span></div>
          <span class="gacc">${acc != null ? `<b class="accb ${acc >= 75 ? 'hi' : acc >= 55 ? 'mid' : 'lo'}">${acc} %</b>` : ''}${a?.found ? (n => `<i class="gerr${n ? '' : ' zero'}">${n} ${plNap(n)}</i>`)(badN(g, a)) : ''}</span></div>
        ${a ? `<p class="gsum">${esc(gameSummary(g, a.found))}</p>` : st?.status === 'run' ? `<p class="msg" data-ga="${esc(g.url)}">${esc(st.msg)}</p><div class="bar" data-gabar="${esc(g.url)}"><i style="width:${st.pct || 0}%"></i></div>` : st?.msg ? `<p class="msg">${esc(st.msg)}</p>` : ''}
        <div class="gbtn">${a?.moves ? `<button type="button" class="go" data-open="${esc(g.url)}">Pregled partije</button>` : `<button type="button" class="go" data-an="${esc(g.url)}" ${st?.status === 'run' ? 'disabled' : ''}>${st?.status === 'run' ? 'Analiza teče …' : a ? 'Analiziraj znova' : 'Analiziraj'}</button>`}
          <details class="gmore"><summary aria-label="Več možnosti">⋯</summary><div><a href="${esc(g.url)}" target="_blank" rel="noopener">Odpri partijo na ${S.platform === 'lichess' ? 'Lichessu' : 'chess.com'}</a><a href="${oppUrl}" target="_blank" rel="noopener">Profil nasprotnika</a>${a ? `<button type="button" data-copy="${esc(g.url)}">Kopiraj povzetek</button>` : ''}<button type="button" data-pgn="${esc(g.url)}">Kopiraj PGN</button>${a?.moves ? `<button type="button" data-an="${esc(g.url)}">Analiziraj znova</button>` : ''}${a && S.gemKey ? `<button type="button" data-ai="${esc(g.url)}">AI povzetek partije</button>` : ''}</div></details></div>
        <div class="ai" data-aiout="${esc(g.url)}">${a?.ai ? md(a.ai) : ''}</div>
</li>`; }).join('')}</ol>
    ${shown.length > games.length ? `<div class="actions"><button type="button" class="go second" id="gMore">Pokaži več (${shown.length - games.length})</button></div>` : ''}
    ${!shown.length ? '<p class="note">Za ta filter ni partij.</p>' : ''}${fold('gstat', 'Statistika partij', `<p class="forma"><span>Forma</span>${X.formDots(all)}</p><p class="statline sub">${sw != null ? `Z belimi <b>${sw} %</b> točk` : ''}${sb != null ? `${sw != null ? ' · ' : ''}s črnimi <b>${sb} %</b>` : ''}${pf ? ` · nasprotniki povprečno <b>${pf.avg}</b> · igraš kot <b>${pf.perf}</b>` : ''}${losses.length ? ` · porazi: mat <b>${lr('checkmated')}</b>, čas <b>${lr('timeout')}</b>, predaja <b>${lr('resigned')}</b>` : ''}${bestWin ? ` · najboljša zmaga: <b>${esc(bestWin.oppName)} (${bestWin.oppRating})</b>` : ''}</p>`)}${PGN_FOLD()}`;
}
const CLS_ORDER = ['brill', 'best', 'great', 'good', 'book', 'inacc', 'mistake', 'miss', 'blunder'];
const CLS_NAME = { brill: 'Briljantna', book: 'Po teoriji', best: 'Najboljša', great: 'Odlična', good: 'Dobra', inacc: 'Nenatančnost', mistake: 'Napaka', miss: 'Zamujena priložnost', blunder: 'Groba napaka' };
const CLS_MARK = { brill: ['!!', '#14a3a8'], best: ['★', '#2e9e5b'], great: ['✓✓', '#5a9e3a'], inacc: ['?!', '#c9a400'], mistake: ['?', '#e07b12'], miss: ['✗', '#d0569b'], blunder: ['??', '#c8342b'] };
const BAD = ['inacc', 'mistake', 'miss', 'blunder'];
const accOf = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
const avgAcc = ms => { const x = ms.filter(m => m.cls !== 'book'); return x.length ? Math.round(x.reduce((a, m) => a + accOf(m.loss), 0) / x.length) : null; };
const phaseOf = m => (m.n <= 12 ? 'o' : m.n <= 35 ? 'm' : 'e');
// Povzetek ene analizirane partije: natančnost po fazah, čas pri napakah.
function gameInsights(g, a) {
  const mine = a.moves.filter(m => m.c === g.color), bad = mine.filter(m => BAD.includes(m.cls) && m.cls !== 'inacc');
  const ph = {}; for (const k of ['o', 'm', 'e']) ph[k] = avgAcc(mine.filter(m => phaseOf(m) === k));
  const timed = mine.filter(m => m.t != null), badT = bad.filter(m => m.t != null);
  const avgT = x => x.length ? Math.round(x.reduce((s, m) => s + m.t, 0) / x.length) : null;
  return { acc: g.color === 'w' ? a.accW : a.accB, opp: g.color === 'w' ? a.accB : a.accW, ph, bad: bad.length, fast: badT.filter(m => m.t < 5).length, badTimed: badT.length, tBad: avgT(badT), tAll: avgT(timed) };
}
let audioCtx = null;
function tick(kind) { // true = jemanje, false = poteza, 'check' | 'good' | 'bad'
  if (S.sound === false) return;
  const seq = kind === 'good' ? [[520, 0], [780, 0.09]] : kind === 'bad' ? [[160, 0], [115, 0.1]] : kind === 'check' ? [[430, 0], [430, 0.08]] : [[kind === true ? 190 : 300, 0]];
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    for (const [f, d] of seq) { const o = audioCtx.createOscillator(), gn = audioCtx.createGain(), t = audioCtx.currentTime + d;
      o.type = 'triangle'; o.frequency.value = f; gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.12, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(gn).connect(audioCtx.destination); o.start(t); o.stop(t + 0.1); }
  } catch (e) { /* brez zvoka */ }
}
const rvPos = {}; let rvKey = null;
addEventListener('keydown', e => { if (rvKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) rvKey(e); });
const PIECE = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
const THEMES = [['green', 'zelena'], ['brown', 'rjava'], ['blue', 'modra'], ['gray', 'siva']];
const applyTheme = () => { document.body.dataset.board = THEMES.some(t => t[0] === S.theme) ? S.theme : 'green'; globalThis.SAH_COORDS = S.coords !== false; if (S.calm) document.documentElement.dataset.calm = '1'; else delete document.documentElement.dataset.calm; };
const fmtClk = t => (t >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
// Poteze za prikaz: najboljša poteza z žrtvijo figure v odprti poziciji dobi oznako »Sijajna«.
function reviewMoves(a, B) {
  const M = a.moves.map(m => ({ ...m }));
  M.forEach((m, k) => {
    const after = m.c === 'w' ? m.ww : 100 - m.ww, before = k ? (m.c === 'w' ? M[k - 1].ww : 100 - M[k - 1].ww) : 50;
    if (['best', 'great'].includes(m.cls) && after >= 45 && before <= 92 && B.isSacrifice(m.fb, m.uci)) m.cls = 'brill';
  });
  return M;
}
const CLS_MARK2 = { great: ['✓✓', '#5a9e3a'], good: ['✓', '#7a9a6a'], book: ['T', '#a88a64'] };
const markHtml = k => (CLS_MARK[k] || CLS_MARK2[k] ? `<em class="mk" style="background:${(CLS_MARK[k] || CLS_MARK2[k])[1]}">${(CLS_MARK[k] || CLS_MARK2[k])[0]}</em>` : CLS_MARK[k] ? `<em class="mk" style="background:${CLS_MARK[k][1]}">${CLS_MARK[k][0]}</em>` : '<em class="mk none"></em>');
// Začetni zaslon pregleda: natančnost obeh, število potez po razredih, gumb za začetek.
function reviewStart(el, g, a, B) {
  const M = reviewMoves(a, B), mine = M.filter(m => m.c === g.color), opp = M.filter(m => m.c !== g.color), cnt = (arr, k) => arr.filter(m => m.cls === k).length;
  const ins = gameInsights(g, a), errs = mine.filter(m => BAD.includes(m.cls)).length;
  const phName = { o: 'Otvoritev', m: 'Središčnica', e: 'Končnica' }, phVals = ['o', 'm', 'e'].filter(k => ins.ph[k] != null);
  const ex = X.gameExtras(M, g.color), km = X.keyMoments(M), est = X.estRating(ins.acc);
  const others = live.games.filter(x => x.url !== g.url && S.gan?.[x.url]?.moves).map(x => (x.color === 'w' ? S.gan[x.url].accW : S.gan[x.url].accB)).filter(v => v != null), myAvg = others.length >= 2 ? Math.round(others.reduce((p, q) => p + q, 0) / others.length) : null;
  const nPrac = S.mistakes.filter(x => x.gurl === g.url).length, mv = k => `${k.n}.${k.c === 'b' ? '..' : ''} ${esc(k.san)}`;
  const facts = [`Otvoritev: <b>${esc(a.bookTitle || g.opening)}</b>${a.bookN != null ? ` (po teoriji do ${Math.ceil(a.bookN / 2)}. poteze)` : ''}`, myAvg != null && ins.acc != null ? `Tvoje povprečje je ${myAvg} %: ta partija <b>${ins.acc - myAvg >= 0 ? '+' : ''}${ins.acc - myAvg}</b>` : '', ex.goodRun >= 3 ? `Najdaljši niz dobrih potez: <b>${ex.goodRun}</b>` : '', ex.avgT != null ? `Povprečno <b>${ex.avgT} s</b> na potezo${ex.longest ? `, najdlje ${ex.longest.t} s pri ${ex.longest.n}. ${esc(ex.longest.san)}` : ''}` : ''].filter(Boolean);
  // faze za oba igralca: otvoritev = prvih 10 potez, končnica = ko je na šahovnici največ 12 figur
  const phaseOf = (m, k) => (k < 20 ? 'o' : (m.fa.split(' ')[0].match(/[a-zA-Z]/g) || []).length <= 12 ? 'e' : 'm');
  const phAcc = (col, p) => { const xs = M.filter((m, k) => m.c === col && phaseOf(m, k) === p); return xs.length >= 2 ? Math.round(xs.reduce((q, m) => q + accOf(m.loss || 0), 0) / xs.length) : null; };
  const grade = v => (v == null ? '<em class="mk none">–</em>' : `<em class="mk" title="${v} %" style="background:${v >= 85 ? '#2e9e5b' : v >= 70 ? '#7a9a6a' : v >= 55 ? '#c9a400' : v >= 40 ? '#e07b12' : '#c8342b'}">${v >= 85 ? '★' : v >= 70 ? '✓' : v >= 55 ? '?!' : v >= 40 ? '?' : '??'}</em>`);
  const oc = g.color === 'w' ? 'b' : 'w', phRows = [['o', 'Otvoritev'], ['m', 'Središčnica'], ['e', 'Končnica']].map(p => ({ n: p[1], me: phAcc(g.color, p[0]), op: phAcc(oc, p[0]) })).filter(r => r.me != null || r.op != null);
  const estOpp = X.estRating(ins.opp), ranked = phRows.filter(r => r.me != null).sort((p, q) => q.me - p.me), worst = km.filter(k => k.c === g.color).sort((p, q) => q.loss - p.loss)[0];
  const coachSay = `${resName(g)}${howName(g) ? ' (' + howName(g) + ')' : ''}. ${ranked.length >= 2 ? `Najbolje si igral ${ranked[0].n.toLowerCase().replace(/a$/, 'o')} (${ranked[0].me} %), najslabše ${ranked[ranked.length - 1].n.toLowerCase().replace(/a$/, 'o')} (${ranked[ranked.length - 1].me} %). ` : ''}${worst ? `Najdražja poteza: ${worst.n}.${worst.c === 'b' ? '..' : ''} ${worst.san} (−${worst.loss} %).` : errs ? '' : 'Brez večjih napak.'}`;
  const gpts = M.map((m, k) => `${k + 1},${100 - m.ww}`).join(' '), dots = M.map((m, k) => (BAD.includes(m.cls) && m.cls !== 'inacc' || m.cls === 'brill' ? `<i class="gdot ${m.cls}" style="left:${(100 * (k + 1) / M.length).toFixed(1)}%;top:${100 - m.ww}%"></i>` : '')).join('');
  el.innerHTML = `<div class="rvstart">
    <div class="coachb sum"><span class="cico" aria-hidden="true">♞</span><p class="rvtext">${esc(coachSay)}</p></div>
    <div class="gwrap"><svg class="graph mini" viewBox="0 0 ${M.length} 100" preserveAspectRatio="none" role="img" aria-label="Graf ocene skozi partijo"><rect width="${M.length}" height="100" class="gbg"/><polygon class="garea" points="0,50 ${gpts} ${M.length},100 0,100"/><line x1="0" x2="${M.length}" y1="50" y2="50" class="gmid"/></svg>${dots}</div>
    <div class="accs"><div class="me"><span>${esc(S.user || 'Ti')}</span><b>${ins.acc ?? '–'}</b><i>natančnost</i></div><div><span>${esc(g.oppName || 'Nasprotnik')}</span><b>${ins.opp ?? '–'}</b><i>natančnost</i></div></div>
    <div class="actions"><button type="button" class="go" data-start>${errs ? `Začni pregled (${errs} ${pl(errs, ['poteza', 'potezi', 'poteze', 'potez'])} za popravek)` : 'Začni pregled'}</button></div>
    <table class="clst"><tbody>${CLS_ORDER.map(k => `<tr><td class="num">${cnt(mine, k)}</td><td class="nm cls ${k}">${markHtml(k)}${CLS_NAME[k]}</td><td class="num">${cnt(opp, k)}</td></tr>`).join('')}</tbody></table>
    ${est || estOpp ? `<table class="clst"><tbody><tr><td class="num big">${est ?? '–'}</td><td class="nm">Rating igre</td><td class="num big">${estOpp ?? '–'}</td></tr>${phRows.map(r => `<tr><td class="num">${grade(r.me)}</td><td class="nm">${r.n}</td><td class="num">${grade(r.op)}</td></tr>`).join('')}</tbody></table><small>${a.off ? 'Natančnost je uradna s chess.com. ' : 'Natančnost je izračunana v aplikaciji; ko partijo pregledaš na chess.com, prevzame uradno. '}Rating igre je groba ocena iz natančnosti, ne meritev. Ocene faz: ★ 85 %+, ✓ 70 %+, ?! 55 %+, ? 40 %+, ?? pod 40 %.</small>` : ''}
    ${km.length ? `<div class="kms"><span>Ključni trenutki</span>${km.map(k => `<button type="button" class="mini" data-km="${k.i}"><em class="cls ${k.cls}">${mv(k)}</em> −${k.loss} %</button>`).join('')}${ex.best ? `<button type="button" class="mini" data-km="${ex.best.i}"><em class="cls best">${ex.best.n}. ${esc(ex.best.san)}</em> tvoja najboljša</button>` : ''}</div>` : ''}
    ${`<details class="more"><summary>Več o partiji</summary>`}${facts.length ? `<ul class="rvfacts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>` : ''}
</details>
    <div class="actions"><button type="button" class="go second" data-gshare>Deli</button><a class="go second" href="https://www.chess.com/play/online" target="_blank" rel="noopener">Nova partija</a>${nPrac ? `<button type="button" class="go second" data-gprac>Vadi pozicije te partije (${nPrac})</button>` : ''}</div></div>`;
  el.querySelector('[data-start]').addEventListener('click', () => { rvPos['go:' + g.url] = 1; mountReview(el, g, a); });
  el.querySelectorAll('[data-km]').forEach(b => b.addEventListener('click', () => { rvPos[g.url] = +b.dataset.km; rvPos['go:' + g.url] = 1; mountReview(el, g, a); }));
  el.querySelector('[data-gprac]')?.addEventListener('click', () => { mz = newMz('all', { g: g.url, gname: g.oppName }); location.hash = '#napake'; });
  el.querySelector('[data-gshare]')?.addEventListener('click', async () => { const text = `${coachSay} Natančnost ${ins.acc ?? '–'} % proti ${ins.opp ?? '–'} %.`; try { if (navigator.share) await navigator.share({ title: 'Šah 2000: pregled partije', text, url: g.url }); else { await navigator.clipboard.writeText(`${text} ${g.url}`); toast('Povzetek kopiran.'); } } catch (err) { /* preklicano */ } });
}
const RVI = { first: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14l-10-7z"/></svg>', prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5v14L7 12z"/></svg>', next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l10-7z"/></svg>', last: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l10-7z"/></svg>', play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14l8-7zM12 5v14l8-7z"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' };
// Pregled partije poteza za potezo na živi šahovnici: napake se odprejo kot naloga (klikneš boljšo potezo), trener razloži, graf, ure, material.
async function mountReview(el, g, a) {
  const B = await import('./board.js');
  applyTheme();
  if (!rvPos['go:' + g.url]) { reviewStart(el, g, a, B); return; }
  const M = reviewMoves(a, B), mine = M.filter(m => m.c === g.color), opp = M.filter(m => m.c !== g.color), cnt = (arr, k) => arr.filter(m => m.cls === k).length;
  const ins = gameInsights(g, a), N = M.length, clk = B.clocks(g.pgn, N);
  const errIdx = M.map((m, k) => (m.c === g.color && BAD.includes(m.cls) ? k : -1)).filter(k => k >= 0);
  const fresh = rvPos[g.url] == null;
  let prevI = null, i = rvPos[g.url] ?? (errIdx.length ? errIdx[0] : 0), mode = 'game', busy = false, auto = null, retry = null, lineTimer = null, curFen = M[0].fb;
  const pts = M.map((m, k) => `${k + 1},${100 - m.ww}`).join(' ');
  const rows = CLS_ORDER.map(k => `<tr><td class="cls ${k}">${CLS_NAME[k]}</td><td>${cnt(mine, k)}</td><td>${cnt(opp, k)}</td></tr>`).join('');
  const timeTxt = ins.tAll == null ? 'Ta partija nima zapisanih ur, zato časa ne morem pokazati.' : `Za potezo si porabil povprečno ${ins.tAll} s${ins.tBad != null ? `, za napake ${ins.tBad} s` : ''}.${ins.badTimed ? ` ${ins.fast} od ${ins.badTimed} napak si odigral v manj kot 5 sekundah.` : ''}`;
  const names = { [g.color]: [S.user || 'Ti', g.myRating], [g.color === 'w' ? 'b' : 'w']: [g.oppName || 'Nasprotnik', g.oppRating] };
  const strip = side => `<div class="pl" data-side="${side}"><b class="pn"></b><span class="cap"></span><span class="clk"></span></div>`;
  const mvBtn = (x, k) => `${x.c === 'w' ? `<i>${x.n}.</i>` : k === 0 ? `<i>${x.n}.</i><span></span>` : ''}<button type="button" data-k="${k}" class="mv ${x.cls}${x.c === g.color ? ' me' : ''}">${esc(x.san)}${CLS_MARK[x.cls] && x.cls !== 'best' ? markHtml(x.cls) : ''}</button>`;
  const themeName = () => THEMES.find(t => t[0] === document.body.dataset.board)[1];
  el.innerHTML = `<div class="rvhead"><span>${esc(g.opening || '')}</span><span>Ti <b>${ins.acc ?? '–'} %</b> · nasprotnik ${ins.opp ?? '–'} %</span></div>
    ${strip('top')}
    <div class="bwrap"><div class="evalv" title="Kdo stoji bolje (belo = beli)"><i></i><span></span></div><div class="cgb"></div></div>
    ${strip('bot')}
    <div class="coachb"><span class="cico" aria-hidden="true">♞</span><p class="rvtext"></p></div>
    <div class="actions rvact"></div>
    <div class="actions rvx"><button type="button" class="go second rvwhy" data-r="why" hidden>Zakaj je to najboljša poteza?</button><button type="button" class="go second" data-r="playhere">Igraj od tu</button></div><div class="ai"></div>
    <div class="rvnav"><button type="button" data-r="first" aria-label="Na začetek">${RVI.first}</button><button type="button" data-r="prev" aria-label="Poteza nazaj">${RVI.prev}</button><button type="button" data-r="next" aria-label="Poteza naprej">${RVI.next}</button><button type="button" data-r="last" aria-label="Na konec">${RVI.last}</button><button type="button" data-r="auto" aria-label="Predvajaj partijo" title="Predvajaj partijo">${RVI.play}</button><button type="button" class="wide" data-r="err">Naslednja napaka</button></div>
    <svg class="graph" viewBox="0 0 ${N} 100" preserveAspectRatio="none" role="img" aria-label="Graf ocene skozi partijo"><rect width="${N}" height="100" class="gbg"/><polygon class="garea" points="0,50 ${pts} ${N},100 0,100"/><line x1="0" x2="${N}" y1="50" y2="50" class="gmid"/>${errIdx.map(k => `<line x1="${k + 1}" x2="${k + 1}" y1="0" y2="100" class="gerr ${M[k].cls}"/>`).join('')}<line class="gcur" x1="0" x2="0" y1="0" y2="100"/></svg>
    <div class="moves grid">${M.map(mvBtn).join('')}</div>
    <details class="rvmore"><summary>Statistika potez, čas in nastavitve</summary>
      <table><thead><tr><th>Poteze</th><th>Ti</th><th>Nasprotnik</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="how">${esc(timeTxt)}</p>
      <div class="actions"><button type="button" class="go second" data-r="flip">Obrni šahovnico</button><button type="button" class="go second" data-r="theme">Plošča: ${themeName()}</button><button type="button" class="go second" data-r="sound">Zvok: ${S.sound === false ? 'izklopljen' : 'vklopljen'}</button><button type="button" class="go second" data-r="autoreply">Nasprotnik odgovarja sam: ${S.autoReply !== false ? 'da' : 'ne'}</button><button type="button" class="go second" data-r="replylevel">Moč odgovora: ${S.replyLevel === 'best' ? 'najboljše poteze' : 'raven nasprotnika' + (g.oppRating ? ' (' + g.oppRating + ')' : '')}</button><button type="button" class="go second" data-r="speed">Predvajanje: ${(+S.autoMs || 900) / 1000} s na potezo</button><button type="button" class="go second" data-r="copyfen">Kopiraj pozicijo (FEN)</button><button type="button" class="go second" data-r="copypgn">Kopiraj partijo (PGN)</button></div>
      <p class="how">Tipke: ← → poteza, Home/End začetek in konec, preslednica predvajanje.</p></details>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: M[0].fb, orientation: g.color === 'b' ? 'black' : 'white' });
  const $t = el.querySelector('.rvtext'), $a = el.querySelector('.rvact'), $ai = el.querySelector('.ai'), $cur = el.querySelector('.gcur'), $ico = el.querySelector('.cico'), $ev = el.querySelector('.evalv');
  const show = (fen, o) => { curFen = fen; B.show(cg, fen, o); };
  const bar = m => { $ev.classList.toggle('flip', cg.state.orientation === 'black'); $ev.querySelector('i').style.height = (m ? m.ww : 50) + '%';
    $ev.querySelector('span').textContent = !m ? '0.0' : Math.abs(m.cp) >= 9000 ? 'M' : `${m.cp > 0 ? '+' : ''}${(m.cp / 100).toFixed(1)}`; $ev.dataset.lead = !m || m.ww >= 50 ? 'w' : 'b'; };
  // imena, pojedene figure, prednost v materialu in ura obeh igralcev; ply = zadnja odigrana poteza (−1 = začetek)
  const strips = (fen, ply) => {
    const mat = B.material(fen), top = cg.state.orientation === 'white' ? 'b' : 'w';
    for (const [side, c] of [['top', top], ['bot', top === 'w' ? 'b' : 'w']]) {
      const s = el.querySelector(`.pl[data-side="${side}"]`), lead = mat.diff * (c === 'w' ? 1 : -1);
      s.querySelector('.pn').textContent = `${names[c][0]}${names[c][1] ? ' (' + names[c][1] + ')' : ''}`;
      s.querySelector('.cap').textContent = mat[c].map(x => PIECE[x]).join('') + (lead > 0 ? ` +${lead}` : '');
      let t = null; if (clk) for (let k = ply; k >= 0; k--) if (M[k].c === c) { t = clk[k]; break; }
      s.querySelector('.clk').textContent = t == null ? '' : fmtClk(t);
      s.classList.toggle('turn', fen.split(' ')[1] === c);
    }
  };
  const coach = k => { const mk = CLS_MARK[k]; $ico.textContent = mk ? mk[0] : '♞'; $ico.style.background = mk ? mk[1] : ''; };
  const markCur = k => { el.querySelectorAll('.mv.cur').forEach(x => x.classList.remove('cur')); $cur.style.transform = `translateX(${k + 1}px)`;
    const cur = el.querySelector(`.mv[data-k="${k}"]`); if (cur) { cur.classList.add('cur'); const box = el.querySelector('.moves'); box.scrollTo({ top: Math.max(0, cur.offsetTop - box.offsetTop - 60), behavior: calm() ? 'auto' : 'smooth' }); } };
  softSwap($t, $a, $ai);
  // razlaga najboljše poteze (brez AI): gumb je viden, kadar je za trenutno pozicijo znana najboljša poteza
  let whyCtx = null;
  const setWhy = x => { whyCtx = x && x.best ? x : null; const b = el.querySelector('.rvwhy'); if (b) { b.hidden = !whyCtx; if (whyCtx) b.textContent = `Zakaj je ${whyCtx.bestSan || 'ta poteza'} najboljša?`; } };
  const brushOf = c => (BAD.includes(c) ? (c === 'inacc' ? 'yellow' : 'red') : 'green');
  const sound = san => tick(/[+#]/.test(san) ? 'check' : san.includes('x'));
  const stopAuto = () => { if (auto) { clearInterval(auto); auto = null; el.querySelector('[data-r="auto"]').innerHTML = RVI.play; } if (lineTimer) { clearTimeout(lineTimer); lineTimer = null; } };
  const retryBtn = () => (errIdx.length ? `<button type="button" class="go second" data-r="retry">Reši vse svoje napake (${errIdx.length})</button>` : '');
  const draw = (silent) => {
    mode = 'game'; rvPos[g.url] = i; $ai.textContent = ''; markCur(i); setWhy(null);
    if (i < 0) { prevI = -1; show(M[0].fb, { jump: true, move: (o, d) => explore(M[0].fb, o, d) }); bar(null); strips(M[0].fb, -1); coach(); $t.innerHTML = 'Začetna pozicija. Pritisni puščico naprej.'; $a.innerHTML = retryBtn(); return; }
    const m = M[i], me = m.c === g.color, bad = BAD.includes(m.cls), mark = CLS_MARK[m.cls];
    setWhy(m.bu && m.cls !== 'book' ? { fen: m.fb, best: m.bu, bestSan: m.best, pv: m.pv, played: m.uci, playedSan: m.san } : null);
    const shapes = [];
    if (mark) shapes.push(B.badge(m.uci.slice(2, 4), mark[0], mark[1]));
    if (bad && m.bu) shapes.push(B.arrow(m.bu, 'green'));
    if (bad) shapes.push(B.arrow(m.uci, brushOf(m.cls)));
    const jump = prevI == null || Math.abs(i - prevI) > 1; prevI = i;
    show(m.fa, { jump, last: [m.uci.slice(0, 2), m.uci.slice(2, 4)], shapes, tint: mark ? m.cls : undefined, move: i < N - 1 || !/#/.test(m.san) ? (o, d) => explore(m.fa, o, d) : undefined });
    if (!silent) sound(m.san);
    bar(m); strips(m.fa, i); coach(m.cls);
    const tt = m.t != null ? ` · ${m.t < 10 ? m.t.toFixed(1).replace('.', ',') : Math.round(m.t)} s` : '';
    let text = `<b>${m.n}${m.c === 'w' ? '.' : '…'} ${esc(m.san)}</b> · ${me ? 'Ti' : 'Nasprotnik'} · <span class="cls ${m.cls}">${CLS_NAME[m.cls]}</span>${tt}`;
    if (bad && m.best) text += `<br>${m.cls === 'miss' ? (me ? 'Nasprotnik je pogrešil, ti pa priložnosti nisi izkoristil.' : 'Priložnosti ni izkoristil.') : (me ? 'Izgubil si' : 'Izgubil je') + ` ${m.loss} % možnosti za zmago.`} Boljše: <b>${esc(m.best)}</b>${m.pv && m.pv.length > 1 ? `, nato ${esc(m.pv.slice(1).join(' '))}` : ''}.${me && m.t != null && m.t < 5 ? ' Odigral si v manj kot 5 s: prehitro.' : ''}`;
    else if (m.cls === 'brill') text += '<br>Žrtev figure, ki je hkrati najboljša poteza.';
    else if (m.cls === 'best') text += '<br>Najboljša poteza v tej poziciji.';
    else if (m.cls === 'book') text += '<br>Otvoritvena poteza, brez ocene.';
    if (i === N - 1) text += `<br><b>Konec partije: ${resName(g)}${howName(g) ? ' (' + howName(g) + ')' : ''}.</b>`;
    $t.innerHTML = text;
    $a.innerHTML = `${bad && me ? '<button type="button" class="go" data-r="try">Popravi potezo</button>' : ''}${bad && m.pv?.length ? '<button type="button" class="go second" data-r="line">Predvajaj boljšo varianto</button>' : ''}${bad && me && S.gemKey ? '<button type="button" class="go second" data-r="ai">AI: zakaj</button>' : ''}${retryBtn()}`;
  };
  const retryBar = () => (retry ? `<b>Napaka ${retry.pos + 1} od ${retry.list.length}.</b> ` : '');
  const retryNextBtn = () => (retry ? `<button type="button" class="go" data-r="rnext">${retry.pos + 1 < retry.list.length ? 'Naslednja napaka' : 'Končaj in pokaži rezultat'}</button>` : '');
  const tryBtns = solved => `${solved ? (retry ? retryNextBtn() : errIdx.length > 1 ? '<button type="button" class="go" data-r="err">Naslednja napaka</button>' : '') : '<button type="button" class="go second" data-r="hint">Namig</button><button type="button" class="go second" data-r="showbest">Pokaži rešitev</button>'}${retry && !solved ? retryNextBtn() : ''}<button type="button" class="go second" data-r="back">${solved ? 'Nazaj na partijo' : 'Pokaži, kaj sem odigral'}</button>`;
  // Napaka kot naloga: pozicija pred tvojo potezo, klikneš boljšo potezo in računalnik jo takoj oceni.
  const startTry = () => {
    stopAuto();
    const m = M[Math.max(0, i)]; mode = 'try'; $ai.textContent = ''; rvPos[g.url] = i; markCur(i); setWhy(null);
    bar(M[i - 1] || null); strips(m.fb, i - 1); coach(m.c === g.color && BAD.includes(m.cls) ? m.cls : undefined);
    $t.innerHTML = `${retryBar()}<b>${m.n}. poteza, na potezi je ${m.c === 'w' ? 'beli' : 'črni'}.</b> ${m.c === g.color ? 'Tu si' : 'Nasprotnik je tu'} odigral <b>${esc(m.san)}</b>${BAD.includes(m.cls) ? ` (<span class="cls ${m.cls}">${CLS_NAME[m.cls].toLowerCase()}</span>)` : ''}. Najdi boljšo potezo: klikni figuro in nato polje.`;
    $a.innerHTML = tryBtns(false);
    const tjump = prevI == null || Math.abs(i - 1 - prevI) > 1; prevI = i - 1;
    show(m.fb, { jump: tjump, last: i > 0 ? [M[i - 1].uci.slice(0, 2), M[i - 1].uci.slice(2, 4)] : undefined, move: async (orig, dest) => {
      if (busy) return; busy = true;
      const uci = B.toUci(m.fb, orig, dest);
      tick(false); $t.innerHTML = 'Računalnik preverja tvojo potezo…';
      try {
        const A = await import('./analyze.js');
        const r = uci.slice(0, 4) === m.uci.slice(0, 4) ? { san: m.san, fen: m.fa, loss: m.loss, cls: m.cls === 'book' ? 'good' : m.cls === 'brill' ? 'best' : m.cls, best: m.best, bestUci: m.bu } : await A.tryMove(m.fb, uci, 11);
        const mark = CLS_MARK[r.cls], shapes = [B.arrow(uci, brushOf(r.cls))], good = !BAD.includes(r.cls);
        if (mark) shapes.push(B.badge(uci.slice(2, 4), mark[0], mark[1]));
        if (!good && r.bestUci && !retry) shapes.push(B.arrow(r.bestUci, 'green'));
        show(r.fen, { last: [uci.slice(0, 2), uci.slice(2, 4)], shapes, tint: mark ? r.cls : undefined });
        tick(good ? 'good' : 'bad'); coach(r.cls); feedback(el.querySelector('.cgb'), good);
        if (!good) vib(30);
        if (retry && good) retry.fixed.add(i);
        { const bu = r.bestUci || m.bu; setWhy({ fen: m.fb, best: bu, bestSan: r.best || m.best, pv: bu === m.bu ? m.pv : null, played: uci, playedSan: r.san }); }
        $t.innerHTML = `${retryBar()}Tvoja poteza <b>${esc(r.san)}</b>: <span class="cls ${r.cls}">${CLS_NAME[r.cls]}</span>.` + (!good ? ` Stane ${r.loss} % možnosti za zmago.${retry ? '' : ` Najboljše je <b>${esc(r.best)}</b> (zelena puščica).`}` : r.cls === 'best' ? ' To je najboljša poteza.' : ` Skoraj tako dobra kot najboljša (${esc(r.best)}).`) + (uci.slice(0, 4) === m.uci.slice(0, 4) ? ' To si tudi odigral.' : '');
        try { const X2 = await import('./explain.js'), bu = r.bestUci || m.bu, why = X2.whyBest(m.fb, bu, bu === m.bu ? m.pv : null)[0]; if (why) $t.innerHTML += `<br><small><b>Zakaj ${esc(r.best || m.best)}:</b> ${esc(why)}</small>`; } catch (err) { /* brez razlage */ }
        $a.innerHTML = good ? tryBtns(true) : `<button type="button" class="go" data-r="try">Poskusi znova</button>${retry ? retryNextBtn() : ''}<button type="button" class="go second" data-r="back">Nazaj na partijo</button>`;
      } catch (err) { $t.textContent = 'Preverjanje ni uspelo: ' + err.message; }
      busy = false;
    } });
  };
  // »Kaj če«: iz katerekoli pozicije potegneš svojo potezo, računalnik jo oceni, in lahko nadaljuješ varianto (po želji računalnik odgovarja sam).
  let vr = null, playing = false;
  const oppLabel = () => `${esc(g.oppName || 'nasprotnik')}${S.replyLevel === 'best' ? ' (najmočnejše poteze)' : g.oppRating ? ` (raven ${g.oppRating})` : ''}`;
  // »Igraj od tu«: od trenutne pozicije igraš ti, nasprotnik odgovarja sam na svoji ravni; partija ostane nespremenjena
  const playFrom = async () => {
    if (busy) return; stopAuto(); retry = null; const fen = curFen; let over = false; try { over = new B.ChessLib(fen).isGameOver(); } catch (err) { over = true; }
    if (over) { $t.innerHTML = 'V tej poziciji je partije konec, od tu se ne da igrati.'; return; }
    mode = 'var'; playing = true; vr = { line: [], stack: [{ fen, last: cg.state.lastMove }], start: fen, losses: [] }; setWhy(null); $ai.textContent = '';
    const myTurn = fen.split(' ')[1] === g.color;
    $t.innerHTML = `<b>Igraš od te pozicije.</b> ${myTurn ? 'Ti si na potezi: klikni figuro in polje.' : 'Na potezi je nasprotnik, počakaj na njegovo potezo.'} Odgovarja ${oppLabel()}. Prava partija ostane nespremenjena.`;
    $a.innerHTML = '<button type="button" class="go second" data-r="back">Končaj in nazaj na partijo</button>';
    show(fen, { last: cg.state.lastMove, move: myTurn ? (o, d) => explore(fen, o, d) : undefined });
    if (!myTurn) { busy = true; let u = null; try { const A = await import('./analyze.js'); u = S.replyLevel === 'best' ? (await A.tryMove(fen, null, 10).catch(() => null))?.bestUci : await A.levelMove(fen, g.oppRating); if (!u) u = await A.levelMove(fen, 3000); } catch (err) { u = null; }
      busy = false; if (u && mode === 'var' && playing && el.isConnected) explore(fen, u.slice(0, 2), u.slice(2, 4), true); else if (!u) $t.innerHTML = 'Računalnik ni našel poteze. Poskusi znova.'; }
  };
  const explore = async (fen, orig, dest, isReply) => {
    if (busy) return; busy = true; stopAuto(); retry = null;
    if (mode !== 'var') { mode = 'var'; playing = false; vr = { line: [], stack: [{ fen, last: cg.state.lastMove }] }; }
    const uci = B.toUci(fen, orig, dest);
    if (!isReply) tick(false); $ai.textContent = ''; $t.innerHTML = isReply ? 'Računalnik odgovarja…' : 'Računalnik preverja tvojo potezo…';
    try {
      const A = await import('./analyze.js'), r = await A.tryMove(fen, uci, 11);
      const good = !BAD.includes(r.cls), mark = CLS_MARK[r.cls], last = [uci.slice(0, 2), uci.slice(2, 4)];
      setWhy(isReply ? null : { fen, best: r.bestUci, bestSan: r.best, played: uci, playedSan: r.san });
      const shapes = isReply ? [] : [B.arrow(uci, brushOf(r.cls))];
      if (mark && !isReply) shapes.push(B.badge(last[1], mark[0], mark[1]));
      // samodejni odgovor samo po tvoji potezi (če premakneš nasprotnikovo figuro, ostaneš na potezi ti); privzeto na ravni nasprotnika
      const movedMine = (fen.split(' ')[1] === 'b' ? 'b' : 'w') === g.color;
      const autoReply = (playing || S.autoReply !== false) && !isReply && movedMine && r.reply && !r.over;
      if (playing && !isReply && movedMine && vr.losses) vr.losses.push(r.loss || 0);
      if (r.reply && !isReply && !autoReply) shapes.push(B.arrow(r.reply.uci, 'blue'));
      vr.line.push(r.san); vr.stack.push({ fen: r.fen, last, reply: isReply ? null : r.reply });
      show(r.fen, { last, shapes, tint: mark && !isReply ? r.cls : undefined, move: r.over ? undefined : (o, d) => explore(r.fen, o, d) });
      if (isReply) sound(r.san); else if (!good) { tick('bad'); vib(30); feedback(el.querySelector('.cgb'), false); }
      bar({ ww: r.ww, cp: r.cp }); strips(r.fen, -1); coach(isReply ? undefined : r.cls);
      const ev = Math.abs(r.cp) >= 9000 ? (r.mate ? 'mat' : 'forsiran mat') : `${r.cp > 0 ? '+' : ''}${(r.cp / 100).toFixed(1)}`;
      const pacc = playing && vr.losses?.length ? ` · tvoja natančnost v tej igri ${Math.round(vr.losses.reduce((p, q) => p + accOf(q), 0) / vr.losses.length)} % (potez: ${vr.losses.length})` : '';
      $t.innerHTML = `<b>${playing ? 'Igra od tu' : 'Kaj če'}:</b> ${esc(vr.line.join(' '))}${pacc}<br>` + (r.over ? `<b>Konec: ${r.mate ? 'mat' : 'remi'}.</b> ` : '') + (isReply ? `${playing ? 'Nasprotnik je odigral' : 'Računalnik je odgovoril'} <b>${esc(r.san)}</b>, ocena ${ev}.${r.over ? '' : ' Ti si na potezi.'}`
        : `<b>${esc(r.san)}</b>: <span class="cls ${r.cls}">${CLS_NAME[r.cls]}</span>, ocena ${ev}.` + (!good ? ` Stane ${r.loss} % možnosti. Boljše: <b>${esc(r.best)}</b>.` : '') + (autoReply ? '' : r.reply ? ` Najboljši odgovor: <b>${esc(r.reply.san)}</b> (modra puščica).` : r.mate ? ' Mat.' : ''));
      $a.innerHTML = `${r.reply && !isReply && !autoReply ? '<button type="button" class="go" data-r="vreply">Odigraj odgovor</button>' : ''}<button type="button" class="go second" data-r="vback">Korak nazaj</button>${playing ? '<button type="button" class="go second" data-r="replay">Znova od iste pozicije</button>' : ''}<button type="button" class="go second" data-r="back">${playing ? 'Končaj in nazaj na partijo' : 'Nazaj na partijo'}</button>`;
      if (autoReply) { busy = false; lineTimer = setTimeout(async () => {
        if (mode !== 'var' || !el.isConnected) return;
        let u = r.reply.uci; if (S.replyLevel !== 'best') { try { u = (await A.levelMove(r.fen, g.oppRating)) || u; } catch (e) { /* ostane najboljša */ } }
        if (mode === 'var' && el.isConnected) explore(r.fen, u.slice(0, 2), u.slice(2, 4), true); }, 500); return; }
    } catch (err) { $t.textContent = 'Preverjanje ni uspelo: ' + err.message; }
    busy = false;
  };
  const go = r => {
    stopAuto(); retry = null;
    if (r === 'first') i = -1; else if (r === 'prev') i = Math.max(-1, i - 1); else if (r === 'next') i = Math.min(N - 1, i + 1); else if (r === 'last') i = N - 1;
    else if (r === 'err') { const j = errIdx.find(x => x > i) ?? errIdx[0]; if (j != null) { i = j; startTry(); return; } }
    draw();
  };
  if (fresh && errIdx.length) startTry(); else draw(true);
  if (!rvPos['seen:' + g.url]) { rvPos['seen:' + g.url] = 1; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  rvKey = e => { if (!el.isConnected) { rvKey = null; return; } const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
    if (k) { e.preventDefault(); go(k); } else if (e.key === ' ') { e.preventDefault(); el.querySelector('[data-r="auto"]').click(); } };
  el.querySelector('.graph').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); stopAuto(); retry = null; i = Math.max(0, Math.min(N - 1, Math.round((e.clientX - r.left) / r.width * N) - 1)); draw(); });
  const copy = async (btn, text) => { const old = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = 'Kopirano'; } catch (err) { btn.textContent = 'Kopiranje ni uspelo'; } setTimeout(() => { btn.textContent = old; }, 1500); };
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]')?.dataset.k, btn = e.target.closest('[data-r]'), r = btn?.dataset.r;
    if (k != null) { stopAuto(); retry = null; i = +k; if (errIdx.includes(i)) startTry(); else draw(); return; }
    if (!r) return;
    if (r === 'try') { if (i < 0) i = 0; startTry(); }
    else if (r === 'back') { playing = false; draw(true); }
    else if (r === 'playhere') playFrom();
    else if (r === 'replay') { if (vr?.start) { curFen = vr.start; busy = false; playFrom(); } }
    else if (r === 'wline') { if (!whyCtx) return; stopAuto(); const w = whyCtx, steps = B.lineFens(w.fen, w.pv && w.pv.length ? w.pv : [w.bestSan]); if (!steps.length) return; let q = 0; const back = { fen: curFen, mode }; mode = 'line'; show(w.fen);
      const step = () => { if (!el.isConnected || mode !== 'line') return; if (q >= steps.length) return; const st = steps[q++]; show(st.fen, { last: st.last, shapes: q === 1 ? [B.badge(st.last[1], '★', '#2e9e5b')] : [] }); strips(st.fen, -1); sound(st.san); lineTimer = setTimeout(step, 1100); };
      $a.innerHTML = '<button type="button" class="go second" data-r="back">Nazaj na partijo</button>'; lineTimer = setTimeout(step, 400); }
    else if (r === 'hint') { const m = M[Math.max(0, i)]; if (m.bu) { cg.setAutoShapes([B.circle(m.bu.slice(0, 2), 'green')]); $t.innerHTML = `${retryBar()}Namig: premakni figuro na označenem polju.`; } }
    else if (r === 'vreply') { const top = vr?.stack[vr.stack.length - 1]; if (top?.reply) explore(top.fen, top.reply.uci.slice(0, 2), top.reply.uci.slice(2, 4), true); }
    else if (r === 'vback') { stopAuto(); if (!vr || vr.stack.length <= 2) { draw(true); return; } vr.stack.pop(); vr.line.pop(); const top = vr.stack[vr.stack.length - 1];
      show(top.fen, { last: top.last, shapes: top.reply ? [B.arrow(top.reply.uci, 'blue')] : [], move: (o, d) => explore(top.fen, o, d) }); strips(top.fen, -1); $t.innerHTML = `<b>Kaj če:</b> ${esc(vr.line.join(' '))}<br>Klikni naslednjo potezo.`; }
    else if (r === 'showbest') { const m = M[Math.max(0, i)]; if (m.bu) { show(m.fb, { shapes: [B.arrow(m.bu, 'green')] }); $t.innerHTML = `${retryBar()}Najboljša poteza je <b>${esc(m.best)}</b> (zelena puščica).${m.pv && m.pv.length > 1 ? ` Nato ${esc(m.pv.slice(1).join(' '))}.` : ''}`; $a.innerHTML = `<button type="button" class="go second" data-r="try">Poskusi znova</button>${retry ? retryNextBtn() : errIdx.length > 1 ? '<button type="button" class="go" data-r="err">Naslednja napaka</button>' : ''}<button type="button" class="go second" data-r="back">Nazaj na partijo</button>`; } }
    else if (r === 'auto') { if (auto) { stopAuto(); return; } stopAuto(); retry = null; if (i >= N - 1) i = -1; btn.innerHTML = RVI.pause; auto = setInterval(() => { if (!el.isConnected || i >= N - 1) { stopAuto(); return; } i++; draw(); }, +S.autoMs || 900); }
    else if (r === 'line') { stopAuto(); const m = M[i], steps = B.lineFens(m.fb, m.pv); let q = 0; mode = 'line';
      show(m.fb); $t.innerHTML = `Boljša varianta: <b>${esc(m.pv.join(' '))}</b>`; $a.innerHTML = '<button type="button" class="go second" data-r="back">Nazaj na partijo</button>';
      const step = () => { if (!el.isConnected || mode !== 'line' || q >= steps.length) return; const st = steps[q++]; show(st.fen, { last: st.last, shapes: q === 1 ? [B.badge(st.last[1], '★', '#2e9e5b')] : [] }); strips(st.fen, -1); sound(st.san); lineTimer = setTimeout(step, 850); };
      lineTimer = setTimeout(step, 450); }
    else if (r === 'retry') { stopAuto(); retry = { list: errIdx.slice(), pos: 0, fixed: new Set() }; i = retry.list[0]; startTry(); }
    else if (r === 'rnext') {
      if (retry && retry.pos + 1 < retry.list.length) { retry.pos++; i = retry.list[retry.pos]; startTry(); }
      else if (retry) { const fixed = retry.fixed, adj = avgAcc(mine.map(m => (fixed.has(M.indexOf(m)) ? { ...m, loss: 0 } : m))); const n = fixed.size, tot = retry.list.length; retry = null; draw(true);
        $t.innerHTML = `<b>Popravil si ${n} od ${tot} napak.</b> Natančnost v partiji ${ins.acc} %, s popravljenimi potezami bi bila <b>${adj} %</b>.`; }
    }
    else if (r === 'flip') { cg.toggleOrientation(); if (mode === 'game') draw(true); else { bar(M[i] || null); strips(curFen, i); } }
    else if (r === 'theme') { const at = THEMES.findIndex(t => t[0] === document.body.dataset.board); S.theme = THEMES[(at + 1) % THEMES.length][0]; save(); applyTheme(); btn.textContent = `Plošča: ${themeName()}`; }
    else if (r === 'sound') { S.sound = S.sound === false; save(); btn.textContent = `Zvok: ${S.sound === false ? 'izklopljen' : 'vklopljen'}`; tick(false); }
    else if (r === 'why') { if (!whyCtx) return; const X = await import('./explain.js'), w = whyCtx, same = w.played && w.played.slice(0, 4) === w.best.slice(0, 4);
      const good = X.whyBest(w.fen, w.best, w.pv), bad = same ? [] : X.whyBad(w.fen, w.played);
      $ai.innerHTML = `<b>Zakaj je ${esc(w.bestSan || 'ta poteza')} najboljša</b><ul>${good.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${bad.length ? `<b>Kaj je narobe z ${esc(w.playedSan || 'odigrano potezo')}</b><ul>${bad.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<div class="actions"><button type="button" class="go second" data-r="wline">Pokaži to na šahovnici</button></div><small>Figure: N skakač, B lovec, R trdnjava, Q dama, K kralj, x pomeni jemanje. Razlaga je izpeljana iz pozicije in računalnikove variante${S.gemKey ? '' : '; z Gemini ključem dobiš še razlago v prostem besedilu'}.</small>`;
      $ai.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (r === 'autoreply') { S.autoReply = S.autoReply === false; save(); btn.textContent = `Nasprotnik odgovarja sam: ${S.autoReply !== false ? 'da' : 'ne'}`; }
    else if (r === 'replylevel') { S.replyLevel = S.replyLevel === 'best' ? 'opp' : 'best'; save(); btn.textContent = `Moč odgovora: ${S.replyLevel === 'best' ? 'najboljše poteze' : 'raven nasprotnika' + (g.oppRating ? ' (' + g.oppRating + ')' : '')}`; }
    else if (r === 'speed') { const o = [500, 900, 1500, 2500]; S.autoMs = o[(o.indexOf(+S.autoMs || 900) + 1) % o.length]; save(); stopAuto(); btn.textContent = `Predvajanje: ${S.autoMs / 1000} s na potezo`; }
    else if (r === 'copyfen') copy(btn, curFen);
    else if (r === 'copypgn') copy(btn, g.pgn || '');
    else if (r === 'ai') { const m = M[i]; $ai.textContent = 'AI razmišlja…';
      try { $ai.innerHTML = md(await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Slovensko, največ 5 kratkih stavkov, brez uvoda in brez markdowna. Pozicija pred potezo (FEN): ${m.fb}. Igralec z ratingom ${rating()} je odigral ${m.san}${m.t != null ? ` (porabil ${m.t} s)` : ''}, Stockfish pravi, da je boljše ${m.best}${m.pv ? ' z nadaljevanjem ' + m.pv.join(' ') : ''}; izguba ${m.loss} % možnosti za zmago. Razloži, zakaj je odigrana poteza slabša, kaj doseže boljša in kateri vzorec naj si zapomni. Drži se podane variante.`)); }
      catch (err) { $ai.textContent = err.message; } }
    else go(r);
  });
}

let allQueue = null; // { total, done, cancel }
async function analyzeAll() {
  if (allQueue) { allQueue.cancel = true; toast('Analiza vseh partij bo ustavljena po trenutni partiji.'); return; }
  const todo = live.games.filter(x => x.pgn && !S.gan?.[x.url]?.moves).slice(0, 8);
  allQueue = { total: todo.length, done: 0, cancel: false }; if (!busyView()) render();
  for (const g of todo) { if (allQueue.cancel) break; await analyzeGame(g); allQueue.done++; }
  const n = allQueue.done; allQueue = null; if (!busyView()) render(); toast(`Analiziranih partij: ${n}.`);
}
function wireGames() {
  $('#anAll')?.addEventListener('click', analyzeAll);
  document.querySelectorAll('[data-gf]').forEach(b => b.addEventListener('click', () => { gf.res = b.dataset.gf; gf.more = false; openGame = ''; render(); }));
  $('#gMore')?.addEventListener('click', () => { gf.more = true; render(); });
  $('#gq')?.addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('.glist .game').forEach(li => { li.hidden = !!q && !li.dataset.search.includes(q); }); document.querySelectorAll('.glist .dayh').forEach(h => { h.hidden = !!q; }); });
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => { const g = live.games.find(x => x.url === b.dataset.copy), a = S.gan?.[b.dataset.copy]; if (!g || !a) return; const txt = `${resName(g)} proti ${g.oppName}${g.oppRating ? ' (' + g.oppRating + ')' : ''}, ${g.opening}. ${gameSummary(g, a.found)} ${g.url}`; try { await navigator.clipboard.writeText(txt); toast('Povzetek kopiran.'); } catch (e) { toast('Kopiranje ni uspelo.'); } }));
  const byUrl = u => live.games.find(g => g.url === u);
  document.querySelectorAll('[data-gcol]').forEach(b => b.addEventListener('click', () => { gf.col = b.dataset.gcol; gf.more = false; openGame = ''; render(); }));
  $('#gsort')?.addEventListener('change', e => { gf.sort = e.target.value; openGame = ''; render(); });
  document.querySelectorAll('[data-pgn]').forEach(b => b.addEventListener('click', async () => { const g = byUrl(b.dataset.pgn); if (!g) return; try { await navigator.clipboard.writeText(g.pgn); toast('PGN kopiran.'); } catch (e) { toast('Kopiranje ni uspelo.'); } }));
  document.querySelectorAll('[data-an]').forEach(b => b.addEventListener('click', () => { const g = byUrl(b.dataset.an); if (g) { if (S.gan?.[g.url]) { delete S.gan[g.url]; if (openGame === g.url) openGame = ''; } analyzeGame(g); render(); } }));
  document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { openGame = b.dataset.open; S.lastOpen = openGame; save(); openReview(); }));
  if (openGame) openReview();
  document.querySelectorAll('[data-ai]').forEach(b => b.addEventListener('click', async () => {
    const g = byUrl(b.dataset.ai), a = S.gan?.[b.dataset.ai], out = document.querySelector(`[data-aiout="${CSS.escape(b.dataset.ai)}"]`); if (!g || !a || !out) return;
    out.textContent = 'AI razmišlja…';
    try {
      const text = await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Slovensko, neposredno, brez uvoda, največ 110 besed, brez markdowna. Igralec (rating ${rating()}) je igral ${g.color === 'w' ? 'bele' : 'črne'}, otvoritev ${g.opening}, izid: ${resName(g)}${howName(g) ? ' (' + howName(g) + ')' : ''}. Stockfish je našel te njegove največje napake (JSON: poteza, odigrano, najboljše, izguba v % možnosti za zmago, FEN): ${JSON.stringify(a.found.map(m => ({ poteza: m.moveNo, odigrano: m.played, najboljse: m.best, izguba: m.loss, fen: m.fen })))}. Napiši tri kratke odstavke: Kako si igral. Kaj je bilo narobe (skupni vzorec napak). Kaj vaditi (največ dve konkretni stvari). Sklepaj samo iz podanega, ne izmišljuj si potez.`);
      a.ai = text; save(); out.innerHTML = md(text);
    } catch (err) { out.textContent = err.message; }
  }));
  $('#quickUser')?.addEventListener('submit', e => { e.preventDefault(); const u = $('#quUser').value.trim(); if (!u) return; S.platform = $('#quPlatform').value; S.user = u; save(); live.profile = null; live.games = []; refresh(); });
}

function mountAnalyzer(el) {
  const last = el.closest('[data-fold="pgn"]') ? null : live.games.find(g => g.pgn);
  el.innerHTML = `${last ? `<p class="how">Zadnja partija: proti ${esc(last.oppName)} (${last.result === 'win' ? 'zmaga' : last.result === 'loss' ? 'poraz' : 'remi'}), ${esc(last.opening)}. <a href="${esc(last.url)}" target="_blank" rel="noopener">Odpri partijo</a></p>
      <div class="actions"><button type="button" class="go" id="anLast">Analiziraj zadnjo partijo</button></div>` : ''}
    <details ${last ? '' : 'open'}><summary>Prilepi PGN ročno</summary>
      <textarea id="pgnIn" rows="5" placeholder="Prilepi PGN partije"></textarea>
      <label for="pgnColor">Igral sem</label><select id="pgnColor"><option value="w">bele</option><option value="b">črne</option></select>
      <div class="actions"><button type="button" class="go second" id="anPgn">Analiziraj</button></div></details>
    <p class="msg" id="anMsg"></p><div id="anOut"></div>`;
  const run = async (pgn, color) => {
    const msg = el.querySelector('#anMsg'), out = el.querySelector('#anOut');
    out.innerHTML = ''; msg.textContent = 'Nalagam računalnik…';
    try {
      const A = await import('./analyze.js');
      const found = await A.findMistakes(pgn, color, { onProgress: (i, n) => { msg.textContent = `Analiziram potezo ${i} od ${n}…`; } });
      if (!found.length) { msg.textContent = 'V tej partiji ni večjih napak z tvoje strani. Dobro odigrano.'; return; }
      msg.textContent = `Našel sem ${found.length} ${found.length === 1 ? 'napako' : found.length === 2 ? 'napaki' : 'napake'}. Dodane so tudi v zavihek Napake.`;
      for (const f of found) {
        f.id = `${f.fen}|${f.played}`;
        if (!S.mistakes.some(x => x.id === f.id)) S.mistakes.push({ ...f, added: Date.now() });
        const d = document.createElement('div'); d.className = 'puzzle'; out.appendChild(d); mountPuzzle(d, f);
      }
      S.mistakes = S.mistakes.slice(-60); save();
    } catch (err) { msg.textContent = 'Analiza ni uspela: ' + err.message; }
  };
  el.querySelector('#anLast')?.addEventListener('click', () => run(last.pgn, last.color));
  el.querySelector('#anPgn').addEventListener('click', () => { const pgn = el.querySelector('#pgnIn').value.trim(); if (pgn) run(pgn, el.querySelector('#pgnColor').value); });
}

/* ---------- obvestila ---------- */
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function b64ToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); }
// Vsaka naprava si ustvari svoj par ključev za obvestila. Zasebni del gre samo v kodo, ki jo uporabnik shrani kot skrivnost v repu.
async function deviceKeys() {
  if (S.vapid?.publicKey && S.vapid?.privateKey) return S.vapid;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const pub = await crypto.subtle.exportKey('raw', kp.publicKey), jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  S.vapid = { publicKey: b64u(pub), privateKey: jwk.d }; save();
  return S.vapid;
}
async function enablePush() {
  const out = $('#pushOut');
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Ta brskalnik ne podpira obvestil. Na iPhonu aplikacijo najprej dodaj na domači zaslon in jo odpri od tam.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Obvestila niso dovoljena. Dovoli jih v nastavitvah brskalnika za to stran.');
    const reg = await navigator.serviceWorker.ready, keys = await deviceKeys();
    let sub = await reg.pushManager.getSubscription();
    if (sub && b64u(sub.options.applicationServerKey || new ArrayBuffer(0)) !== keys.publicKey) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(keys.publicKey) });
    out.innerHTML = `<p class="how">Obvestila so na tej napravi dovoljena. Še zadnji korak, enkrat za vedno:</p>
      <ol class="steps"><li>Pritisni <b>Kopiraj kodo</b>.</li><li>Odpri <a href="https://github.com/Poni-9/sah-2000/settings/secrets/actions/new" target="_blank" rel="noopener">novo skrivnost v GitHub repu</a>.</li><li>Name: <b>PUSH_SUBS</b>, v Secret prilepi kodo, pritisni Add secret.</li></ol>
      <p class="how">Za drugo napravo (npr. računalnik) tam ponovi isto in obe kodi zapiši kot seznam: <code>[koda1, koda2]</code>. Kode ne objavljaj, z njo se da tej napravi pošiljati obvestila.</p>
      <textarea id="subCode" rows="5" readonly></textarea><div class="actions"><button type="button" class="go second" id="subCopy">Kopiraj kodo</button></div>`;
    $('#subCode').value = JSON.stringify({ sub, vapid: keys });
    $('#subCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#subCode').value); $('#subCopy').textContent = 'Kopirano'; } catch (e) { $('#subCode').select(); } });
  } catch (err) { out.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
}

/* ---------- ogrodje ---------- */
let olCol = ''; let olTab = 'tr';
const olProg = () => S.ol || {};
const olDone = list => list.filter(l => (olProg()[l[0]]?.clean || 0) >= OP.CLEAN_NEED).length;
function viewOpenings() {
  const pr = olProg(), iso = todayIso(), list = olTab === 'tr' ? OP.TRICKS : OP.LINES, nx = OP.nextLine(pr, iso), due = OP.ORDER.filter(l => OP.isDue(pr[l[0]], iso));
  const row = (l, k) => { const p = pr[l[0]], c = p?.clean || 0, st = c >= OP.CLEAN_NEED ? 'done' : nx && nx[0] === l[0] ? 'now' : '', r = OP.riskOf(l), ch = OP.chanceOf(l);
      return `<li class="${st}"><button type="button" class="olb" data-ol="${esc(l[0])}"><b>${k + 1}. ${esc(l[1])}</b><span>${l[2] === 'w' ? 'beli' : 'črni'} · ${Math.min(c, OP.CLEAN_NEED)} od ${OP.CLEAN_NEED}</span><small>${esc(l[3])}</small>${ch || p?.due ? `<small class="olm">${ch ? `<b>${esc(ch.short)}</b>` : ''}${r ? ` · <i class="accb ${r[1] === 'ok' ? 'hi' : r[1]}">${r[0]}</i>` : ''}${p?.due ? `${ch ? ' · ' : ''}spet ${p.due <= iso ? 'danes' : esc(p.due.slice(8) + '. ' + p.due.slice(5, 7) + '.')}` : ''}</small>` : ''}</button></li>`; };
  return `<header class="top"><h1>Triki in otvoritve</h1>
      <div class="pick" role="group" aria-label="Kaj se učiš"><button type="button" data-oltab="tr" aria-pressed="${olTab === 'tr'}">Triki in pasti ${olDone(OP.TRICKS)}/${OP.TRICKS.length}</button><button type="button" data-oltab="li" aria-pressed="${olTab !== 'tr'}">Otvoritve ${olDone(OP.LINES)}/${OP.LINES.length}</button></div></header>
    ${due.length ? `<section class="panel"><h2>Danes ponovi (${due.length})</h2><div class="actions">${due.slice(0, 4).map(l => `<button type="button" class="go second" data-ol="${esc(l[0])}">${esc(l[1])}</button>`).join('')}</div></section>` : nx ? `<div class="actions"><button type="button" class="go" data-ol="${esc(nx[0])}">Naslednji na vrsti: ${esc(nx[1])}</button></div>` : ''}
    ${olTab === 'tr' ? `${OP.quizPool(pr).length ? '<div class="actions"><button type="button" class="go second" data-quiz>Prepoznaj past</button></div>' : ''}<div class="pick olcol" role="group" aria-label="Barva">${[['', 'Vsi'], ['w', 'Z belimi'], ['b', 'S črnimi']].map(([v, t]) => `<button type="button" data-olc="${v}" aria-pressed="${olCol === v}">${t}</button>`).join('')}</div>
    ${OP.CHANCE.map((nm, g) => { const part = list.map((l, k) => [l, k]).filter(([l]) => OP.chanceOf(l).g === g && (!olCol || l[2] === olCol)); if (!part.length) return ''; const html = `<ol class="path olist">${part.map(([l, k]) => row(l, k)).join('')}</ol>`, h = `${nm[0].toUpperCase() + nm.slice(1)} (${part.length})`; return g < 2 ? `<h2 class="olh">${h}</h2>${html}` : fold('olg' + g, h, html); }).join('')}` : `<ol class="path olist">${list.map(row).join('')}</ol>`}
    ${fold('olhow', 'Kako si jih zapomniš', `<ol class="steps"><li><b>Poglej:</b> linija se odigra sama, z razlago vsake tvoje poteze.</li><li><b>Vodeno:</b> odigraš jo sam po zeleni puščici.</li><li><b>Iz glave:</b> brez pomoči. Čista ponovitev šteje enkrat na dan.</li><li><b>Ponovitve:</b> pride sama nazaj čez 1, 3, 7, 21 in 60 dni. Naučena je po ${OP.CLEAN_NEED} čistih dneh.</li></ol><p class="how">En nov trik na dan je dovolj. Pet na dan pomeni, da čez en teden ne znaš nobenega.</p>`)}
    ${fold('olneed', 'Kako pogosto se to zgodi', `<p class="how">Razvrščeni so po tem, kako pogosto se res zgodijo. Prešteto v ${OP.TRICK_GAMES.toLocaleString('sl-SI')} partijah igralcev z Lichess ratingom od 800 do 1300 (november 2026). »1 od 30 partij« velja, če sam vedno igraš to linijo. Delujejo samo, če nasprotnik naredi točno določeno napako. Pri vsakem piše, kako stojiš, če je ne naredi: »zdravo«, »tvegano« ali »samo presenečenje«. Naučiš se jih tudi zato, da sam ne padeš vanje.</p>`)}`;
}
// Prepoznaj past: pozicije iz že vajenih trikov, takoj po nasprotnikovi napaki. Zgrešen trik pride jutri na ponovitev.
async function openQuiz(isStep) {
  const pool = OP.quizPool(olProg()); if (!pool.length) return toast('Najprej odigraj vsaj en trik.');
  const box = openSheet('Prepoznaj past', 'tac quiz'), T = await import('./tactics.js'); let bag = [], lastId = '', reached = false, n = 0, okN = 0;
  const draw = () => { if (!bag.length) { bag = pool.slice().sort(() => Math.random() - .5); if (bag.length > 1 && bag[0][0] === lastId) bag.push(bag.shift()); } const l = bag.shift(); lastId = l[0]; return l; };
  await T.mountTactics(box, { esc, tick, feedback, softSwap, okMs: 2200, stop: () => reached, pick: () => ({ label: 'Nasprotnik je naredil napako' }), sub: (pz, c) => `pozicija ${c}`, load: async () => OP.quizItem(draw()),
    onResult: (pz, first) => { const l = OP.byId(pz.id.slice(3)), p = S.ol[l[0]]; n++; if (first) okN++; else if (p) { const iso = todayIso(), tm = new Date(P.parseIso(iso) + 86400000).toISOString().slice(0, 10); if (!p.due || p.due > tm) p.due = tm; }
      let note = ''; reached = false; if (isStep && lesson().blocks.some(b => b.key === 'quiz')) { const st = () => stepState(lesson().blocks.find(b => b.key === 'quiz')), was = st().done; stepAdd('quiz'); if (!was && st().done) { reached = true; note = stepDoneNote('quiz') + '<br>'; } } save();
      return `${note}<b>${esc(l[1])}.</b> ${esc(l[6].hook)} ${first ? '' : 'Pride jutri na ponovitev. '}V prvo ${okN} od ${n}.`; } });
}
function openLine(id) {
  const l = OP.byId(id); if (!l) return; const el = openSheet(l[1], 'olrun'); el.dataset.line = id;
  OP.mountLine(el, l, { esc, tick, feedback, softSwap, prog: olProg()[id],
    onSeen: () => { S.ol = S.ol || {}; S.ol[id] = S.ol[id] || { clean: 0, n: 0 }; S.ol[id].seen = 1; save(); },
    onDone: clean => { S.ol = S.ol || {}; const r = OP.record(S.ol[id], clean, todayIso()); S.ol[id] = r.p; if (r.counted) { S.olDay = todayIso(); } save(); checkLesson(); const c = r.p.clean, isStep = lesson().blocks.some(b => b.ol === id);
      return (clean && isStep ? stepDoneNote('ol') + '<br>' : '') + (clean ? (r.counted ? `Šteje: <b>${Math.min(c, OP.CLEAN_NEED)} od ${OP.CLEAN_NEED}</b> čistih dni.${c >= OP.CLEAN_NEED ? ' Naučeno.' : ''} Spet pride ${esc(r.p.due.slice(8) + '. ' + r.p.due.slice(5, 7) + '.')}` : 'Danes je že štelo. Ponovi jutri, takrat se utrdi.') : 'Ne šteje, ker ni bilo brez napake. Pritisni Znova.'); } });
}
const foldRest = (html, keep, key) => { let n = 0; return html.replace(/<section class="panel"><h2>([\s\S]*?)<\/h2>([\s\S]*?)<\/section>/g, (all, t, inner) => (++n <= keep ? all : fold(`${key}-${t.replace(/[^a-zA-Z]/g, '').slice(0, 14)}`, t, inner))); };
const VIEWS = { otvoritve: viewOpenings, danes: viewToday, partije: viewGames, napredek: () => foldRest(viewProgress(), 3, 'pr'), napake: viewMistakes, nastavitve: viewSettings };
let lastView = '';
const busyView = () => { if (document.querySelector('#sheet')) return true; const v = location.hash.slice(1); if ((v === 'danes' || v === '') && document.querySelector('.optrain .oplog li, .tac cg-board')) return true; return (v === 'partije' && !!document.querySelector('.gp cg-board')) || (v === 'napake' && !!document.querySelector('.puzzle cg-board')); };
const scrollPos = {};
function render() {
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'danes';
  if (lastView) scrollPos[lastView] = scrollY;
  const keepY = name === lastView ? scrollY : (scrollPos[name] || 0); lastView = name;
  document.documentElement.dataset.look = S.look === 'light' ? 'light' : 'dark';
  document.body.dataset.view = name;
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'));
  $('#view').innerHTML = VIEWS[name]();
  setLoading(live.loading);
  $('#offline').hidden = navigator.onLine;
  const an = $('#analyzer'); if (an) mountAnalyzer(an);
  document.querySelectorAll('[data-optrain]').forEach(b => b.addEventListener('click', () => { startClock(b); const el = openSheet('Otvoritev: prvih 10 potez', 'optrain'); import('./optrain.js').then(O => O.mountOpening(el, { rating: rating(), esc, tick, onDone: (ok, cast) => { S.op = S.op || { pass: 0, n: 0 }; S.op.n++; stepAdd('op'); const good = ok >= 9 && cast; if (good) S.op.pass++; save(); return `<b>${good ? 'Šteje.' : 'Ne šteje (rabiš 9 od 10 in rokado).'}</b> Opravljeno ${S.op.pass} od 5. ${stepDoneNote('op')}`; } })); }));
  wireGames();
  document.querySelectorAll('details[data-fold]').forEach(d => d.addEventListener('toggle', () => { if (d.open) folds.add(d.dataset.fold); else folds.delete(d.dataset.fold); }));
  document.querySelectorAll('.puzzle[data-id]').forEach(el => { const m = S.mistakes.find(x => x.id === el.dataset.id); if (m) { if (lastView === 'napake') mz.t0 = Date.now(); mountPuzzle(el, m, first => { S.pday = S.pday || {}; S.pday[todayIso()] = pdayN(todayIso()) + 1; save(); if (lastView === 'napake') { mz.seen++; stepAdd('mist'); mz.solved[m.id] = 1; if (first) { mz.first++; mz.run++; mz.bestRun = Math.max(mz.bestRun, mz.run); } else { mz.run = 0; if (!mz.missed.includes(m.id)) mz.missed.push(m.id); } if (mz.t0) mz.times.push(Math.round((Date.now() - mz.t0) / 1000));
        // rešeno: naslednja pozicija pride sama
        const at = mz.idx; setTimeout(() => { if (lastView === 'napake' && mz.idx === at && location.hash === '#napake' && !document.querySelector('.puzzle .ai')?.textContent) $('[data-mz="next"]')?.click(); }, first ? 700 : 1400); } }); } });
  // Danes
  $('#moreLes')?.addEventListener('click', () => { S.cur = { iso: todayIso(), k: curK() + 1 }; timer = null; save(); render(); scrollTo(0, 0); stagger('.colmain > *', 30, 0); });
  document.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const x = lessonSteps().find(q => q.b.key === b.dataset.step); if (!x) return; S.prog.ok[x.b.key] = x.done ? 0 : 1; const iso = todayIso(), k = curK(); if (!checkLesson() && doneCount(iso) === k + 1) { if (k) S.done[iso] = k; else delete S.done[iso]; } save(); render(); }));
  const startStep = li => li?.querySelector('[data-tac],[data-optrain],[data-ol],[data-quiz],[data-mist],a.go')?.click();
  $('#goStep')?.addEventListener('click', () => startStep(document.querySelector('.block.iscur')));
  document.querySelectorAll('.block.stepm:not(.isdone)').forEach(li => li.addEventListener('click', e => { if (!e.target.closest('button,a')) startStep(li); }));
  document.querySelectorAll('[data-mist]').forEach(b => b.addEventListener('click', () => { mz = newMz('due', { lim: +b.dataset.mist, les: 1 }); location.hash = '#napake'; }));
  document.querySelectorAll('[data-ol]').forEach(b => b.addEventListener('click', () => { if (b.closest('.block')) startClock(b); openLine(b.dataset.ol); }));
  document.querySelectorAll('[data-quiz]').forEach(b => b.addEventListener('click', () => { if (b.closest('.block')) startClock(b); openQuiz(!!b.closest('.block')); }));
  document.querySelectorAll('[data-olc]').forEach(b => b.addEventListener('click', () => { olCol = b.dataset.olc; render(); }));
  document.querySelectorAll('[data-oltab]').forEach(b => b.addEventListener('click', () => { olTab = b.dataset.oltab; render(); stagger('.olist > li', 0, 8); }));
  document.querySelectorAll('[data-tac]').forEach(b => b.addEventListener('click', async () => {
    startClock(b); const main = b.dataset.tac, step = lesson().blocks[+b.closest('.block')?.dataset.bi], sk = step?.key; let reached = false; const box = openSheet(`Taktika: ${P.THEMES[main]?.[0] || ''}`, 'tac');
    // Ena vaja = ena tema. Naloge pridejo iz vgrajene zbirke, vsaka samo enkrat; težavnost sledi tebi.
    const T = await import('./tactics.js'), Z = await import('./pzbank.js'), onPath = P.PATH.some(p => p[0] === main), label = P.THEMES[main][0];
    S.pzSeen = S.pzSeen || []; S.pzT = S.pzT || {}; const seen = new Set(S.pzSeen), target = () => S.pzT[main] ?? Math.max(600, Math.min(1800, (rating() || 800) - 50 + 150 * (pathNow().round - 1)));
    const pick = n => { const f = n % 5 === 0 && (S.tacFail || []).find(x => x.angle === main && x.iso !== todayIso()); return f ? { id: f.id, label } : { label }; };
    await T.mountTactics(box, { esc, tick, feedback, softSwap, pick,
      load: async r => { const list = await Z.bank(main); if (r.id) { const x = list.find(q => q.id === r.id); return x ? Z.toPuzzle(x, main) : T.fetchPuzzle({ id: r.id }); } const x = Z.choose(list, seen, target()); seen.delete(x.id); seen.add(x.id); return Z.toPuzzle(x, main); },
      onShow: pz => { S.pzSeen = S.pzSeen.filter(id => id !== pz.id); S.pzSeen.push(pz.id); S.pzSeen = S.pzSeen.slice(-12000); save(); },
      stop: () => reached,
      onResult: (pz, first) => { const iso = todayIso(); S.tac = S.tac || {}; const d = S.tac[iso] = S.tac[iso] || { n: 0, ok: 0 }; d.n++; if (first) d.ok++;
        const theme = main; S.pzT[main] = Z.nextTarget(target(), first);
        S.tacFail = (S.tacFail || []).filter(f => f.id !== pz.id); if (!first) { S.tacFail.push({ id: pz.id, angle: theme, iso }); S.tacFail = S.tacFail.slice(-40); }
        S.path = S.path || {}; const r = P.pathRecord(S.path, theme, first); save(); let note = '', was = false; reached = false; if (sk) { was = stepState(step).done; stepAdd(sk); if (!was && stepState(step).done) { reached = true; note = stepDoneNote(sk); } }
        const pl = document.querySelector('.pathl'); if (pl) pl.innerHTML = pathLine(r.info);
        return `${note}${note ? '<br>' : ''}${sk && !was ? `Korak: <b>${stepState(step).n} od ${step.goal}</b>. ` : ''}${r.advanced ? `<b class="cls best">Stopnja opravljena.</b> Naslednja tema je <b>${esc(P.THEMES[r.info.key][0])}</b> in pride v naslednji vaji, tu ostaneš pri isti. ` : ''}Danes rešenih: ${d.n}, v prvo ${d.ok} (${Math.round(100 * d.ok / d.n)} %). ${onPath && r.info.key === main ? pathLine(r.info) : ''}`; } });
  }));
  $('#backMain')?.addEventListener('click', e => { e.preventDefault(); S.cur = { iso: todayIso(), k: 0 }; save(); render(); });
  document.querySelectorAll('.pick button[data-min]').forEach(b => b.addEventListener('click', () => { S.nowMin = +b.dataset.min; timer = null; save(); render(); stagger('.colmain > .block', 0, 8); }));
  document.querySelectorAll('[data-tgo]').forEach(b => b.addEventListener('click', () => { const key = b.dataset.tgo;
    if (timer && timer.key === key && timer.run) { timer.left = Math.max(0, (timer.end - Date.now()) / 1000); timer.run = false; b.textContent = 'Nadaljuj'; }
    else { const left = timer && timer.key === key && timer.left > 0 ? timer.left : +b.dataset.min * 60; timer = { key, left, end: Date.now() + left * 1000, run: true }; document.querySelectorAll('[data-tgo]').forEach(x => { x.innerHTML = TGO(x === b); }); } }));
  document.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => toast(`${new Date(P.parseIso(b.dataset.day)).toLocaleDateString('sl-SI', { weekday: 'long', timeZone: 'UTC' })}: ${b.dataset.title}`)));
  // Napake
  document.querySelectorAll('[data-mz]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.mz;
    if (k === 'next') { const cur = mistakeList()[mz.idx]; if (cur && !mz.solved[cur.id] && !mz.missed.includes(cur.id)) { mz.missed.push(cur.id); mz.run = 0; } mz.idx++; } else if (k === 'prev') mz.idx = Math.max(0, mz.idx - 1); else if (k === 'all') mz = newMz('all');
    else if (k === 'redo') mz = newMz('all', { order: mz.missed.slice(), g: mz.g, gname: mz.gname });
    else if (k === 'del') { const id = b.dataset.id, old = S.mistakes.slice(); S.mistakes = S.mistakes.filter(m => m.id !== id); save(); toast('Napaka izbrisana.', { action: 'Razveljavi', onAction: () => { S.mistakes = old; save(); render(); } }); }
    render(); mzSlide(k === 'prev' ? -36 : 36); }));
  const mzSlide = dx => slideIn($('.panel.one') || $('#view .panel'), dx, 0, 260);
  document.querySelectorAll('[data-mzf]').forEach(b => b.addEventListener('click', () => { mz = newMz(b.dataset.mzf, { lim: mz.lim }); render(); }));
  document.querySelectorAll('[data-mzl]').forEach(b => b.addEventListener('click', () => { mz = newMz(mz.f, { lim: +b.dataset.mzl, g: mz.g, gname: mz.gname }); render(); }));
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { openGame = b.dataset.goto; rvPos[openGame] = +b.dataset.ply; rvPos['go:' + openGame] = 1; gf = { res: 'all', more: true, sort: 'new', col: 'all' }; location.hash = '#partije'; }));
  document.querySelectorAll('[data-quick]').forEach(b => b.addEventListener('click', () => { mz = newMz('all', { lim: +b.dataset.quick }); location.hash = '#napake'; }));
  document.querySelectorAll('[data-cont]').forEach(b => b.addEventListener('click', () => { openGame = b.dataset.cont; rvPos['go:' + openGame] = 1; gf = { res: 'all', more: true, sort: 'new', col: 'all' }; }));
  $('#csvOut')?.addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([X.csv(S.hist || [])], { type: 'text/csv' })); a.download = 'sah-2000-rating.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  $('#shareApp')?.addEventListener('click', async () => { const url = location.origin + location.pathname; try { if (navigator.share) await navigator.share({ title: 'Šah 2000', url }); else { await navigator.clipboard.writeText(url); toast('Povezava kopirana.'); } } catch (e) { /* preklicano */ } });
  // Nastavitve
  $('#pushOn')?.addEventListener('click', enablePush);
  document.querySelectorAll('#fbRefresh').forEach(b => b.addEventListener('click', () => refresh()));
  $('#coachAi')?.addEventListener('click', () => coachAi(false));
  document.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => { const i = $('#' + b.dataset.show); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Pokaži' : 'Skrij'; }));
  document.querySelectorAll('[data-check]').forEach(b => b.addEventListener('click', async () => { const k = b.dataset.check, out = $(k === 'user' ? '#ckUser' : k === 'li' ? '#ckLi' : '#ckGem'); out.textContent = 'Preverjam…';
    try {
      if (k === 'user') { const u = $('#user').value.trim(); if (!u) throw new Error('Vpiši uporabniško ime.'); const p = await ($('#platform').value === 'lichess' ? D.lichessProfile : D.chesscomProfile)(u); out.innerHTML = `<span class="cls best">Najden.</span> Rapid ${p.rapid ?? 'brez ratinga'}, blitz ${p.blitz ?? 'brez ratinga'}${p.rapidGames ? `, ${p.rapidGames} rapid partij` : ''}.`; }
      else if (k === 'li') { const t = $('#liToken').value.trim(); if (!t) throw new Error('Vpiši žeton.'); const w = await D.lichessWeakThemes(t); out.innerHTML = `<span class="cls best">Žeton deluje.</span> Tem z dovolj nalogami: ${w.length}.`; }
      else { const key = $('#gemKey').value.trim(); if (!key) throw new Error('Vpiši ključ.'); const r = await D.askGemini(key, $('#gemModel').value.trim(), 'Odgovori z eno besedo: deluje'); out.innerHTML = `<span class="cls best">Ključ deluje.</span> Odgovor: ${esc(r.slice(0, 40))}`; }
    } catch (err) { out.innerHTML = `<span class="cls blunder">Ne deluje.</span> ${esc(k === 'user' ? 'Uporabnika ni mogoče najti ali ni povezave.' : err.message)}`; } }));
  $('#aiReview')?.addEventListener('click', async () => {
    const out = $('#aiOut');
    if (!S.gemKey) { out.textContent = 'Za AI pregled vpiši Gemini ključ v Nastavitvah.'; return; }
    out.textContent = 'AI razmišlja…';
    const st = live.stats, ph = phase(), gi = gamesInsight();
    try {
      out.innerHTML = md(await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Odgovori v slovenščini, neposredno in brez olepševanja, največ 8 kratkih stavkov, brez markdowna. Igralec: rating ${rating()} (${S.platform}), cilj 2000, faza učenja "${ph.name}", ${+S.minutes || 45} minut na dan. Zadnjih ${st.n} partij: ${st.w} zmag, ${st.d} remijev, ${st.l} porazov, ${st.timeoutPct} % porazov na čas, z belimi ${st.white} % točk, s črnimi ${st.black} %. Otvoritve (ime, partij, % točk): ${st.openings.map(o => `${o.name} ${o.n} ${o.score}%`).join('; ') || 'premalo podatkov'}. Analizirane partije: ${gi ? JSON.stringify(gi) : 'ni podatka'}. Najšibkejše taktične teme: ${live.weak.slice(0, 3).map(w => w.key).join(', ') || 'ni podatka'}. Povej tri konkretne stvari, na katere naj se ta teden osredotoči, in eno, ki naj jo neha delati. Sklepaj samo iz teh številk.`));
    } catch (err) { out.textContent = err.message; }
  });
  $('#settings')?.addEventListener('submit', e => {
    e.preventDefault();
    const userChanged = S.user !== $('#user').value.trim() || S.platform !== $('#platform').value || S.liUser !== $('#liUser').value.trim() || S.liToken !== $('#liToken').value.trim();
    for (const id of ['platform', 'user', 'manualRating', 'minutes', 'liUser', 'liToken', 'gemKey', 'gemModel', 'look', 'theme']) S[id] = $('#' + id).value.trim();
    S.cap = +$('#cap').value; S.pgoal = +$('#pgoal').value; S.coords = $('#coords').value === '1'; S.haptic = $('#haptic').value === '1'; S.calm = $('#calm').value === '1'; S.depth = +$('#depth').value; S.autoAn = $('#autoAn').value === '1'; S.sound = $('#sound').value === '1';
    S.nowMin = 0; save(); applyTheme(); toast('Nastavitve shranjene.');
    if (userChanged) { live.profile = null; live.games = []; live.stats = null; live.weak = []; live.today = null; live.days = []; live.pz = null; refresh(); } else render();
  });
  $('#bkExport')?.addEventListener('click', async () => { const code = btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, S: { ...S, vapid: undefined } })))); try { await navigator.clipboard.writeText(code); $('#bkMsg').textContent = `Koda je kopirana (${Math.round(code.length / 1024)} kB). Vsebuje tudi tvoje ključe, zato je ne objavljaj.`; } catch (err) { $('#bkIn').hidden = false; $('#bkIn').value = code; $('#bkMsg').textContent = 'Kopiranje ni uspelo, kodo označi in kopiraj ročno.'; } });
  $('#bkImportBtn')?.addEventListener('click', () => { $('#bkIn').hidden = false; $('#bkImport').hidden = false; $('#bkIn').focus(); });
  $('#bkImport')?.addEventListener('click', () => { try { const o = JSON.parse(decodeURIComponent(escape(atob($('#bkIn').value.trim())))); if (!o || o.v !== 1 || !o.S) throw new Error('napačna koda'); const vap = S.vapid; for (const k of Object.keys(S)) delete S[k]; Object.assign(S, o.S, { vapid: vap }); save(); toast('Podatki uvoženi.'); applyTheme(); refresh(); } catch (err) { $('#bkMsg').textContent = 'Koda ni veljavna. Kopiraj jo v celoti z druge naprave.'; } });
  let wipeArmed = false;
  $('#wipe')?.addEventListener('click', e => { if (!wipeArmed) { wipeArmed = true; e.target.textContent = 'Res izbrišem vse? Pritisni še enkrat'; setTimeout(() => { wipeArmed = false; if (e.target.isConnected) e.target.textContent = 'Izbriši vse podatke na tej napravi'; }, 4000); return; } try { localStorage.removeItem(KEY); localStorage.removeItem('sah2000-cache'); } catch (err) { /* nič */ } location.reload(); });
  $('#updNow')?.addEventListener('click', async () => { try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (err) { /* nič */ } location.reload(); });
  const ins = $('#install'); if (ins && installEvt) { ins.hidden = false; ins.addEventListener('click', async () => { installEvt.prompt(); installEvt = null; ins.hidden = true; }); }
  if (keepY) scrollTo(0, keepY); else scrollTo(0, 0);
}
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; const b = $('#install'); if (b) b.hidden = false; });
addEventListener('online', () => { $('#offline').hidden = true; refresh(true); });
addEventListener('offline', () => { $('#offline').hidden = false; });
addEventListener('error', e => { if (e.message) toast('Napaka v aplikaciji: ' + String(e.message).slice(0, 80)); });
addEventListener('unhandledrejection', () => {});
addEventListener('keydown', e => { if (document.querySelector('#sheet')) { if (e.key === 'Escape' && sheetClose) sheetClose(false); return; } if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return; const k = ['danes', 'partije', 'napake', 'napredek', 'nastavitve'][+e.key - 1]; if (k) { location.hash = '#' + k; return; }
  if (e.key === '?') { toast('Tipke: 1–5 zavihki · v pregledu ← → · v vadbi N, H, R, Z', { ms: 6000 }); return; }
  if (lastView === 'napake') { const q = { n: '[data-mz="next"]', ArrowRight: '[data-mz="next"]', h: '.puzzle [data-a="hint"]', r: '.puzzle [data-a="show"]', z: '.puzzle [data-a="why"]' }[e.key]; if (q) { e.preventDefault(); $(q)?.click(); } } });
document.querySelector('nav')?.addEventListener('click', e => { const a = e.target.closest('a'); if (a && a.getAttribute('aria-current') === 'page') { e.preventDefault(); scrollTo({ top: 0, behavior: S.calm ? 'auto' : 'smooth' }); } });
const TABS = ['danes', 'partije', 'napake', 'napredek', 'nastavitve'];
let navFrom = TABS.indexOf(location.hash.slice(1) || 'danes');
const navigate = () => { const to = TABS.indexOf(location.hash.slice(1) || 'danes'), dir = Math.sign(to - navFrom); navFrom = to; render(); if (dir) stagger('#view > *', dir * 28, 0); else stagger('#view > *', 0, 8); };
// poteg s prstom levo/desno zamenja zavihek (ne na šahovnici, drsnih vrsticah, tabelah in vnosnih poljih)
{ let sx = 0, sy = 0, st = 0, okStart = false;
  addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); okStart = e.touches.length === 1 && !document.querySelector('#sheet') && !e.target.closest('.cgb, cg-board, .pick, .moves, .graph, table, input, select, textarea, nav, .chips, .kms, .heat'); }, { passive: true });
  addEventListener('touchend', e => { if (!okStart) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; if (Date.now() - st > 600 || Math.abs(dx) < 90 || Math.abs(dy) > Math.abs(dx) * 0.45) return;
    const at = TABS.indexOf(location.hash.slice(1) || 'danes'), to = at + (dx < 0 ? 1 : -1); if (to >= 0 && to < TABS.length) location.hash = '#' + TABS[to]; }, { passive: true }); }
applyTheme();
addEventListener('hashchange', navigate);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// ko se vrneš iz Lichessa v aplikacijo, se številke osvežijo same
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - live.at > 20000) refresh(true); });
addEventListener('focus', () => { if (Date.now() - live.at > 20000) refresh(true); });
render();
setTimeout(() => { import('./board.js').catch(() => {}); import('./analyze.js').catch(() => {}); }, 1500);
fetch('config.json').then(r => r.json()).then(c => { CFG = c || {}; }).catch(() => {}).finally(() => refresh(!!live.cached));

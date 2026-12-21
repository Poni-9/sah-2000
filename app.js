import * as P from './plan.js';
import * as D from './data.js';
import { coachReport, coachPrompt } from './coach.js';

const KEY = 'sah2000';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Pon', 'Tor', 'Sre', 'Čet', 'Pet', 'Sob', 'Ned'];
const SHORT = { T: 'Takt.', R: 'Račun.', K: 'Konč.', S: 'Strat.', O: 'Otv.', P: 'Partija', A: 'Analiza' };

const S = Object.assign({ platform: 'chesscom', user: '', liUser: '', liToken: '', manualRating: 800, minutes: 45, gemKey: '', gemModel: 'gemini-3.5-flash', done: {}, mistakes: [], notes: {} }, load());
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
if (S.minutes === 'auto' || !+S.minutes) S.minutes = 45;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* brez shrambe aplikacija še vedno dela */ } }

const live = { profile: null, games: [], stats: null, weak: [], today: null, days: [], pz: null, error: '', loading: false, at: 0 };
let CFG = {};
const liName = () => S.liUser || (S.platform === 'lichess' ? S.user : '') || CFG.lichessUser || '';
const todayIso = () => P.isoInLjubljana();
const minutesFor = () => +S.nowMin || +S.minutes || 45;
const doneCount = iso => S.done[iso] === true ? 1 : (+S.done[iso] || 0);
const curK = () => (S.cur && S.cur.iso === todayIso() ? S.cur.k : 0);
const rating = () => live.profile?.rapid || live.profile?.blitz || +S.manualRating || 800;
const phase = () => P.phaseFor(rating(), S.platform);
const ctx = () => ({ platform: S.platform, weakThemes: live.weak.map(w => w.key) });

async function refresh(quiet) {
  live.loading = true; live.error = ''; if (!quiet) render();
  const jobs = [];
  if (S.user) {
    const prof = S.platform === 'lichess' ? D.lichessProfile : D.chesscomProfile;
    const games = S.platform === 'lichess' ? D.lichessGames : D.chesscomGames;
    jobs.push(prof(S.user).then(p => { live.profile = p; }).catch(() => { live.error = `Ne najdem uporabnika »${S.user}« ali ni povezave. Uporabljam ročno vpisan rating.`; }));
    jobs.push(games(S.user, 30).then(g => { live.games = g; live.stats = D.summarize(g); }).catch(() => {}));
  }
  const li = liName();
  if (li) jobs.push(D.lichessToday(li).then(t => { live.today = t.today; live.days = t.days; }).catch(() => {}));
  if (S.liToken) jobs.push(D.lichessPuzzleToday(S.liToken).then(x => { live.pz = x; }).catch(() => {}));
  if (S.liToken) jobs.push(D.lichessWeakThemes(S.liToken).then(w => { live.weak = w.filter(x => P.THEMES[x.key]); }).catch(() => {}));
  await Promise.all(jobs);
  // en zapis ratinga na dan (samo iz profila, ne ročno vpisan): iz tega se računa dejanski tempo
  if (live.profile && (live.profile.rapid || live.profile.blitz)) { const iso = todayIso(), r = rating(); S.hist = (S.hist || []).filter(x => x.iso !== iso).concat({ iso, r }).slice(-800); save(); }
  live.loading = false; live.at = Date.now(); render();
  coachAi(true); // novo AI poročilo samo, ko so se številke spremenile
}

/* ---------- pogledi ---------- */
function blockHtml(b, i) {
  const links = (b.links || []).map((l, j) => `<a class="go${j ? ' second' : ''}" href="${esc(l[0])}" target="_blank" rel="noopener">${esc(l[1])}</a>`).join('');
  let extra = '';
  if (b.usesOpeningStats && live.stats?.openings?.length) {
    const o = live.stats.openings[0];
    extra = `<p class="note">Iz tvojih zadnjih partij: najslabše ti gre <b>${esc(o.name)}</b> (${o.score} % točk v ${o.n} partijah). Danes poglej najprej to.</p>`;
  }
  if (b.analyzer) extra = `<div id="analyzer"></div>`;
  return `<li class="block k${b.kind}">
    <div class="row"><h2>${esc(b.title)}</h2><span class="min">${b.min} min</span></div>
    <p>${esc(b.text)}</p>
    ${b.spot ? `<p class="spot"><b>Kako opaziš:</b> ${esc(b.spot)}</p>` : ''}
    ${b.task ? `<p class="spot"><b>Naloga za partijo:</b> ${esc(b.task)}</p>` : ''}
    ${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}
    <p class="how">${esc(b.how)}</p>${extra}
    <div class="actions">${links}</div></li>`;
}

function coachFacts() {
  const t = live.today || {}, now = Date.now(), dayMs = 86400000;
  const prev = live.days.filter(d => d.end <= now && d.puzzles >= 5)[0] || null;
  const gToday = live.games.filter(g => g.when >= new Date().setHours(0, 0, 0, 0)).length + 0;
  const liGames7 = live.days.filter(d => d.start >= now - 7 * dayMs).reduce((a, d) => a + d.games, 0);
  const games7 = live.games.filter(g => g.when >= now - 7 * dayMs).length + liGames7;
  return { puzzles: t.puzzles || 0, wins: t.wins || 0, pct: t.pct, before: t.before, after: t.after, medianSec: live.pz?.medianSec ?? null, activeMin: live.pz?.activeMin ?? null,
    themes: (live.pz?.themes || []).filter(x => P.THEMES[x.key]).slice(0, 12), avgRating: live.pz?.avgRating ?? null, gamesToday: gToday + (t.games || 0), games7: (S.user || liName()) ? games7 : null,
    prev: prev ? { puzzles: prev.puzzles, pct: prev.pct } : null, planMin: +S.minutes || 45, done: doneCount(todayIso()) };
}
function coachHtml() {
  if (!live.today) return '';
  const f = coachFacts(), r = coachReport(f), sig = `${todayIso()}|${f.puzzles}|${f.wins}|${f.gamesToday}`;
  const ai = S.coach && S.coach.sig === sig ? S.coach.text : '';
  const list = (title, arr) => arr.length ? `<h3>${title}</h3><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  return `<section class="panel coach ${r.grade}" data-sig="${esc(sig)}"><div class="row"><h2>Trener: ${esc(r.headline)}</h2></div>
    ${ai ? `<div class="ai">${esc(ai)}</div><details><summary>Številke in pravila</summary>${list('Kako je šlo', r.went)}${list('Kaj to pomeni', r.means)}${list('Kaj izboljšaj', r.improve)}</details>`
      : `${list('Kako je šlo', r.went)}${list('Kaj to pomeni', r.means)}${list('Kaj izboljšaj', r.improve)}`}
    <div class="actions">${r.next ? `<a class="go" href="${esc(r.next.url)}" target="_blank" rel="noopener">${esc(r.next.label)}</a>` : ''}${S.gemKey ? `<button type="button" class="go second" id="coachAi">${ai ? 'Osveži AI poročilo' : 'AI poročilo trenerja'}</button>` : ''}</div>
    <p class="msg" id="coachMsg"></p>
    ${S.liToken ? '' : '<small>Brez Lichess žetona trener ne vidi tempa (sekunde na nalogo) in tem. Vpiši ga v Nastavitvah.</small>'}${S.gemKey ? '' : '<small>Z Gemini ključem v Nastavitvah dobiš še AI poročilo v prostem besedilu.</small>'}</section>`;
}
async function coachAi(auto) {
  const el = document.querySelector('.coach'); if (!el || !S.gemKey || !live.today) return;
  const f = coachFacts(), sig = el.dataset.sig;
  if (auto && (S.coach?.sig === sig || (!f.puzzles && !f.gamesToday))) return;
  const msg = $('#coachMsg'); if (msg) msg.textContent = 'Trener piše poročilo…';
  try { const text = await D.askGemini(S.gemKey, S.gemModel, coachPrompt(f, coachReport(f), rating(), P.GOAL)); if (text) { S.coach = { sig, text }; save(); render(); } }
  catch (err) { const m = $('#coachMsg'); if (m) m.textContent = err.message; }
}

function feedbackHtml() {
  const li = liName();
  if (!li) return `<section class="panel"><h2>Danes na Lichessu</h2><p class="note">Vpiši Lichess uporabniško ime v <a href="#nastavitve">Nastavitvah</a>, da tukaj vidiš, koliko nalog si rešil in kako natančno.</p></section>`;
  const t = live.today;
  if (!t) return `<section class="panel"><h2>Danes na Lichessu</h2><p class="how">${live.loading ? 'Berem podatke…' : 'Podatkov ni bilo mogoče prebrati. Poskusi Osveži.'}</p><div class="actions"><button type="button" class="go second" id="fbRefresh">Osveži</button></div></section>`;
  const diff = t.before != null && t.after != null ? t.after - t.before : null;
  let verdict = 'Danes še ni rešenih nalog.', cls = '';
  if (t.puzzles) {
    if (t.pct < 70) { verdict = `Prehitro rešuješ: ${t.pct} % je pod ciljem 80 %. Pri vsaki nalogi izračunaj rešitev do konca, preden premakneš. Raje 15 nalog pravilno kot 50 na hitro.`; cls = 'bad'; }
    else if (t.pct < 80) { verdict = `${t.pct} % je blizu cilja 80 %. Še malo počasneje, posebej pri prvi potezi.`; cls = 'mid'; }
    else if (t.pct <= 92) { verdict = `${t.pct} % je v ciljnem območju. Tak tempo drži.`; cls = 'good'; }
    else { verdict = `${t.pct} % pomeni, da so naloge prelahke. Na Lichessu dvigni stopnjo težavnosti na »Težje«.`; cls = 'mid'; }
  }
  const th = live.pz?.themes?.filter(x => P.THEMES[x.key]).slice(0, 6) || [];
  const when = live.at ? new Date(live.at).toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<section class="panel fb"><div class="row"><h2>Danes na Lichessu</h2><button type="button" class="mini" id="fbRefresh">Osveži${when ? ' (' + when + ')' : ''}</button></div>
    <div class="stats"><div><b>${t.puzzles}</b><span>rešenih nalog</span></div><div><b>${t.wins}</b><span>pravilnih</span></div><div class="${cls}"><b>${t.pct == null ? '–' : t.pct + ' %'}</b><span>natančnost (cilj 80 %)</span></div>
    <div><b>${t.after ?? live.profile?.puzzle ?? '–'}</b><span>rating nalog${diff != null ? ` (${diff > 0 ? '+' : ''}${diff} danes)` : ''}</span></div></div>
    ${th.length ? `<table><thead><tr><th>Tema danes</th><th>Nalog</th><th>Pravilnih</th></tr></thead><tbody>${th.map(x => `<tr><td>${esc(P.THEMES[x.key][0])}</td><td>${x.n}</td><td>${x.pct} %</td></tr>`).join('')}</tbody></table>${live.pz.avgRating ? `<small>Povprečna težavnost današnjih nalog: ${live.pz.avgRating}.</small>` : ''}` : (S.liToken ? '' : `<small>Z Lichess žetonom v Nastavitvah vidiš tudi razčlenitev po temah.</small>`)}
    <small>Lichess šteje dan po času UTC (od 1.00 do 1.00 po našem zimskem času). Številke se osvežijo, ko se vrneš v aplikacijo.</small></section>`;
}

function viewToday() {
  const iso = todayIso(), ph = phase(), k = curK(), mins = minutesFor(), day = P.buildDay(iso, ph.id, mins, ctx(), k);
  const cnt = doneCount(iso);
  const week = P.weekOverview(iso, ph.id, +S.minutes || 45, ctx());
  const auto = '';
  const date = new Date(P.parseIso(iso)).toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `<header class="top">
      <div class="date">${esc(date)}</div>
      <h1>${esc(day.title)}</h1>
      <div class="chips"><span class="chip">${day.minutes} min</span><span class="chip">Faza ${ph.id}: ${esc(ph.name)}</span><span class="chip">Rating ${rating()} → ${P.GOAL}</span><span class="chip">Niz ${streak()} dni</span><span class="chip">Danes opravljeno: <b>${cnt}</b></span></div>
      <div class="pick" role="group" aria-label="Koliko časa imaš zdaj"><span>Imam</span>${[10, 20, 30, 45, 60, 90].map(m => `<button type="button" data-min="${m}" aria-pressed="${m === mins}">${m}</button>`).join('')}<span>min</span></div>
      ${k ? `<p class="auto">Dodatna lekcija št. ${k + 1} za danes. <a href="#danes" id="backMain">Nazaj na glavno lekcijo dneva</a></p>` : ''}
      ${live.error ? `<p class="err">${esc(live.error)}</p>` : ''}
      ${!S.user ? `<p class="note">Vpiši uporabniško ime v <a href="#nastavitve">Nastavitvah</a>, da se lekcije prilagodijo tvojemu ratingu in partijam.</p>` : ''}
    </header>
    ${newGameHtml()}
    ${feedbackHtml()}
    ${coachHtml()}
    ${(() => { const n = P.dueMistakes(S.mistakes, iso).length; return n ? `<p class="note" id="dueNote">Najprej 5 minut: <a href="#napake">ponovi ${n} ${n === 1 ? 'svojo napako' : n === 2 ? 'svoji napaki' : n < 5 ? 'svoje napake' : 'svojih napak'}</a>, ki ${n === 1 ? 'je' : n === 2 ? 'sta' : n < 5 ? 'so' : 'je'} danes na vrsti. Lastne napake se ponavljajo v partijah, zato to prinese največ.</p>` : ''; })()}
    <ol class="blocks">${day.blocks.map(blockHtml).join('')}</ol>
    <div class="actions"><button type="button" class="go ok" id="doneNext">Opravljeno, daj naslednjo lekcijo</button><button type="button" class="go second" id="skipNext">Druga lekcija (brez štetja)</button></div>
    <p class="auto">Lekcij na dan ni omejenih. Vsaka naslednja ima drugo temo. Čas zgoraj lahko spremeniš za vsako posebej.</p>${auto}
    <section class="panel"><h2>Ta teden</h2>
      <div class="week">${week.map((d, i) => `<div class="${d.iso === iso ? 'today ' : ''}${S.done[d.iso] ? 'full' : ''}"><b>${DAYS[i]}</b><span>${esc(SHORT[d.type])}</span><i>${d.minutes}′</i></div>`).join('')}</div>
    </section>`;
}

function streak() {
  let n = 0, t = P.parseIso(todayIso());
  if (!S.done[todayIso()]) t -= 86400000;
  for (;;) { const iso = new Date(t).toISOString().slice(0, 10); if (!S.done[iso]) break; n++; t -= 86400000; }
  return n;
}

function viewProgress() {
  const r = rating(), ph = phase(), cc = P.toChessCom(r, S.platform), st = live.stats;
  const pct = Math.max(0, Math.min(100, Math.round(100 * (cc - 400) / (P.GOAL - 400))));
  const doneDays = Object.keys(S.done).reduce((a, k) => a + doneCount(k), 0);
  const rows = [[20, '1400–1500, potem stagnacija'], [30, 'okoli 1500–1600 v 2 letih'], [45, '1700–1900 v 2–3 letih'], [75, '2000 mogoč v 3–5 letih']];
  return `<header class="top"><h1>Napredek</h1>
      <div class="chips"><span class="chip">Rating <b>${r}</b>${live.profile ? '' : ' (ročno)'}</span><span class="chip">Do cilja še <b>${Math.max(0, P.GOAL - r)}</b></span><span class="chip">Opravljenih lekcij <b>${doneDays}</b></span></div>
    </header>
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
    ${live.days.length ? `<section class="panel"><h2>Naloge po dnevih</h2>
      <table><thead><tr><th>Dan</th><th>Nalog</th><th>Natančnost</th><th>Rating</th></tr></thead><tbody>${live.days.filter(d => d.puzzles).slice(0, 10).map(d => `<tr><td>${new Date(d.start).toLocaleDateString('sl-SI', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })}</td><td>${d.puzzles}</td><td>${d.pct} %</td><td>${d.after ?? '–'}</td></tr>`).join('')}</tbody></table>
      <small>Rating nalog se prvih nekaj dni hitro premika, ker Lichess šele išče tvojo raven. Primerjaj ga po tednih, ne po dnevih.</small></section>` : ''}
    <section class="panel"><h2>Koliko časa za kakšen rezultat</h2>
      <table><thead><tr><th>Na dan</th><th>Realen doseg (Lichess rapid)</th></tr></thead><tbody>${rows.map(x => `<tr><td>${x[0]} min</td><td>${x[1]}</td></tr>`).join('')}</tbody></table>
      <small>To so ocene, ne meritve. Privzeto je 45 min na dan, pri vsaki lekciji pa lahko izbereš, koliko časa imaš.</small>
    </section>`;
}

function viewMistakes() {
  const due = P.dueMistakes(S.mistakes, todayIso()), later = S.mistakes.length - due.length, list = due;
  return `<header class="top"><h1>Moje napake</h1><p>Pozicije iz tvojih partij, kjer si izgubil največ. Danes na vrsti: <b>${due.length}</b>${later ? `, ${later} pride kasneje` : ''}. Pravilno rešena pride spet čez 1, 3, 7, 21 in 60 dni; napačna že jutri.</p></header>
    ${list.length ? `<ol class="blocks">${list.map(m => `<li class="block kA"><div class="row"><h2>${m.moveNo}. poteza, odigral si ${esc(m.played)}</h2><span class="min">−${m.loss} %</span></div>
      <div class="puzzle" data-id="${esc(m.id)}"></div></li>`).join('')}</ol>` : `<p class="note">${S.mistakes.length ? 'Za danes si vse ponovil. Naslednje pridejo po razmiku.' : 'Tu še ni ničesar. Napake se dodajo, ko v sobotni lekciji analiziraš partijo.'}</p>`}
    <section class="panel"><h2>Analiziraj partijo zdaj</h2><div id="analyzer"></div></section>`;
}

function viewSettings() {
  const sel = (v, cur) => v === String(cur) ? 'selected' : '';
  return `<header class="top"><h1>Nastavitve</h1></header>
    <form class="panel" id="settings" autocomplete="off">
      <label for="platform">Kje igraš partije</label>
      <select id="platform"><option value="chesscom" ${sel('chesscom', S.platform)}>chess.com</option><option value="lichess" ${sel('lichess', S.platform)}>Lichess</option></select>
      <label for="user">Uporabniško ime tam</label><input id="user" value="${esc(S.user)}" placeholder="npr. blaz05" inputmode="text">
      <label for="manualRating">Rating, če uporabniškega imena ni (rapid)</label><input id="manualRating" type="number" min="100" max="2800" value="${esc(S.manualRating)}">
      <label for="minutes">Privzeto minut za lekcijo</label>
      <select id="minutes">${[10, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${sel(String(m), S.minutes)}>${m} min</option>`).join('')}</select>
      <label for="liUser">Lichess uporabniško ime za naloge (neobvezno)</label><input id="liUser" value="${esc(S.liUser)}" placeholder="da aplikacija vidi, koliko nalog si rešil">
      <label for="liToken">Lichess žeton za najšibkejše teme (neobvezno)</label><input id="liToken" value="${esc(S.liToken)}" placeholder="lip_…">
      <small><a href="https://lichess.org/account/oauth/token/create?scopes[]=puzzle:read&description=Sah+2000" target="_blank" rel="noopener">Ustvari žeton na Lichessu</a> (samo pravica branja nalog). Z njim lekcije taktike izbirajo temo, kjer ti gre najslabše.</small>
      <label for="gemKey">Gemini API ključ za AI razlage (neobvezno)</label><input id="gemKey" value="${esc(S.gemKey)}" placeholder="AIza…">
      <label for="gemModel">Gemini model</label><input id="gemModel" value="${esc(S.gemModel)}">
      <small>Ključi in žetoni ostanejo samo v tem brskalniku. Na vsaki napravi jih vpišeš enkrat.</small>
      <div class="actions"><button class="go" type="submit">Shrani</button></div>
    </form>
    <section class="panel"><h2>Dnevno obvestilo</h2>
      <p>Obvestilo za šah pride iz StudyLocka ob začetku bloka »Šah« v dnevnem planu in odpre to aplikacijo. Spodnji gumb je samo za ročni preizkus obvestil iz te aplikacije.</p>
      <div class="actions"><button class="go" id="pushOn" type="button">Vklopi obvestila na tej napravi</button></div>
      <div id="pushOut"></div>
    </section>`;
}

/* ---------- šahovnica ---------- */
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
async function mountPuzzle(el, m, onSolved) {
  const A = await import('./analyze.js');
  const flip = m.color === 'b';
  let from = null, shown = false;
  const draw = msg => {
    const b = A.fenBoard(m.fen); let html = '';
    for (let rr = 0; rr < 8; rr++) for (let ff = 0; ff < 8; ff++) {
      const r = flip ? 7 - rr : rr, f = flip ? 7 - ff : ff, sq = 'abcdefgh'[f] + (8 - r), pc = b[r][f];
      const hl = shown && (sq === m.bestUci.slice(0, 2) || sq === m.bestUci.slice(2, 4));
      html += `<button type="button" class="sq ${(r + f) % 2 ? 'dk' : 'lt'}${sq === from ? ' sel' : ''}${hl ? ' best' : ''}" data-sq="${sq}" aria-label="${sq}">${pc ? `<span class="${pc === pc.toUpperCase() ? 'wp' : 'bp'}">${GLYPH[pc.toLowerCase()]}</span>` : ''}</button>`;
    }
    el.innerHTML = `<div class="board">${html}</div>
      <p class="how">${m.color === 'w' ? 'Beli' : 'Črni'} na potezi. Odigral si <b>${esc(m.played)}</b>. Poišči boljšo potezo.</p>
      <p class="msg">${msg || ''}</p>
      <div class="actions"><button type="button" class="go second" data-a="show">Pokaži rešitev</button>
      <a class="go second" target="_blank" rel="noopener" href="https://lichess.org/analysis/standard/${esc(m.fen.replace(/ /g, '_'))}">Odpri v analizi</a>
      ${S.gemKey ? '<button type="button" class="go second" data-a="ai">AI razlaga</button>' : ''}</div><div class="ai"></div>`;
  };
  draw();
  let missed = false;
  el.addEventListener('click', async e => {
    const sq = e.target.closest('.sq')?.dataset.sq, a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'show') { shown = true; if (!missed) { missed = true; Object.assign(m, P.mistakeAnswered(m, false, todayIso())); save(); } draw(`Najboljša poteza: <b>${esc(m.best)}</b>. Zapiši si v eni povedi, zakaj je nisi videl. Pozicija pride spet jutri.`); return; }
    if (a === 'ai') {
      const out = el.querySelector('.ai'); out.textContent = 'AI razmišlja…';
      try {
        out.textContent = await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Odgovori v slovenščini, največ 5 kratkih stavkov, brez uvoda. Pozicija (FEN): ${m.fen}. Igralec z ratingom ${rating()} je odigral ${m.played}. Stockfish pravi, da je najboljša ${m.best} (varianta v UCI: ${m.line}). Ocena pred potezo ${m.before / 100}, po potezi ${m.after / 100} kmeta z igralčevega vidika. Razloži idejo najboljše poteze in kateri vzorec naj si igralec zapomni. Ne izmišljuj si drugih variant, drži se podane.`);
      } catch (err) { out.textContent = err.message; }
      return;
    }
    if (!sq || shown) return;
    if (!from) { from = sq; draw(); return; }
    const uci = from + sq; from = null;
    if (uci === m.bestUci.slice(0, 4)) { shown = true; if (!missed) Object.assign(m, P.mistakeAnswered(m, true, todayIso())); m.seen = Date.now(); save(); draw(`Pravilno: <b>${esc(m.best)}</b>. ${missed ? 'Ker ni šlo v prvo, pride spet jutri.' : `Spet pride ${m.due}.`}`); if (onSolved) onSolved(); }
    else { if (!missed) { missed = true; Object.assign(m, P.mistakeAnswered(m, false, todayIso())); save(); } draw('To ni najboljša poteza. Poskusi še enkrat ali pokaži rešitev.'); }
  });
}

// Nova partija: ko jo aplikacija zazna, jo sama analizira in pokaže tri največje napake.
let gameAn = null;
function newGameHtml() {
  const last = live.games.find(g => g.pgn); if (!last) return '';
  const mine = gameAn && gameAn.url === last.url;
  if (!mine && (last.when < Date.now() - 3 * 86400000 || S.lastAnalyzed === last.url)) return '';
  const res = last.result === 'win' ? 'zmaga' : last.result === 'loss' ? 'poraz' : 'remi';
  const how = last.result === 'loss' ? ({ timeout: 'Izgubil si na čas.', checkmated: 'Izgubil si z matom.', resigned: 'Predal si.', abandoned: 'Partijo si zapustil.' }[last.how] || '') : '';
  return `<section class="panel game"><h2>Nova partija: ${res} proti ${esc(last.oppName)}${last.oppRating ? ' (' + last.oppRating + ')' : ''}</h2>
    <p class="how">${esc(last.opening)}, ${last.color === 'w' ? 'beli' : 'črni'}. ${how} <a href="${esc(last.url)}" target="_blank" rel="noopener">Odpri partijo</a></p>
    <p class="msg" id="gaMsg">${esc(mine ? gameAn.msg : 'Pripravljam analizo…')}</p><div id="gaOut"></div></section>`;
}
async function autoAnalyze() {
  const out = $('#gaOut'), last = live.games.find(g => g.pgn); if (!out || !last) return;
  if (gameAn && gameAn.url === last.url) {
    if (gameAn.status === 'done') for (const f of gameAn.found) { const d = document.createElement('div'); d.className = 'puzzle'; out.appendChild(d); mountPuzzle(d, f); }
    return;
  }
  gameAn = { url: last.url, status: 'run', msg: 'Nalagam računalnik…', found: [] };
  const say = t => { gameAn.msg = t; const m = $('#gaMsg'); if (m) m.textContent = t; };
  try {
    const A = await import('./analyze.js');
    const found = await A.findMistakes(last.pgn, last.color, { onProgress: (i, n) => say(`Analiziram potezo ${i} od ${n}…`) });
    for (const f of found) { f.id = `${f.fen}|${f.played}`; if (!S.mistakes.some(x => x.id === f.id)) S.mistakes.push({ ...f, added: Date.now() }); }
    S.mistakes = S.mistakes.slice(-60); S.lastAnalyzed = last.url; save();
    gameAn.found = found; gameAn.status = 'done';
    gameAn.msg = found.length ? `Tvoje ${found.length === 1 ? 'največja napaka' : found.length + ' največje napake'} v tej partiji. Pri vsaki najprej sam poišči boljšo potezo. Shranjene so v zavihku Napake za ponavljanje.` : 'V tej partiji ni večjih napak s tvoje strani. Dobro odigrano.';
  } catch (err) { gameAn.status = 'err'; gameAn.msg = 'Analiza ni uspela: ' + err.message; }
  if ((location.hash.slice(1) || 'danes') === 'danes') render(); else say(gameAn.msg);
}

function mountAnalyzer(el) {
  const last = live.games.find(g => g.pgn);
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
const VIEWS = { danes: viewToday, napredek: viewProgress, napake: viewMistakes, nastavitve: viewSettings };
function render() {
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'danes';
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'));
  $('#view').innerHTML = VIEWS[name]();
  $('#loading').hidden = !live.loading;
  const an = $('#analyzer'); if (an) mountAnalyzer(an);
  autoAnalyze();
  document.querySelectorAll('.puzzle[data-id]').forEach(el => { const m = S.mistakes.find(x => x.id === el.dataset.id); if (m) mountPuzzle(el, m); });
  const next = counted => { const iso = todayIso(); if (counted) S.done[iso] = doneCount(iso) + 1; S.cur = { iso, k: curK() + 1 }; save(); render(); scrollTo(0, 0); };
  $('#doneNext')?.addEventListener('click', () => next(true));
  $('#skipNext')?.addEventListener('click', () => next(false));
  $('#backMain')?.addEventListener('click', e => { e.preventDefault(); S.cur = { iso: todayIso(), k: 0 }; save(); render(); });
  document.querySelectorAll('.pick button').forEach(b => b.addEventListener('click', () => { S.nowMin = +b.dataset.min; save(); render(); }));
  $('#pushOn')?.addEventListener('click', enablePush);
  $('#fbRefresh')?.addEventListener('click', () => refresh());
  $('#coachAi')?.addEventListener('click', () => coachAi(false));
  $('#aiReview')?.addEventListener('click', async () => {
    const out = $('#aiOut');
    if (!S.gemKey) { out.textContent = 'Za AI pregled vpiši Gemini ključ v Nastavitvah.'; return; }
    out.textContent = 'AI razmišlja…';
    const st = live.stats, ph = phase();
    try {
      out.textContent = await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Odgovori v slovenščini, neposredno in brez olepševanja, največ 8 kratkih stavkov. Igralec: rating ${rating()} (${S.platform}), cilj 2000, faza učenja "${ph.name}", ${+S.minutes || 45} minut na dan. Zadnjih ${st.n} partij: ${st.w} zmag, ${st.d} remijev, ${st.l} porazov, ${st.timeoutPct} % porazov na čas, z belimi ${st.white} % točk, s črnimi ${st.black} %. Otvoritve (ime, partij, % točk): ${st.openings.map(o => `${o.name} ${o.n} ${o.score}%`).join('; ') || 'premalo podatkov'}. Najšibkejše taktične teme: ${live.weak.slice(0, 3).map(w => w.key).join(', ') || 'ni podatka'}. Povej tri konkretne stvari, na katere naj se ta teden osredotoči, in eno, ki naj jo neha delati. Sklepaj samo iz teh številk.`);
    } catch (err) { out.textContent = err.message; }
  });
  $('#settings')?.addEventListener('submit', e => {
    e.preventDefault();
    for (const id of ['platform', 'user', 'manualRating', 'minutes', 'liUser', 'liToken', 'gemKey', 'gemModel']) S[id] = $('#' + id).value.trim();
    S.nowMin = 0; save(); live.profile = null; live.games = []; live.stats = null; live.weak = []; live.today = null;
    location.hash = '#danes'; refresh();
  });
}
addEventListener('hashchange', render);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// ko se vrneš iz Lichessa v aplikacijo, se številke osvežijo same
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - live.at > 20000) refresh(true); });
addEventListener('focus', () => { if (Date.now() - live.at > 20000) refresh(true); });
render();
fetch('config.json').then(r => r.json()).then(c => { CFG = c || {}; }).catch(() => {}).finally(() => refresh());

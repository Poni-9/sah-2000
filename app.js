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

const live = { profile: null, games: [], stats: null, weak: [], today: null, days: [], pz: null, error: '', loading: true, at: 0 };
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
  live.loading = false; live.at = Date.now(); if (quiet && busyView()) $('#loading').hidden = true; else render();
  autoAnalyze();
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
  const full = `${ai ? `<div class="ai">${md(ai)}</div>` : ''}${list('Kako je šlo', r.went)}${list('Kaj to pomeni', r.means)}
    ${th.length ? `<table><thead><tr><th>Tema danes</th><th>Nalog</th><th>Pravilnih</th></tr></thead><tbody>${th.map(x => `<tr><td>${esc(P.THEMES[x.key][0])}</td><td>${x.n}</td><td>${x.pct} %</td></tr>`).join('')}</tbody></table>` : ''}
    <small>Lichess šteje dan po času UTC (od 1.00 do 1.00 po našem zimskem času).${S.liToken ? '' : ' Z Lichess žetonom v Nastavitvah trener vidi še tempo in teme.'}${S.gemKey ? '' : ' Z Gemini ključem dobiš še AI poročilo.'}</small>
    ${S.gemKey ? `<div class="actions"><button type="button" class="go second" id="coachAi">${ai ? 'Osveži AI poročilo' : 'AI poročilo trenerja'}</button></div>` : ''}`;
  return `<section class="panel coach ${r.grade}" data-sig="${esc(sig)}"><div class="row"><h2>Trener: ${esc(r.headline)}</h2><button type="button" class="mini" id="fbRefresh">Osveži${when ? ' ' + when : ''}</button></div>
    <p class="statline">${line}</p>
    ${r.improve.length ? `<h3>Naslednjič</h3><ul>${r.improve.slice(0, 3).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.next ? `<div class="actions"><a class="go second" href="${esc(r.next.url)}" target="_blank" rel="noopener">${esc(r.next.label)}</a></div>` : ''}
    <p class="msg" id="coachMsg"></p>
    ${fold('coach', 'Celo poročilo in številke', full)}</section>`;
}
async function coachAi(auto) {
  const el = document.querySelector('.coach'); if (!el || !S.gemKey || !live.today) return;
  const f = coachFacts(), sig = el.dataset.sig;
  if (auto && (S.coach?.sig === sig || (!f.puzzles && !f.gamesToday))) return;
  const msg = $('#coachMsg'); if (msg) msg.textContent = 'Trener piše poročilo…';
  try { const text = await D.askGemini(S.gemKey, S.gemModel, coachPrompt(f, coachReport(f), rating(), P.GOAL)); if (text) { S.coach = { sig, text }; save(); folds.add('coach'); render(); } }
  catch (err) { const m = $('#coachMsg'); if (m) m.textContent = err.message; }
}

function viewToday() {
  const iso = todayIso(), ph = phase(), k = curK(), mins = minutesFor(), day = P.buildDay(iso, ph.id, mins, ctx(), k);
  const cnt = doneCount(iso), due = P.dueMistakes(S.mistakes, iso).length;
  const week = P.weekOverview(iso, ph.id, +S.minutes || 45, ctx());
  const date = new Date(P.parseIso(iso)).toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `<header class="top">
      <div class="date">${esc(date)} · Faza ${ph.id}: ${esc(ph.name)} · rating ${rating()} · danes opravljeno ${cnt}</div>
      <h1>${esc(day.title)}</h1>
      <div class="pick" role="group" aria-label="Koliko časa imaš zdaj"><span>Imam</span>${[10, 20, 30, 45, 60, 90].map(m => `<button type="button" data-min="${m}" aria-pressed="${m === mins}">${m}</button>`).join('')}<span>min</span></div>
      ${k ? `<p class="auto">Dodatna lekcija št. ${k + 1}. <a href="#danes" id="backMain">Nazaj na glavno lekcijo</a></p>` : ''}
      ${live.error ? `<p class="err">${esc(live.error)}</p>` : ''}
    </header>
    ${gameCardHtml()}
    ${due ? `<p class="note" id="dueNote"><a href="#napake">Ponovi ${due} ${due === 1 ? 'svojo napako' : due === 2 ? 'svoji napaki' : due < 5 ? 'svoje napake' : 'svojih napak'}</a> (5 min), preden začneš.</p>` : ''}
    <ol class="blocks">${day.blocks.map(blockHtml).join('')}</ol>
    <div class="actions"><button type="button" class="go ok" id="doneNext">Opravljeno, naslednja lekcija</button><button type="button" class="go second" id="skipNext">Druga lekcija</button></div>
    ${coachHtml()}
    ${fold('week', 'Ta teden', `<div class="week">${week.map((d, i) => `<div class="${d.iso === iso ? 'today ' : ''}${S.done[d.iso] ? 'full' : ''}"><b>${DAYS[i]}</b><span>${esc(SHORT[d.type])}</span><i>${d.minutes}′</i></div>`).join('')}</div>`)}`;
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
async function mountPuzzle(el, m, onSolved) {
  const B = await import('./board.js');
  el.innerHTML = `<div class="cgb"></div>
    <p class="how">${m.color === 'w' ? 'Beli' : 'Črni'} na potezi. Odigral si <b>${esc(m.played)}</b>. Povleci boljšo potezo.</p>
    <p class="msg"></p>
    <div class="actions"><button type="button" class="go second" data-a="show">Pokaži rešitev</button>
    <a class="go second" target="_blank" rel="noopener" href="https://lichess.org/analysis/standard/${esc(m.fen.replace(/ /g, '_'))}">Odpri v analizi</a>
    ${S.gemKey ? '<button type="button" class="go second" data-a="ai">AI razlaga</button>' : ''}</div><div class="ai"></div>`;
  const cg = B.makeBoard(el.querySelector('.cgb'), { fen: m.fen, orientation: m.color === 'b' ? 'black' : 'white' });
  const say = h => { el.querySelector('.msg').innerHTML = h; };
  let missed = false, shown = false;
  const onMove = (orig, dest) => {
    const uci = B.toUci(m.fen, orig, dest);
    if (uci.slice(0, 4) === m.bestUci.slice(0, 4)) {
      shown = true; if (!missed) Object.assign(m, P.mistakeAnswered(m, true, todayIso())); m.seen = Date.now(); save();
      B.show(cg, cg.getFen(), { last: [orig, dest], shapes: [B.arrow(m.bestUci, 'green'), B.badge(dest, '✓', '#2e9e5b')] });
      say(`<span class="cls best">Pravilno: <b>${esc(m.best)}</b>.</span> ${missed ? 'Ker ni šlo v prvo, pride spet jutri.' : `Spet pride ${m.due}.`}`);
      if (onSolved) onSolved();
    } else {
      if (!missed) { missed = true; Object.assign(m, P.mistakeAnswered(m, false, todayIso())); save(); }
      B.show(cg, cg.getFen(), { last: [orig, dest], shapes: [B.arrow(uci, 'red'), B.badge(dest, '✗', '#c8342b')] });
      say('<span class="cls blunder">To ni najboljša poteza.</span> Poskusi še enkrat.');
      setTimeout(() => { if (!shown) B.show(cg, m.fen, { move: onMove }); }, 900);
    }
  };
  B.show(cg, m.fen, { move: onMove });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'show') {
      shown = true; if (!missed) { missed = true; Object.assign(m, P.mistakeAnswered(m, false, todayIso())); save(); }
      B.show(cg, m.fen, { shapes: [B.arrow(m.bestUci, 'green')] });
      say(`Najboljša poteza: <b>${esc(m.best)}</b> (zelena puščica). Zapiši si v eni povedi, zakaj je nisi videl. Pozicija pride spet jutri.`);
    } else if (a === 'ai') {
      const out = el.querySelector('.ai'); out.textContent = 'AI razmišlja…';
      try { out.innerHTML = md(await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Odgovori v slovenščini, največ 5 kratkih stavkov, brez uvoda in brez markdowna. Pozicija (FEN): ${m.fen}. Igralec z ratingom ${rating()} je odigral ${m.played}. Stockfish pravi, da je najboljša ${m.best} (varianta v UCI: ${m.line}). Razloži idejo najboljše poteze in kateri vzorec naj si igralec zapomni. Ne izmišljuj si drugih variant, drži se podane.`)); }
      catch (err) { out.textContent = err.message; }
    }
  });
}

// Partije: aplikacija jih prebere s chess.com ali Lichessa, zadnjo analizira sama, ostale na dotik.
const anState = {}; let openGame = '';
const resName = g => g.result === 'win' ? 'Zmaga' : g.result === 'loss' ? 'Poraz' : 'Remi';
const howName = g => g.result === 'loss' ? ({ timeout: 'izgubil na čas', checkmated: 'mat', resigned: 'predal', abandoned: 'zapustil partijo' }[g.how] || '') : g.result === 'win' ? ({ timeout: 'nasprotniku je zmanjkalo časa', checkmated: 'matiral si', resigned: 'nasprotnik je predal' }[g.how] || '') : '';
function gameSummary(g, found) {
  const a0 = S.gan?.[g.url];
  const extra = a0?.moves ? (() => { const x = gameInsights(g, a0); return ` Natančnost ${x.acc} %.` + (x.badTimed >= 2 && x.fast * 2 >= x.badTimed ? ` ${x.fast} od ${x.badTimed} napak si odigral v manj kot 5 s: igraš prehitro.` : ''); })() : '';
  const how = g.result === 'loss' && g.how === 'timeout' ? ' Izgubil si na čas: v otvoritvi porabi največ 2 minuti in igraj tempo z dodatkom.' : '';
  if (!found.length) return 'Brez večjih napak s tvoje strani.' + extra + how;
  const ph = m => m.moveNo <= 12 ? 'v otvoritvi' : m.moveNo <= 35 ? 'v središčnici' : 'v končnici';
  const cnt = {}; for (const m of found) cnt[ph(m)] = (cnt[ph(m)] || 0) + 1;
  const where = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], big = found.slice().sort((a, b) => b.loss - a.loss)[0];
  return `${found.length} ${found.length === 1 ? 'večja napaka' : found.length === 2 ? 'večji napaki' : 'večje napake'}, največ ${where}. Najdražja: ${big.moveNo}. poteza ${big.played}, ki te je stala ${big.loss} % možnosti za zmago.` + extra + how;
}
async function analyzeGame(g) {
  if (anState[g.url]?.status === 'run') return;
  anState[g.url] = { status: 'run', msg: 'Nalagam računalnik…' };
  const say = (t, pct) => { const st = anState[g.url]; st.msg = t; if (pct != null) st.pct = pct;
    document.querySelectorAll(`[data-ga="${CSS.escape(g.url)}"]`).forEach(m => { m.textContent = t; });
    document.querySelectorAll(`[data-gabar="${CSS.escape(g.url)}"] i`).forEach(b => { b.style.width = (st.pct || 0) + '%'; }); };
  try {
    const A = await import('./analyze.js');
    const rv = await A.reviewGame(g.pgn, g.color, { onProgress: (i, n, f) => (f === 'prvi pregled' ? say(`Računalnik analizira potezo ${i} od ${n}…`, Math.round(88 * i / n)) : say(`Globlje preverjam tvoje ključne poteze (${i} od ${n})…`, 88 + Math.round(12 * i / n))) });
    const found = rv.found;
    for (const f of found) { f.id = `${f.fen}|${f.played}`; if (!S.mistakes.some(x => x.id === f.id)) S.mistakes.push({ ...f, added: Date.now() }); }
    S.mistakes = S.mistakes.slice(-60);
    S.gan = S.gan || {}; S.gan[g.url] = { found, moves: rv.moves, accW: rv.accW, accB: rv.accB, at: Date.now() };
    const keys = Object.keys(S.gan).sort((a, b) => S.gan[b].at - S.gan[a].at); for (const k of keys.slice(10)) delete S.gan[k];
    S.lastAnalyzed = g.url; save(); anState[g.url] = { status: 'done', msg: '' };
  } catch (err) { anState[g.url] = { status: 'err', msg: 'Analiza ni uspela: ' + err.message }; }
  if (['danes', 'partije', ''].includes(location.hash.slice(1)) && !(busyView() && openGame !== g.url)) render();
}
function autoAnalyze() {
  const last = live.games.find(g => g.pgn);
  if (last && last.when > Date.now() - 3 * 86400000 && !S.gan?.[last.url]?.moves && !anState[last.url]) analyzeGame(last);
}
function gameCardHtml() {
  if (!S.user) return `<p class="note">Da aplikacija vidi in analizira tvoje partije, <a href="#partije">vpiši uporabniško ime s chess.com</a>.</p>`;
  const g = live.games.find(x => x.pgn); if (!g || g.when < Date.now() - 3 * 86400000) return '';
  const a = S.gan?.[g.url], st = anState[g.url];
  return `<a class="gamecard ${g.result}" href="#partije"><b>${resName(g)} proti ${esc(g.oppName)}</b>${a ? `<span>${esc(gameSummary(g, a.found))}</span>` : `<span data-ga="${esc(g.url)}">${esc(st?.msg || 'Analiziram…')}</span><div class="bar" data-gabar="${esc(g.url)}"><i style="width:${st?.pct || 0}%"></i></div>`}<i>${a ? 'Odpri pregled partije ›' : 'Analiza teče …'}</i></a>`;
}
const PGN_FOLD = () => fold('pgn', 'Partije ni na seznamu? Prilepi PGN', `<p class="how">Partije proti računalniku ali z drugega računa: na chess.com odpri partijo, Share → PGN → Copy, in prilepi sem.</p><div id="analyzer"></div>`);
function viewGames() {
  if (!S.user) return `<header class="top"><h1>Partije</h1><p>Vpiši, kje igraš, in aplikacija bo vsako odigrano partijo sama prebrala in analizirala.</p></header>
    <form class="panel" id="quickUser" autocomplete="off"><label for="quPlatform">Kje igraš</label><select id="quPlatform"><option value="chesscom">chess.com</option><option value="lichess">Lichess</option></select>
    <label for="quUser">Uporabniško ime tam</label><input id="quUser" placeholder="točno tako, kot je v profilu">
    <div class="actions"><button class="go" type="submit">Shrani in preberi partije</button></div></form>`;
  const games = live.games.filter(g => g.pgn).slice(0, 10);
  if (!games.length) return `<header class="top"><h1>Partije</h1><p>${live.loading ? 'Berem partije…' : `Za uporabnika »${esc(S.user)}« ni najdenih partij v zadnjih dveh mesecih. Partije proti računalniku (botom) chess.com ne objavi, zato jih prilepi spodaj.`}</p></header><div class="actions"><button type="button" class="go second" id="fbRefresh">Osveži</button></div>${PGN_FOLD()}`;
  return `<header class="top"><div class="row"><h1>Partije</h1><button type="button" class="mini" id="fbRefresh">Osveži</button></div><p>Zadnjih ${games.length}. Zadnjo analiziram sam, ostale na dotik.</p>${games.some(x => !S.gan?.[x.url]?.moves) ? `<div class="actions"><button type="button" class="go second" id="anAll" ${allQueue ? 'disabled' : ''}>${allQueue ? 'Analiziram vse …' : 'Analiziraj vse neanalizirane'}</button></div>` : ''}</header>
    <ol class="blocks one">${games.map(g => {
      const a = S.gan?.[g.url], st = anState[g.url], open = openGame === g.url;
      const d = new Date(g.when).toLocaleDateString('sl-SI', { day: 'numeric', month: 'numeric' });
      return `<li class="block game ${g.result}"><div class="row"><h2>${resName(g)} proti ${esc(g.oppName)}${g.oppRating ? ' (' + g.oppRating + ')' : ''}</h2><span class="min">${a?.moves ? `<b class="accb">${g.color === 'w' ? a.accW : a.accB} %</b> ` : ''}${d}</span></div>
        <p class="how">${esc(g.opening)} · ${g.color === 'w' ? 'beli' : 'črni'} · ${esc(g.timeClass || '')}${howName(g) ? ' · ' + howName(g) : ''}</p>
        ${a ? `<p><b>Kaj je bilo narobe:</b> ${esc(gameSummary(g, a.found))}</p>` : st?.status === 'run' ? `<p class="msg" data-ga="${esc(g.url)}">${esc(st.msg)}</p><div class="bar" data-gabar="${esc(g.url)}"><i style="width:${st.pct || 0}%"></i></div>` : `<p class="msg">${esc(st?.msg || '')}</p>`}
        <div class="actions">${a?.moves ? `<button type="button" class="go" data-open="${esc(g.url)}">${open ? 'Zapri pregled' : 'Pregled partije'}</button>` : `<button type="button" class="go" data-an="${esc(g.url)}" ${st?.status === 'run' ? 'disabled' : ''}>${st?.status === 'run' ? 'Analiza teče …' : a ? 'Analiziraj znova (cel pregled)' : 'Analiziraj'}</button>`}
          ${a && S.gemKey ? `<button type="button" class="go second" data-ai="${esc(g.url)}">AI povzetek partije</button>` : ''}<a class="go second" href="${esc(g.url)}" target="_blank" rel="noopener">Odpri partijo</a></div>
        <div class="ai" data-aiout="${esc(g.url)}">${a?.ai ? md(a.ai) : ''}</div>
        ${open && a ? `<div class="gp" data-gp="${esc(g.url)}"></div>` : ''}</li>`; }).join('')}</ol>${PGN_FOLD()}`;
}
const CLS_ORDER = ['brill', 'best', 'great', 'good', 'book', 'inacc', 'mistake', 'miss', 'blunder'];
const CLS_NAME = { brill: 'Sijajna', book: 'Otvoritev', best: 'Najboljša', great: 'Odlična', good: 'Dobra', inacc: 'Nenatančnost', mistake: 'Napaka', miss: 'Zamujena priložnost', blunder: 'Groba napaka' };
const CLS_MARK = { brill: ['!!', '#14a3a8'], best: ['★', '#2e9e5b'], great: ['!', '#2e9e5b'], inacc: ['?!', '#c9a400'], mistake: ['?', '#e07b12'], miss: ['✗', '#d0569b'], blunder: ['??', '#c8342b'] };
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
const applyTheme = () => { document.body.dataset.board = THEMES.some(t => t[0] === S.theme) ? S.theme : 'green'; };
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
const markHtml = k => (CLS_MARK[k] ? `<em class="mk" style="background:${CLS_MARK[k][1]}">${CLS_MARK[k][0]}</em>` : '<em class="mk none"></em>');
// Začetni zaslon pregleda: natančnost obeh, število potez po razredih, gumb za začetek.
function reviewStart(el, g, a, B) {
  const M = reviewMoves(a, B), mine = M.filter(m => m.c === g.color), opp = M.filter(m => m.c !== g.color), cnt = (arr, k) => arr.filter(m => m.cls === k).length;
  const ins = gameInsights(g, a), errs = mine.filter(m => BAD.includes(m.cls)).length;
  const phName = { o: 'Otvoritev', m: 'Središčnica', e: 'Končnica' }, phVals = ['o', 'm', 'e'].filter(k => ins.ph[k] != null);
  el.innerHTML = `<div class="rvstart">
    <div class="accs"><div class="me"><span>${esc(S.user || 'Ti')}</span><b>${ins.acc ?? '–'}</b><i>natančnost</i></div><div><span>${esc(g.oppName || 'Nasprotnik')}</span><b>${ins.opp ?? '–'}</b><i>natančnost</i></div></div>
    <table class="clst"><tbody>${CLS_ORDER.map(k => `<tr><td class="num">${cnt(mine, k)}</td><td class="nm cls ${k}">${markHtml(k)}${CLS_NAME[k]}</td><td class="num">${cnt(opp, k)}</td></tr>`).join('')}</tbody></table>
    ${phVals.length ? `<p class="how">${phVals.map(k => `${phName[k]} ${ins.ph[k]} %`).join(' · ')}</p>` : ''}
    <div class="actions"><button type="button" class="go" data-start>${errs ? `Začni pregled (${errs} ${errs === 1 ? 'tvoja napaka' : errs === 2 ? 'tvoji napaki' : errs < 5 ? 'tvoje napake' : 'tvojih napak'})` : 'Začni pregled'}</button></div></div>`;
  el.querySelector('[data-start]').addEventListener('click', () => { rvPos['go:' + g.url] = 1; mountReview(el, g, a); });
}
// Pregled partije poteza za potezo na živi šahovnici: napake se odprejo kot naloga (klikneš boljšo potezo), trener razloži, graf, ure, material.
async function mountReview(el, g, a) {
  const B = await import('./board.js');
  applyTheme();
  if (!rvPos['go:' + g.url]) { reviewStart(el, g, a, B); return; }
  const M = reviewMoves(a, B), mine = M.filter(m => m.c === g.color), opp = M.filter(m => m.c !== g.color), cnt = (arr, k) => arr.filter(m => m.cls === k).length;
  const ins = gameInsights(g, a), N = M.length, clk = B.clocks(g.pgn, N);
  const errIdx = M.map((m, k) => (m.c === g.color && BAD.includes(m.cls) ? k : -1)).filter(k => k >= 0);
  const fresh = rvPos[g.url] == null;
  let i = rvPos[g.url] ?? (errIdx.length ? errIdx[0] : 0), mode = 'game', busy = false, auto = null, retry = null, lineTimer = null, curFen = M[0].fb;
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
    <div class="actions rvact"></div><div class="ai"></div>
    <div class="rvnav"><button type="button" data-r="first" aria-label="Na začetek">⏮</button><button type="button" data-r="prev" aria-label="Poteza nazaj">◀</button><button type="button" data-r="next" aria-label="Poteza naprej">▶</button><button type="button" data-r="last" aria-label="Na konec">⏭</button><button type="button" data-r="auto" aria-label="Predvajaj partijo">⏵⏵</button><button type="button" class="wide" data-r="err">Naslednja napaka</button></div>
    <svg class="graph" viewBox="0 0 ${N} 100" preserveAspectRatio="none" role="img" aria-label="Graf ocene skozi partijo"><rect width="${N}" height="100" class="gbg"/><polygon class="garea" points="0,50 ${pts} ${N},100 0,100"/><line x1="0" x2="${N}" y1="50" y2="50" class="gmid"/>${errIdx.map(k => `<line x1="${k + 1}" x2="${k + 1}" y1="0" y2="100" class="gerr ${M[k].cls}"/>`).join('')}<line class="gcur" x1="0" x2="0" y1="0" y2="100"/></svg>
    <div class="moves grid">${M.map(mvBtn).join('')}</div>
    <details class="rvmore"><summary>Statistika potez, čas in nastavitve</summary>
      <table><thead><tr><th>Poteze</th><th>Ti</th><th>Nasprotnik</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="how">${esc(timeTxt)}</p>
      <div class="actions"><button type="button" class="go second" data-r="flip">Obrni šahovnico</button><button type="button" class="go second" data-r="theme">Plošča: ${themeName()}</button><button type="button" class="go second" data-r="sound">Zvok: ${S.sound === false ? 'izklopljen' : 'vklopljen'}</button><button type="button" class="go second" data-r="autoreply">Računalnik odgovarja sam: ${S.autoReply ? 'da' : 'ne'}</button><button type="button" class="go second" data-r="copyfen">Kopiraj pozicijo (FEN)</button><button type="button" class="go second" data-r="copypgn">Kopiraj partijo (PGN)</button></div>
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
  const markCur = k => { el.querySelectorAll('.mv.cur').forEach(x => x.classList.remove('cur')); $cur.setAttribute('x1', k + 1); $cur.setAttribute('x2', k + 1);
    const cur = el.querySelector(`.mv[data-k="${k}"]`); if (cur) { cur.classList.add('cur'); const box = el.querySelector('.moves'); box.scrollTop = Math.max(0, cur.offsetTop - box.offsetTop - 60); } };
  const brushOf = c => (BAD.includes(c) ? (c === 'inacc' ? 'yellow' : 'red') : 'green');
  const sound = san => tick(/[+#]/.test(san) ? 'check' : san.includes('x'));
  const stopAuto = () => { if (auto) { clearInterval(auto); auto = null; el.querySelector('[data-r="auto"]').textContent = '⏵⏵'; } if (lineTimer) { clearTimeout(lineTimer); lineTimer = null; } };
  const retryBtn = () => (errIdx.length ? `<button type="button" class="go second" data-r="retry">Reši vse svoje napake (${errIdx.length})</button>` : '');
  const draw = (silent) => {
    mode = 'game'; rvPos[g.url] = i; $ai.textContent = ''; markCur(i);
    if (i < 0) { show(M[0].fb, { move: (o, d) => explore(M[0].fb, o, d) }); bar(null); strips(M[0].fb, -1); coach(); $t.innerHTML = 'Začetna pozicija. Pritisni ▶ ali puščico desno.'; $a.innerHTML = retryBtn(); return; }
    const m = M[i], me = m.c === g.color, bad = BAD.includes(m.cls), mark = CLS_MARK[m.cls];
    const shapes = [];
    if (mark) shapes.push(B.badge(m.uci.slice(2, 4), mark[0], mark[1]));
    if (bad && m.bu) shapes.push(B.arrow(m.bu, 'green'));
    if (bad) shapes.push(B.arrow(m.uci, brushOf(m.cls)));
    show(m.fa, { last: [m.uci.slice(0, 2), m.uci.slice(2, 4)], shapes, tint: mark ? m.cls : undefined, move: i < N - 1 || !/#/.test(m.san) ? (o, d) => explore(m.fa, o, d) : undefined });
    if (!silent) sound(m.san);
    bar(m); strips(m.fa, i); coach(m.cls);
    const tt = m.t != null ? ` · ${m.t < 10 ? m.t.toFixed(1).replace('.', ',') : Math.round(m.t)} s` : '';
    let text = `<b>${m.n}${m.c === 'w' ? '.' : '…'} ${esc(m.san)}</b> · ${me ? 'Ti' : 'Nasprotnik'} · <span class="cls ${m.cls}">${CLS_NAME[m.cls]}</span>${tt}`;
    if (bad && m.best) text += `<br>${m.cls === 'miss' ? (me ? 'Nasprotnik je pogrešil, ti pa priložnosti nisi izkoristil.' : 'Priložnosti ni izkoristil.') : (me ? 'Izgubil si' : 'Izgubil je') + ` ${m.loss} % možnosti za zmago.`} Boljše: <b>${esc(m.best)}</b>${m.pv && m.pv.length > 1 ? `, nato ${esc(m.pv.slice(1).join(' '))}` : ''}.${me && m.t != null && m.t < 5 ? ' Odigral si v manj kot 5 s: prehitro.' : ''}`;
    else if (m.cls === 'brill') text += '<br>Žrtev figure, ki je hkrati najboljša poteza.';
    else if (m.cls === 'best') text += '<br>Najboljša poteza v tej poziciji.';
    else if (m.cls === 'book') text += '<br>Otvoritvena poteza, brez ocene.';
    text += '<br><small>Kaj če? Klikni katerokoli figuro in polje: računalnik oceni tvojo potezo, partija ostane nespremenjena.</small>';
    $t.innerHTML = text;
    $a.innerHTML = `${bad && me ? '<button type="button" class="go" data-r="try">Popravi potezo</button>' : ''}${bad && m.pv?.length ? '<button type="button" class="go second" data-r="line">Predvajaj boljšo varianto</button>' : ''}${bad && me && S.gemKey ? '<button type="button" class="go second" data-r="ai">AI: zakaj</button>' : ''}${retryBtn()}`;
  };
  const retryBar = () => (retry ? `<b>Napaka ${retry.pos + 1} od ${retry.list.length}.</b> ` : '');
  const retryNextBtn = () => (retry ? `<button type="button" class="go" data-r="rnext">${retry.pos + 1 < retry.list.length ? 'Naslednja napaka' : 'Končaj in pokaži rezultat'}</button>` : '');
  const tryBtns = solved => `${solved ? (retry ? retryNextBtn() : errIdx.length > 1 ? '<button type="button" class="go" data-r="err">Naslednja napaka</button>' : '') : '<button type="button" class="go second" data-r="hint">Namig</button><button type="button" class="go second" data-r="showbest">Pokaži rešitev</button>'}${retry && !solved ? retryNextBtn() : ''}<button type="button" class="go second" data-r="back">${solved ? 'Nazaj na partijo' : 'Pokaži, kaj sem odigral'}</button>`;
  // Napaka kot naloga: pozicija pred tvojo potezo, klikneš boljšo potezo in računalnik jo takoj oceni.
  const startTry = () => {
    stopAuto();
    const m = M[Math.max(0, i)]; mode = 'try'; $ai.textContent = ''; rvPos[g.url] = i; markCur(i);
    bar(M[i - 1] || null); strips(m.fb, i - 1); coach(m.c === g.color && BAD.includes(m.cls) ? m.cls : undefined);
    $t.innerHTML = `${retryBar()}<b>${m.n}. poteza, na potezi je ${m.c === 'w' ? 'beli' : 'črni'}.</b> ${m.c === g.color ? 'Tu si' : 'Nasprotnik je tu'} odigral <b>${esc(m.san)}</b>${BAD.includes(m.cls) ? ` (<span class="cls ${m.cls}">${CLS_NAME[m.cls].toLowerCase()}</span>)` : ''}. Najdi boljšo potezo: klikni figuro in nato polje.`;
    $a.innerHTML = tryBtns(false);
    show(m.fb, { last: i > 0 ? [M[i - 1].uci.slice(0, 2), M[i - 1].uci.slice(2, 4)] : undefined, move: async (orig, dest) => {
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
        tick(good ? 'good' : 'bad'); coach(r.cls);
        if (!good && navigator.vibrate) navigator.vibrate(30);
        if (retry && good) retry.fixed.add(i);
        $t.innerHTML = `${retryBar()}Tvoja poteza <b>${esc(r.san)}</b>: <span class="cls ${r.cls}">${CLS_NAME[r.cls]}</span>.` + (!good ? ` Stane ${r.loss} % možnosti za zmago.${retry ? '' : ` Najboljše je <b>${esc(r.best)}</b> (zelena puščica).`}` : r.cls === 'best' ? ' To je najboljša poteza.' : ` Skoraj tako dobra kot najboljša (${esc(r.best)}).`) + (uci.slice(0, 4) === m.uci.slice(0, 4) ? ' To si tudi odigral.' : '');
        $a.innerHTML = good ? tryBtns(true) : `<button type="button" class="go" data-r="try">Poskusi znova</button>${retry ? retryNextBtn() : ''}<button type="button" class="go second" data-r="back">Nazaj na partijo</button>`;
      } catch (err) { $t.textContent = 'Preverjanje ni uspelo: ' + err.message; }
      busy = false;
    } });
  };
  // »Kaj če«: iz katerekoli pozicije potegneš svojo potezo, računalnik jo oceni, in lahko nadaljuješ varianto (po želji računalnik odgovarja sam).
  let vr = null;
  const explore = async (fen, orig, dest, isReply) => {
    if (busy) return; busy = true; stopAuto(); retry = null;
    if (mode !== 'var') { mode = 'var'; vr = { line: [], stack: [{ fen, last: cg.state.lastMove }] }; }
    const uci = B.toUci(fen, orig, dest);
    if (!isReply) tick(false); $ai.textContent = ''; $t.innerHTML = isReply ? 'Računalnik odgovarja…' : 'Računalnik preverja tvojo potezo…';
    try {
      const A = await import('./analyze.js'), r = await A.tryMove(fen, uci, 11);
      const good = !BAD.includes(r.cls), mark = CLS_MARK[r.cls], last = [uci.slice(0, 2), uci.slice(2, 4)];
      const shapes = isReply ? [] : [B.arrow(uci, brushOf(r.cls))];
      if (mark && !isReply) shapes.push(B.badge(last[1], mark[0], mark[1]));
      const autoReply = S.autoReply && !isReply && r.reply && !r.over;
      if (r.reply && !isReply && !autoReply) shapes.push(B.arrow(r.reply.uci, 'blue'));
      vr.line.push(r.san); vr.stack.push({ fen: r.fen, last, reply: isReply ? null : r.reply });
      show(r.fen, { last, shapes, tint: mark && !isReply ? r.cls : undefined, move: r.over ? undefined : (o, d) => explore(r.fen, o, d) });
      if (isReply) sound(r.san); else if (!good) { tick('bad'); if (navigator.vibrate) navigator.vibrate(30); }
      bar({ ww: r.ww, cp: r.cp }); strips(r.fen, -1); coach(isReply ? undefined : r.cls);
      const ev = Math.abs(r.cp) >= 9000 ? (r.mate ? 'mat' : 'forsiran mat') : `${r.cp > 0 ? '+' : ''}${(r.cp / 100).toFixed(1)}`;
      $t.innerHTML = `<b>Kaj če:</b> ${esc(vr.line.join(' '))}<br>` + (isReply ? `Računalnik je odgovoril <b>${esc(r.san)}</b>, ocena ${ev}.${r.over ? '' : ' Ti si na potezi.'}`
        : `<b>${esc(r.san)}</b>: <span class="cls ${r.cls}">${CLS_NAME[r.cls]}</span>, ocena ${ev}.` + (!good ? ` Stane ${r.loss} % možnosti. Boljše: <b>${esc(r.best)}</b>.` : '') + (autoReply ? '' : r.reply ? ` Najboljši odgovor: <b>${esc(r.reply.san)}</b> (modra puščica).` : r.mate ? ' Mat.' : ''));
      $a.innerHTML = `${r.reply && !isReply && !autoReply ? '<button type="button" class="go" data-r="vreply">Odigraj odgovor</button>' : ''}<button type="button" class="go second" data-r="vback">Korak nazaj</button><button type="button" class="go second" data-r="back">Nazaj na partijo</button>`;
      if (autoReply) { busy = false; lineTimer = setTimeout(() => { if (mode === 'var' && el.isConnected) explore(r.fen, r.reply.uci.slice(0, 2), r.reply.uci.slice(2, 4), true); }, 650); return; }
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
    else if (r === 'back') draw(true);
    else if (r === 'hint') { const m = M[Math.max(0, i)]; if (m.bu) { cg.setAutoShapes([B.circle(m.bu.slice(0, 2), 'green')]); $t.innerHTML = `${retryBar()}Namig: premakni figuro na označenem polju.`; } }
    else if (r === 'vreply') { const top = vr?.stack[vr.stack.length - 1]; if (top?.reply) explore(top.fen, top.reply.uci.slice(0, 2), top.reply.uci.slice(2, 4), true); }
    else if (r === 'vback') { stopAuto(); if (!vr || vr.stack.length <= 2) { draw(true); return; } vr.stack.pop(); vr.line.pop(); const top = vr.stack[vr.stack.length - 1];
      show(top.fen, { last: top.last, shapes: top.reply ? [B.arrow(top.reply.uci, 'blue')] : [], move: (o, d) => explore(top.fen, o, d) }); strips(top.fen, -1); $t.innerHTML = `<b>Kaj če:</b> ${esc(vr.line.join(' '))}<br>Klikni naslednjo potezo.`; }
    else if (r === 'showbest') { const m = M[Math.max(0, i)]; if (m.bu) { show(m.fb, { shapes: [B.arrow(m.bu, 'green')] }); $t.innerHTML = `${retryBar()}Najboljša poteza je <b>${esc(m.best)}</b> (zelena puščica).${m.pv && m.pv.length > 1 ? ` Nato ${esc(m.pv.slice(1).join(' '))}.` : ''}`; $a.innerHTML = `<button type="button" class="go second" data-r="try">Poskusi znova</button>${retry ? retryNextBtn() : errIdx.length > 1 ? '<button type="button" class="go" data-r="err">Naslednja napaka</button>' : ''}<button type="button" class="go second" data-r="back">Nazaj na partijo</button>`; } }
    else if (r === 'auto') { if (auto) { stopAuto(); return; } stopAuto(); retry = null; if (i >= N - 1) i = -1; btn.textContent = '⏸'; auto = setInterval(() => { if (!el.isConnected || i >= N - 1) { stopAuto(); return; } i++; draw(); }, 900); }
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
    else if (r === 'autoreply') { S.autoReply = !S.autoReply; save(); btn.textContent = `Računalnik odgovarja sam: ${S.autoReply ? 'da' : 'ne'}`; }
    else if (r === 'copyfen') copy(btn, curFen);
    else if (r === 'copypgn') copy(btn, g.pgn || '');
    else if (r === 'ai') { const m = M[i]; $ai.textContent = 'AI razmišlja…';
      try { $ai.innerHTML = md(await D.askGemini(S.gemKey, S.gemModel, `Si šahovski trener. Slovensko, največ 5 kratkih stavkov, brez uvoda in brez markdowna. Pozicija pred potezo (FEN): ${m.fb}. Igralec z ratingom ${rating()} je odigral ${m.san}${m.t != null ? ` (porabil ${m.t} s)` : ''}, Stockfish pravi, da je boljše ${m.best}${m.pv ? ' z nadaljevanjem ' + m.pv.join(' ') : ''}; izguba ${m.loss} % možnosti za zmago. Razloži, zakaj je odigrana poteza slabša, kaj doseže boljša in kateri vzorec naj si zapomni. Drži se podane variante.`)); }
      catch (err) { $ai.textContent = err.message; } }
    else go(r);
  });
}

let allQueue = false;
async function analyzeAll() {
  if (allQueue) return; allQueue = true; render();
  for (const g of live.games.filter(x => x.pgn).slice(0, 8)) { if (!S.gan?.[g.url]?.moves) await analyzeGame(g); }
  allQueue = false; if (!busyView()) render();
}
function wireGames() {
  $('#anAll')?.addEventListener('click', analyzeAll);
  const byUrl = u => live.games.find(g => g.url === u);
  document.querySelectorAll('[data-an]').forEach(b => b.addEventListener('click', () => { const g = byUrl(b.dataset.an); if (g) { analyzeGame(g); render(); } }));
  document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { openGame = openGame === b.dataset.open ? '' : b.dataset.open; render(); }));
  document.querySelectorAll('[data-gp]').forEach(el => { const g = byUrl(el.dataset.gp), a = S.gan[el.dataset.gp]; if (g && a?.moves) mountReview(el, g, a); });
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
const VIEWS = { danes: viewToday, partije: viewGames, napredek: viewProgress, napake: viewMistakes, nastavitve: viewSettings };
let lastView = '';
const busyView = () => { const v = location.hash.slice(1); return (v === 'partije' && !!document.querySelector('.gp cg-board')) || (v === 'napake' && !!document.querySelector('.puzzle cg-board')); };
function render() {
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'danes';
  const keepY = name === lastView ? scrollY : 0; lastView = name;
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'));
  $('#view').innerHTML = VIEWS[name]();
  $('#loading').hidden = !live.loading;
  const an = $('#analyzer'); if (an) mountAnalyzer(an);
  wireGames();
  document.querySelectorAll('details.fold').forEach(d => d.addEventListener('toggle', () => { if (d.open) folds.add(d.dataset.fold); else folds.delete(d.dataset.fold); }));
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
  if (keepY) scrollTo(0, keepY); else if (name !== 'danes' || !keepY) scrollTo(0, 0);
}
applyTheme();
addEventListener('hashchange', render);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// ko se vrneš iz Lichessa v aplikacijo, se številke osvežijo same
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - live.at > 20000) refresh(true); });
addEventListener('focus', () => { if (Date.now() - live.at > 20000) refresh(true); });
render();
setTimeout(() => { import('./board.js').catch(() => {}); import('./analyze.js').catch(() => {}); }, 1500);
fetch('config.json').then(r => r.json()).then(c => { CFG = c || {}; }).catch(() => {}).finally(() => refresh());

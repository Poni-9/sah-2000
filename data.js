// Javni podatki s chess.com in Lichessa. Vse funkcije ob napaki vrnejo null ali prazen seznam.

async function getJson(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

function header(pgn, name) {
  const m = new RegExp(`\\[${name} "([^"]*)"\\]`).exec(pgn || '');
  return m ? m[1] : '';
}

// chess.com iste naslove hrani v svojem predpomnilniku (nova partija tam zato lahko manjka); oznaka minute v naslovu vrne svežo kopijo
const minute = () => Math.floor(Date.now() / 60000);
export async function chesscomProfile(user) {
  const s = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/stats?t=${minute()}`);
  return {
    lastAt: Math.max(0, ...['chess_rapid', 'chess_blitz', 'chess_bullet'].map(k => (s[k]?.last?.date || 0) * 1000)),
    rapid: s.chess_rapid?.last?.rating || null,
    blitz: s.chess_blitz?.last?.rating || null,
    rapidGames: (s.chess_rapid?.record?.win || 0) + (s.chess_rapid?.record?.loss || 0) + (s.chess_rapid?.record?.draw || 0),
    puzzle: s.tactics?.highest?.rating || null,
  };
}

export async function chesscomGames(user, max = 30) {
  const u = user.toLowerCase();
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(u)}/games`, now = new Date();
  const arch = await getJson(`${base}/archives?t=${minute()}`, { cache: 'no-store' }).catch(() => getJson(`${base}/archives`));
  const cur = `${base}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`, list = (arch.archives || []).slice();
  if (list.length && !list.some(x => x.endsWith(cur.slice(-8)))) list.push(cur); // prvi dan v mesecu seznam mesecev lahko še zamuja
  const urls = list.slice(-3).reverse();
  const out = [];
  for (const url of urls) {
    if (out.length >= max) break;
    const m = url === urls[0] ? await getJson(`${url}?t=${minute()}`, { cache: 'no-store' }).catch(() => getJson(url).catch(() => ({}))) : await getJson(url).catch(() => ({}));
    const games = (m.games || []).filter(g => g.rules === 'chess').reverse();
    for (const g of games) {
      const white = (g.white?.username || '').toLowerCase() === u, me = white ? g.white : g.black, opp = white ? g.black : g.white;
      const res = me.result === 'win' ? 'win' : ['checkmated', 'timeout', 'resigned', 'abandoned', 'lose'].includes(me.result) ? 'loss' : 'draw';
      const eco = header(g.pgn, 'ECOUrl').split('/openings/')[1] || '';
      out.push({
        url: g.url, pgn: g.pgn || '', when: (g.end_time || 0) * 1000, color: white ? 'w' : 'b', result: res,
        how: res === 'loss' ? me.result : opp.result, timeClass: g.time_class, myRating: me.rating, oppRating: opp.rating,
        acc: g.accuracies ? { w: g.accuracies.white, b: g.accuracies.black } : null,
        opening: eco.split('-').slice(0, 3).join(' ').replace(/\d.*$/, '').trim() || 'Neznana otvoritev', oppName: opp.username,
      });
      if (out.length >= max) break;
    }
  }
  return out;
}

export async function lichessProfile(user) {
  const s = await getJson(`https://lichess.org/api/user/${encodeURIComponent(user)}`);
  return { rapid: s.perfs?.rapid?.rating || null, blitz: s.perfs?.blitz?.rating || null, rapidGames: s.perfs?.rapid?.games || 0, puzzle: s.perfs?.puzzle?.rating || null };
}

export async function lichessGames(user, max = 30) {
  const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&perfType=rapid,blitz,classical&pgnInJson=true&clocks=true&opening=true`, { headers: { Accept: 'application/x-ndjson' } });
  if (!r.ok) throw new Error(`${r.status} lichess games`);
  const u = user.toLowerCase();
  return (await r.text()).split('\n').filter(Boolean).map(line => {
    const g = JSON.parse(line), white = (g.players?.white?.user?.id || '') === u;
    const me = white ? g.players.white : g.players.black, opp = white ? g.players.black : g.players.white;
    const res = !g.winner ? 'draw' : (g.winner === 'white') === white ? 'win' : 'loss';
    return { url: `https://lichess.org/${g.id}${white ? '' : '/black'}`, pgn: g.pgn || '', when: g.lastMoveAt || g.createdAt, color: white ? 'w' : 'b', result: res,
      how: g.status === 'outoftime' ? 'timeout' : g.status === 'mate' ? 'checkmated' : g.status, timeClass: g.speed, myRating: me?.rating, oppRating: opp?.rating,
      opening: (g.opening?.name || 'Neznana otvoritev').split(':')[0], oppName: opp?.user?.name || 'nasprotnik' };
  });
}

// Naloge in partije po dnevih z Lichessa (javni podatek, brez žetona). Dan je po času UTC.
export async function lichessDays(user) {
  const a = await getJson(`https://lichess.org/api/user/${encodeURIComponent(user)}/activity`);
  return a.map(it => {
    const s = it.puzzles?.score || {}; let games = 0;
    for (const k of Object.keys(it.games || {})) { const x = it.games[k]; games += (x.win || 0) + (x.loss || 0) + (x.draw || 0); }
    return { start: it.interval?.start || 0, end: it.interval?.end || 0, wins: s.win || 0, losses: (s.loss || 0) + (s.draw || 0), before: s.rp?.before ?? null, after: s.rp?.after ?? null, games };
  }).map(d => ({ ...d, puzzles: d.wins + d.losses, pct: d.wins + d.losses ? Math.round(100 * d.wins / (d.wins + d.losses)) : null }));
}
export async function lichessToday(user) {
  const days = await lichessDays(user), now = Date.now();
  const t = days.find(d => d.start <= now && now < d.end);
  return { today: t || { puzzles: 0, wins: 0, losses: 0, pct: null, before: null, after: null, games: 0 }, days };
}

// Današnje naloge po temah in tempo reševanja. Rabi osebni Lichess žeton s pravico puzzle:read.
export async function lichessPuzzleToday(token) {
  const r = await fetch('https://lichess.org/api/puzzle/activity?max=300', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/x-ndjson' } });
  if (!r.ok) throw new Error(`${r.status} puzzle activity`);
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const by = {}, times = []; let n = 0, sum = 0;
  for (const line of (await r.text()).split('\n').filter(Boolean)) {
    const x = JSON.parse(line); if ((x.date || 0) < start.getTime()) continue;
    n++; sum += x.puzzle?.rating || 0; times.push(x.date);
    for (const th of x.puzzle?.themes || []) { const o = (by[th] ||= { key: th, n: 0, wins: 0 }); o.n++; if (x.win) o.wins++; }
  }
  // tempo: razmiki med zaporednimi nalogami (premori nad 10 min ne štejejo)
  times.sort((a, b) => a - b);
  const gaps = []; for (let i = 1; i < times.length; i++) { const g = (times[i] - times[i - 1]) / 1000; if (g > 0 && g < 600) gaps.push(g); }
  gaps.sort((a, b) => a - b);
  return { n, avgRating: n ? Math.round(sum / n) : null, medianSec: gaps.length >= 3 ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null, activeMin: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / 60) : null,
    themes: Object.values(by).map(o => ({ ...o, pct: Math.round(100 * o.wins / o.n) })).sort((a, b) => b.n - a.n) };
}

// Najšibkejše taktične teme zadnjih 30 dni. Rabi osebni Lichess žeton s pravico puzzle:read.
export async function lichessWeakThemes(token) {
  const d = await getJson('https://lichess.org/api/puzzle/dashboard/30', { headers: { Authorization: `Bearer ${token}` } });
  return Object.entries(d.themes || {})
    .map(([k, v]) => ({ key: k, nb: v.results?.nb || 0, perf: v.results?.performance || 0, wins: v.results?.firstWins || 0 }))
    .filter(t => t.nb >= 5)
    .sort((a, b) => a.perf - b.perf);
}

export function summarize(games) {
  const rated = games.filter(g => ['rapid', 'blitz', 'classical', 'daily'].includes(g.timeClass) || true);
  const n = rated.length, w = rated.filter(g => g.result === 'win').length, l = rated.filter(g => g.result === 'loss').length;
  const timeouts = rated.filter(g => g.result === 'loss' && g.how === 'timeout').length;
  const by = {};
  for (const g of rated) { const o = (by[g.opening] ||= { name: g.opening, n: 0, pts: 0 }); o.n++; o.pts += g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0; }
  const openings = Object.values(by).filter(o => o.n >= 3).map(o => ({ ...o, score: Math.round(100 * o.pts / o.n) })).sort((a, b) => a.score - b.score);
  const col = c => { const g = rated.filter(x => x.color === c); return g.length ? Math.round(100 * g.reduce((a, x) => a + (x.result === 'win' ? 1 : x.result === 'draw' ? 0.5 : 0), 0) / g.length) : null; };
  return { n, w, l, d: n - w - l, timeoutPct: l ? Math.round(100 * timeouts / l) : 0, openings, white: col('w'), black: col('b') };
}

export async function askGemini(key, model, prompt) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
  });
  if (!r.ok) {
    let why = ''; try { why = (await r.json())?.error?.message || ''; } catch (e) { /* brez opisa */ }
    const k = String(key).trim();
    const hint = k.startsWith('lip_') ? 'V polju za Gemini ključ je Lichess žeton. Ta spada v polje »Lichess žeton«.'
      : k.startsWith('sk-') ? 'To je ključ OpenAI (ChatGPT), ne Gemini. Gemini ključ dobiš na aistudio.google.com/apikey.'
      : r.status === 401 || r.status === 403 || /API key/i.test(why) ? 'Google je ključ zavrnil. Ustvari nov ključ na aistudio.google.com/apikey in ga prilepi brez presledkov.'
      : r.status === 404 ? `Model »${model}« ne obstaja. V Nastavitvah vpiši veljavno ime modela.`
      : r.status === 429 ? 'Presežena je brezplačna kvota za danes. Poskusi kasneje.' : 'Preveri ključ in ime modela v Nastavitvah.';
    throw new Error(`Gemini napaka ${r.status}. ${hint}${why ? ' Sporočilo Googla: ' + why.slice(0, 160) : ''}`);
  }
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
}

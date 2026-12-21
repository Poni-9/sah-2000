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

export async function chesscomProfile(user) {
  const s = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/stats`);
  return {
    rapid: s.chess_rapid?.last?.rating || null,
    blitz: s.chess_blitz?.last?.rating || null,
    rapidGames: (s.chess_rapid?.record?.win || 0) + (s.chess_rapid?.record?.loss || 0) + (s.chess_rapid?.record?.draw || 0),
    puzzle: s.tactics?.highest?.rating || null,
  };
}

export async function chesscomGames(user, max = 30) {
  const u = user.toLowerCase();
  const arch = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`);
  const urls = (arch.archives || []).slice(-2).reverse();
  const out = [];
  for (const url of urls) {
    if (out.length >= max) break;
    const m = await getJson(url);
    const games = (m.games || []).filter(g => g.rules === 'chess').reverse();
    for (const g of games) {
      const white = (g.white?.username || '').toLowerCase() === u, me = white ? g.white : g.black, opp = white ? g.black : g.white;
      const res = me.result === 'win' ? 'win' : ['checkmated', 'timeout', 'resigned', 'abandoned', 'lose'].includes(me.result) ? 'loss' : 'draw';
      const eco = header(g.pgn, 'ECOUrl').split('/openings/')[1] || '';
      out.push({
        url: g.url, pgn: g.pgn || '', when: (g.end_time || 0) * 1000, color: white ? 'w' : 'b', result: res,
        how: res === 'loss' ? me.result : opp.result, timeClass: g.time_class, myRating: me.rating, oppRating: opp.rating,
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

// Koliko nalog in partij je bilo danes narejenih na Lichessu (javni podatek).
export async function lichessToday(user) {
  const a = await getJson(`https://lichess.org/api/user/${encodeURIComponent(user)}/activity`);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  let puzzles = 0, games = 0;
  for (const it of a) {
    if ((it.interval?.end || 0) <= start.getTime()) continue;
    const s = it.puzzles?.score; if (s) puzzles += (s.win || 0) + (s.loss || 0) + (s.draw || 0);
    for (const k of Object.keys(it.games || {})) { const x = it.games[k]; games += (x.win || 0) + (x.loss || 0) + (x.draw || 0); }
  }
  return { puzzles, games };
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
  if (!r.ok) throw new Error(`Gemini je vrnil napako ${r.status}. Preveri ključ in ime modela v nastavitvah.`);
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
}

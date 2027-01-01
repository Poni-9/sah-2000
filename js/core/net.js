// Javni podatki s chess.com in Lichessa ter klic Gemini. Vsaka zahteva ima časovno omejitev.
import { tag } from './chessx.js';

async function get(url, o = {}, ms = 12000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...o, signal: c.signal }); if (!r.ok) { const e = new Error(`napaka ${r.status}`); e.status = r.status; throw e; } return r; } catch (e) { if (e.name === 'AbortError') throw new Error('strežnik ne odgovarja'); throw e; } finally { clearTimeout(t); }
}
const json = async (u, o, ms) => (await get(u, o, ms)).json();
const enc = encodeURIComponent, minute = () => Math.floor(Date.now() / 60000);

// chess.com iste naslove hrani v svojem predpomnilniku (nova partija tam lahko manjka); oznaka minute v naslovu vrne svežo kopijo.
export async function ccProfile(user) {
  const s = await json(`https://api.chess.com/pub/player/${enc(user.toLowerCase())}/stats?t=${minute()}`), R = s.chess_rapid || {}, B = s.chess_blitz || {}, rec = x => (x.record ? (x.record.win || 0) + (x.record.loss || 0) + (x.record.draw || 0) : 0);
  return { lastAt: Math.max(0, ...['chess_rapid', 'chess_blitz', 'chess_bullet'].map(k => (s[k]?.last?.date || 0) * 1000)), rapid: R.last?.rating || null, blitz: B.last?.rating || null, best: R.best?.rating || null, n: rec(R) };
}
export async function ccGames(user, max = 40) {
  const u = user.toLowerCase(), base = `https://api.chess.com/pub/player/${enc(u)}/games`, now = new Date();
  const arch = await json(`${base}/archives?t=${minute()}`, { cache: 'no-store' }).catch(() => json(`${base}/archives`)), cur = `${base}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`, list = (arch.archives || []).slice();
  if (list.length && !list.some(x => x.endsWith(cur.slice(-8)))) list.push(cur); // prvi dan v mesecu seznam mesecev lahko še zamuja
  const urls = list.slice(-3).reverse(), out = [];
  for (const url of urls) {
    if (out.length >= max) break; const m = url === urls[0] ? await json(`${url}?t=${minute()}`, { cache: 'no-store' }).catch(() => json(url).catch(() => ({}))) : await json(url).catch(() => ({}));
    for (const g of (m.games || []).filter(g => g.rules === 'chess' && g.pgn && !out.some(x => x.url === g.url)).reverse()) {
      const white = (g.white?.username || '').toLowerCase() === u, me = white ? g.white : g.black, op = white ? g.black : g.white, res = me.result === 'win' ? 'win' : ['checkmated', 'timeout', 'resigned', 'abandoned', 'lose'].includes(me.result) ? 'loss' : 'draw';
      out.push({ url: g.url, src: 'cc', pgn: g.pgn, when: (g.end_time || 0) * 1000, color: white ? 'w' : 'b', result: res, how: res === 'loss' ? me.result : op.result, tc: g.time_class, clock: g.time_control || '', my: me.rating || null, or: op.rating || null, opp: op.username || 'nasprotnik',
        acc: g.accuracies ? { w: g.accuracies.white, b: g.accuracies.black } : null, open: ((g.eco || tag(g.pgn, 'ECOUrl')).split('/openings/')[1] || '').replace(/-\d.*$/, '').replace(/-/g, ' ').trim() });
      if (out.length >= max) break;
    }
  }
  return out;
}
export async function liProfile(user) { const s = await json(`https://lichess.org/api/user/${enc(user)}`), p = s.perfs || {}; return { lastAt: 0, rapid: p.rapid?.games ? p.rapid.rating : null, blitz: p.blitz?.games ? p.blitz.rating : null, best: null, n: p.rapid?.games || 0, puzzle: p.puzzle?.games ? p.puzzle.rating : null }; }
export async function liGames(user, max = 40) {
  const r = await get(`https://lichess.org/api/games/user/${enc(user)}?max=${max}&perfType=rapid,blitz,classical&pgnInJson=true&clocks=true&opening=true`, { headers: { Accept: 'application/x-ndjson' } }, 20000), u = user.toLowerCase();
  return (await r.text()).split('\n').filter(Boolean).map(l => {
    const g = JSON.parse(l), white = g.players?.white?.user?.id === u, me = white ? g.players.white : g.players.black, op = white ? g.players.black : g.players.white;
    return { url: `https://lichess.org/${g.id}${white ? '' : '/black'}`, src: 'li', pgn: g.pgn || '', when: g.lastMoveAt || g.createdAt, color: white ? 'w' : 'b', result: !g.winner ? 'draw' : (g.winner === 'white') === white ? 'win' : 'loss', how: g.status === 'outoftime' ? 'timeout' : g.status === 'mate' ? 'checkmated' : g.status === 'resign' ? 'resigned' : g.status, tc: g.speed, clock: g.clock ? `${g.clock.initial}+${g.clock.increment}` : '', my: me?.rating || null, or: op?.rating || null, opp: op?.user?.name || 'nasprotnik', acc: null, open: (g.opening?.name || '').split(':')[0] };
  }).filter(g => g.pgn);
}
/** Naloge na Lichessu po dnevih (javno, brez žetona). Dan je po času UTC. */
export async function liDays(user) {
  const a = await json(`https://lichess.org/api/user/${enc(user)}/activity`);
  return a.map(it => { const s = it.puzzles?.score || {}, w = s.win || 0, l = (s.loss || 0) + (s.draw || 0); let g = 0; for (const x of Object.values(it.games || {})) g += (x.win || 0) + (x.loss || 0) + (x.draw || 0); return { start: it.interval?.start || 0, end: it.interval?.end || 0, n: w + l, ok: w, r: s.rp?.after ?? null, games: g }; });
}
export async function liToken(token) { const r = await get('https://lichess.org/api/account', { headers: { Authorization: `Bearer ${token}` } }); return (await r.json()).username; }

/** image: slika JPEG v base64; json: odgovor naj bo JSON. */
export async function gemini(key, model, prompt, { image, json: js } = {}) {
  let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${enc(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key.trim() }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, ...(image ? [{ inline_data: { mime_type: 'image/jpeg', data: image } }] : [])] }], ...(js ? { generationConfig: { response_mime_type: 'application/json', temperature: 0 } } : {}) }) }); } catch (e) { throw new Error('Ni povezave z Googlom.'); }
  if (!r.ok) {
    let why = ''; try { why = (await r.json())?.error?.message || ''; } catch (e) { /* brez opisa */ } const k = key.trim();
    const hint = k.startsWith('lip_') ? 'V polju za Gemini ključ je Lichess žeton. Ta spada v polje »Lichess žeton«.' : k.startsWith('sk-') ? 'To je ključ OpenAI (ChatGPT), ne Gemini. Gemini ključ dobiš na aistudio.google.com/apikey.' : r.status === 401 || r.status === 403 || /API key/i.test(why) ? 'Google je ključ zavrnil. Ustvari nov ključ na aistudio.google.com/apikey in ga prilepi brez presledkov.' : r.status === 404 ? `Model »${model}« ne obstaja. V Nastavitvah vpiši veljavno ime modela.` : r.status === 429 ? 'Presežena je brezplačna kvota za danes. Poskusi kasneje.' : 'Preveri ključ in ime modela v Nastavitvah.';
    throw new Error(`Gemini napaka ${r.status}. ${hint}${why ? ' Sporočilo Googla: ' + why.slice(0, 160) : ''}`);
  }
  const j = await r.json(), t = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim(); if (!t) throw new Error('Gemini je vrnil prazen odgovor.'); return t;
}

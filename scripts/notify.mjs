// Dnevno obvestilo: izračuna današnjo lekcijo in jo pošlje kot push vsem prijavljenim napravam.
import { readFileSync } from 'node:fs';
import webpush from 'web-push';
import * as P from '../plan.js';

const cfg = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
const subs = JSON.parse(process.env.PUSH_SUBS || '[]');
const list = Array.isArray(subs) ? subs : [subs];
if (!list.length) { console.log('Ni prijavljenih naprav (skrivnost PUSH_SUBS je prazna).'); process.exit(0); }

let rating = cfg.manualRating || 800;
try {
  if (cfg.username && cfg.platform === 'lichess') {
    const j = await (await fetch(`https://lichess.org/api/user/${cfg.username}`)).json();
    rating = j.perfs?.rapid?.rating || rating;
  } else if (cfg.username) {
    const j = await (await fetch(`https://api.chess.com/pub/player/${cfg.username.toLowerCase()}/stats`, { headers: { 'User-Agent': 'sah-2000 (github.com/Poni-9/sah-2000)' } })).json();
    rating = j.chess_rapid?.last?.rating || j.chess_blitz?.last?.rating || rating;
  }
} catch (e) { console.log('Ratinga ni bilo mogoče prebrati, uporabljam privzetega.'); }

const iso = P.isoInLjubljana();
const minutes = cfg.minutes === 'auto' ? P.autoMinutes(iso) : +cfg.minutes;
const day = P.buildDay(iso, P.phaseFor(rating, cfg.platform).id, minutes, { platform: cfg.platform });
const payload = JSON.stringify({ title: `Šah danes: ${day.title}`, body: `${day.minutes} min. ${day.blocks[0].text}`, url: cfg.appUrl });

let ok = 0;
for (const it of list) {
  try {
    if (!it?.sub?.endpoint || !it?.vapid?.privateKey) throw new Error('nepopolna koda naprave');
    await webpush.sendNotification(it.sub, payload, { TTL: 12 * 3600, vapidDetails: { subject: 'https://github.com/Poni-9/sah-2000', publicKey: it.vapid.publicKey, privateKey: it.vapid.privateKey } });
    ok++;
  } catch (e) { console.log(`Naprava ni dosegljiva (${e.statusCode || e.message}).`); }
}
console.log(`${iso}: ${day.title}, poslano ${ok} od ${list.length}.`);

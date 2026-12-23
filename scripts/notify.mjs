// Dnevno obvestilo vsem prijavljenim napravam. Zažene se ročno (Actions → Dnevno obvestilo); redni opomnik pošilja StudyLock ob bloku »Šah«.
import { readFileSync } from 'node:fs';
import webpush from 'web-push';
import { tipFor } from '../js/data/tips.js';

const cfg = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8')), subs = JSON.parse(process.env.PUSH_SUBS || '[]'), list = Array.isArray(subs) ? subs : [subs];
if (!list.length) { console.log('Ni prijavljenih naprav (skrivnost PUSH_SUBS je prazna).'); process.exit(0); }
const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Ljubljana' }).format(new Date()), payload = JSON.stringify({ title: 'Šah: današnja lekcija', body: tipFor(iso), url: cfg.appUrl });
let ok = 0;
for (const it of list) {
  try { if (!it?.sub?.endpoint || !it?.vapid?.privateKey) throw new Error('nepopolna koda naprave'); await webpush.sendNotification(it.sub, payload, { TTL: 12 * 3600, vapidDetails: { subject: 'https://github.com/Poni-9/sah-2000', publicKey: it.vapid.publicKey, privateKey: it.vapid.privateKey } }); ok++; } catch (e) { console.log(`Naprava ni dosegljiva (${e.statusCode || e.message}).`); }
}
console.log(`${iso}: poslano ${ok} od ${list.length}.`);

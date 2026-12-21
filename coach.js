// Trener: iz današnjih številk sestavi poročilo (kako je šlo, kaj to pomeni, kaj izboljšati). Čista logika, brez omrežja.
import { THEMES } from './plan.js';

/**
 * f: { puzzles, wins, pct, before, after, medianSec, activeMin, themes:[{key,n,pct}], avgRating,
 *      gamesToday, games7, prev:{puzzles,pct}|null, planMin, done }
 */
export function coachReport(f) {
  const went = [], means = [], improve = [];
  let grade = 'none', next = null;
  const diff = f.before != null && f.after != null ? f.after - f.before : null;
  const th = (f.themes || []).filter(t => THEMES[t.key] && t.n >= 4);
  const weakest = th.slice().sort((a, b) => a.pct - b.pct)[0], best = th.slice().sort((a, b) => b.pct - a.pct)[0];

  if (!f.puzzles && !f.gamesToday) {
    return { grade, headline: 'Danes še nisi treniral.', went: ['Na Lichessu danes ni rešenih nalog in ni odigranih partij.'], means: [], improve: ['Odpri današnjo lekcijo spodaj in naredi vsaj prvi blok.'], next };
  }
  if (f.puzzles) {
    went.push(`Rešil si ${f.puzzles} nalog, ${f.wins} pravilno (${f.pct} %).` + (diff != null ? ` Rating nalog: ${f.before} → ${f.after} (${diff > 0 ? '+' : ''}${diff}).` : ''));
    if (f.medianSec != null) went.push(`Za nalogo si tipično porabil ${f.medianSec} s, skupaj okoli ${f.activeMin} min reševanja.`);
    if (weakest && best && weakest.key !== best.key) went.push(`Najbolje: ${THEMES[best.key][0]} (${best.pct} % od ${best.n}). Najslabše: ${THEMES[weakest.key][0]} (${weakest.pct} % od ${weakest.n}).`);
    if (f.prev && f.prev.puzzles >= 5) went.push(`Prejšnji dan z nalogami: ${f.prev.puzzles} nalog, ${f.prev.pct} %. Natančnost je ${f.pct > f.prev.pct ? 'višja' : f.pct < f.prev.pct ? 'nižja' : 'enaka'} za ${Math.abs(f.pct - f.prev.pct)} točk.`);

    if (f.pct < 70) { grade = 'bad'; means.push(`${f.pct} % pomeni, da pri skoraj vsaki tretji nalogi ugibaš prvo potezo. Tako se vzorca ne naučiš, ker ga ne izračunaš do konca.`); }
    else if (f.pct < 80) { grade = 'mid'; means.push(`${f.pct} % je tik pod ciljem 80 %. Večino vidiš, napake so najbrž v zadnji potezi variante.`); }
    else if (f.pct <= 92) { grade = 'good'; means.push(`${f.pct} % je ciljno območje: naloge so dovolj težke in jih rešuješ z izračunom.`); }
    else { grade = 'mid'; means.push(`${f.pct} % pomeni, da so naloge prelahke. Iz njih se ne učiš več veliko.`); }

    if (f.medianSec != null && f.medianSec < 30 && f.pct < 80) means.push(`${f.medianSec} s na nalogo je prehitro. Naloga tvoje težavnosti zahteva 45–90 s, če jo izračunaš do konca.`);
    const cap = f.cap || 25;
    if (f.puzzles > cap * 1.6) means.push(`${f.puzzles} nalog v enem dnevu je preveč (tvoja meja je ${cap}). Po 25–30 nalogah zbranost pade in začneš klikati na občutek.`);
    if (diff != null && f.before === 1500) means.push('Rating nalog 1500 je začetna vrednost novega računa. Padec danes je iskanje tvoje prave ravni, ne nazadovanje.');
    else if (diff != null && diff <= -60) means.push(`Padec za ${-diff} točk v enem dnevu je znak utrujenosti ali hitenja, ne slabšega znanja.`);

    if (f.pct < 80) improve.push('Pred prvim klikom povej (v glavi) celo varianto: moja poteza, njegov najboljši odgovor, moja naslednja. Če odgovora ne najdeš, še ne klikaj.');
    if (f.medianSec != null && f.medianSec < 30) improve.push('Postavi si spodnjo mejo 40 s na nalogo. Tudi če rešitev vidiš takoj, preveri nasprotnikov najboljši odgovor.');
    if (f.puzzles > (f.cap || 25) * 1.6) improve.push(`Jutri največ ${f.cap || 25} nalog. Ko jih narediš, nehaj, tudi če imaš še čas, in preostanek porabi za partijo.`);
    if (f.pct > 92) improve.push('Na Lichessu nastavi stopnjo težavnosti na »Težje«.');
    if (weakest && weakest.pct < 70) { improve.push(`Naslednjo lekcijo taktike začni s temo ${THEMES[weakest.key][0]}: danes ${weakest.pct} % od ${weakest.n}.`); next = { label: `Vadi: ${THEMES[weakest.key][0]}`, url: `https://lichess.org/training/${weakest.key}` }; }
    if (f.pct < 80) improve.push('Po vsaki zgrešeni nalogi poglej rešitev in si reci, kateri motiv je bil. Šele potem naslednja.');
  }
  if (f.game && f.game.n >= 2) { if (f.game.weak) means.push(`V partijah si najšibkejši ${f.game.weak[0]} (${f.game.weak[1]} % natančnosti v ${f.game.n} analiziranih).`); if (f.game.badTimed >= 3 && f.game.fast * 2 >= f.game.badTimed) { means.push(`${f.game.fast} od ${f.game.badTimed} napak v partijah si odigral v manj kot 5 sekundah.`); improve.push('V partiji pred vsako potezo preštej do tri in preveri, kaj nasprotnik grozi. Večina tvojih napak nastane v prvih sekundah.'); } }
  if (f.gamesToday) went.push(`Odigral si ${f.gamesToday} ${f.gamesToday === 1 ? 'partijo' : 'partij'}.`);
  if (f.games7 === 0) { means.push('V zadnjih 7 dneh nisi odigral nobene partije. Sama taktika ratinga v partijah ne dvigne, ker je ne vadiš pod uro in proti nasprotniku.'); improve.push('Ta teden odigraj vsaj dve partiji 10+0 ali daljši in eno analiziraj v zavihku Napake.'); }

  const headline = grade === 'good' ? 'Dober trening.' : grade === 'bad' ? 'Veliko dela, premalo natančnosti.' : grade === 'mid' ? 'Soliden trening, nekaj za popraviti.' : 'Trening zabeležen.';
  return { grade, headline, went, means, improve: improve.slice(0, 4), next };
}

export function coachPrompt(f, r, rating, goal) {
  return `Si izkušen šahovski trener. Piši v slovenščini, neposredno, brez olepševanja in brez uvoda. Največ 130 besed.
Igralec: rating ${rating}, cilj ${goal}, ima ${f.planMin} min na dan.
Današnji podatki (JSON): ${JSON.stringify(f)}
Ugotovitve iz pravil: ${JSON.stringify({ kakoJeSlo: r.went, pomen: r.means, izboljsaj: r.improve })}
Napiši poročilo s štirimi kratkimi odstavki z naslovi: "Kako je šlo", "Kako si igral", "Kaj to pomeni", "Kaj narediš naslednjič". V zadnjem daj največ tri konkretne korake s številkami. Sklepaj samo iz podanih podatkov, ne izmišljuj si potez ali partij.`;
}

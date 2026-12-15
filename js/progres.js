// Fiches de progrès : statistiques tirées de l'historique d'un profil (p.historique).
// Logique pure, sans DOM (testée avec node --test). Une entrée d'historique :
// { date, seanceId, seance, minutes, secondes, exercices[ids], efforts, complete, perfs? }
// `perfs` (depuis la version 0.6.0) : [{ id, series, reps, kg, duree }] par exercice fait ; absent des anciennes entrées.

const JOUR = 86400000;

// Charge en kg lue dans un texte libre (« 6 kg », « 2,5kg », « barre 10 kg + 2×5 kg » → plus grand nombre).
export function chargeKg(texte) {
  const vus = [...String(texte ?? '').matchAll(/(\d+(?:[.,]\d+)?)\s*kg/gi)].map((m) => Number(m[1].replace(',', '.')));
  return vus.length ? Math.max(...vus) : 0;
}

// Lundi 0 h (heure locale) de la semaine de `d`.
export function lundi(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x;
}
const cleSemaine = (d) => lundi(d).getTime();
const trier = (h) => [...(h || [])].filter((s) => s && s.date).sort((a, b) => new Date(a.date) - new Date(b.date));
const minutesDe = (s) => (s.secondes != null ? s.secondes / 60 : s.minutes || 0);

// Les `nb` dernières semaines (la plus ancienne d'abord) : { debut (ISO), seances, minutes }.
export function semaines(historique, nb = 8, maintenant = new Date()) {
  const fin = lundi(maintenant);
  const out = [];
  for (let k = nb - 1; k >= 0; k--) {
    const d = new Date(fin); d.setDate(d.getDate() - 7 * k);
    out.push({ debut: d.toISOString(), cle: d.getTime(), seances: 0, minutes: 0 });
  }
  for (const s of trier(historique)) {
    const w = out.find((x) => x.cle === cleSemaine(s.date));
    if (w) { w.seances++; w.minutes += minutesDe(s); }
  }
  return out.map(({ cle, ...w }) => ({ ...w, minutes: Math.round(w.minutes) }));
}

// Nombre de séances par semaine, de la semaine de la première séance à celle de `maintenant`.
function parSemaine(historique, maintenant) {
  const h = trier(historique);
  if (!h.length) return [];
  const debut = lundi(h[0].date), fin = lundi(maintenant);
  const n = Math.max(1, Math.round((fin - debut) / (7 * JOUR)) + 1);
  const comptes = Array(n).fill(0);
  for (const s of h) {
    const i = Math.round((lundi(s.date) - debut) / (7 * JOUR));
    if (i >= 0 && i < n) comptes[i]++;
  }
  return comptes;
}

// Régularité en % sur les `nb` dernières semaines : séances faites (au plus l'objectif par semaine) / séances prévues.
// La semaine en cours ne compte que si son objectif est déjà atteint (elle n'est pas finie). null sans historique.
export function regularite(historique, objectif, maintenant = new Date(), nb = 8) {
  const obj = Math.max(1, objectif || 1);
  let c = parSemaine(historique, maintenant);
  if (!c.length) return null;
  if (c[c.length - 1] < obj) c = c.slice(0, -1);
  c = c.slice(-nb);
  if (!c.length) return 100; // première semaine, objectif pas encore atteint : rien à reprocher
  return Math.round(c.reduce((t, n) => t + Math.min(n, obj), 0) / (obj * c.length) * 100);
}

// Semaines d'affilée à l'objectif : { actuelle, meilleure }. La semaine en cours compte si elle est déjà atteinte,
// sans casser la série sinon.
export function serieSemaines(historique, objectif, maintenant = new Date()) {
  const obj = Math.max(1, objectif || 1);
  const c = parSemaine(historique, maintenant);
  let meilleure = 0, run = 0;
  for (const n of c) { run = n >= obj ? run + 1 : 0; meilleure = Math.max(meilleure, run); }
  let actuelle = 0;
  const fin = c.length && c[c.length - 1] < obj ? c.length - 2 : c.length - 1;
  for (let i = fin; i >= 0 && c[i] >= obj; i--) actuelle++;
  return { actuelle, meilleure };
}

// Totaux : séances, minutes, séances complètes.
export function totaux(historique) {
  const h = trier(historique);
  return {
    seances: h.length,
    minutes: Math.round(h.reduce((t, s) => t + minutesDe(s), 0)),
    completes: h.filter((s) => s.complete).length
  };
}

// Records par exercice, d'après les `perfs` des séances : la mesure retenue est la charge (kg) si l'exercice
// en a eu une, sinon les répétitions, sinon la durée d'effort (s).
// Renvoie [{ id, mesure: 'kg'|'reps'|'duree', val, delta, date }], le plus récemment amélioré d'abord.
export function records(historique) {
  const par = new Map();
  for (const s of trier(historique)) {
    for (const f of s.perfs || []) {
      if (!f || !f.id) continue;
      const r = par.get(f.id) || { id: f.id, kg: null, reps: null, duree: null };
      for (const m of ['kg', 'reps', 'duree']) {
        const v = Number(f[m]) || 0;
        if (v <= 0) continue;
        const b = r[m];
        if (!b) r[m] = { val: v, delta: 0, date: s.date };
        else if (v > b.val) r[m] = { val: v, delta: Math.round((v - b.val) * 100) / 100, date: s.date };
      }
      par.set(f.id, r);
    }
  }
  const out = [];
  for (const r of par.values()) {
    const mesure = r.kg ? 'kg' : r.reps ? 'reps' : r.duree ? 'duree' : null;
    if (mesure) out.push({ id: r.id, mesure, ...r[mesure] });
  }
  return out.sort((a, b) => new Date(b.date) - new Date(a.date) || b.delta - a.delta);
}

// Texte d'une valeur de record : « 8 kg », « 12 reps », « 1 min 50 », « 45 s ». `delta` : « +2 kg », « +10 s ».
export function texteMesure(mesure, v, delta = false) {
  const n = (x) => String(x).replace('.', ',');
  const pre = delta ? '+' : '';
  if (mesure === 'kg') return `${pre}${n(v)} kg`;
  if (mesure === 'reps') return delta ? `+${v}` : `${v} reps`;
  if (v < 60) return `${pre}${v} s`;
  const m = Math.floor(v / 60), s = v % 60;
  return delta ? `+${m} min${s ? ' ' + String(s).padStart(2, '0') : ''}` : `${m} min ${String(s).padStart(2, '0')}`;
}

// Trophées : [{ id, nom, texte, obtenu }], dans l'ordre d'affichage.
export const TROPHEES = [
  { id: 'premiere', nom: '1re séance', texte: 'Première séance faite' },
  { id: 'complete', nom: 'Jusqu’au bout', texte: 'Une séance menée jusqu’au bout' },
  { id: 'semaine', nom: 'Objectif', texte: 'Objectif de la semaine atteint' },
  { id: 'record', nom: 'Record', texte: 'Un record personnel battu' },
  { id: 's5', nom: '5 séances', texte: '5 séances faites' },
  { id: 'leve-tot', nom: 'Lève-tôt', texte: 'Une séance commencée avant 8 h' },
  { id: 'h5', nom: '5 h', texte: '5 heures d’effort' },
  { id: 'serie4', nom: '4 semaines', texte: '4 semaines d’affilée à l’objectif' },
  { id: 's25', nom: '25 séances', texte: '25 séances faites' },
  { id: 'h20', nom: '20 h', texte: '20 heures d’effort' },
  { id: 'serie12', nom: '12 semaines', texte: '12 semaines d’affilée à l’objectif' },
  { id: 's100', nom: '100 séances', texte: '100 séances faites' }
];

export function trophees(historique, objectif, maintenant = new Date()) {
  const h = trier(historique);
  const t = totaux(h);
  const serie = serieSemaines(h, objectif, maintenant);
  const fin = (s) => new Date(new Date(s.date).getTime() - (s.secondes || (s.minutes || 0) * 60) * 1000);
  const ok = {
    premiere: t.seances >= 1,
    complete: t.completes >= 1,
    semaine: serie.meilleure >= 1,
    record: records(h).some((r) => r.delta > 0),
    s5: t.seances >= 5,
    'leve-tot': h.some((s) => fin(s).getHours() < 8),
    h5: t.minutes >= 300,
    serie4: serie.meilleure >= 4,
    s25: t.seances >= 25,
    h20: t.minutes >= 1200,
    serie12: serie.meilleure >= 12,
    s100: t.seances >= 100
  };
  return TROPHEES.map((x) => ({ ...x, obtenu: !!ok[x.id] }));
}

// Durée lisible d'une séance : « 24 min », « 45 s », « 1 h 05 ».
export function texteDuree(secondes) {
  const s = Math.max(0, Math.round(secondes || 0));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

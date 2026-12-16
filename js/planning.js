// Planning de la semaine : jours d'entraînement cochés, séance prévue par jour, rappels de calendrier (.ics).
// Logique pure, sans DOM (testée avec node --test).
// Le planning est un modèle hebdomadaire qui se répète à partir du lundi `debut` :
//   p.planning = { debut: 'AAAA-MM-JJ', jours: [{ j: 0..6 (0 = lundi), seance: id | null (null = l'app propose), groupes: [], duree: 20|40|60 }] }
import { DUREES } from './proposer.js';
import { GROUPES } from './catalogue.js';

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const HEURE_RAPPEL = 18; // la veille à 18 h

const deux = (n) => String(n).padStart(2, '0');
export const dateCle = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const lireDate = (cle) => { const [a, m, j] = String(cle).split('-').map(Number); return new Date(a, m - 1, j); };
export function lundiDe(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export const indexJour = (d) => (new Date(d).getDay() + 6) % 7;
export const ajouterJours = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Semaine à régler : la semaine en cours, ou la suivante à partir du vendredi (la semaine est presque finie).
export function semaineVisee(maintenant = new Date()) {
  const l = lundiDe(maintenant);
  return indexJour(maintenant) >= 4 ? ajouterJours(l, 7) : l;
}

export const nouveauJour = (j) => ({ j, seance: null, groupes: [], duree: 40 });

// Remet d'aplomb un planning lu (sauvegarde, ancienne version). `seances` : ids des séances du profil.
export function normaliserPlanning(pl, seances = []) {
  if (!pl || typeof pl !== 'object') return null;
  const debut = /^\d{4}-\d{2}-\d{2}$/.test(pl.debut) ? pl.debut : dateCle(lundiDe(new Date()));
  const groupes = new Set(GROUPES.map((g) => g.id)), vus = new Set();
  const jours = (Array.isArray(pl.jours) ? pl.jours : []).filter((x) => Number.isInteger(x?.j) && x.j >= 0 && x.j <= 6 && !vus.has(x.j) && vus.add(x.j))
    .map((x) => ({ j: x.j, seance: seances.includes(x.seance) ? x.seance : null,
      groupes: (Array.isArray(x.groupes) ? x.groupes : []).filter((g) => groupes.has(g)),
      duree: DUREES.includes(Number(x.duree)) ? Number(x.duree) : 40 }))
    .sort((a, b) => a.j - b.j);
  return { debut, jours };
}

// Coche ou décoche un jour ; renvoie un nouveau planning.
export function basculerJour(pl, j, debut) {
  const base = pl || { debut, jours: [] };
  const jours = base.jours.some((x) => x.j === j) ? base.jours.filter((x) => x.j !== j) : [...base.jours, nouveauJour(j)].sort((a, b) => a.j - b.j);
  return { ...base, debut: debut || base.debut, jours };
}

// Ce qui est prévu ce jour-là (null si rien, ou si le planning ne commence que plus tard).
export function prevuLe(pl, date = new Date()) {
  if (!pl?.jours?.length) return null;
  const d = new Date(date); d.setHours(0, 0, 0, 0);
  if (d < lireDate(pl.debut)) return null;
  return pl.jours.find((x) => x.j === indexJour(d)) || null;
}

// Minutes prévues sur une semaine (objectif de la fiche de progrès). `dureeDe(id)` : minutes d'une séance enregistrée.
export function minutesPrevues(pl, dureeDe) {
  return (pl?.jours || []).reduce((t, x) => t + (x.seance ? dureeDe(x.seance) || 0 : x.duree), 0);
}

// Échappement d'un texte iCalendar (RFC 5545).
const icsTexte = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Lignes de 75 octets au plus, suite précédée d'une espace.
function plier(ligne) {
  const out = [];
  let cur = '', taille = 0;
  for (const c of ligne) {
    const n = new TextEncoder().encode(c).length;
    if (taille + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; taille = 0; }
    cur += c; taille += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * Fichier .ics : un événement « journée entière » par séance prévue de la semaine du lundi `lundi`,
 * avec une alerte la veille à 18 h (6 h avant le début de la journée).
 * @param o { profil: {id, prenom}, lundi: Date, jours: [{ j, titre, description }], maintenant: Date, depuis: Date }
 * `depuis` : on ne met pas les jours déjà passés.
 */
export function fichierIcs({ profil, lundi, jours, maintenant = new Date(), depuis = maintenant }) {
  const stamp = maintenant.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const limite = new Date(depuis); limite.setHours(0, 0, 0, 0);
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MotivFit//Planning//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  let n = 0;
  for (const x of jours) {
    const jour = ajouterJours(lundi, x.j);
    if (jour < limite) continue;
    const cle = dateCle(jour).replace(/-/g, ''), lendemain = dateCle(ajouterJours(jour, 1)).replace(/-/g, '');
    lignes.push('BEGIN:VEVENT', `UID:motivfit-${profil.id}-${cle}@motivfit`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${cle}`, `DTEND;VALUE=DATE:${lendemain}`,
      `SUMMARY:${icsTexte(`MotivFit · ${x.titre}`)}`, `DESCRIPTION:${icsTexte(x.description || `Séance de ${profil.prenom}.`)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTexte(`Demain : ${x.titre}`)}`, `TRIGGER;RELATED=START:-PT${24 - HEURE_RAPPEL}H`, 'END:VALARM',
      'END:VEVENT');
    n++;
  }
  lignes.push('END:VCALENDAR');
  return { texte: lignes.map(plier).join('\r\n') + '\r\n', nombre: n };
}

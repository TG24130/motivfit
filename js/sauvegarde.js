// Export / import d'une sauvegarde JSON (fonctions pures, testées par node --test).
import { completer, VERSION_DONNEES } from './modele.js';

export const SIGNATURE = 'motivfit-sauvegarde';

export function exporter(etat, maintenant = new Date()) {
  return JSON.stringify({ type: SIGNATURE, version: VERSION_DONNEES, exporteLe: maintenant.toISOString(), etat }, null, 2);
}

export function nomFichier(maintenant = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `motivfit-sauvegarde-${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}.json`;
}

// Lit un texte de sauvegarde. Renvoie { ok: true, etat, resume } ou { ok: false, erreur }.
export function lire(texte) {
  let d;
  try { d = JSON.parse(texte); } catch { return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde lisible." }; }
  if (!d || d.type !== SIGNATURE || !d.etat || typeof d.etat.profils !== 'object') {
    return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde MotivFit." };
  }
  if (d.version > VERSION_DONNEES) {
    return { ok: false, erreur: "Sauvegarde faite avec une version plus récente de l'app : mettez l'app à jour d'abord." };
  }
  const etat = completer(d.etat);
  const resume = Object.values(etat.profils)
    .map((p) => `${p.prenom} : ${p.historique.length} séance(s)`).join(' · ');
  return { ok: true, etat, resume, exporteLe: d.exporteLe || null };
}

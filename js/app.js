// MotivFit — socle de l'application : profils, onglets, réglages, sauvegarde.
import { etatInitial, completer, profilActif, COULEURS, ZONES_SENSIBLES, NIVEAUX, MATERIEL, ZONES, CATEGORIES } from './modele.js';
import { preparer, filtrer, alternativeDouce, variantes, zonesTouchees, GROUPES, groupesDe } from './catalogue.js';
import { silhouette, schemaComplet, schemaCliquable } from './corps.js';
import { proposerSeance, hasard, DUREES } from './proposer.js';
import { JOURS, semaineVisee, lundiDe, ajouterJours, dateCle, lireDate, basculerJour, prevuLe, minutesPrevues, fichierIcs, indexJour } from './planning.js';
import { PROGRAMMES, programmeDe, minutesParSemaine, etatProgramme, seanceDuJour as seanceProgJour, demarrerProgramme, composerSeanceProgramme } from './programmes.js';
import { exporter, lire, nomFichier, rappelSauvegarde } from './sauvegarde.js';
import { nouvelleSeance, nouvelleSerie, changerFormat, dupliquer, garderSeance, reprendreSeance, dureeSerie, dureeSeance, formaterDuree,
  etiquettes, resumeSerie, verifier, FORMATS, FORMATS_PAR_ROLE, REGLAGES } from './seance.js';
import { charger, enregistrer, protegerStockage } from './db.js';
import { construireFile, lireReprise, entreeHistorique } from './deroule.js';
import { lancer, CLE_REPRISE, partagerFit } from './seance-en-cours.js';
import { conseils, appliquer as appliquerConseils, nomRessenti } from './ressenti.js';
import { CACHE_PHOTOS, photosDesSeances, toutesLesPhotos, moEstimes } from './photos.js';
import { prechargerMusique, changerOrdre, nbMorceaux, ecouterCoach, coachDuProfil } from './sons.js';
import { morceauxDe, ajouter, supprimer, place } from './musique-db.js';
import { totaux, semaines, regularite, serieSemaines, records, trophees, texteMesure, texteDuree } from './progres.js';
import { trierImports, titreMorceau, taille, ordreValide, ORDRES, MAX_MORCEAUX, SOURCES, sourceValide, lienValide, lienApp } from './musique.js';

export const VERSION_APP = '0.12.0';

let etat = null;
const app = document.getElementById('app');

// ---------- outils ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (d, w = 22) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONES = {
  aujourdhui: 'M4 11l8-7 8 7v9H4z',
  seances: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  exercices: 'M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11',
  progres: 'M4 19l6-6 4 4 6-8',
  moi: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  plus: 'M12 5v14M5 12h14',
  loupe: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  retour: 'M15 5l-7 7 7 7',
  alerte: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  feuille: 'M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7',
  haut: 'M6 15l6-6 6 6',
  bas: 'M6 9l6 6 6-6',
  croix: 'M6 6l12 12M18 6L6 18',
  poignee: 'M5 8h14M5 12h14M5 16h14',
  coche: 'M5 12l5 5 9-10',
  lecture: 'M7 4l13 8-13 8z',
  montre: 'M9 2h6l1 4H8zM9 22h6l1-4H8zM12 9v3l2 1M6 12a6 6 0 1012 0 6 6 0 00-12 0'
};
const ONGLETS = [
  { id: 'aujourdhui', nom: "Aujourd'hui" },
  { id: 'seances', nom: 'Séances' },
  { id: 'exercices', nom: 'Exercices' },
  { id: 'progres', nom: 'Progrès' },
  { id: 'moi', nom: 'Moi' }
];

// Message bref en bas de l'écran ; avec « annuler », un bouton Annuler reste 6 secondes.
function message(txt, annuler) {
  document.querySelector('.message')?.remove();
  const m = document.createElement('div');
  m.className = 'message'; m.setAttribute('role', 'status'); m.textContent = txt;
  if (annuler) {
    const b = document.createElement('button');
    b.className = 'message-annuler'; b.textContent = 'Annuler';
    b.onclick = () => { m.remove(); annuler(); };
    m.appendChild(b);
  }
  document.body.appendChild(m);
  setTimeout(() => m.remove(), annuler ? 6000 : 3000);
}

let attente = null;
function sauver() {
  etat.majLe = new Date().toISOString();
  clearTimeout(attente);
  attente = setTimeout(ecrireMaintenant, 200);
}
function ecrireMaintenant() {
  attente = null;
  return enregistrer(etat).catch(() => message("Enregistrement impossible sur ce téléphone."));
}
// L'app passe en arrière-plan ou se ferme : on écrit tout de suite ce qui attendait.
const vider = () => { if (attente) { clearTimeout(attente); ecrireMaintenant(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) vider(); });
window.addEventListener('pagehide', vider);

function appliquerTheme(p) {
  const c = COULEURS[p?.couleur] || COULEURS.citron;
  document.documentElement.style.setProperty('--acc', c.accent);
  document.documentElement.style.setProperty('--acc-clair', c.accentClair);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0E0F12');
}

// ---------- statistiques simples (alimentées dès l'étape 6) ----------
function lundi(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function seancesSemaine(p) { const l = lundi(new Date()); return p.historique.filter((s) => new Date(s.date) >= l).length; }

// ---------- écrans ----------
function ecranChoixProfil() {
  return `<div class="choix-profil">
    <h1 class="logo">Motiv<span>Fit</span></h1>
    <p>Qui s'entraîne sur ce téléphone ? Vous pourrez changer plus tard dans « Moi ».</p>
    ${Object.values(etat.profils).map((p) => `
      <button class="carte-profil" data-action="choisir-profil" data-id="${esc(p.id)}" style="background:${COULEURS[p.couleur].accent}">
        <span class="avatar" style="border-color:#0E0F12;background:#0E0F12;color:${COULEURS[p.couleur].accent}">${esc(p.prenom[0])}</span>
        <span>${esc(p.prenom)}<small>Couleur ${COULEURS[p.couleur].nom.toLowerCase()}</small></span>
      </button>`).join('')}
  </div>`;
}

function ecranAujourdhui(p) {
  const fait = seancesSemaine(p), obj = p.seancesParSemaine;
  const c = 2 * Math.PI * 26, part = Math.min(1, fait / obj);
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<div class="ecran">
    <div class="entete">
      <div><div class="date">${esc(jour[0].toUpperCase() + jour.slice(1))}</div><h1>Salut ${esc(p.prenom)}</h1></div>
      <a class="avatar" href="#/moi" aria-label="Mon profil">${esc(p.prenom[0])}</a>
    </div>
    <div class="carte ligne">
      <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#2A2D34" stroke-width="9"/>
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--acc)" stroke-width="9" stroke-linecap="${part > 0 ? 'round' : 'butt'}" stroke-dasharray="${c * part} ${c}" transform="rotate(-90 32 32)"/></svg>
      <div><div class="gros-titre" style="font-size:17px">${fait} / ${obj} séances cette semaine</div>
        <p>${fait >= obj ? 'Objectif atteint, bravo !' : 'Objectif : ' + obj + ' séances par semaine.'}</p></div>
    </div>
    ${carteReprise(p)}
    ${carteRappelSauvegarde()}
    ${carteSemaine(p)}
    ${cartePrevue(p)}
    <div class="grille3">
      <a class="tuile" href="#/seances">${ic(ICONES.plus, 24)}Composer</a>
      <a class="tuile" href="#/exercices">${ic(ICONES.exercices, 24)}Exercices</a>
      <a class="tuile" href="#/progres">${ic(ICONES.progres, 24)}Progrès</a>
    </div>
    <a class="carte" href="suivi/" style="text-decoration:none;color:inherit">
      <h2>Construction de l'app</h2><p>Voir où en est le projet et ce qu'il reste à faire →</p></a>
  </div>`;
}

// Séance interrompue (app fermée en pleine séance) : la reprendre, garder ce qui est fait, ou l'abandonner.
const repriseDe = (p) => { try { return lireReprise(localStorage.getItem(CLE_REPRISE), p.id); } catch { return null; } };
function carteReprise(p) {
  const r = repriseDe(p);
  if (!r) return '';
  const n = r.m.faits.length;
  return `<div class="carte accent">
    <h2 style="color:inherit">Séance interrompue</h2>
    <div class="gros-titre">${esc(r.seance.nom)}</div>
    <p>Commencée ${esc(new Date(r.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))} · ${n} effort${n > 1 ? 's' : ''} fait${n > 1 ? 's' : ''}.</p>
    <button class="bouton sombre" data-action="reprise-lancer">${ic(ICONES.lecture, 18)} Reprendre où j'en étais</button>
    ${n ? '<button class="bouton secondaire" data-action="reprise-garder">Enregistrer ce qui est fait</button>' : ''}
    <button class="lien-sombre" data-action="reprise-oublier" style="background:none;border:none">Abandonner cette séance</button></div>`;
}

// Rappel de sauvegarde : les données ne vivent que sur ce téléphone.
function carteRappelSauvegarde() {
  const r = rappelSauvegarde(etat);
  if (!r) return '';
  return `<div class="carte">
    <h2>Sauvegarde</h2>
    <p>${r.jours === null ? 'Aucune sauvegarde pour l\'instant.' : `Dernière sauvegarde il y a ${r.jours} jours.`}
      Vos séances et vos progrès ne sont que sur ce téléphone : rangez une copie dans Fichiers (iCloud Drive).</p>
    <button class="bouton" data-action="exporter">Sauvegarder maintenant</button>
    <button class="lien-sombre" data-action="rappel-plus-tard" style="background:none;border:none;color:var(--doux);width:100%">Plus tard</button></div>`;
}

// Les 7 jours de la semaine : prévus (cerclés), faits (pleins), aujourd'hui souligné.
function carteSemaine(p) {
  const l = lundiDe(new Date()), auj = indexJour(new Date());
  const faits = new Set(p.historique.filter((h) => new Date(h.date) >= l).map((h) => indexJour(h.date)));
  const actif = p.planning && lireDate(p.planning.debut) <= l;
  const prevus = new Set(actif ? p.planning.jours.map((x) => x.j) : []);
  const suite = p.planning && !actif ? `<p class="note">Planning à partir du ${esc(dateCourte(lireDate(p.planning.debut)))}.</p>` : '';
  return `<a class="carte lien-carte" href="#/semaine">
    <div class="entete"><h2>Ma semaine</h2><span class="date">${p.planning?.jours.length ? 'Modifier' : 'Régler'} →</span></div>
    <div class="jours-semaine">${JOURS.map((j, i) => `<span class="${[prevus.has(i) ? 'prevu' : '', faits.has(i) ? 'fait' : '', i === auj ? 'auj' : ''].join(' ')}"
      aria-label="${j}${prevus.has(i) ? ', séance prévue' : ''}${faits.has(i) ? ', séance faite' : ''}">${j[0]}</span>`).join('')}</div>
    ${p.planning?.jours.length ? suite : '<p class="note">Choisissez vos jours de séance et recevez un rappel la veille à 18 h.</p>'}
    ${texteProgramme(p) ? `<p class="note">${esc(texteProgramme(p))}</p>` : ''}</a>`;
}

// Ce qui est prévu aujourd'hui : une de mes séances, ou une séance proposée par l'app.
function cartePrevue(p) {
  const x = prevuLe(p.planning);
  const s = x?.seance && p.seances.find((y) => y.id === x.seance);
  if (!x) {
    const prochain = p.planning?.jours.find((y) => y.j > indexJour(new Date())) || p.planning?.jours[0];
    return `${p.planning?.jours.length && prochain ? `<p class="note centre">Pas de séance prévue aujourd'hui. Prochaine : ${JOURS[prochain.j].toLowerCase()}.</p>` : ''}${carteSeanceDuJour(p)}`;
  }
  const prog = seanceProgJour(p.programme, p.planning.jours);
  if (s && !prog) return carteSeanceDuJour(p, s, "Prévu aujourd'hui");
  const auto = seanceAuto(p, x);
  if (!auto) { chargerBibliotheque().then(() => bib && routeCourante() === 'aujourdhui' && rendre(true)); return '<div class="carte accent"><p>Préparation de la séance…</p></div>'; }
  const lettres = etiquettes(auto);
  return `<div class="carte accent">
    <h2 style="color:inherit">${prog ? `${esc(prog.prog.nom)} · semaine ${prog.semaine}/${prog.total} · séance ${prog.lettre}${prog.allegee ? ' · allégée' : ''}` : "Prévu aujourd'hui · proposé par l'app"}</h2>
    <div class="gros-titre">${esc(auto.nom)}</div>
    <p>${formaterDuree(dureeSeance(auto))} · ${auto.series.map((y, i) => `${lettres[i]}. ${esc(y.nom)}`).join(' → ')}</p>
    <button class="bouton sombre" data-action="auto-lancer">${ic(ICONES.lecture, 18)} Lancer</button>
    <button class="lien-sombre" data-action="auto-garder" style="background:none;border:none">Voir, modifier et garder dans mes séances</button></div>`;
}

const ecranVide = (titre, etape, texte) => `<div class="ecran">
  <h1>${titre}</h1>
  <div class="carte vide"><div class="etape">${etape}</div><p>${texte}</p></div>
</div>`;

let progresDe = null, historiqueTout = false;
const TROPHEE = 'M8 4h8v5a4 4 0 01-8 0zM12 13v4M8 20h8M4 5h4M16 5h4';

function objectifMinutes(p) {
  const e = etatProgramme(p.programme);
  if (e && !e.termine && p.planning?.jours.length) return e.minutes * p.planning.jours.length;
  if (p.planning?.jours.length) {
    const m = minutesPrevues(p.planning, (id) => { const x = p.seances.find((y) => y.id === id); return x ? Math.round(dureeSeance(x) / 60) : 30; });
    if (m >= 10) return m;
  }
  const s = p.seances.find((x) => x.id === p.seanceDuJour);
  const parSeance = s ? Math.round(dureeSeance(s) / 60) : 0;
  return p.seancesParSemaine * (parSeance >= 10 ? parSeance : 30);
}

function ecranProgres(moi) {
  const p = etat.profils[progresDe] || moi;
  const h = p.historique, obj = p.seancesParSemaine, now = new Date();
  const t = totaux(h), reg = regularite(h, obj, now), serie = serieSemaines(h, obj, now);
  const choix = Object.values(etat.profils).map((x) => `<button class="puce" data-action="progres-de" data-id="${esc(x.id)}" aria-pressed="${x.id === p.id}"
    style="${x.id === p.id ? `background:${COULEURS[x.couleur].accent};border-color:${COULEURS[x.couleur].accent}` : ''}">${esc(x.prenom)}</button>`).join('');
  const acc = COULEURS[p.couleur].accent;
  const tete = `<div class="entete"><h1>Progrès</h1><div class="puces">${choix}</div></div>`;
  if (!h.length) return `<div class="ecran" style="--acc:${acc}">${tete}
    <div class="carte vide"><div class="etape">PAS ENCORE DE SÉANCE</div><p>${p.id === moi.id ? 'Lance ta première séance : tes minutes, ta régularité, tes records et tes trophées apparaîtront ici.' : esc(p.prenom) + ' n’a pas encore fait de séance sur ce téléphone.'}</p></div></div>`;
  if (!bib) chargerBibliotheque().then(() => bib && routeCourante() === 'progres' && rendre(true));
  const sem = semaines(h, 8, now), objMin = objectifMinutes(p);
  const haut = Math.max(objMin, ...sem.map((w) => w.minutes)) * 1.25 || 1;
  const barres = sem.map((w, i) => {
    const d = new Date(w.debut);
    return `<div class="pr-col"><span class="pr-val">${w.minutes || ''}</span><div class="pr-barre${w.minutes >= objMin ? ' ok' : ''}${i === sem.length - 1 ? ' encours' : ''}" style="height:${Math.round(w.minutes / haut * 100)}%"></div>
      <span class="pr-sem">${d.getDate()}/${d.getMonth() + 1}</span></div>`;
  }).join('');
  const recs = records(h).slice(0, 6);
  const tro = trophees(h, obj, now), gagnes = tro.filter((x) => x.obtenu).length;
  const liste = [...h].sort((x, y) => new Date(y.date) - new Date(x.date));
  const vus = historiqueTout ? liste : liste.slice(0, 8);
  const quand = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `<div class="ecran" style="--acc:${acc}">${tete}
    <div class="grille3">
      <div class="carte pr-chiffre"><div class="gros-titre">${t.seances}</div><p>séance${t.seances > 1 ? 's' : ''}</p></div>
      <div class="carte pr-chiffre"><div class="gros-titre">${t.minutes >= 60 ? Math.floor(t.minutes / 60) + ' h' + (t.minutes % 60 ? ' ' + String(t.minutes % 60).padStart(2, '0') : '') : t.minutes + ' min'}</div><p>d'effort</p></div>
      <div class="carte pr-chiffre"><div class="gros-titre">${reg} %</div><p>régularité</p></div>
    </div>
    <div class="carte">
      <div class="entete"><b>Minutes par semaine</b><span class="date">objectif ${objMin} min</span></div>
      <div class="pr-graphe"><div class="pr-objectif" style="bottom:${18 + Math.round(objMin / haut * 122)}px"></div>${barres}</div>
      <p>Objectif : ${obj} séance${obj > 1 ? 's' : ''} par semaine. ${serie.actuelle ? `<b style="color:var(--acc)">${serie.actuelle} semaine${serie.actuelle > 1 ? 's' : ''} d'affilée</b> à l'objectif.` : 'Pas de semaine à l’objectif en cours.'}${serie.meilleure > serie.actuelle ? ` Meilleure série : ${serie.meilleure}.` : ''}</p>
    </div>
    <h2>Records personnels</h2>
    ${recs.length ? recs.map((r) => `<div class="carte pr-record"><span>${esc(nomEx(r.id))}</span><b>${texteMesure(r.mesure, r.val)}</b>${r.delta > 0 ? `<span class="pr-delta">${texteMesure(r.mesure, r.delta, true)}</span>` : ''}</div>`).join('')
      : '<p>Les records arrivent avec les prochaines séances (répétitions, charges en kg, durées tenues).</p>'}
    <div class="entete"><h2>Trophées</h2><span class="date">${gagnes} / ${tro.length}</span></div>
    <div class="pr-trophees">${tro.map((x) => `<div class="pr-trophee${x.obtenu ? ' ok' : ''}" title="${esc(x.texte)}">
      ${ic(x.obtenu ? TROPHEE : 'M7 11V8a5 5 0 0110 0v3M5 11h14v9H5z', 22)}<span>${esc(x.nom)}</span></div>`).join('')}</div>
    <h2>Historique</h2>
    <div class="carte pr-histo">${vus.map((x) => `<div class="pr-ligne"><div><b>${esc(x.seance || 'Séance')}</b><p>${quand(x.date)} · ${texteDuree(x.secondes ?? (x.minutes || 0) * 60)}${x.ressenti ? ' · ' + nomRessenti(x.ressenti).toLowerCase() : ''}</p></div>
      <span class="pr-etat${x.complete ? ' ok' : ''}">${x.complete ? 'complète' : 'arrêtée'}</span>
      <button class="pr-fit" data-action="fit" data-id="${esc(x.date)}" aria-label="Exporter pour Garmin la séance du ${quand(x.date)}">.fit</button></div>`).join('')}</div>
    <p class="note">« .fit » : la séance pour Garmin Connect (site web › Importer des données), par Mail, Fichiers ou AirDrop.</p>
    ${liste.length > vus.length ? `<button class="bouton secondaire" data-action="historique-tout">Voir les ${liste.length} séances</button>` : ''}
  </div>`;
}

function ecranMoi(p) {
  const autres = Object.values(etat.profils).filter((x) => x.id !== p.id);
  return `<div class="ecran">
    <div class="entete"><h1>Moi</h1><span class="avatar">${esc(p.prenom[0])}</span></div>

    <div class="carte">
      <h2>Mon profil</h2>
      <label class="champ">Prénom<input data-champ="prenom" value="${esc(p.prenom)}" maxlength="30" autocomplete="off"></label>
      <label class="champ">Année de naissance<input data-champ="anneeNaissance" inputmode="numeric" maxlength="4" value="${esc(p.anneeNaissance || '')}" placeholder="ex. 1971"></label>
      <label class="champ">Niveau<select data-champ="niveau">${NIVEAUX.map((n) => `<option value="${n.id}"${n.id === p.niveau ? ' selected' : ''}>${n.nom}</option>`).join('')}</select></label>
      <a class="bouton secondaire" href="#/semaine">Ma semaine : jours et séances prévues</a>
      <label class="champ">Séances par semaine<select data-champ="seancesParSemaine">${[1, 2, 3, 4, 5, 6].map((n) => `<option${n === p.seancesParSemaine ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="champ">Couleur<div class="puces">${Object.entries(COULEURS).map(([id, c]) =>
        `<button class="puce" data-action="couleur" data-id="${id}" aria-pressed="${p.couleur === id}">${c.nom}</button>`).join('')}</div></div>
    </div>

    <div class="carte">
      <h2>Zones sensibles</h2>
      <p>Les exercices qui les sollicitent seront évités ou remplacés par une variante douce.</p>
      <div class="puces">${ZONES_SENSIBLES.map((z) =>
        `<button class="puce" data-action="zone" data-id="${z.id}" aria-pressed="${p.zonesSensibles.includes(z.id)}">${z.nom}</button>`).join('')}</div>
    </div>

    <div class="carte">
      <h2>Mon matériel</h2>
      <p>Décochez ce que vous ne voulez pas utiliser. Poids en kg, séparés par des virgules.</p>
      <div>${MATERIEL.map((m) => {
        const r = p.materiel.find((x) => x.id === m.id) || { actif: true };
        return `<div class="interrupteur"><input type="checkbox" id="mat-${m.id}" data-action="materiel" data-id="${m.id}"${r.actif ? ' checked' : ''}>
          <label class="nom" for="mat-${m.id}">${esc(m.nom)}</label>
          ${m.charges ? `<input type="text" inputmode="decimal" aria-label="Poids ${esc(m.nom)}" data-action="charges" data-id="${m.id}" value="${esc((r.charges || []).join(', ').replace(/\./g, ','))}">` : ''}</div>`;
      }).join('')}</div>
    </div>

    <div class="carte">
      <h2>Voix du coach</h2>
      <p>Pendant les séances, le coach dit seulement « GO ! » au départ de chaque effort et « BRAVO ! » à la fin.</p>
      <button class="bouton secondaire" data-action="ecouter-coach">Écouter GO puis BRAVO</button>
    </div>

    <div class="carte" id="carte-musique">
      <h2>Musique</h2>
      <p>Vos MP3 pour les séances de ${esc(p.prenom)} (jusqu'à ${MAX_MORCEAUX} morceaux), gardés sur ce téléphone.</p>
      <label class="bouton" for="fichier-musique">Importer des MP3</label>
      <input type="file" id="fichier-musique" multiple hidden>
      <div class="champ">Ordre de lecture<div class="puces">${ORDRES.map((o) =>
        `<button class="puce" data-action="musique-ordre" data-id="${o.id}" aria-pressed="${ordreValide(p.musique?.ordre) === o.id}">${o.nom}</button>`).join('')}</div></div>
      <div id="musique-liste"><p class="note">Chargement…</p></div>
      <p class="note">Les MP3 ne sont <b>pas</b> dans la sauvegarde exportée (trop gros) : gardez vos fichiers d'origine.
        Sur iPhone, la musique ne baisse pas pendant la voix du coach (Safari ne le permet pas).
        Au lancement d'une séance, vous choisissez : vos MP3, Spotify, Deezer ou sans musique (choix gardé pour la fois suivante).
        Spotify et Deezer s'ouvrent dans leur app, déjà connectée sur le téléphone : MotivFit ne demande aucun compte. Sur iPhone, leur musique peut se couper (à vérifier chez vous).</p>
    </div>

    <div class="carte" id="carte-photos">
      <h2>Photos hors ligne</h2>
      <p class="note">Les photos des exercices de vos séances sont gardées sur ce téléphone dès qu'elles s'affichent une fois avec du réseau.</p>
      <div id="photos-etat"><p class="note">Calcul…</p></div>
    </div>

    <div class="carte">
      <h2>Sauvegarde</h2>
      <p>Vos données restent sur ce téléphone. Exportez une sauvegarde de temps en temps (dans Fichiers ou par mail à vous-même).</p>
      <button class="bouton" data-action="exporter">Exporter une sauvegarde</button>
      <label class="bouton secondaire" for="fichier-import">Importer une sauvegarde</label>
      <input type="file" id="fichier-import" accept="application/json,.json" hidden>
    </div>

    <div class="carte">
      <h2>Changer de profil</h2>
      ${autres.map((x) => `<button class="bouton secondaire" data-action="choisir-profil" data-id="${esc(x.id)}">Passer sur ${esc(x.prenom)}</button>`).join('')}
    </div>

    <div class="carte">
      <h2>Outils</h2>
      <a href="test-son/">Page de test du son</a>
      <a href="suivi/">Suivi du projet</a>
    </div>
    <p class="version">MotivFit ${VERSION_APP} · sans publicité</p>
  </div>`;
}

// Liste des MP3 du profil et place prise (lu en différé : IndexedDB est asynchrone).
async function majMusique(p) {
  const zone = document.getElementById('musique-liste');
  if (!zone) return;
  let l = [], pl = {};
  try { [l, pl] = await Promise.all([morceauxDe(p.id), place()]); }
  catch { zone.innerHTML = '<p class="note">Stockage de la musique indisponible sur ce navigateur.</p>'; return; }
  if (document.getElementById('musique-liste') !== zone) return;
  const total = l.reduce((t, m) => t + (m.taille || m.blob?.size || 0), 0);
  zone.innerHTML = `
    <p><b>${l.length} / ${MAX_MORCEAUX}</b> morceau${l.length > 1 ? 'x' : ''} · ${taille(total)}</p>
    <p class="note">Place prise par l'app : ${taille(pl.prise)} sur ${taille(pl.autorisee)} autorisés par le navigateur.
      ${pl.protege ? 'Stockage protégé : le téléphone ne l\'effacera pas en cas de manque de place.' : ''}</p>
    ${pl.protege ? '' : '<button class="bouton secondaire" data-action="musique-proteger">Protéger le stockage</button>'}
    ${l.length ? `<ul class="morceaux">${l.map((m) => `<li><span>${esc(titreMorceau(m.nom))}</span><small>${taille(m.taille || m.blob?.size)}</small>
      <button data-action="musique-suppr" data-id="${esc(m.id)}" aria-label="Supprimer ${esc(titreMorceau(m.nom))}">✕</button></li>`).join('')}</ul>`
      : '<p class="note">Aucun MP3 pour l\'instant.</p>'}`;
}

async function importerMusique(p, fichiers) {
  const r = trierImports((await morceauxDe(p.id)).map((m) => m.nom), fichiers);
  let n = 0, plein = false;
  for (const f of r.gardes) {
    message(`Import ${n + 1} / ${r.gardes.length}…`);
    try { await ajouter(p.id, f); n++; }
    catch (e) { plein = e?.name === 'QuotaExceededError'; if (plein) break; }
  }
  const bilan = [`${n} morceau${n > 1 ? 'x' : ''} ajouté${n > 1 ? 's' : ''}`];
  if (plein) bilan.push('plus de place sur le téléphone');
  if (r.tropNombreux.length) bilan.push(`${r.tropNombreux.length} au-delà de ${MAX_MORCEAUX}`);
  if (r.doublons.length) bilan.push(`${r.doublons.length} déjà là`);
  if (r.ignores.length) bilan.push(`${r.ignores.length} ignoré${r.ignores.length > 1 ? 's' : ''} (pas un son)`);
  message(bilan.join(' · '));
  if (n) protegerStockage();
  await prechargerMusique(p); majMusique(p);
}

// ---------- séances ----------
const seanceDuJour = (p) => p.seances.find((s) => s.id === p.seanceDuJour) || p.seances[0] || null;
const parties = () => location.hash.replace('#/', '').split('/').map(decodeURIComponent);
let serieOuverte = null;   // série dépliée dans l'éditeur
let cible = null;          // { sid, serieId } : où vont les exercices ajoutés depuis la fiche
let depuisChoix = false;   // fiche ouverte depuis le sélecteur d'exercices
let retourFiche = null;    // { hash, y, nom } : écran d'où l'on a ouvert une fiche (séance proposée, éditeur…), pour y revenir
let scrollARendre = null;  // position à retrouver en revenant sur cet écran

function carteSeanceDuJour(p, impose = null, titre = 'Ma séance du jour') {
  const s = impose || seanceDuJour(p);
  if (!s) return `<div class="carte accent">
    <h2 style="color:inherit">Ma séance du jour</h2>
    <div class="gros-titre">Aucune séance</div>
    <p>Composez votre première séance : échauffement, séries au choix, retour au calme.</p>
    <button class="bouton sombre" data-action="seance-nouvelle">${ic(ICONES.plus, 18)} Composer ma séance</button></div>`;
  const lettres = etiquettes(s), av = verifier(s).filter((a) => a.type === 'echauffement');
  return `<div class="carte accent">
    <h2 style="color:inherit">${titre}</h2>
    <div class="gros-titre">${esc(s.nom)}</div>
    <p>${s.series.length} série${s.series.length > 1 ? 's' : ''} enchaînée${s.series.length > 1 ? 's' : ''} · ${formaterDuree(dureeSeance(s))}</p>
    <p>${s.series.map((x, i) => `${lettres[i]}. ${esc(x.nom)}`).join(' → ')}</p>
    ${av.length ? `<p><strong>${esc(av[0].texte)}</strong></p>` : ''}
    <button class="bouton sombre" data-action="lancer" data-id="${esc(s.id)}">${ic(ICONES.lecture, 18)} Lancer</button>
    <a class="lien-sombre" href="#/seances/${encodeURIComponent(s.id)}">Voir ou modifier ma séance</a></div>`;
}

function ecranSeances(p) {
  const jour = seanceDuJour(p);
  return `<div class="ecran">
    <div class="entete"><h1>Séances</h1><span class="date">${p.seances.length} séance${p.seances.length > 1 ? 's' : ''}</span></div>
    ${p.seances.length ? p.seances.map((s) => `<div class="seance-ligne" data-balayer="${esc(s.id)}">
      <button class="seance-suppr" data-action="seance-balayee" data-id="${esc(s.id)}" aria-label="Supprimer « ${esc(s.nom)} »" tabindex="-1">Supprimer</button>
      <div class="seance-glisse"><a class="carte lien-carte" draggable="false" href="#/seances/${encodeURIComponent(s.id)}">
      <div class="entete"><span class="nom-ex">${esc(s.nom)}</span>${s === jour ? '<span class="etiquette acc">Du jour</span>' : ''}</div>
      <span class="meta-ex">${s.series.length} série${s.series.length > 1 ? 's' : ''} · ${formaterDuree(dureeSeance(s))}</span>
      <span class="meta-ex">${esc(s.series.map((x) => x.nom).join(' → '))}</span></a>
      <button class="bouton-lancer" data-action="lancer" data-id="${esc(s.id)}" aria-label="Lancer « ${esc(s.nom)} »">${ic(ICONES.lecture, 20)}</button></div></div>`).join('')
    : `<div class="carte vide"><p>Aucune séance pour l'instant. Une séance enchaîne des séries : échauffement, circuit, séries × répétitions, Tabata, retour au calme.</p></div>`}
    <button class="ajout-serie" data-action="seance-nouvelle">+ Nouvelle séance</button>
    <a class="ajout-serie" href="#/proposer">Laisser l'app proposer une séance</a>
    ${p.seances.length ? '<p class="note centre">Appui long sur une séance : la garder de côté. Tirer vers la gauche : la supprimer.</p>' : ''}
    ${p.seancesGardees.length ? `<h2 class="titre-partie">Séances gardées</h2>
    ${p.seancesGardees.map((g) => `<div class="carte gardee">
      <div class="entete"><span class="nom-ex">${esc(g.nom)}</span><button class="rond-petit" data-action="gardee-retirer" data-id="${esc(g.id)}" aria-label="Retirer « ${esc(g.nom)} » des séances gardées">✕</button></div>
      <span class="meta-ex">${g.series.length} série${g.series.length > 1 ? 's' : ''} · ${formaterDuree(dureeSeance(g))}${g.gardeLe ? ' · gardée le ' + new Date(g.gardeLe).toLocaleDateString('fr-FR') : ''}</span>
      <button class="bouton secondaire" data-action="gardee-reprendre" data-id="${esc(g.id)}">Remettre dans mes séances</button></div>`).join('')}` : ''}
  </div>`;
}

const nomEx = (id) => bib?.parId.get(id)?.nom ?? id;

function blocSerie(s, x, lettre, ouverte, deplacable) {
  const f = FORMATS.find((y) => y.id === x.format);
  const corps = s.series.filter((y) => y.role === 'principale').length;
  return `<div class="serie${ouverte ? ' ouverte' : ''}" data-serie="${esc(x.id)}"${deplacable ? ` data-tri-item data-id="${esc(x.id)}"` : ''}>
    <div class="ligne-tete">${deplacable ? `<button class="poignee" data-poignee aria-label="Déplacer la série ${esc(x.nom)} : appui long puis glisser, ou flèches haut et bas">${ic(ICONES.poignee, 20)}</button>` : ''}
    <button class="tete-serie" data-action="serie-ouvrir" aria-expanded="${ouverte}">
      <span class="badge${x.role === 'principale' ? ' lettre' : ''}">${lettre}</span>
      <span class="texte-ex"><span class="nom-ex">${esc(x.nom)}</span><span class="meta-ex">${esc(resumeSerie(x))} · ${formaterDuree(dureeSerie(x))}</span></span>
      ${ic(ouverte ? ICONES.haut : ICONES.bas, 18)}</button></div>
    ${ouverte ? `<div class="corps-serie">
      <label class="champ">Nom de la série<input data-serie-champ="nom" value="${esc(x.nom)}" maxlength="40" autocomplete="off"></label>
      <div class="champ">Format<div class="puces">${FORMATS.filter((y) => FORMATS_PAR_ROLE[x.role].includes(y.id)).map((y) => puce('serie-format', y.id, x.format === y.id, y.nom)).join('')}</div></div>
      <div class="reglages">${[...f.reglages, 'dureeFixe'].map((k) => k === 'charge'
        ? `<label class="champ">Charge<input data-reglage="charge" value="${esc(x.reglages.charge)}" maxlength="40" placeholder="ex. 6 kg"></label>`
        : `<label class="champ">${REGLAGES[k].nom}${k === 'dureeFixe' ? ' <small>0 = calculée</small>' : ''}<input type="number" inputmode="numeric" data-reglage="${k}" min="${REGLAGES[k].min}" max="${REGLAGES[k].max}" value="${x.reglages[k]}"></label>`).join('')}</div>
      ${x.exercices.length ? `<div class="liste-exos" data-tri="exos">${x.exercices.map((e, i) => `<div class="ligne-exo" data-tri-item data-i="${i}">
        <button class="poignee" data-poignee aria-label="Déplacer ${esc(nomEx(e.id))} : appui long puis glisser, ou flèches haut et bas">${ic(ICONES.poignee, 20)}</button>
        <span class="texte-ex"><a href="#/exercices/${encodeURIComponent(e.id)}" data-action="voir-ex">${esc(nomEx(e.id))}</a>
          <input data-detail="${i}" value="${esc(e.detail)}" maxlength="40" placeholder="Charge, élastique, réglage…" aria-label="Détail pour ${esc(nomEx(e.id))}"></span>
        <button class="mini" data-action="ex-retirer" data-i="${i}" aria-label="Retirer">${ic(ICONES.croix, 18)}</button></div>`).join('')}</div>`
      : `<p>${x.reglages.dureeFixe > 0 ? 'Aucun exercice : la partie sera libre pendant la durée fixée.' : 'Aucun exercice pour l\'instant.'}</p>`}
      <a class="bouton secondaire" href="#/seances/${encodeURIComponent(s.id)}/ajouter/${encodeURIComponent(x.id)}">${ic(ICONES.plus, 18)} Ajouter un exercice</a>
      ${x.role === 'principale' && corps > 1 ? `<div class="puces"><button class="puce" data-action="serie-supprimer">${ic(ICONES.croix, 16)} Supprimer cette série</button></div>` : ''}
      </div>` : ''}
  </div>`;
}

// Groupes musculaires travaillés par le corps de séance.
const groupesSeance = (s) => [...new Set(s.series.filter((x) => x.role === 'principale')
  .flatMap((x) => x.exercices.flatMap((e) => (bib?.parId.get(e.id) ? groupesDe(bib.parId.get(e.id)) : []))))];

function partie(s, role, lettres) {
  const corps = s.series.filter((x) => x.role === 'principale').length;
  return s.series.map((x, i) => (x.role === role ? blocSerie(s, x, lettres[i], serieOuverte === x.id, role === 'principale' && corps > 1) : '')).join('');
}

function ecranComposer(p, sid) {
  const s = p.seances.find((x) => x.id === sid);
  if (!s) return `<div class="ecran"><a class="retour" href="#/seances">${ic(ICONES.retour, 20)} Séances</a><div class="carte vide"><p>Séance introuvable.</p></div></div>`;
  if (!bib) { chargerBibliotheque().then(() => bib && rendre()); return `<div class="ecran"><p>Chargement…</p></div>`; }
  const lettres = etiquettes(s), duree = formaterDuree(dureeSeance(s));
  const av = verifier(s, { exos: bib.parId, zonesSensibles: p.zonesSensibles });
  const duJour = seanceDuJour(p) === s;
  return `<div class="ecran">
    <a class="retour" href="#/seances">${ic(ICONES.retour, 20)} Séances</a>
    <div><h1>Composer ma séance</h1><span class="date">Séance de ${esc(p.prenom)} · ${s.series.length} série${s.series.length > 1 ? 's' : ''} enchaînée${s.series.length > 1 ? 's' : ''} · ${duree}</span></div>
    <label class="champ">Nom de la séance<input data-seance-champ="nom" value="${esc(s.nom)}" maxlength="40" autocomplete="off"></label>
    ${av.length ? `<div class="carte alerte">${ic(ICONES.alerte, 22)}<div>${av.map((a) => `<p>${esc(a.texte)}</p>`).join('')}</div></div>` : ''}
    <div class="carte resume-corps">${schemaComplet(groupesSeance(s), 150)}<div><h2>Ce qui sera travaillé</h2>
      <p>${esc(GROUPES.filter((g) => groupesSeance(s).includes(g.id)).map((g) => g.nom).join(', ') || 'Ajoutez des exercices au corps de séance.')}</p></div></div>
    ${partie(s, 'echauffement', lettres)}
    <h2 class="titre-partie">Corps de séance</h2>
    <div class="liste-series" data-tri="series">${partie(s, 'principale', lettres)}</div>
    <button class="ajout-serie" data-action="serie-ajouter">+ Ajouter une série au corps de séance</button>
    ${partie(s, 'retour', lettres)}
    <div class="puces">
      ${puce('seance-du-jour', s.id, duJour, duJour ? 'Séance du jour ✓' : 'Choisir pour aujourd\'hui')}
      <button class="puce" data-action="seance-dupliquer">Dupliquer</button>
      <button class="puce" data-action="seance-supprimer">Supprimer</button>
    </div>
    <p class="date">Enregistrement automatique à chaque modification.</p>
    <button class="bouton" data-action="lancer" data-id="${esc(s.id)}">${ic(ICONES.lecture, 18)} Lancer · ${duree}</button>
  </div>`;
}

function ecranChoix(p, sid, serieId) {
  const s = p.seances.find((x) => x.id === sid), x = s?.series.find((y) => y.id === serieId);
  if (!x) return ecranComposer(p, sid);
  if (!bib) { chargerBibliotheque().then(() => bib && rendre()); return `<div class="ecran"><p>Chargement…</p></div>`; }
  preparerFiltres(p);
  cible = { sid, serieId };
  return `<div class="ecran">
    <a class="retour" href="#/seances/${encodeURIComponent(sid)}">${ic(ICONES.retour, 20)} Terminé</a>
    <div><h1>Ajouter des exercices</h1><span class="date">Dans « ${esc(x.nom)} » · ${x.exercices.length} exercice${x.exercices.length > 1 ? 's' : ''}</span></div>
    ${x.role !== 'principale' ? `<p>${x.role === 'echauffement' ? 'Seulement des exercices qui échauffent : mobilité et cardio léger, niveau débutant.' : 'Seulement du retour au calme : étirements, mobilité, rouleau.'}</p>` : ''}
    <label class="recherche">${ic(ICONES.loupe, 18)}<input type="search" id="recherche-ex" placeholder="Rechercher un exercice" aria-label="Rechercher un exercice" value="${esc(cat.texte)}" autocomplete="off" enterkeyhint="search"></label>
    <div id="filtres-ex" class="ecran" style="gap:12px"></div>
    <div id="compte-ex" class="date" role="status"></div>
    <div id="liste-ex" class="liste-ex"></div>
  </div>`;
}

// Série visée par le sélecteur ou la fiche (null si elle n'existe plus).
function serieCible(p) {
  const s = cible && p.seances.find((x) => x.id === cible.sid), x = s?.series.find((y) => y.id === cible.serieId);
  return x ? { s, x } : null;
}

// ---------- catalogue d'exercices ----------
let bib = null, chargement = null;
// Filtres gardés en mémoire pendant l'utilisation (matériel = celui du profil au départ).
const cat = { profil: null, texte: '', zones: [], groupes: [], materielSeul: true, materiel: [], categorie: '', niveau: '', doux: false, plus: false, scroll: 0 };
const nomDe = (liste, id) => liste.find((x) => x.id === id)?.nom ?? id;
const court = (id) => nomDe(MATERIEL, id).split(' (')[0];

function chargerBibliotheque() {
  chargement ??= (async () => {
    const idx = await (await fetch('donnees/index.json')).json();
    const lots = await Promise.all(idx.fichiers.map((f) => fetch('donnees/' + f).then((r) => r.json())));
    bib = preparer(lots.flat());
  })().catch(() => { chargement = null; message('Bibliothèque indisponible : vérifiez la connexion.'); });
  return chargement;
}

function preparerFiltres(p) {
  if (cat.profil === p.id) return;
  Object.assign(cat, { profil: p.id, materiel: p.materiel.filter((m) => m.actif).map((m) => m.id), scroll: 0 });
}

function ecranExercices(p) {
  if (!bib) { chargerBibliotheque().then(() => bib && routeCourante() === 'exercices' && rendre()); return `<div class="ecran"><h1>Exercices</h1><p>Chargement de la bibliothèque…</p></div>`; }
  preparerFiltres(p);
  return `<div class="ecran">
    <div class="entete"><h1>Exercices</h1><span class="date">${bib.liste.length} dans la bibliothèque</span></div>
    <label class="recherche">${ic(ICONES.loupe, 18)}<input type="search" id="recherche-ex" placeholder="Rechercher un exercice" aria-label="Rechercher un exercice" value="${esc(cat.texte)}" autocomplete="off" enterkeyhint="search"></label>
    <div id="filtres-ex" class="ecran" style="gap:12px"></div>
    <div id="compte-ex" class="date" role="status"></div>
    <div id="liste-ex" class="liste-ex"></div>
  </div>`;
}

const puce = (action, id, actif, texte) => `<button class="puce" data-action="${action}" data-id="${esc(id)}" aria-pressed="${actif}">${esc(texte)}</button>`;

function majCatalogue(p) {
  const zf = document.getElementById('filtres-ex');
  if (!zf || !bib) return;
  const sens = p.zonesSensibles;
  zf.innerHTML = `${`<div class="grille-groupes">${GROUPES.map((g) => `<button class="tuile-groupe" data-action="cat-groupe" data-id="${g.id}" aria-pressed="${cat.groupes.includes(g.id)}">
      <span class="rond">${silhouette(g.vue, [g.id], 66)}</span>${esc(g.nom)}</button>`).join('')}</div>`}
    <div class="puces">
      ${puce('cat-materiel-seul', '', cat.materielSeul, 'Notre matériel uniquement')}
      ${sens.length ? puce('cat-doux', '', cat.doux, 'Doux pour mes zones sensibles') : ''}
      ${puce('cat-plus', '', cat.plus, cat.plus ? 'Moins de filtres' : 'Plus de filtres')}
    </div>
    ${cat.plus ? `<div class="carte">
      <h2>Catégorie</h2><div class="puces">${[{ id: '', nom: 'Toutes' }, ...CATEGORIES].map((c) => puce('cat-categorie', c.id, cat.categorie === c.id, c.nom)).join('')}</div>
      <h2>Niveau</h2><div class="puces">${[{ id: '', nom: 'Tous' }, ...NIVEAUX].map((n) => puce('cat-niveau', n.id, String(cat.niveau) === String(n.id), n.nom)).join('')}</div>
      <h2>Matériel utilisé</h2><p>Touchez pour ajouter ou retirer (actif avec « Notre matériel uniquement »).</p>
      <div class="puces">${MATERIEL.map((m) => puce('cat-materiel', m.id, cat.materiel.includes(m.id), court(m.id))).join('')}</div>
      <button class="bouton secondaire" data-action="cat-raz">Réinitialiser les filtres</button>
    </div>` : ''}`;
  majListe(p);
}

function majListe(p) {
  const choix = parties()[2] === 'ajouter' ? serieCible(p) : null;
  const res = filtrer(bib, { texte: cat.texte, groupes: cat.groupes, partie: choix?.x.role,
    materiel: cat.materielSeul ? cat.materiel : null,
    categorie: cat.categorie, niveau: cat.niveau, doux: cat.doux, zonesSensibles: p.zonesSensibles });
  document.getElementById('compte-ex').textContent = res.length ? `${res.length} exercice${res.length > 1 ? 's' : ''}` : '';
  const ligne = ({ ex, remplace }) => {
    const l = lignEx(ex, remplace);
    if (!choix) return l;
    const n = choix.x.exercices.filter((e) => e.id === ex.id).length;
    return `<div class="ligne-choix">${l}<button class="bouton-plus${n ? ' ajoute' : ''}" data-action="ajouter-ex" data-id="${esc(ex.id)}" aria-label="Ajouter ${esc(ex.nom)}">${n ? ic(ICONES.coche, 20) : ic(ICONES.plus, 20)}</button></div>`;
  };
  document.getElementById('liste-ex').innerHTML = res.length ? res.map(ligne).join('') : `<div class="carte vide"><p>Aucun exercice ne correspond. Essayez d'enlever un filtre.</p></div>`;
}

function lignEx(ex, remplace) {
  return `
    <a class="ligne-ex" href="#/exercices/${encodeURIComponent(ex.id)}">
      <span class="vignette">${ex.images[0] ? `<img src="${esc(ex.images[0])}" alt="" loading="lazy" decoding="async">` : ic(ICONES.exercices, 30)}</span>
      <span class="texte-ex"><span class="nom-ex">${esc(ex.nom)}</span>
        <span class="meta-ex">${esc(ex.zones.map((z) => nomDe(ZONES, z)).join(', '))} · ${esc(ex.materiel.map(court).join(' + '))}</span>
        ${remplace ? `<span class="doux-ex">Version douce de « ${esc(remplace.nom)} »</span>` : ''}</span>
      <span class="niv-ex">Niv. ${ex.niveau}</span>
    </a>`;
}

function lienEx(e) {
  return `<a class="lien-ex" href="#/exercices/${encodeURIComponent(e.id)}"><span>${esc(e.nom)}</span><span class="meta-ex">Niv. ${e.niveau} · ${esc(e.materiel.map(court).join(' + '))}</span></a>`;
}

function ecranFiche(p, id) {
  if (!bib) { chargerBibliotheque().then(() => bib && rendre()); return `<div class="ecran"><p>Chargement…</p></div>`; }
  const ex = bib.parId.get(id);
  if (!ex) return `<div class="ecran"><a class="retour" href="#/exercices">${ic(ICONES.retour, 20)} Exercices</a><div class="carte vide"><p>Exercice introuvable.</p></div></div>`;
  const touchees = zonesTouchees(ex, p.zonesSensibles);
  const alt = alternativeDouce(bib, ex, p.zonesSensibles) || (ex.alternativeDouce && bib.parId.get(ex.alternativeDouce));
  const v = variantes(bib, ex, { materiel: p.materiel.filter((m) => m.actif).map((m) => m.id) });
  const manque = ex.materiel.filter((m) => !p.materiel.find((x) => x.id === m)?.actif);
  const c = serieCible(p);
  const [retour, nomRetour] = depuisChoix && c ? [`#/seances/${encodeURIComponent(c.s.id)}/ajouter/${encodeURIComponent(c.x.id)}`, 'Ajouter des exercices']
    : retourFiche ? [retourFiche.hash, retourFiche.nom] : ['#/exercices', 'Exercices'];
  return `<div class="ecran fiche">
    <a class="retour" href="${esc(retour)}" data-action="retour-fiche">${ic(ICONES.retour, 20)} ${esc(nomRetour)}</a>
    ${ex.images.length ? `<div class="photos${ex.images.length > 1 ? ' anime' : ''}" role="img" aria-label="Photos de l'exercice, position de départ et d'arrivée">
      ${ex.images.map((u) => `<img src="${esc(u)}" alt="" decoding="async">`).join('')}</div>`
    : `<div class="photos vide-photo">${ic(ICONES.exercices, 64)}<p>Pas encore de photo pour cet exercice.</p></div>`}
    <div><h1>${esc(ex.nom)}</h1>
      <div class="puces" style="margin-top:10px">
        <span class="etiquette acc">${esc(nomDe(NIVEAUX, ex.niveau))}</span>
        <span class="etiquette">${esc(nomDe(CATEGORIES, ex.categorie))}</span>
        ${ex.zones.map((z) => `<span class="etiquette">${esc(nomDe(ZONES, z))}</span>`).join('')}
      </div></div>
    ${c ? `<button class="bouton" data-action="ajouter-ex" data-id="${esc(ex.id)}">${ic(ICONES.plus, 18)} Ajouter à « ${esc(c.x.nom)} » (${esc(c.s.nom)})</button>` : ''}
    ${touchees.length ? `<div class="carte alerte">${ic(ICONES.alerte, 22)}<div><strong>Attention : sollicite ${esc(touchees.map((z) => nomDe(ZONES_SENSIBLES, z).toLowerCase()).join(' et '))}</strong>
      <p>Zone sensible de votre profil. Allez-y doucement, ou choisissez la version douce.</p></div></div>` : ''}
    ${alt ? `<div class="carte"><h2>${ic(ICONES.feuille, 14)} Version douce</h2>${lienEx(alt)}</div>` : ''}
    <div class="carte"><h2>Consignes</h2><ol class="consignes">${ex.consignes.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>
    ${ex.erreurs.length ? `<div class="carte"><h2>Erreurs à éviter</h2><ul class="erreurs">${ex.erreurs.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
    <div class="carte"><h2>Muscles travaillés</h2><div class="puces">${ex.muscles.map((m, i) => `<span class="etiquette${i ? '' : ' acc'}">${esc(m)}</span>`).join('')}</div>
      <h2>Matériel</h2><p>${esc(ex.materiel.map((m) => nomDe(MATERIEL, m)).join(' + '))}</p>
      ${manque.length ? `<p class="danger">Non coché dans votre matériel : ${esc(manque.map(court).join(', '))}.</p>` : ''}</div>
    ${v.faciles.length ? `<div class="carte"><h2>Plus facile</h2>${v.faciles.map(lienEx).join('')}</div>` : ''}
    ${v.difficiles.length ? `<div class="carte"><h2>Plus difficile</h2>${v.difficiles.map(lienEx).join('')}</div>` : ''}
    <p class="version">Source : ${esc(ex.source?.nom || 'MotivFit')}${ex.source?.licence ? ' · ' + esc(ex.source.licence) : ''}</p>
  </div>`;
}

// ---------- ma semaine (planning) ----------
const dateCourte = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const nomsGroupes = (ids) => (ids.length ? GROUPES.filter((g) => ids.includes(g.id)).map((g) => g.nom.split(' /')[0]).join(', ') : 'corps entier');
const debutPlanning = (p) => (p.planning ? lireDate(p.planning.debut) : semaineVisee());

function ecranSemaine(p) {
  const pl = p.planning || { debut: dateCle(semaineVisee()), jours: [] };
  const debut = lireDate(pl.debut), cetteSemaine = lundiDe(new Date()), prochaine = ajouterJours(cetteSemaine, 7);
  const coches = pl.jours.map((x) => x.j), nb = p.seancesParSemaine;
  const lundiVu = new Date(Math.max(debut, semaineVisee()));
  const jourCarte = (x) => {
    const pj = seanceProgJour(p.programme, pl.jours, ajouterJours(lundiVu, x.j));
    if (pj) return `<div class="carte">
      <h2>${JOURS[x.j]}</h2>
      <p><b>Séance ${pj.lettre} · ${esc(pj.modele.nom)}</b></p>
      <p>Environ ${pj.minutes} min${pj.allegee ? ' (semaine allégée)' : ''} · composée par l'app avec votre matériel</p></div>`;
    const s = x.seance && p.seances.find((y) => y.id === x.seance);
    return `<div class="carte">
      <h2>${JOURS[x.j]}</h2>
      <label class="champ">Séance prévue<select data-sem-seance="${x.j}">
        <option value=""${s ? '' : ' selected'}>Laisser l'app proposer</option>
        ${p.seances.map((y) => `<option value="${esc(y.id)}"${s === y ? ' selected' : ''}>${esc(y.nom)} · ${formaterDuree(dureeSeance(y))}</option>`).join('')}
      </select></label>
      ${s ? '' : `<p>${esc(nomsGroupes(x.groupes))} · ${x.duree} min</p>
        <a class="bouton secondaire" href="#/proposer/${x.j}">Choisir les zones et la durée</a>`}
    </div>`;
  };
  return `<div class="ecran">
    <a class="retour" href="#/aujourdhui">${ic(ICONES.retour, 20)} Aujourd'hui</a>
    <div><h1>Ma semaine</h1><span class="date">Séances de ${esc(p.prenom)}, chaque semaine à partir du ${esc(dateCourte(debut))}</span></div>
    <div class="carte"><h2>Quelle semaine ?</h2><div class="puces">
      ${puce('sem-debut', dateCle(cetteSemaine), pl.debut === dateCle(cetteSemaine), 'Cette semaine')}
      ${puce('sem-debut', dateCle(prochaine), pl.debut === dateCle(prochaine), 'Semaine prochaine')}</div>
      <p class="note">À partir du vendredi, l'app propose la semaine suivante.</p></div>
    ${carteProgrammes(p, lundiVu)}
    <div class="carte"><h2>Combien de séances ?</h2><div class="puces">
      ${[1, 2, 3, 4, 5, 6].map((n) => puce('sem-nombre', n, n === nb, String(n))).join('')}</div></div>
    <div class="carte"><h2>Quels jours ?</h2><div class="puces jours">
      ${JOURS.map((j, i) => puce('sem-jour', i, coches.includes(i), j.slice(0, 3))).join('')}</div>
      ${coches.length && coches.length !== nb ? `<p class="note">${coches.length} jour${coches.length > 1 ? 's' : ''} coché${coches.length > 1 ? 's' : ''} pour ${nb} séance${nb > 1 ? 's' : ''} souhaitée${nb > 1 ? 's' : ''}.</p>` : ''}</div>
    ${pl.jours.map(jourCarte).join('')}
    ${pl.jours.length ? `<div class="carte"><h2>Rappel la veille à 18 h</h2>
      <p>Ajoutez vos séances au Calendrier de l'iPhone : il vous préviendra à l'écran la veille à 18 h.</p>
      <button class="bouton" data-action="sem-calendrier">Ajouter à mon calendrier</button>
      <button class="bouton secondaire" data-action="sem-partager">Envoyer le fichier (mail, Fichiers…)</button>
      <p class="note">Le calendrier reçoit la semaine à venir (jours déjà passés exclus). Refaites-le chaque semaine ou après un changement.</p></div>` : ''}
    <a class="bouton" href="#/aujourdhui">Terminé</a>
  </div>`;
}

// ---------- programmes 50+ ----------
// Une ligne pour Aujourd'hui : « Force · semaine 2/8 », « commence lundi », « terminé ».
function texteProgramme(p) {
  const e = etatProgramme(p.programme);
  if (!e) return '';
  if (e.termine) return `Programme ${e.prog.nom} terminé. Bravo ! Choisissez la suite dans Ma semaine.`;
  if (e.semaine < 1) return `Programme ${e.prog.nom} : commence le ${dateCourte(lireDate(p.programme.debut))}.`;
  return `Programme ${e.prog.nom} · semaine ${e.semaine}/${e.total}${e.allegee ? ' (allégée)' : ''} · séances d'environ ${e.minutes} min`;
}

function carteProgrammes(p, lundiVu) {
  const e = etatProgramme(p.programme, lundiVu);
  const tableau = (prog, actuelle) => `<div class="semaines-prog">${minutesParSemaine(prog).map((m, i) =>
    `<span class="${i + 1 === actuelle ? 'actuelle' : ''}${(i + 1) % 4 === 0 ? ' allegee' : ''}"><small>S${i + 1}</small>${m}′</span>`).join('')}</div>`;
  if (e && !e.termine) return `<div class="carte accent">
    <h2 style="color:inherit">Programme en cours</h2>
    <div class="gros-titre">${esc(e.prog.nom)}</div>
    <p>${e.semaine < 1 ? `Commence le ${esc(dateCourte(lireDate(p.programme.debut)))}` : `Semaine ${e.semaine}/${e.total}${e.allegee ? ' · semaine allégée' : ''}`}
      · ${e.prog.parSemaine} séances d'environ ${e.minutes} min</p>
    ${tableau(e.prog, Math.max(e.semaine, 1))}
    <p>Durée d'une séance chaque semaine (en minutes). Les séances A et B alternent ; l'app les compose avec votre matériel, votre niveau et vos zones sensibles.</p>
    <button class="bouton sombre" data-action="prog-arreter">Arrêter le programme</button></div>`;
  return `<div class="carte"><h2>Programmes 50+</h2>
    ${e?.termine ? `<p>Programme ${esc(e.prog.nom)} terminé. Bravo ! Envie de continuer ?</p>` : '<p>Des semaines de séances toutes prêtes, qui progressent doucement (+8 % de durée par semaine, une semaine allégée sur 4).</p>'}
    ${PROGRAMMES.map((prog) => {
      const m = minutesParSemaine(prog);
      return `<div class="programme"><b>${esc(prog.nom)}</b> <span class="meta-ex">${prog.semaines} semaines · ${prog.parSemaine} séances / semaine</span>
        <p>${esc(prog.resume)}</p>
        <p class="note">Séances de ${Math.min(...m)} à ${Math.max(...m)} min : ${prog.seances.map((x, i) => `${String.fromCharCode(65 + i)}. ${esc(x.nom)}`).join(' · ')}</p>
        <button class="bouton secondaire" data-action="prog-commencer" data-id="${prog.id}">Commencer ${esc(prog.nom.toLowerCase())}</button></div>`;
    }).join('')}</div>`;
}

// Séance proposée par l'app pour un jour du planning : la même toute la journée (graine = date + profil + critères).
let cacheAuto = null;
function seanceAuto(p, x, date = new Date()) {
  if (!bib) return null;
  if (seanceProgJour(p.programme, p.planning?.jours || [], date)) {
    const cle = `prog|${p.id}|${dateCle(date)}|${JSON.stringify(p.programme)}|${p.planning.jours.map((y) => y.j).join()}|${p.niveau}|${p.zonesSensibles.join()}|${p.materiel.filter((m) => m.actif).map((m) => m.id).join()}`;
    if (cacheAuto?.cle !== cle) cacheAuto = { cle, s: composerSeanceProgramme(bib, p.programme, p.planning.jours, { ...critereProfil(p, {}), profil: p.id }, date).seance };
    return cacheAuto.s;
  }
  const cle = `${p.id}|${dateCle(date)}|${x.groupes.join()}|${x.duree}|${p.niveau}|${p.zonesSensibles.join()}`;
  if (cacheAuto?.cle !== cle) cacheAuto = { cle, s: proposerSeance(bib, critereProfil(p, { groupes: x.groupes, duree: x.duree, rnd: hasard(cle) })) };
  return cacheAuto.s;
}
const critereProfil = (p, o) => ({ ...o, materiel: p.materiel.filter((m) => m.actif).map((m) => m.id), niveau: p.niveau, zonesSensibles: p.zonesSensibles });

function texteCalendrier(p) {
  const pl = p.planning, maintenant = new Date();
  const lundi = new Date(Math.max(lireDate(pl.debut), semaineVisee(maintenant)));
  const jours = pl.jours.map((x) => {
    const pj = seanceProgJour(p.programme, pl.jours, ajouterJours(lundi, x.j));
    if (pj) return { j: x.j, titre: `${pj.prog.nom}, séance ${pj.lettre} (${pj.minutes} min)`,
      description: `${pj.modele.nom}. Semaine ${pj.semaine}/${pj.total}. Ouvrez MotivFit pour la lancer.` };
    const s = x.seance && p.seances.find((y) => y.id === x.seance);
    return { j: x.j, titre: s ? `${s.nom} (${formaterDuree(dureeSeance(s))})` : `Séance proposée, ${x.duree} min (${nomsGroupes(x.groupes)})`,
      description: `Séance de ${p.prenom}. Ouvrez MotivFit pour la lancer.` };
  });
  return fichierIcs({ profil: p, lundi, jours, maintenant });
}

async function envoyerCalendrier(p, partager) {
  const { texte, nombre } = texteCalendrier(p);
  if (!nombre) { message('Aucune séance à venir cette semaine.'); return; }
  const fichier = new File([texte], `motivfit-${p.id}-semaine.ics`, { type: 'text/calendar' });
  if (partager && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: 'Séances MotivFit' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  // Ouvrir le fichier : Safari sur iPhone propose « Ajouter tout » au Calendrier.
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  if (partager) a.download = fichier.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  message(`${nombre} séance${nombre > 1 ? 's' : ''} envoyée${nombre > 1 ? 's' : ''} au calendrier.`);
}

// ---------- séance proposée par l'app ----------
const prop = { pour: null, groupes: [], duree: 40, graine: 1, seance: null };

function ecranProposer(p, jourTexte) {
  const j = jourTexte === undefined || jourTexte === '' ? null : Number(jourTexte);
  const x = j !== null ? p.planning?.jours.find((y) => y.j === j) : null;
  if (j !== null && !x) return ecranSemaine(p);
  const pour = `${p.id}/${j ?? 'libre'}`;
  if (prop.pour !== pour) Object.assign(prop, { pour, groupes: x ? [...x.groupes] : [], duree: x ? x.duree : 40, graine: 1 });
  if (!bib) { chargerBibliotheque().then(() => bib && rendre(true)); return `<div class="ecran"><p>Chargement…</p></div>`; }
  const s = prop.seance = proposerSeance(bib, critereProfil(p, { groupes: prop.groupes, duree: prop.duree, rnd: hasard(`${pour}|${prop.groupes.join()}|${prop.duree}|${prop.graine}`) }));
  const lettres = etiquettes(s);
  return `<div class="ecran">
    <a class="retour" href="${j !== null ? '#/semaine' : '#/seances'}">${ic(ICONES.retour, 20)} ${j !== null ? 'Ma semaine' : 'Séances'}</a>
    <div><h1>${j !== null ? `Séance du ${JOURS[j].toLowerCase()}` : 'Séance proposée'}</h1><span class="date">L'app compose une séance équilibrée pour ${esc(p.prenom)}</span></div>
    <div class="carte"><h2>1. Zones à travailler</h2>
      <p>Touchez les muscles sur le schéma (face à gauche, dos à droite).</p>
      <div class="centre-schema">${schemaCliquable(prop.groupes)}</div>
      <div class="puces">${GROUPES.map((g) => puce('prop-groupe', g.id, prop.groupes.includes(g.id), g.nom.split(' /')[0])).join('')}</div>
      <p class="note">${prop.groupes.length ? `${prop.groupes.length} zone${prop.groupes.length > 1 ? 's' : ''} choisie${prop.groupes.length > 1 ? 's' : ''}.` : 'Aucune zone : séance corps entier.'}</p></div>
    <div class="carte"><h2>2. Durée</h2><div class="puces">${DUREES.map((d) => puce('prop-duree', d, prop.duree === d, `${d} min`)).join('')}</div></div>
    <div class="carte"><h2>3. ${j !== null ? 'Exemple de séance' : 'Ma séance'} · ${formaterDuree(dureeSeance(s))}</h2>
      ${s.series.map((y, i) => `<div><b>${lettres[i]}. ${esc(y.nom)}</b> <span class="meta-ex">${esc(resumeSerie(y))}</span>
        <p>${y.exercices.map((e) => `<a href="#/exercices/${encodeURIComponent(e.id)}">${esc(nomEx(e.id))}</a>`).join(' · ')}</p></div>`).join('')}
      <button class="bouton secondaire" data-action="prop-autre">Autre proposition</button></div>
    ${j !== null ? `<button class="bouton" data-action="prop-valider">Laisser l'app proposer le ${JOURS[j].toLowerCase()}</button>
      <p class="note">Le jour venu, Aujourd'hui affiche une séance neuve avec ces zones et cette durée.</p>
      <button class="bouton secondaire" data-action="prop-garder-jour">Garder cette séance-ci pour le ${JOURS[j].toLowerCase()}</button>`
    : `<button class="bouton" data-action="prop-lancer">${ic(ICONES.lecture, 18)} Lancer maintenant</button>
      <button class="bouton secondaire" data-action="prop-enregistrer">Enregistrer dans mes séances et modifier</button>`}
  </div>`;
}

// Ajoute la séance proposée à « Mes séances » (nouvelle copie modifiable dans l'éditeur).
function garderProposee(p, s) {
  const copie = dupliquer(s); copie.nom = s.nom; delete copie.proposee;
  p.seances.push(copie); if (!p.seanceDuJour) p.seanceDuJour = copie.id;
  return copie;
}

// ---------- rendu ----------
const ROUTES_HORS_ONGLETS = ['semaine', 'proposer'];
function routeCourante() {
  const r = location.hash.replace('#/', '').split('/')[0];
  return ONGLETS.some((o) => o.id === r) || ROUTES_HORS_ONGLETS.includes(r) ? r : 'aujourdhui';
}
const r0 = () => location.hash.replace('#/', '').split('/')[0];
const idFiche = () => decodeURIComponent(location.hash.split('/')[2] || '');

function rendre(garderScroll = false) {
  const p = profilActif(etat);
  const surFiche = r0() === 'exercices' && idFiche();
  if (!surFiche) { depuisChoix = false; retourFiche = null; }
  appliquerTheme(p);
  if (!p) { app.innerHTML = ecranChoixProfil(); document.querySelector('nav.onglets')?.remove(); return; }
  const r = routeCourante();
  const ecrans = {
    aujourdhui: () => ecranAujourdhui(p),
    seances: () => { const [, sid, mode, serieId] = parties(); return !sid ? ecranSeances(p) : mode === 'ajouter' ? ecranChoix(p, sid, serieId) : ecranComposer(p, sid); },
    exercices: () => (idFiche() ? ecranFiche(p, idFiche()) : ecranExercices(p)),
    progres: () => ecranProgres(p),
    moi: () => ecranMoi(p),
    semaine: () => ecranSemaine(p),
    proposer: () => ecranProposer(p, parties()[1])
  };
  if (r !== 'proposer' && !surFiche) prop.pour = null; // on garde la proposition le temps de consulter une fiche
  app.innerHTML = ecrans[r]();
  let nav = document.querySelector('nav.onglets');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'onglets'; nav.setAttribute('aria-label', 'Navigation'); document.body.appendChild(nav); }
  nav.innerHTML = ONGLETS.map((o) => `<a href="#/${o.id}"${o.id === r ? ' aria-current="page"' : ''}>${ic(ICONES[o.id])}${o.nom}</a>`).join('');
  if (r === 'semaine') nav.querySelector('a')?.setAttribute('aria-current', 'page');
  if (r === 'exercices' && !idFiche()) { majCatalogue(p); window.scrollTo(0, cat.scroll || 0); }
  else if (r === 'seances' && parties()[2] === 'ajouter' && document.getElementById('liste-ex')) { majCatalogue(p); if (!garderScroll) window.scrollTo(0, 0); }
  else if (scrollARendre && scrollARendre.hash === location.hash) window.scrollTo(0, scrollARendre.y);
  else if (!garderScroll) window.scrollTo(0, 0);
  scrollARendre = null;
  if (r === 'moi') { majMusique(p); majPhotos(); }
}

// ---------- photos hors ligne (js/photos.js, sw.js) ----------
let photosEnCours = null; // { faites, total } pendant « Garder toutes les photos »
async function photosGardees() {
  try { return new Set((await (await caches.open(CACHE_PHOTOS)).keys()).map((r) => r.url)); } catch { return new Set(); }
}
// Charge les photos pas encore gardées (4 à la fois) : le service worker les met en cache au passage.
async function garderPhotos(urls, progres = () => {}) {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !navigator.onLine) return 0;
  const deja = await photosGardees();
  const file = urls.filter((u) => !deja.has(u)), total = file.length;
  let faites = 0;
  const un = () => new Promise((ok) => {
    const u = file.shift(); if (!u) { ok(false); return; }
    const img = new Image(); img.onload = img.onerror = () => { faites++; progres(faites, total); ok(true); }; img.src = u;
  });
  const fil = async () => { while (await un()); };
  await Promise.all([fil(), fil(), fil(), fil()]);
  return faites;
}
// Au démarrage : photos des séances des deux profils.
async function garderPhotosSeances() {
  await chargerBibliotheque();
  if (!bib) return;
  const seances = Object.values(etat.profils).flatMap((x) => [...(x.seances || []), ...(x.seancesGardees || [])]);
  await garderPhotos(photosDesSeances(seances, bib.parId));
  if (routeCourante() === 'moi') majPhotos();
}
async function majPhotos() {
  const zone = document.getElementById('photos-etat');
  if (!zone) return;
  await chargerBibliotheque();
  if (!bib || document.getElementById('photos-etat') !== zone) return;
  const toutes = toutesLesPhotos(bib.liste ?? [...bib.parId.values()]), gardees = await photosGardees();
  const n = toutes.filter((u) => gardees.has(u)).length, reste = toutes.length - n;
  zone.innerHTML = `<p><b>${n} / ${toutes.length}</b> photos gardées sur ce téléphone.</p>
    ${photosEnCours ? `<p class="note">Téléchargement : ${photosEnCours.faites} / ${photosEnCours.total}…</p>`
      : reste ? `<button class="bouton secondaire" data-action="photos-toutes">Garder toutes les photos (environ ${moEstimes(reste)} Mo)</button>
        <p class="note">À faire en Wi-Fi. Ensuite, toute la bibliothèque s'affiche sans réseau.</p>`
      : '<p class="note">Toute la bibliothèque s\'affiche sans réseau.</p>'}`;
}
async function garderToutesPhotos() {
  if (photosEnCours) return;
  if (!navigator.onLine) { message('Pas de réseau : réessayez en Wi-Fi.'); return; }
  if (!navigator.serviceWorker?.controller) { message('Rouvrez l\'app une fois, puis réessayez.'); return; }
  await chargerBibliotheque();
  if (!bib) return;
  protegerStockage();
  photosEnCours = { faites: 0, total: 0 }; majPhotos();
  let dernier = 0;
  await garderPhotos(toutesLesPhotos(bib.liste ?? [...bib.parId.values()]), (faites, total) => {
    photosEnCours = { faites, total };
    if (Date.now() - dernier > 500) { dernier = Date.now(); majPhotos(); }
  });
  photosEnCours = null; majPhotos(); message('Photos gardées sur ce téléphone.');
}

// ---------- actions ----------
async function exporterSauvegarde() {
  const texte = exporter(etat), nom = nomFichier();
  const fichier = new File([texte], nom, { type: 'application/json' });
  const fait = (texteMsg) => { etat.derniereSauvegarde = new Date().toISOString(); sauver(); if (texteMsg) message(texteMsg); if (routeCourante() === 'aujourdhui') rendre(true); };
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: 'Sauvegarde MotivFit' }); fait('Sauvegarde envoyée.'); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  fait('Sauvegarde téléchargée.');
}

async function importerSauvegarde(fichier) {
  const r = lire(await fichier.text());
  if (!r.ok) { message(r.erreur); return; }
  const quand = r.exporteLe ? new Date(r.exporteLe).toLocaleDateString('fr-FR') : 'date inconnue';
  if (!confirm(`Remplacer toutes les données de ce téléphone par la sauvegarde du ${quand} ?\n${r.resume}`)) return;
  etat = r.etat; if (!etat.profilActif) etat.profilActif = 'thierry';
  await enregistrer(etat); rendre(); message('Sauvegarde importée.');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.tagName === 'INPUT') return;
  const p = profilActif(etat), id = b.dataset.id;
  switch (b.dataset.action) {
    case 'choisir-profil':
      etat.profilActif = id; sauver(); protegerStockage(); prechargerMusique(profilActif(etat));
      // Étape suivante du choix du profil : régler sa semaine.
      if (location.hash === '#/semaine') rendre(); else location.hash = '#/semaine';
      break;
    case 'sem-debut': {
      p.planning = { ...(p.planning || { jours: [] }), debut: id };
      // Programme pas encore commencé : il suit la semaine choisie.
      const e = etatProgramme(p.programme);
      if (e && !e.termine && e.semaine <= 1) p.programme = { ...p.programme, debut: id };
      sauver(); rendre(true); break;
    }
    case 'prog-commencer': {
      const prog = programmeDe(id);
      if (!prog) break;
      if (p.planning?.jours.length && !confirm(`Commencer « ${prog.nom} » ? Vos jours de séance seront remplacés par ceux du programme (modifiables ensuite).`)) break;
      const d = demarrerProgramme(id, dateCle(semaineVisee()));
      p.programme = d.programme; p.planning = d.planning; p.seancesParSemaine = d.parSemaine;
      sauver(); message(`Programme ${prog.nom} : ${prog.semaines} semaines à partir du ${dateCourte(lireDate(d.programme.debut))}.`); rendre(true); break;
    }
    case 'prog-arreter':
      if (!confirm('Arrêter le programme ? Vos jours restent cochés ; l\'app proposera des séances libres.')) break;
      p.programme = null; sauver(); message('Programme arrêté.'); rendre(true); break;
    case 'sem-nombre': p.seancesParSemaine = Number(id); sauver(); rendre(true); break;
    case 'sem-jour':
      p.planning = basculerJour(p.planning, Number(id), p.planning?.debut || dateCle(semaineVisee()));
      if (p.planning.jours.length > p.seancesParSemaine) p.seancesParSemaine = p.planning.jours.length;
      sauver(); rendre(true); break;
    case 'sem-calendrier': envoyerCalendrier(p, false); break;
    case 'sem-partager': envoyerCalendrier(p, true); break;
    case 'prop-groupe':
      prop.groupes = prop.groupes.includes(id) ? prop.groupes.filter((g) => g !== id) : [...prop.groupes, id]; prop.graine = 1; rendre(true); break;
    case 'prop-duree': prop.duree = Number(id); prop.graine = 1; rendre(true); break;
    case 'prop-autre': prop.graine++; rendre(true); break;
    case 'prop-lancer': if (prop.seance) lancerSeance(p, prop.seance); break;
    case 'prop-enregistrer': {
      if (!prop.seance) break;
      const c = garderProposee(p, prop.seance); sauver(); message('Séance enregistrée dans « Mes séances ».');
      serieOuverte = null; location.hash = `#/seances/${encodeURIComponent(c.id)}`; break;
    }
    case 'prop-valider': case 'prop-garder-jour': {
      const x = p.planning?.jours.find((y) => y.j === Number(parties()[1]));
      if (!x) break;
      if (b.dataset.action === 'prop-valider') Object.assign(x, { seance: null, groupes: [...prop.groupes], duree: prop.duree });
      else { x.seance = garderProposee(p, prop.seance).id; message('Séance ajoutée à « Mes séances » et prévue ce jour-là.'); }
      sauver(); location.hash = '#/semaine'; break;
    }
    case 'auto-lancer': { const x = prevuLe(p.planning), s = x && seanceAuto(p, x); if (s) lancerSeance(p, s); break; }
    case 'auto-garder': {
      const x = prevuLe(p.planning), s = x && seanceAuto(p, x);
      if (!s) break;
      const c = garderProposee(p, s); p.seanceDuJour = c.id; sauver();
      message('Séance enregistrée dans « Mes séances ».'); location.hash = `#/seances/${encodeURIComponent(c.id)}`; break;
    }
    case 'couleur': p.couleur = id; sauver(); rendre(); break;
    case 'zone':
      p.zonesSensibles = p.zonesSensibles.includes(id) ? p.zonesSensibles.filter((z) => z !== id) : [...p.zonesSensibles, id];
      sauver(); b.setAttribute('aria-pressed', p.zonesSensibles.includes(id)); break;
    case 'exporter': exporterSauvegarde(); break;
    case 'photos-toutes': garderToutesPhotos(); break;
    case 'fit': { const x = etat.profils[progresDe]?.historique.find((y) => y.date === id) || p.historique.find((y) => y.date === id); if (x) partagerFit(x); break; }
    case 'rappel-plus-tard': etat.rappelPlusTard = new Date().toISOString(); sauver(); rendre(true); break;
    case 'ecouter-coach': ecouterCoach(coachDuProfil(p)); break;
    case 'reprise-lancer': {
      const r = repriseDe(p);
      if (!r) { rendre(true); break; }
      lancer({ seance: r.seance, profil: p, ex: (x) => bib?.parId.get(x), source: r.source || 'aucune', reprise: r.m,
        enregistrer: (entree) => { p.historique.push(entree); sauver(); }, ...suiteSeance(p, r.seance.id),
        quandFerme: () => { location.hash = '#/aujourdhui'; rendre(); } });
      if (!bib) chargerBibliotheque();
      break;
    }
    case 'reprise-garder': {
      const r = repriseDe(p);
      if (r?.m.faits.length) { p.historique.push(entreeHistorique(r.seance, construireFile(r.seance), r.m, new Date(r.quand))); sauver(); message('Séance enregistrée dans vos progrès.'); }
      localStorage.removeItem(CLE_REPRISE); rendre(true); break;
    }
    case 'reprise-oublier':
      if (!confirm('Abandonner cette séance ? Rien ne sera enregistré.')) break;
      localStorage.removeItem(CLE_REPRISE); rendre(true); break;
    case 'progres-de': progresDe = id; historiqueTout = false; rendre(true); break;
    case 'historique-tout': historiqueTout = true; rendre(true); break;
    case 'musique-ordre':
      p.musique = { ...p.musique, ordre: ordreValide(id) }; changerOrdre(id); sauver();
      document.querySelectorAll('[data-action="musique-ordre"]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === id)); break;
    case 'musique-suppr':
      supprimer(id).then(() => prechargerMusique(p)).then(() => majMusique(p)).catch(() => message('Suppression impossible.')); break;
    case 'musique-proteger':
      protegerStockage().then((ok) => { message(ok ? 'Stockage protégé.' : 'Le navigateur a refusé (sur iPhone : ajoutez l\'app à l\'écran d\'accueil).'); majMusique(p); }); break;
    case 'lancer': lancerSeance(p, id); break;
    case 'gardee-reprendre': {
      const g = p.seancesGardees.find((x) => x.id === id);
      if (!g) break;
      const s = reprendreSeance(g); p.seances.push(s); if (!p.seanceDuJour) p.seanceDuJour = s.id;
      sauver(); rendre(true); message(`« ${s.nom} » remise dans vos séances`); break;
    }
    case 'gardee-retirer': {
      const k = p.seancesGardees.findIndex((x) => x.id === id);
      if (k < 0) break;
      const [g] = p.seancesGardees.splice(k, 1);
      sauver(); rendre(true);
      message(`« ${g.nom} » retirée`, () => { p.seancesGardees.splice(Math.min(k, p.seancesGardees.length), 0, g); sauver(); if (parties()[0] === 'seances' && !parties()[1]) rendre(true); });
      break;
    }
    case 'seance-balayee': {
      const k = p.seances.findIndex((s) => s.id === id);
      if (k < 0) break;
      const [s] = p.seances.splice(k, 1), etaitDuJour = p.seanceDuJour === id;
      if (etaitDuJour) p.seanceDuJour = p.seances[0]?.id ?? null;
      sauver(); rendre(true);
      message(`« ${s.nom} » supprimée`, () => {
        p.seances.splice(Math.min(k, p.seances.length), 0, s);
        if (etaitDuJour) p.seanceDuJour = s.id;
        sauver(); if (parties()[0] === 'seances' && !parties()[1]) rendre(true);
      });
      break;
    }
    case 'cat-groupe': cat.groupes = cat.groupes.includes(id) ? cat.groupes.filter((g) => g !== id) : [...cat.groupes, id]; majCatalogue(p); break;
    case 'cat-zone': cat.zones = cat.zones.includes(id) ? cat.zones.filter((z) => z !== id) : [...cat.zones, id]; majCatalogue(p); break;
    case 'cat-materiel': cat.materiel = cat.materiel.includes(id) ? cat.materiel.filter((m) => m !== id) : [...cat.materiel, id]; majCatalogue(p); break;
    case 'cat-materiel-seul': cat.materielSeul = !cat.materielSeul; majCatalogue(p); break;
    case 'cat-doux': cat.doux = !cat.doux; majCatalogue(p); break;
    case 'cat-plus': cat.plus = !cat.plus; majCatalogue(p); break;
    case 'cat-categorie': cat.categorie = id; majCatalogue(p); break;
    case 'cat-niveau': cat.niveau = id; majCatalogue(p); break;
    case 'seance-nouvelle': {
      const s = nouvelleSeance(p.seances.length ? `Séance ${p.seances.length + 1}` : 'Ma séance');
      p.seances.push(s); if (!p.seanceDuJour) p.seanceDuJour = s.id;
      serieOuverte = s.series[1].id; sauver(); location.hash = `#/seances/${encodeURIComponent(s.id)}`; break;
    }
    case 'ajouter-ex': {
      const c = serieCible(p); if (!c) break;
      c.x.exercices.push({ id, detail: '' }); modifie(c.s, false);
      message(`Ajouté à « ${c.x.nom} » (${c.x.exercices.length})`);
      if (parties()[2] === 'ajouter') { majListe(p); const d = document.querySelector('.ecran .date'); if (d) d.textContent = `Dans « ${c.x.nom} » · ${c.x.exercices.length} exercice${c.x.exercices.length > 1 ? 's' : ''}`; }
      break;
    }
    case 'voir-ex': break;
    default: if (b.dataset.action.startsWith('serie-') || b.dataset.action.startsWith('seance-') || b.dataset.action.startsWith('ex-')) actionSeance(p, b);
      break;
    case 'cat-raz':
      cat.profil = null; Object.assign(cat, { texte: '', zones: [], groupes: [], materielSeul: true, categorie: '', niveau: '' });
      preparerFiltres(p); document.getElementById('recherche-ex').value = ''; majCatalogue(p); break;
  }
});

// Enregistre une modification de séance et rafraîchit l'écran sans perdre la position.
// Lance une séance : appelé directement dans le toucher (son et musique démarrent dans le geste sur iPhone).
function lancerSeance(p, sid) {
  const s = typeof sid === 'object' ? sid : p.seances.find((x) => x.id === sid);
  if (!s) return;
  if (!construireFile(s).length) { message('Ajoutez des exercices à cette séance avant de la lancer.'); return; }
  if (!bib) chargerBibliotheque();
  choisirMusique(p, s);
}

// Avant la séance : d'où vient la musique (nos MP3, Spotify, Deezer ou rien). Le choix est gardé dans le profil.
// Spotify et Deezer : on ouvre leur app (déjà connectée sur le téléphone), sur la playlist dont le lien a été collé une fois.
function choisirMusique(p, s) {
  document.querySelector('.choix-musique')?.remove();
  const el = document.createElement('div');
  el.className = 'live-confirmer choix-musique'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Musique de la séance');
  const dessiner = () => {
    const src = sourceValide(p.musique.source), nom = SOURCES.find((x) => x.id === src).nom, n = nbMorceaux();
    const app = src === 'spotify' || src === 'deezer';
    el.innerHTML = `<div>
      <p class="rappel-montre">${ic(ICONES.montre, 20)} Lance « Musculation » sur ta montre.</p>
      <h2>Musique</h2><p>${esc(s.nom)}</p>
      <div class="puces">${SOURCES.map((x) => `<button class="puce" data-m="source" data-id="${x.id}" aria-pressed="${x.id === src}">${x.nom}</button>`).join('')}</div>
      ${src === 'mp3' ? `<p class="note">${n ? `${n} morceau${n > 1 ? 'x' : ''} importé${n > 1 ? 's' : ''} pour ${esc(p.prenom)}.` : 'Aucun MP3 pour ce profil : importez-les dans l\'onglet Moi.'}</p>` : ''}
      ${app ? `<label class="champ">Lien de votre playlist ${nom} <small>facultatif, gardé sur ce téléphone</small>
          <input data-m="lien" value="${esc(p.musique[src])}" inputmode="url" autocomplete="off" placeholder="Coller le lien ici"></label>
        <p class="note">Dans ${nom} : playlist › « … » › Partager › Copier le lien. Pas de compte à saisir ici : l'app ${nom} du téléphone reste connectée.</p>
        <a class="bouton secondaire" href="${esc(lienApp(src, p.musique[src]))}">1. Ouvrir ${nom}${p.musique[src] ? ' sur ma playlist' : ''}</a>
        <p class="note">2. Lancez la musique, revenez dans MotivFit, puis :</p>` : ''}
      <button class="bouton" data-m="lancer">${ic(ICONES.lecture, 18)} ${app ? '3. ' : ''}Lancer la séance</button>
      <button class="bouton sombre" data-m="annuler">Annuler</button></div>`;
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b || b.tagName === 'INPUT') return;
    if (b.dataset.m === 'source') { p.musique.source = sourceValide(b.dataset.id); sauver(); dessiner(); }
    else if (b.dataset.m === 'annuler') el.remove();
    else if (b.dataset.m === 'lancer') {
      el.remove();
      // Directement dans le toucher : sur iPhone, son et musique ne démarrent que dans le geste.
      lancer({ seance: s, profil: p, ex: (id) => bib?.parId.get(id), source: sourceValide(p.musique.source),
        enregistrer: (entree) => { p.historique.push(entree); sauver(); }, ...suiteSeance(p, s.id),
        quandFerme: () => { location.hash = '#/aujourdhui'; rendre(); } });
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.dataset.m !== 'lien') return;
    const src = p.musique.source, l = lienValide(src, e.target.value);
    if (e.target.value.trim() && !l) message(`Ce lien n'est pas un lien ${SOURCES.find((x) => x.id === src).nom}.`);
    p.musique[src] = l; sauver(); dessiner();
  });
  dessiner();
  document.body.appendChild(el);
}

// Fin de séance : effort ressenti gardé dans l'historique, conseils (js/ressenti.js) seulement pour une séance
// enregistrée dans « Séances » (une séance proposée ou automatique n'a pas de réglages à garder).
function suiteSeance(p, sid) {
  return {
    noter: (entree) => { sauver(); const s = p.seances.find((x) => x.id === sid); return s ? conseils(s, entree) : []; },
    appliquerConseils: (liste) => { const s = p.seances.find((x) => x.id === sid); if (s && appliquerConseils(s, liste)) modifie(s, false); }
  };
}

function modifie(s, redessiner = true) { s.majLe = new Date().toISOString(); sauver(); if (redessiner) rendre(true); }

function actionSeance(p, b) {
  const s = p.seances.find((x) => x.id === parties()[1]);
  if (!s) return;
  const sid = b.closest('[data-serie]')?.dataset.serie, k = s.series.findIndex((x) => x.id === sid), x = s.series[k];
  const i = Number(b.dataset.i);
  switch (b.dataset.action) {
    case 'serie-ouvrir': serieOuverte = serieOuverte === sid ? null : sid; cible = { sid: s.id, serieId: sid }; rendre(true); return;
    case 'serie-ajouter': {
      const avant = s.series.findIndex((y) => y.role === 'retour');
      const n = nouvelleSerie('principale');
      s.series.splice(avant < 0 ? s.series.length : avant, 0, n); serieOuverte = n.id; break;
    }
    case 'serie-format': s.series[k] = changerFormat(x, b.dataset.id); break;
    case 'serie-supprimer':
      if (!confirm(`Supprimer la série « ${x.nom} » et ses ${x.exercices.length} exercice(s) ?`)) return;
      s.series.splice(k, 1); break;
    case 'ex-retirer': x.exercices.splice(i, 1); break;
    case 'seance-du-jour': p.seanceDuJour = s.id; message('Séance du jour choisie.'); break;
    case 'seance-dupliquer': {
      const d = dupliquer(s); p.seances.push(d); sauver(); message('Séance dupliquée.');
      location.hash = `#/seances/${encodeURIComponent(d.id)}`; return;
    }
    case 'seance-supprimer':
      if (!confirm(`Supprimer définitivement la séance « ${s.nom} » ?`)) return;
      p.seances = p.seances.filter((y) => y !== s);
      if (p.seanceDuJour === s.id) p.seanceDuJour = p.seances[0]?.id ?? null;
      sauver(); message('Séance supprimée.'); location.hash = '#/seances'; return;
    default: return;
  }
  if (x) cible = { sid: s.id, serieId: x.id };
  modifie(s);
}

// ---------- déplacer exercices et séries : appui long puis glisser (doigt ou souris), ou flèches du clavier ----------
// Pointer events (le glisser-déposer HTML5 ne marche pas au doigt sur iPhone). La poignée a touch-action: none.
function appliquerOrdre(liste) {
  const p = profilActif(etat), s = p.seances.find((x) => x.id === parties()[1]);
  if (!s) return;
  const items = [...liste.querySelectorAll(':scope > [data-tri-item]')];
  if (liste.dataset.tri === 'exos') {
    const x = s.series.find((y) => y.id === liste.closest('[data-serie]').dataset.serie);
    x.exercices = items.map((el) => x.exercices[Number(el.dataset.i)]);
    cible = { sid: s.id, serieId: x.id };
  } else {
    const ordre = items.map((el) => s.series.find((y) => y.id === el.dataset.id));
    s.series = [...s.series.filter((y) => y.role === 'echauffement'), ...ordre, ...s.series.filter((y) => y.role === 'retour')];
  }
  modifie(s);
}

let glisse = null;
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('[data-poignee]');
  if (!h || e.button > 0) return;
  const item = h.closest('[data-tri-item]'), liste = item.parentElement;
  glisse = { h, item, liste, id: e.pointerId, actif: false,
    minuteur: setTimeout(() => { if (!glisse) return; glisse.actif = true; item.classList.add('glisse'); navigator.vibrate?.(15); }, e.pointerType === 'mouse' ? 0 : 250) };
  h.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!glisse || e.pointerId !== glisse.id || !glisse.actif) return;
  e.preventDefault();
  const { item, liste } = glisse;
  for (const autre of liste.querySelectorAll(':scope > [data-tri-item]')) {
    if (autre === item) continue;
    const r = autre.getBoundingClientRect();
    if (e.clientY > r.top && e.clientY < r.bottom) {
      const apres = e.clientY > r.top + r.height / 2;
      liste.insertBefore(item, apres ? autre.nextSibling : autre);
      break;
    }
  }
});
function finGlisse(e) {
  if (!glisse || e.pointerId !== glisse.id) return;
  const { item, liste, actif, minuteur } = glisse;
  clearTimeout(minuteur); glisse = null; item.classList.remove('glisse');
  if (actif && e.type === 'pointerup') appliquerOrdre(liste); else if (actif) rendre(true);
}
document.addEventListener('pointerup', finGlisse);

// ---------- liste des séances : tirer une ligne vers la gauche montre « Supprimer » ----------
const LARGEUR_SUPPR = 104;
let balaye = null, ouverte = null, annulerClic = false;
function garderDeCote(id) {
  const p = profilActif(etat), s = p.seances.find((x) => x.id === id);
  if (!s) return;
  const r = garderSeance(p.seancesGardees, s);
  p.seancesGardees = r.gardees; sauver(); navigator.vibrate?.(30);
  rendre(true);
  message(r.remplacee ? `« ${s.nom} » mise à jour dans les séances gardées` : `« ${s.nom} » gardée de côté (en bas de la liste)`);
}
function fermerBalayage(sauf) {
  if (ouverte && ouverte !== sauf) { ouverte.querySelector('.seance-glisse').style.transform = ''; ouverte.classList.remove('ouverte'); }
  if (ouverte !== sauf) ouverte = null;
}
document.addEventListener('pointerdown', (e) => {
  const l = e.target.closest('[data-balayer]');
  if (!l) { fermerBalayage(null); return; }
  if (e.target.closest('.seance-suppr') || e.button > 0) return;
  fermerBalayage(l);
  // Appui long (sans bouger) : garder une copie de la séance de côté.
  const appui = setTimeout(() => {
    if (!balaye || balaye.actif) return;
    balaye = null; annulerClic = true; setTimeout(() => { annulerClic = false; }, 700);
    garderDeCote(l.dataset.balayer);
  }, 600);
  balaye = { appui, l, g: l.querySelector('.seance-glisse'), x: e.clientX, y: e.clientY, id: e.pointerId, depart: l === ouverte ? -LARGEUR_SUPPR : 0, actif: false, dx: 0 };
});
document.addEventListener('pointermove', (e) => {
  if (!balaye || e.pointerId !== balaye.id) return;
  const dx = e.clientX - balaye.x, dy = e.clientY - balaye.y;
  if (!balaye.actif) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { clearTimeout(balaye.appui); balaye = null; return; } // défilement vertical
    if (Math.abs(dx) < 10) return;
    clearTimeout(balaye.appui);
    balaye.actif = true; balaye.g.classList.add('en-cours');
  }
  balaye.dx = Math.min(0, Math.max(-LARGEUR_SUPPR * 1.4, balaye.depart + dx));
  balaye.g.style.transform = `translateX(${balaye.dx}px)`;
});
function finBalayage(e) {
  if (!balaye || e.pointerId !== balaye.id) return;
  const { l, g, actif, dx, appui } = balaye;
  clearTimeout(appui); balaye = null;
  if (!actif) return;
  g.classList.remove('en-cours');
  annulerClic = true; setTimeout(() => { annulerClic = false; }, 50);
  const ouvrir = dx < -LARGEUR_SUPPR / 2;
  g.style.transform = ouvrir ? `translateX(${-LARGEUR_SUPPR}px)` : '';
  l.classList.toggle('ouverte', ouvrir);
  ouverte = ouvrir ? l : null;
  if (ouvrir) navigator.vibrate?.(10);
}
document.addEventListener('pointerup', finBalayage);
document.addEventListener('pointercancel', finBalayage);
// Après un balayage, le doigt levé ne doit pas ouvrir la séance ; une ligne ouverte se referme au toucher.
document.addEventListener('click', (e) => {
  const l = e.target.closest('[data-balayer]');
  if (annulerClic || (l && l === ouverte && !e.target.closest('.seance-suppr'))) {
    e.preventDefault(); e.stopPropagation();
    if (!annulerClic) fermerBalayage(null);
  }
}, true);
document.addEventListener('pointercancel', finGlisse);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-poignee], [data-balayer]')) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  const h = e.target.closest?.('[data-poignee]');
  if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const item = h.closest('[data-tri-item]'), liste = item.parentElement;
  const voisin = e.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
  if (!voisin) return;
  liste.insertBefore(item, e.key === 'ArrowUp' ? voisin : voisin.nextSibling);
  const label = h.getAttribute('aria-label'), nouvelIndex = [...liste.children].indexOf(item);
  appliquerOrdre(liste);
  // Remet le focus sur la poignée déplacée après le nouveau rendu.
  const cible2 = [...document.querySelectorAll('[data-poignee]')].find((x) => x.getAttribute('aria-label') === label);
  cible2?.focus(); message(`Position ${nouvelIndex + 1}`);
});

// Fiche ouverte depuis un autre écran (séance proposée, éditeur, progrès…) : la flèche de retour y ramène.
const NOMS_RETOUR = { proposer: () => (parties()[1] ? `Séance du ${JOURS[Number(parties()[1])]?.toLowerCase()}` : 'Séance proposée'),
  seances: () => 'Ma séance', aujourdhui: () => "Aujourd'hui", progres: () => 'Progrès', semaine: () => 'Ma semaine' };
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/exercices/"]');
  const r = r0();
  if (a && r !== 'exercices' && !(r === 'seances' && parties()[2] === 'ajouter')) {
    retourFiche = { hash: location.hash, y: window.scrollY, nom: (NOMS_RETOUR[r] || (() => 'Retour'))() };
  }
  if (e.target.closest('[data-action="retour-fiche"]') && retourFiche) scrollARendre = { hash: retourFiche.hash, y: retourFiche.y };
}, true);

// Mémorise la position dans la liste pour y revenir après la fiche.
document.addEventListener('click', (e) => {
  if (!e.target.closest('.ligne-ex')) return;
  if (parties()[2] === 'ajouter') depuisChoix = true; else cat.scroll = window.scrollY;
}, true);
document.addEventListener('input', (e) => {
  if (e.target.id !== 'recherche-ex') return;
  cat.texte = e.target.value; majListe(profilActif(etat));
});

document.addEventListener('change', (e) => {
  const t = e.target, p = profilActif(etat);
  if (!p) return;
  if (t.id === 'fichier-import' && t.files[0]) { importerSauvegarde(t.files[0]); t.value = ''; return; }
  if (t.id === 'fichier-musique' && t.files.length) { const f = [...t.files]; t.value = ''; importerMusique(p, f); return; }
  if (t.dataset.semSeance !== undefined) {
    const x = p.planning?.jours.find((y) => y.j === Number(t.dataset.semSeance));
    if (x) { x.seance = t.value || null; sauver(); rendre(true); }
    return;
  }
  if (t.dataset.action === 'materiel') { p.materiel.find((m) => m.id === t.dataset.id).actif = t.checked; sauver(); return; }
  if (t.dataset.action === 'charges') {
    const vals = t.value.split(/[;,\s]+/).map((x) => parseFloat(x.replace(',', '.'))).filter((x) => x > 0 && x < 500);
    p.materiel.find((m) => m.id === t.dataset.id).charges = vals; sauver(); message('Poids enregistrés.'); return;
  }
  if (t.dataset.seanceChamp || t.dataset.serieChamp || t.dataset.reglage || t.dataset.detail !== undefined) {
    const s = p.seances.find((x) => x.id === parties()[1]);
    const x = s?.series.find((y) => y.id === t.closest('[data-serie]')?.dataset.serie);
    if (!s) return;
    if (t.dataset.seanceChamp) { s.nom = t.value.trim().slice(0, 40) || s.nom; modifie(s, false); return; }
    if (!x) return;
    if (t.dataset.serieChamp) x.nom = t.value.trim().slice(0, 40) || x.nom;
    else if (t.dataset.detail !== undefined) { x.exercices[Number(t.dataset.detail)].detail = t.value.trim().slice(0, 40); modifie(s, false); return; }
    else if (t.dataset.reglage === 'charge') x.reglages.charge = t.value.trim().slice(0, 40);
    else { const g = REGLAGES[t.dataset.reglage], v = Math.round(Number(t.value)); if (Number.isFinite(v)) x.reglages[t.dataset.reglage] = Math.min(g.max, Math.max(g.min, v)); }
    modifie(s); return;
  }
  if (t.dataset.champ) {
    const c = t.dataset.champ;
    if (c === 'prenom') p.prenom = t.value.trim() || p.prenom;
    else if (c === 'anneeNaissance') { const a = parseInt(t.value, 10); p.anneeNaissance = a > 1900 && a < 2100 ? a : null; }
    else p[c] = parseInt(t.value, 10);
    sauver(); if (c === 'prenom') rendre();
  }
});

window.addEventListener('hashchange', rendre);

// ---------- démarrage ----------
(async () => {
  try { const lu = await charger(); etat = lu ? completer(lu) : etatInitial(); }
  catch { etat = etatInitial(); message("Stockage indisponible : les réglages ne seront pas gardés."); }
  rendre();
  chargerBibliotheque(); prechargerMusique(profilActif(etat));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  setTimeout(garderPhotosSeances, 3000);
})();

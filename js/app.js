// MotivFit — socle de l'application : profils, onglets, réglages, sauvegarde.
import { etatInitial, completer, profilActif, COULEURS, ZONES_SENSIBLES, NIVEAUX, MATERIEL, ZONES, CATEGORIES } from './modele.js';
import { preparer, filtrer, alternativeDouce, variantes, zonesTouchees } from './catalogue.js';
import { exporter, lire, nomFichier } from './sauvegarde.js';
import { charger, enregistrer, protegerStockage } from './db.js';

export const VERSION_APP = '0.2.0';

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
  feuille: 'M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7'
};
const ONGLETS = [
  { id: 'aujourdhui', nom: "Aujourd'hui" },
  { id: 'seances', nom: 'Séances' },
  { id: 'exercices', nom: 'Exercices' },
  { id: 'progres', nom: 'Progrès' },
  { id: 'moi', nom: 'Moi' }
];

function message(txt) {
  document.querySelector('.message')?.remove();
  const m = document.createElement('div');
  m.className = 'message'; m.setAttribute('role', 'status'); m.textContent = txt;
  document.body.appendChild(m);
  setTimeout(() => m.remove(), 3000);
}

let attente = null;
function sauver() {
  etat.majLe = new Date().toISOString();
  clearTimeout(attente);
  attente = setTimeout(() => enregistrer(etat).catch(() => message("Enregistrement impossible sur ce téléphone.")), 200);
}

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
    <div class="carte accent">
      <h2 style="color:inherit">Ma séance du jour</h2>
      <div class="gros-titre">Bientôt ici</div>
      <p>Vos séances composées de séries enchaînées arriveront aux étapes 5 et 6 du projet.</p>
      <a class="bouton sombre" href="#/seances">${ic(ICONES.plus, 18)} Voir les séances</a>
    </div>
    <div class="grille3">
      <a class="tuile" href="#/seances">${ic(ICONES.plus, 24)}Composer</a>
      <a class="tuile" href="#/exercices">${ic(ICONES.exercices, 24)}Exercices</a>
      <a class="tuile" href="#/progres">${ic(ICONES.progres, 24)}Progrès</a>
    </div>
    <a class="carte" href="suivi/" style="text-decoration:none;color:inherit">
      <h2>Construction de l'app</h2><p>Voir où en est le projet et ce qu'il reste à faire →</p></a>
  </div>`;
}

const ecranVide = (titre, etape, texte) => `<div class="ecran">
  <h1>${titre}</h1>
  <div class="carte vide"><div class="etape">${etape}</div><p>${texte}</p></div>
</div>`;

function ecranProgres(p) {
  const total = p.historique.length, minutes = p.historique.reduce((a, s) => a + (s.minutes || 0), 0);
  return `<div class="ecran">
    <h1>Progrès de ${esc(p.prenom)}</h1>
    <div class="grille3">
      <div class="carte"><div class="gros-titre" style="color:var(--acc)">${total}</div><p>séances</p></div>
      <div class="carte"><div class="gros-titre" style="color:var(--acc)">${Math.round(minutes / 60 * 10) / 10} h</div><p>d'effort</p></div>
      <div class="carte"><div class="gros-titre" style="color:var(--acc)">${Object.keys(p.records).length}</div><p>records</p></div>
    </div>
    <div class="carte vide"><div class="etape">ÉTAPE 8</div><p>Courbes, records personnels et trophées arriveront ici dès vos premières séances.</p></div>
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
      <label class="champ">Séances par semaine<select data-champ="seancesParSemaine">${[2, 3, 4, 5].map((n) => `<option${n === p.seancesParSemaine ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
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

// ---------- catalogue d'exercices ----------
let bib = null, chargement = null;
// Filtres gardés en mémoire pendant l'utilisation (matériel = celui du profil au départ).
const cat = { profil: null, texte: '', zones: [], materielSeul: true, materiel: [], categorie: '', niveau: '', doux: false, plus: false, scroll: 0 };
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
  Object.assign(cat, { profil: p.id, materiel: p.materiel.filter((m) => m.actif).map((m) => m.id), doux: p.zonesSensibles.length > 0, scroll: 0 });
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
  zf.innerHTML = `<div class="grille-zones">${ZONES.map((z) => puce('cat-zone', z.id, cat.zones.includes(z.id), z.nom)).join('')}</div>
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
  const res = filtrer(bib, { texte: cat.texte, zones: cat.zones, materiel: cat.materielSeul ? cat.materiel : null,
    categorie: cat.categorie, niveau: cat.niveau, doux: cat.doux, zonesSensibles: p.zonesSensibles });
  document.getElementById('compte-ex').textContent = res.length ? `${res.length} exercice${res.length > 1 ? 's' : ''}` : '';
  document.getElementById('liste-ex').innerHTML = res.length ? res.map(({ ex, remplace }) => `
    <a class="ligne-ex" href="#/exercices/${encodeURIComponent(ex.id)}">
      <span class="vignette">${ex.images[0] ? `<img src="${esc(ex.images[0])}" alt="" loading="lazy" decoding="async">` : ic(ICONES.exercices, 30)}</span>
      <span class="texte-ex"><span class="nom-ex">${esc(ex.nom)}</span>
        <span class="meta-ex">${esc(ex.zones.map((z) => nomDe(ZONES, z)).join(', '))} · ${esc(ex.materiel.map(court).join(' + '))}</span>
        ${remplace ? `<span class="doux-ex">Version douce de « ${esc(remplace.nom)} »</span>` : ''}</span>
      <span class="niv-ex">Niv. ${ex.niveau}</span>
    </a>`).join('') : `<div class="carte vide"><p>Aucun exercice ne correspond. Essayez d'enlever un filtre.</p></div>`;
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
  return `<div class="ecran fiche">
    <a class="retour" href="#/exercices">${ic(ICONES.retour, 20)} Exercices</a>
    ${ex.images.length ? `<div class="photos${ex.images.length > 1 ? ' anime' : ''}" role="img" aria-label="Photos de l'exercice, position de départ et d'arrivée">
      ${ex.images.map((u) => `<img src="${esc(u)}" alt="" decoding="async">`).join('')}</div>`
    : `<div class="photos vide-photo">${ic(ICONES.exercices, 64)}<p>Pas encore de photo pour cet exercice.</p></div>`}
    <div><h1>${esc(ex.nom)}</h1>
      <div class="puces" style="margin-top:10px">
        <span class="etiquette acc">${esc(nomDe(NIVEAUX, ex.niveau))}</span>
        <span class="etiquette">${esc(nomDe(CATEGORIES, ex.categorie))}</span>
        ${ex.zones.map((z) => `<span class="etiquette">${esc(nomDe(ZONES, z))}</span>`).join('')}
      </div></div>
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

// ---------- rendu ----------
function routeCourante() {
  const r = location.hash.replace('#/', '').split('/')[0];
  return ONGLETS.some((o) => o.id === r) ? r : 'aujourdhui';
}
const idFiche = () => decodeURIComponent(location.hash.split('/')[2] || '');

function rendre() {
  const p = profilActif(etat);
  appliquerTheme(p);
  if (!p) { app.innerHTML = ecranChoixProfil(); document.querySelector('nav.onglets')?.remove(); return; }
  const r = routeCourante();
  const ecrans = {
    aujourdhui: () => ecranAujourdhui(p),
    seances: () => ecranVide('Séances', 'ÉTAPES 5 ET 6', "Ici vous composerez vos séances en enchaînant des séries (circuit, séries × répétitions, Tabata…), puis vous les lancerez avec minuteur et bips."),
    exercices: () => (idFiche() ? ecranFiche(p, idFiche()) : ecranExercices(p)),
    progres: () => ecranProgres(p),
    moi: () => ecranMoi(p)
  };
  app.innerHTML = ecrans[r]();
  let nav = document.querySelector('nav.onglets');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'onglets'; nav.setAttribute('aria-label', 'Navigation'); document.body.appendChild(nav); }
  nav.innerHTML = ONGLETS.map((o) => `<a href="#/${o.id}"${o.id === r ? ' aria-current="page"' : ''}>${ic(ICONES[o.id])}${o.nom}</a>`).join('');
  if (r === 'exercices' && !idFiche()) { majCatalogue(p); window.scrollTo(0, cat.scroll || 0); }
  else window.scrollTo(0, 0);
}

// ---------- actions ----------
async function exporterSauvegarde() {
  const texte = exporter(etat), nom = nomFichier();
  const fichier = new File([texte], nom, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: 'Sauvegarde MotivFit' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  message('Sauvegarde téléchargée.');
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
      etat.profilActif = id; sauver(); protegerStockage(); location.hash = '#/aujourdhui'; rendre(); break;
    case 'couleur': p.couleur = id; sauver(); rendre(); break;
    case 'zone':
      p.zonesSensibles = p.zonesSensibles.includes(id) ? p.zonesSensibles.filter((z) => z !== id) : [...p.zonesSensibles, id];
      sauver(); b.setAttribute('aria-pressed', p.zonesSensibles.includes(id)); break;
    case 'exporter': exporterSauvegarde(); break;
    case 'cat-zone': cat.zones = cat.zones.includes(id) ? cat.zones.filter((z) => z !== id) : [...cat.zones, id]; majCatalogue(p); break;
    case 'cat-materiel': cat.materiel = cat.materiel.includes(id) ? cat.materiel.filter((m) => m !== id) : [...cat.materiel, id]; majCatalogue(p); break;
    case 'cat-materiel-seul': cat.materielSeul = !cat.materielSeul; majCatalogue(p); break;
    case 'cat-doux': cat.doux = !cat.doux; majCatalogue(p); break;
    case 'cat-plus': cat.plus = !cat.plus; majCatalogue(p); break;
    case 'cat-categorie': cat.categorie = id; majCatalogue(p); break;
    case 'cat-niveau': cat.niveau = id; majCatalogue(p); break;
    case 'cat-raz':
      cat.profil = null; Object.assign(cat, { texte: '', zones: [], materielSeul: true, categorie: '', niveau: '' });
      preparerFiltres(p); document.getElementById('recherche-ex').value = ''; majCatalogue(p); break;
  }
});

// Mémorise la position dans la liste pour y revenir après la fiche.
document.addEventListener('click', (e) => { if (e.target.closest('.ligne-ex')) cat.scroll = window.scrollY; }, true);
document.addEventListener('input', (e) => {
  if (e.target.id !== 'recherche-ex') return;
  cat.texte = e.target.value; majListe(profilActif(etat));
});

document.addEventListener('change', (e) => {
  const t = e.target, p = profilActif(etat);
  if (!p) return;
  if (t.id === 'fichier-import' && t.files[0]) { importerSauvegarde(t.files[0]); t.value = ''; return; }
  if (t.dataset.action === 'materiel') { p.materiel.find((m) => m.id === t.dataset.id).actif = t.checked; sauver(); return; }
  if (t.dataset.action === 'charges') {
    const vals = t.value.split(/[;,\s]+/).map((x) => parseFloat(x.replace(',', '.'))).filter((x) => x > 0 && x < 500);
    p.materiel.find((m) => m.id === t.dataset.id).charges = vals; sauver(); message('Poids enregistrés.'); return;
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
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

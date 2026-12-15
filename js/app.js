// MotivFit — socle de l'application : profils, onglets, réglages, sauvegarde.
import { etatInitial, completer, profilActif, COULEURS, ZONES_SENSIBLES, NIVEAUX, MATERIEL } from './modele.js';
import { exporter, lire, nomFichier } from './sauvegarde.js';
import { charger, enregistrer, protegerStockage } from './db.js';

export const VERSION_APP = '0.1.0';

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
  plus: 'M12 5v14M5 12h14'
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

// ---------- rendu ----------
function routeCourante() {
  const r = location.hash.replace('#/', '');
  return ONGLETS.some((o) => o.id === r) ? r : 'aujourdhui';
}

function rendre() {
  const p = profilActif(etat);
  appliquerTheme(p);
  if (!p) { app.innerHTML = ecranChoixProfil(); document.querySelector('nav.onglets')?.remove(); return; }
  const r = routeCourante();
  const ecrans = {
    aujourdhui: () => ecranAujourdhui(p),
    seances: () => ecranVide('Séances', 'ÉTAPES 5 ET 6', "Ici vous composerez vos séances en enchaînant des séries (circuit, séries × répétitions, Tabata…), puis vous les lancerez avec minuteur et bips."),
    exercices: () => ecranVide('Exercices', 'ÉTAPES 3 ET 4', "Ici arrivera la bibliothèque d'environ 400 exercices en français, filtrée sur votre matériel et vos zones sensibles."),
    progres: () => ecranProgres(p),
    moi: () => ecranMoi(p)
  };
  app.innerHTML = ecrans[r]();
  let nav = document.querySelector('nav.onglets');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'onglets'; nav.setAttribute('aria-label', 'Navigation'); document.body.appendChild(nav); }
  nav.innerHTML = ONGLETS.map((o) => `<a href="#/${o.id}"${o.id === r ? ' aria-current="page"' : ''}>${ic(ICONES[o.id])}${o.nom}</a>`).join('');
  window.scrollTo(0, 0);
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
  }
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

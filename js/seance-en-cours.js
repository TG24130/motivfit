// Écran plein écran « Séance en cours » : affiche le déroulé (js/deroule.js) et joue les sons (js/sons.js).
import { construireFile, demarrer, tic, fait, passer, precedent, basculerPause, progression, entreeHistorique, repere } from './deroule.js';
import * as son from './sons.js';
import { RESSENTIS, ressentiValide } from './ressenti.js';
import { fichierFit, nomFichierFit } from './fit.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (d, w = 22, plein = false) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" ${plein ? 'fill="currentColor"' : 'fill="none" stroke="currentColor"'} stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  croix: 'M6 6l12 12M18 6L6 18', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', lecture: 'M7 4l13 8-13 8z',
  precedent: 'M18 6L9 12l9 6zM6 6v12', suivant: 'M6 6l9 6-9 6zM18 6v12', coche: 'M5 12l5 5 9-10',
  stop: 'M6 6h12v12H6z',
  musique: 'M9 18V5l11-2v13M6 21a3 3 0 100-6 3 3 0 000 6zM17 19a3 3 0 100-6 3 3 0 000 6z'
};
const PARTIES = { '1': 'Échauf.', '2': 'Calme' };
const R = 100, C = 2 * Math.PI * R;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let en = null; // séance en cours : { seance, file, m, ex, enregistrer, quandFerme, el, boucle, dernier, i, pause, confirmer }

// À appeler directement dans le toucher « Lancer » (son et musique doivent démarrer dans le geste).
// Séance en cours gardée dans le téléphone (reprise après fermeture de l'app, js/deroule.js lireReprise).
export const CLE_REPRISE = 'motivfit-seance-en-cours';
function garderReprise() {
  if (!en || en.fin) return;
  try { localStorage.setItem(CLE_REPRISE, JSON.stringify({ profil: en.profilId, seance: en.seance, m: en.m, source: en.source, quand: Date.now() })); } catch { /* stockage plein : tant pis */ }
}
const oublierReprise = () => { try { localStorage.removeItem(CLE_REPRISE); } catch { /* rien */ } };

// `reprise` : état du déroulé d'une séance interrompue (repart en pause).
// `noter(entree)` : enregistre l'effort ressenti et renvoie les conseils pour la fois suivante (js/ressenti.js) ;
// `appliquerConseils(liste)` : les reporte dans la séance.
export function lancer({ seance, profil, ex, enregistrer, quandFerme, source = 'mp3', reprise = null, noter = () => [], appliquerConseils = () => {} }) {
  if (en) return;
  const file = construireFile(seance);
  son.activerSon(son.coachDuProfil(profil));
  // Nos MP3 seulement si choisis : avec Spotify ou Deezer, leur app joue déjà la musique.
  const musique = source === 'mp3' && !reprise ? son.demarrerMusique() : false;
  const el = document.createElement('div');
  el.className = 'live'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Séance en cours');
  document.body.appendChild(el);
  document.body.classList.add('en-seance');
  en = { seance, file, m: reprise || demarrer(file), profilId: profil.id, ex, enregistrer, quandFerme, noter, appliquerConseils, conseils: [], applique: false, source, el, dernier: Date.now(), i: -1, pause: null, confirmer: false, musique, fin: null };
  son.garderEcranAllume();
  el.addEventListener('click', clic);
  en.boucle = setInterval(battement, 200);
  en.garde = setInterval(garderReprise, 5000);
  dessiner();
  garderReprise();
}

export const enCours = () => !!en;

// Séance faite → fichier .fit (js/fit.js) : feuille de partage de l'iPhone (Mail, Fichiers, AirDrop),
// sinon téléchargement. À appeler dans le toucher.
export async function partagerFit(entree) {
  const nom = nomFichierFit(entree);
  const f = new File([fichierFit(entree)], nom, { type: 'application/octet-stream' });
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f], title: 'Séance MotivFit pour Garmin' }); return; }
    catch (e) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

function battement() {
  if (!en || en.fin) return;
  const t = Date.now(), dt = Math.min(t - en.dernier, 2000); // au retour d'une mise en veille, pas de saut de plusieurs étapes
  en.dernier = t;
  if (en.confirmer) return;
  const r = tic(en.file, en.m, dt);
  appliquer(r);
}

function appliquer({ m, sons }) {
  en.m = m;
  if (sons.length) son.jouer(sons);
  if (m.fini) return terminer(true);
  if (m.i !== en.i || m.pause !== en.pause) dessiner(); else majTemps();
}

// ---------- affichage ----------
const nomDe = (e) => (e?.exId ? en.ex(e.exId)?.nom ?? e.exId : e?.nom ?? '');
function photos(e) {
  const x = e?.exId ? en.ex(e.exId) : null;
  if (!x?.images?.length) return '';
  return `<div class="photos live-photos${x.images.length > 1 ? ' anime' : ''}" role="img" aria-label="Photos de l'exercice">
    ${x.images.map((u) => `<img src="${esc(u)}" alt="" decoding="async">`).join('')}</div>`;
}
function puces() {
  const vues = [];
  for (const e of en.file) if (!vues.some((v) => v.partie === e.partie)) vues.push(e);
  const cour = en.file[en.m.i].partie;
  return `<div class="live-parties">${vues.map((e) => `<span class="${e.partie === cour ? 'cour' : e.partie < cour ? 'passee' : ''}">${esc(e.lettre)} ${esc(PARTIES[e.lettre] || e.serieNom)}</span>`).join('')}</div>`;
}

function dessiner() {
  const { file, m, el } = en;
  if (m.i !== en.i) garderReprise();
  en.i = m.i; en.pause = m.pause;
  const e = file[m.i];
  const effort = e.type === 'effort';
  const cible = effort ? e : file[e.prochain];
  const suite = effort ? file.slice(m.i + 1).find((x) => x.type === 'effort') : null;
  const phase = effort ? 'EFFORT' : e.preparation ? 'PRÉPARE-TOI' : 'RÉCUPÉRATION';
  const consigne = effort && e.duree == null
    ? `<div class="live-reps"><b>${e.reps}</b><span>répétitions${e.charge ? ' · ' + esc(e.charge) : ''}</span></div>
       <button class="bouton live-fait" data-a="fait">${ic(I.coche, 22)} Fait</button>`
    : `<div class="live-anneau"><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="${R}" class="fond"/>
         <circle cx="110" cy="110" r="${R}" class="trait${effort ? '' : ' repos'}" stroke-dasharray="${C} ${C}" transform="rotate(-90 110 110)"/></svg>
         <div><b class="live-sec" aria-live="off"></b><span>secondes</span></div></div>`;
  el.innerHTML = `
    <div class="live-haut">
      <button class="rond" data-a="arreter" aria-label="Arrêter la séance">${ic(I.croix, 18)}</button>
      <div class="live-repere">${esc(repere(effort ? e : cible || e))}</div>
      <div class="live-sono"${en.source === 'mp3' ? '' : ' hidden'}>
        <button class="rond${en.musique && son.musiqueEnCours() ? ' actif' : ''}" data-a="musique" aria-label="Musique : lecture ou pause"${son.nbMorceaux() ? '' : ' disabled'}>${ic(I.musique, 18)}</button>
        ${son.nbMorceaux() > 1 ? `<button class="rond" data-a="morceau" aria-label="Morceau suivant">${ic(I.suivant, 16)}</button>` : ''}
      </div>
    </div>
    <div class="live-barre"><i></i></div>
    ${effort ? `
      <div class="live-titre"><span class="live-phase">${phase}</span><h1>${esc(nomDe(e))}</h1>${e.detail ? `<p>${esc(e.detail)}</p>` : ''}</div>
      ${photos(e)}
      ${consigne}
      ${suite ? `<div class="live-ensuite"><span>ENSUITE</span><b>${esc(nomDe(suite))}</b></div>` : ''}`
    : `
      <div class="live-titre repos"><span class="live-phase">${phase} · ENSUITE</span><h1 class="live-suivant">${esc(nomDe(cible))}</h1>${cible?.detail ? `<p>${esc(cible.detail)}</p>` : ''}
        ${cible?.duree == null && cible?.reps ? `<p class="live-consigne">${cible.reps} répétitions${cible.charge ? ' · ' + esc(cible.charge) : ''}</p>` : ''}</div>
      ${photos(cible)}
      ${consigne}`}
    ${puces()}
    <div class="live-commandes">
      <button class="rond grand" data-a="precedent" aria-label="Exercice précédent">${ic(I.precedent)}</button>
      <button class="rond enorme" data-a="pause" aria-label="${m.pause ? 'Reprendre' : 'Pause'}">${ic(m.pause ? I.lecture : I.pause, 30, true)}</button>
      <button class="rond grand" data-a="passer" aria-label="Passer">${ic(I.suivant)}</button>
    </div>
    <button class="live-arreter" data-a="arreter">${ic(I.stop, 16, true)} Arrêter</button>
    <p class="live-musique">${texteMusique()}</p>
    ${m.pause ? '<div class="live-voile">EN PAUSE</div>' : ''}
    ${en.confirmer ? `<div class="live-confirmer" role="alertdialog" aria-label="Arrêter la séance ?"><div>
      <h2>Arrêter la séance ?</h2>
      ${dejaFait() ? `<p>${dejaFait()} effort${dejaFait() > 1 ? 's' : ''} déjà fait${dejaFait() > 1 ? 's' : ''}.</p>
      <button class="bouton" data-a="stop">Arrêter et enregistrer</button>` : '<p>Aucun effort terminé pour l\'instant.</p>'}
      <button class="bouton sombre" data-a="annuler">Arrêter sans enregistrer</button>
      <button class="bouton secondaire" data-a="continuer">Continuer la séance</button></div></div>` : ''}`;
  majTemps();
}

const dejaFait = () => entreeHistorique(en.seance, en.file, en.m).efforts;

const NOMS_SOURCE = { spotify: 'Spotify', deezer: 'Deezer' };
function texteMusique() {
  if (en?.source === 'aucune') return 'Séance sans musique.';
  if (NOMS_SOURCE[en?.source]) return `Musique : ${NOMS_SOURCE[en.source]}, les bips passent par-dessus. Si elle se coupe, relancez-la depuis le Centre de contrôle.`;
  const n = son.nbMorceaux();
  if (!n) return 'Pas de MP3 pour ce profil (onglet Moi) : lancez Spotify ou Deezer avant la séance, les bips passent par-dessus. Sur iPhone, la musique peut se couper : à vérifier chez vous.';
  const t = son.morceauCourant();
  return t && son.musiqueEnCours() ? `♪ ${esc(t)}` : `Vos MP3 : ${n} morceau${n > 1 ? 'x' : ''} · ♪ en haut pour lecture / pause`;
}
son.surChangementMorceau(() => { const p = en?.el.querySelector('.live-musique'); if (p) p.innerHTML = texteMusique(); });

function majTemps() {
  const { file, m, el } = en;
  const e = file[m.i];
  el.querySelector('.live-barre i').style.width = (progression(file, m) * 100).toFixed(1) + '%';
  if (e.duree == null) return;
  const s = Math.max(0, Math.ceil(m.restant / 1000));
  const sec = el.querySelector('.live-sec');
  if (sec) sec.textContent = s >= 60 ? mmss(s) : s;
  el.querySelector('.live-anneau .trait')?.setAttribute('stroke-dasharray', `${C * m.restant / (e.duree * 1000)} ${C}`);
}

// ---------- commandes ----------
function clic(ev) {
  const b = ev.target.closest('[data-a]');
  if (!b || !en) return;
  son.reveiller();
  const { file } = en;
  switch (b.dataset.a) {
    case 'pause':
      en.m = basculerPause(en.m);
      if (en.musique && en.source === 'mp3') { if (en.m.pause) son.pauseMusique(); else son.demarrerMusique(); }
      dessiner(); break;
    case 'fait': appliquer(fait(file, en.m)); break;
    case 'passer': appliquer(passer(file, en.m)); break;
    case 'precedent': appliquer(precedent(file, en.m)); break;
    case 'musique':
      if (son.musiqueEnCours()) { son.pauseMusique(); en.musique = false; } else en.musique = son.demarrerMusique();
      dessiner(); break;
    case 'morceau': en.musique = son.morceauSuivant(); dessiner(); break;
    case 'arreter': en.confirmer = true; dessiner(); break;
    case 'continuer': en.confirmer = false; en.dernier = Date.now(); dessiner(); break;
    case 'stop': en.confirmer = false; terminer(false); break;
    case 'annuler': en.confirmer = false; terminer(false, false); break;
    case 'fermer': fermer(); break;
    case 'fit': if (en.fin) partagerFit(en.fin); break;
    case 'ressenti':
      if (!en.fin) break;
      en.fin.ressenti = ressentiValide(b.dataset.v);
      en.conseils = en.noter(en.fin) || []; en.applique = false;
      dessinerRessenti(); break;
    case 'conseils':
      if (!en.conseils.length || en.applique) break;
      en.appliquerConseils(en.conseils); en.applique = true;
      dessinerRessenti(); break;
  }
}

// `garder` : false quand on arrête sans enregistrer (l'activité est annulée).
function terminer(complete, garder = true) {
  clearInterval(en.boucle); clearInterval(en.garde); oublierReprise();
  son.arreterMusique();
  son.relacherEcran();
  const entree = entreeHistorique(en.seance, en.file, en.m);
  en.fin = garder && entree.efforts > 0 ? entree : null;
  if (en.fin) en.enregistrer(en.fin);
  if (!garder) { fermer(); return; }
  const s = entree.secondes;
  en.el.innerHTML = `<div class="live-fin">
    <span class="live-phase">${complete ? 'SÉANCE TERMINÉE' : 'SÉANCE ARRÊTÉE'}</span>
    <h1>BRAVO !</h1>
    <p class="live-seance">${esc(en.seance.nom)}</p>
    <div class="grille3">
      <div class="carte"><div class="gros-titre">${mmss(s)}</div><p>durée réelle</p></div>
      <div class="carte"><div class="gros-titre">${entree.efforts}</div><p>effort${entree.efforts > 1 ? 's' : ''} fait${entree.efforts > 1 ? 's' : ''}</p></div>
      <div class="carte"><div class="gros-titre">${entree.exercices.length}</div><p>exercice${entree.exercices.length > 1 ? 's' : ''}</p></div>
    </div>
    <p>${en.fin ? 'Séance enregistrée dans vos progrès.' : 'Aucun effort terminé : rien n\'est enregistré.'}</p>
    ${en.fin ? `<div class="ressenti" id="live-ressenti"></div>
      <button class="bouton secondaire" data-a="fit">Exporter pour Garmin (.fit)</button>
      <p class="note">Puis connect.garmin.com › Importer des données. Inutile si la montre a déjà enregistré la séance (doublon).</p>` : ''}
    <button class="bouton" data-a="fermer">Terminer</button></div>`;
  if (en.fin) dessinerRessenti();
}

// Effort ressenti (facile → très dur) puis, s'il y a lieu, le conseil pour la fois suivante.
function dessinerRessenti() {
  const z = en.el.querySelector('#live-ressenti');
  if (!z) return;
  const r = en.fin.ressenti;
  let suite = '';
  if (r && en.conseils.length) {
    suite = `<p class="ressenti-titre">${r === 1 ? 'Prochaine fois, un peu plus :' : 'Prochaine fois, plus doux :'}</p>
      <ul class="ressenti-conseils">${en.conseils.map((c) => `<li>${esc(c.texte)}</li>`).join('')}</ul>
      ${en.applique ? '<p class="note">C\'est noté dans la séance.</p>'
        : '<button class="bouton secondaire" data-a="conseils">Appliquer à la séance</button>'}`;
  } else if (r) suite = `<p class="note">${r === 1 && !en.fin.complete ? 'Séance pas finie : on garde les mêmes réglages.' : 'On garde les mêmes réglages la prochaine fois.'}</p>`;
  z.innerHTML = `<p class="ressenti-titre">Comment c'était ?</p>
    <div class="puces ressenti-choix">${RESSENTIS.map((x) => `<button class="puce" data-a="ressenti" data-v="${x.v}" aria-pressed="${x.v === r}">${x.nom}</button>`).join('')}</div>
    ${suite}`;
}

function fermer() {
  const { el, quandFerme } = en;
  el.remove();
  document.body.classList.remove('en-seance');
  en = null;
  quandFerme();
}

document.addEventListener('visibilitychange', () => {
  if (en && document.hidden) garderReprise();
  if (!en || document.hidden || en.fin) return;
  son.garderEcranAllume(); son.reveiller();
});

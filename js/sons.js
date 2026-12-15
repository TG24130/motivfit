// Sons de la séance (repris de la page test-son, validée sur l'iPhone de Thierry) :
// bips et carillon en Web Audio, voix de coach ElevenLabs découpées dans un MP3, écran allumé, nos MP3 en musique.
// Piège iPhone : tout ce qui démarre le son (AudioContext, audio.play()) doit être appelé directement
// dans le toucher, sans `await` avant.

// Voix de coach : un MP3 par coach, découpé en phrases (début, fin en secondes) ; gain pour égaliser le volume.
// Voix de femme pour Thierry, voix d'homme pour Séverine.
const COACHS = {
  'coach-thierry': { gain: 2.0, go: [0, 0.5], bravo: [3.0, 5.55] },
  'coach-severine': { gain: 1.28, go: [0.02, 0.5], bravo: [3.46, 6.2] }
};
export const coachDuProfil = (p) => (p.id === 'severine' || (p.id !== 'thierry' && p.couleur === 'corail') ? 'coach-severine' : 'coach-thierry');

let ctx = null;
let coach = null, coachBuf = null;
const brut = {}; // MP3 des voix téléchargés (ArrayBuffer), décodés au lancement

// À appeler dans le toucher « Lancer » : crée ou réveille le son (pas d'await avant).
export function activerSon(nomCoach) {
  try {
    if (!ctx || ctx.state === 'closed') ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // Son vide joué tout de suite : débloque la sortie audio sur iPhone.
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { ctx = null; }
  if (coach !== nomCoach) { coach = nomCoach; coachBuf = null; }
  chargerVoix();
}

async function chargerVoix() {
  if (!ctx || coachBuf || !coach) return;
  try {
    brut[coach] ??= await (await fetch(`sons/${coach}.mp3`)).arrayBuffer();
    const nom = coach;
    const b = await ctx.decodeAudioData(brut[nom].slice(0));
    if (coach === nom) coachBuf = b;
  } catch { /* sans voix : les bips suffisent */ }
}

export function reveiller() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }

function bip(freq = 880, dur = 0.15, quand = 0, vol = 0.6) {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + quand;
  o.frequency.value = freq; o.type = 'sine';
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}

const carillon = (quand = 0) => [784, 1047, 1319].forEach((f, i) => bip(f, 0.35, quand + i * 0.14, 0.45));

// Voix du coach (« go » ou « bravo ») ; renvoie sa durée en secondes (0 si pas de voix).
function voix(clip, quand = 0) {
  const c = COACHS[coach];
  if (!ctx || !c || !coachBuf) return 0;
  const [debut, fin] = c[clip];
  const src = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = c.gain; src.buffer = coachBuf; src.connect(g).connect(ctx.destination);
  src.start(ctx.currentTime + quand, debut, fin - debut);
  baisserMusique((quand + fin - debut) * 1000);
  return fin - debut;
}

// Joue la liste de sons renvoyée par le déroulé (« bip », « go », « bravo », « carillon »), dans l'ordre.
export function jouer(sons) {
  let t = 0;
  for (const s of sons) {
    if (s === 'bip') bip(660, 0.12, t);
    else if (s === 'carillon') { carillon(t); t += 0.5; }
    else {
      const d = voix(s, t);
      if (!d) bip(s === 'go' ? 990 : 520, s === 'go' ? 0.5 : 0.3, t); // secours si la voix n'est pas chargée
      t += (d || 0.5) + 0.1;
    }
  }
}

// ---------- écran allumé ----------
let verrou = null;
export async function garderEcranAllume() {
  if (!('wakeLock' in navigator)) return false;
  try { verrou = await navigator.wakeLock.request('screen'); return true; } catch { return false; }
}
export function relacherEcran() { verrou?.release().catch(() => {}); verrou = null; }
export const ecranAllumePossible = () => 'wakeLock' in navigator;

// ---------- musique : nos MP3 gardés dans le téléphone (base « mf-son », la même que la page test-son) ----------
let morceaux = [];
const lecteur = typeof Audio !== 'undefined' ? new Audio() : null;
let rang = 0, urlCourante = null, minuterieVolume = null;

export function prechargerMusique() {
  if (typeof indexedDB === 'undefined') return Promise.resolve([]);
  return new Promise((res) => {
    const r = indexedDB.open('mf-son', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('mp3', { keyPath: 'name' });
    r.onerror = () => res([]);
    r.onsuccess = () => {
      const db = r.result;
      try {
        const q = db.transaction('mp3').objectStore('mp3').getAll();
        q.onsuccess = () => { morceaux = q.result || []; db.close(); res(morceaux); };
        q.onerror = () => { db.close(); res([]); };
      } catch { db.close(); res([]); }
    };
  });
}
export const nbMorceaux = () => morceaux.length;

function lire(i) {
  if (!morceaux.length || !lecteur) return;
  rang = i % morceaux.length;
  if (urlCourante) URL.revokeObjectURL(urlCourante);
  urlCourante = URL.createObjectURL(morceaux[rang].blob);
  lecteur.src = urlCourante;
  lecteur.play().catch(() => {});
}
if (lecteur) lecteur.onended = () => lire(rang + 1);

// Dans le toucher : démarre (au hasard) ou reprend la musique.
export function demarrerMusique() {
  if (!morceaux.length || !lecteur) return false;
  if (lecteur.src && lecteur.paused && lecteur.currentTime > 0) lecteur.play().catch(() => {});
  else lire(Math.floor(Math.random() * morceaux.length));
  return true;
}
export function pauseMusique() { lecteur?.pause(); }
export const musiqueEnCours = () => !!lecteur && !lecteur.paused;
export function arreterMusique() {
  if (!lecteur) return;
  lecteur.pause(); lecteur.removeAttribute('src'); lecteur.load();
  if (urlCourante) URL.revokeObjectURL(urlCourante);
  urlCourante = null;
}
// Volume baissé pendant la voix. Sur iPhone, Safari ignore le volume d'un lecteur audio : la musique ne baisse pas.
function baisserMusique(ms) {
  if (!lecteur || lecteur.paused) return;
  lecteur.volume = 0.3;
  clearTimeout(minuterieVolume);
  minuterieVolume = setTimeout(() => { lecteur.volume = 1; }, ms + 300);
}

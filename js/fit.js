// Fichier .fit (format Garmin) d'une séance faite, à importer dans Garmin Connect (site web › Importer des données).
// Activité « Musculation » (sport training, sous-sport strength_training) : début, durée, nom de la séance.
// Logique pure, sans DOM (testée avec node --test). Format : FIT SDK, protocole 2.0, petit-boutiste.

const EPOQUE_FIT = Date.UTC(1989, 11, 31) / 1000; // 31/12/1989 00:00 UTC, origine des dates FIT
export const SPORT_TRAINING = 10, SOUS_SPORT_MUSCULATION = 20;

// Types de base FIT : [code, octets]
const T = { enum: [0x00, 1], uint8: [0x02, 1], uint16: [0x84, 2], uint32: [0x86, 4], uint32z: [0x8C, 4], string: [0x07, 0] };

const TABLE_CRC = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
  0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];
export function crc(octets, depart = 0) {
  let c = depart;
  for (const b of octets) {
    let t = TABLE_CRC[c & 0xF]; c = (c >> 4) & 0x0FFF; c = c ^ t ^ TABLE_CRC[b & 0xF];
    t = TABLE_CRC[c & 0xF]; c = (c >> 4) & 0x0FFF; c = c ^ t ^ TABLE_CRC[(b >> 4) & 0xF];
  }
  return c;
}

export const dateFit = (d) => Math.round(new Date(d).getTime() / 1000 - EPOQUE_FIT);

// Texte en UTF-8 terminé par un zéro, coupé à `max` octets sans casser un caractère.
function texteFit(s, max = 64) {
  const out = [];
  for (const ch of String(s ?? '')) {
    const o = [...new TextEncoder().encode(ch)];
    if (out.length + o.length > max - 1) break;
    out.push(...o);
  }
  out.push(0);
  return out;
}

// Message : { num (global), champs: [[numéro, type, valeur]] }. Un type local par message (0, 1, 2…).
function encoder(messages) {
  const octets = [];
  const ecrire = (v, type, n) => {
    if (type === 'string') { octets.push(...v); return; }
    for (let i = 0; i < n; i++) octets.push(Math.floor(v / 2 ** (8 * i)) & 0xFF);
  };
  const definis = new Map(); // clé de définition → type local
  for (const m of messages) {
    const champs = m.champs.map(([num, type, v]) => [num, type, type === 'string' ? texteFit(v) : v]);
    const cle = `${m.num}:${champs.map(([num, type, v]) => `${num}/${type}/${type === 'string' ? v.length : ''}`).join(',')}`;
    if (!definis.has(cle)) {
      const local = definis.size % 16;
      definis.set(cle, local);
      octets.push(0x40 | local, 0, 0, m.num & 0xFF, m.num >> 8, champs.length);
      for (const [num, type, v] of champs) octets.push(num, type === 'string' ? v.length : T[type][1], T[type][0]);
    }
    octets.push(definis.get(cle));
    for (const [, type, v] of champs) ecrire(v, type, T[type][1]);
  }
  return octets;
}

// Séance faite (entrée d'historique : { date de fin, secondes, seance }) → Uint8Array du fichier .fit.
export function fichierFit(entree) {
  const fin = new Date(entree.date);
  const duree = Math.max(1, Math.round(Number(entree.secondes) || (Number(entree.minutes) || 0) * 60 || 1));
  const tFin = dateFit(fin), tDebut = tFin - duree;
  const ms = duree * 1000;
  const decalage = -fin.getTimezoneOffset() * 60; // heure locale pour le champ local_timestamp
  const nom = `MotivFit · ${entree.seance || 'Séance'}`;
  const messages = [
    { num: 0, champs: [[0, 'enum', 4], [1, 'uint16', 255], [2, 'uint16', 0], [3, 'uint32z', 1], [4, 'uint32', tDebut]] }, // file_id : activité
    { num: 12, champs: [[0, 'enum', SPORT_TRAINING], [1, 'enum', SOUS_SPORT_MUSCULATION], [3, 'string', nom]] },          // sport
    { num: 21, champs: [[253, 'uint32', tDebut], [0, 'enum', 0], [1, 'enum', 0]] },                                         // event : départ
    { num: 20, champs: [[253, 'uint32', tDebut]] },                                                                         // record
    { num: 20, champs: [[253, 'uint32', tFin]] },
    { num: 21, champs: [[253, 'uint32', tFin], [0, 'enum', 0], [1, 'enum', 4]] },                                           // event : arrêt
    { num: 19, champs: [[253, 'uint32', tFin], [0, 'enum', 9], [1, 'enum', 1], [2, 'uint32', tDebut],                      // lap
      [7, 'uint32', ms], [8, 'uint32', ms], [25, 'enum', SPORT_TRAINING], [39, 'enum', SOUS_SPORT_MUSCULATION]] },
    { num: 18, champs: [[253, 'uint32', tFin], [0, 'enum', 8], [1, 'enum', 1], [2, 'uint32', tDebut],                      // session
      [7, 'uint32', ms], [8, 'uint32', ms], [5, 'enum', SPORT_TRAINING], [6, 'enum', SOUS_SPORT_MUSCULATION],
      [25, 'uint16', 0], [26, 'uint16', 1]] },
    { num: 34, champs: [[253, 'uint32', tFin], [0, 'uint32', ms], [1, 'uint16', 1], [2, 'enum', 0],                        // activity
      [3, 'enum', 26], [4, 'enum', 1], [5, 'uint32', tFin + decalage]] }
  ];
  const donnees = encoder(messages);
  const entete = [14, 0x20, 2132 & 0xFF, 2132 >> 8,
    donnees.length & 0xFF, (donnees.length >> 8) & 0xFF, (donnees.length >> 16) & 0xFF, (donnees.length >> 24) & 0xFF,
    0x2E, 0x46, 0x49, 0x54]; // « .FIT »
  const cEntete = crc(entete);
  entete.push(cEntete & 0xFF, cEntete >> 8);
  const tout = [...entete, ...donnees];
  const c = crc(tout);
  tout.push(c & 0xFF, c >> 8);
  return new Uint8Array(tout);
}

// Nom du fichier : motivfit-2026-12-17-ma-seance.fit
export function nomFichierFit(entree) {
  const d = new Date(entree.date);
  const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const nom = String(entree.seance || 'seance').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'seance';
  return `motivfit-${jour}-${nom}.fit`;
}

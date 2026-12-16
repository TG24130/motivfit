// Schéma du corps en SVG (dessin propre à MotivFit) : vue de face et de dos, chaque groupe musculaire
// colorable dans la couleur du profil (var(--acc)). Les identifiants sont ceux de GROUPES (catalogue.js).

// Silhouette de base (centre x = 50, hauteur 220).
const BASE = `<circle cx="50" cy="17" r="11"/><rect x="45" y="26" width="10" height="9" rx="3"/>
  <path d="M28 38 Q50 32 72 38 L69 100 Q50 106 31 100 Z"/>
  <path d="M27 42 L17 104 M73 42 L83 104" stroke-width="12" stroke-linecap="round" fill="none"/>
  <path d="M40 100 L38 206 M60 100 L62 206" stroke-width="17" stroke-linecap="round" fill="none"/>`;

// Muscles par vue : [groupe, formes SVG].
const FACE = [
  ['epaules', '<ellipse cx="28" cy="45" rx="8.5" ry="8"/><ellipse cx="72" cy="45" rx="8.5" ry="8"/>'],
  ['pectoraux', '<path d="M49 41 Q37 39 32 47 Q33 61 49 60 Z"/><path d="M51 41 Q63 39 68 47 Q67 61 51 60 Z"/>'],
  ['biceps', '<ellipse cx="23" cy="65" rx="5" ry="11"/><ellipse cx="77" cy="65" rx="5" ry="11"/>'],
  ['avant-bras', '<ellipse cx="19" cy="90" rx="4.5" ry="12"/><ellipse cx="81" cy="90" rx="4.5" ry="12"/>'],
  ['abdos', '<rect x="42" y="63" width="16" height="33" rx="5"/><path d="M36 68 Q34 82 38 95 L40 94 L40 68 Z"/><path d="M64 68 Q66 82 62 95 L60 94 L60 68 Z"/>'],
  ['abducteurs', '<ellipse cx="33" cy="106" rx="3.5" ry="9"/><ellipse cx="67" cy="106" rx="3.5" ry="9"/>'],
  ['quadriceps', '<ellipse cx="39" cy="132" rx="7.5" ry="22"/><ellipse cx="61" cy="132" rx="7.5" ry="22"/>'],
  ['adducteurs', '<path d="M47 106 Q49 120 47 138 L44 130 Q44 115 47 106 Z"/><path d="M53 106 Q51 120 53 138 L56 130 Q56 115 53 106 Z"/>']
];
const DOS = [
  ['trapezes', '<path d="M50 30 L35 41 L50 62 L65 41 Z"/>'],
  ['epaules', '<ellipse cx="28" cy="45" rx="8.5" ry="8"/><ellipse cx="72" cy="45" rx="8.5" ry="8"/>'],
  ['dos', '<path d="M37 49 Q31 64 41 82 L48 79 L48 63 Z"/><path d="M63 49 Q69 64 59 82 L52 79 L52 63 Z"/>'],
  ['lombaires', '<rect x="43" y="82" width="14" height="16" rx="4"/>'],
  ['triceps', '<ellipse cx="23" cy="65" rx="5" ry="11"/><ellipse cx="77" cy="65" rx="5" ry="11"/>'],
  ['avant-bras', '<ellipse cx="19" cy="90" rx="4.5" ry="12"/><ellipse cx="81" cy="90" rx="4.5" ry="12"/>'],
  ['fessiers', '<ellipse cx="42" cy="110" rx="9" ry="10"/><ellipse cx="58" cy="110" rx="9" ry="10"/>'],
  ['ischios', '<ellipse cx="39" cy="140" rx="7.5" ry="18"/><ellipse cx="61" cy="140" rx="7.5" ry="18"/>'],
  ['mollets', '<ellipse cx="38.5" cy="180" rx="6" ry="15"/><ellipse cx="61.5" cy="180" rx="6" ry="15"/>']
];

function figure(vue, actifs, dx = 0, action = '') {
  const muscles = (vue === 'dos' ? DOS : FACE).map(([g, f]) =>
    `<g fill="${actifs.includes(g) ? 'var(--acc)' : '#3A3D45'}"${action ? ` data-action="${action}" data-id="${g}"` : ''}>${f}</g>`).join('');
  return `<g transform="translate(${dx} 0)"><g fill="#24272E" stroke="#24272E">${BASE}</g>${muscles}</g>`;
}

// Cadrage des tuiles : haut du corps ou jambes, pour que la zone colorée se voie bien.
const BAS = ['quadriceps', 'adducteurs', 'abducteurs', 'fessiers', 'ischios', 'mollets'];
const CADRES = { haut: [5, 0, 90, 112], bas: [12, 92, 76, 122] };

// Une vue (face ou dos) avec les groupes `actifs` colorés, cadrée sur la zone : pour les tuiles de filtre.
export function silhouette(vue, actifs = [], taille = 64) {
  const [x, y, w, h] = CADRES[actifs.some((g) => BAS.includes(g)) ? 'bas' : 'haut'];
  return `<svg width="${Math.round(taille * w / h)}" height="${taille}" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true">${figure(vue, actifs)}</svg>`;
}

// Face + dos côte à côte : résumé de ce que travaille une séance.
export const schemaComplet = (actifs = [], hauteur = 160) =>
  `<svg width="${hauteur * 200 / 220}" height="${hauteur}" viewBox="0 0 200 220" role="img" aria-label="Schéma du corps : muscles travaillés en couleur">${figure('face', actifs)}${figure('dos', actifs, 100)}</svg>`;

// Face + dos qu'on touche pour choisir les groupes : chaque muscle porte data-action / data-id.
export const schemaCliquable = (actifs = [], action = 'prop-groupe', hauteur = 260) =>
  `<svg class="schema-clic" width="${Math.round(hauteur * 200 / 220)}" height="${hauteur}" viewBox="0 0 200 220" role="img" aria-label="Schéma du corps à toucher : face à gauche, dos à droite">${figure('face', actifs, 0, action)}${figure('dos', actifs, 100, action)}</svg>`;

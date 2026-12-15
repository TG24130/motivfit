# MotivFit — consignes pour l'assistant

- Lire d'abord `C:\Users\greni\Desktop\Cerveau IA\Projets\motivfit\about.md` et le plan complet
  `C:\Users\greni\Desktop\Motivfit\PLAN.md` (hors dépôt : contient des informations personnelles).
- Maquettes validées : https://claude.ai/artifact/PKA7iwcMd25HLKEXscWp3n (vert citron #D4FF3A = Thierry, corail #FF8A66 = Séverine).
- Technique : PWA en JavaScript sans étape de build (modules ES), données dans IndexedDB, tests de la logique avec `node --test`.
  Hébergement GitHub Pages depuis `main` (dépôt public TG24130/motivfit) : ne jamais y mettre de données personnelles.
- **Suivi** : à la fin de chaque étape, mettre à jour le tableau `ETAPES` de `suivi/index.html` (statut, date, tokens réels
  mesurés en points de la limite hebdomadaire Pro) et « Où on en est » dans le Cerveau IA.
- Règles : aucune publicité ni service tiers qui en affiche ; tout en français ; séances individuelles (un seul exemplaire
  de chaque matériel) ; zones sensibles des profils : voir le Cerveau IA, jamais dans ce dépôt public.
- Ne pousser sur GitHub qu'avec le feu vert de Thierry ; incrémenter `CACHE_NAME` des service workers à chaque livraison.

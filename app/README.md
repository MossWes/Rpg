# Le prototype de Sk'AI_Land

Page de jeu publiée comme artifact Claude : https://claude.ai/artifact/7PATNEUurNdNRAqFq89es1
Plan et étapes : `docs/jdr/fiche-technique.md` (partie 12).

- `index.html` : la page (étape 1 : écran de jeu sans IA, textes d'exemple).
- `creation.js` : étape 2, création du héros en 7 étapes et liste « Mes héros » (db de l'artifact, sinon stockage du navigateur).
- `regles/regles.js` : le moteur de règles en JS pur (PV, CA, attaques, compétences, vérifications). Tests : `node app/regles/regles.test.js`.
- `mj.js` : étape 3, le MJ IA en solo (choix, texte libre, lancer du d20, pastilles d'actions, carnet). L'IA est le Claude du joueur (capacité `sample`).
- `jeu/partie.js` : l'état de la partie, le temps qui avance (3 actions par moment), le prompt du MJ et la vérification de ses réponses (JSON). Tests : `node app/jeu/partie.test.js`.
  Étape 7 : après la bagarre, l'épilogue (l'IA enchaîne sur la fin du combat), la nuit (3 actions), puis la fin de soirée ; l'IA tient un résumé de 10 lignes affiché dans le carnet. **Chapitre 1 (2026-12-11, lore de Greg + choix de Wesley)** : `SCENARIO` est écrit (les brigands sont les rescapés de la brume, ils cherchent le vieux de la cheminée, l'indice est le parchemin ancien). Après la nuit vient le jour 2 : matin (l'aubergiste confie le parchemin, mis dans `objets` et le carnet par le code), après-midi (quai ou marché, une rumeur chacun, ajoutée au carnet par le code), soirée (la fête de l'oiseau doré, silhouette encapuchonnée), puis embarquement pour le volcan (fin de chapitre). Le narrateur ne connaît que le chapitre 1 : ni le sceau, ni l'oiseau caché. Fonctions : `debutMoment`, `rumeur`, `journee` ; `creer({ chapitre: false })` redonne l'ancienne soirée seule. Parcours complet dans un navigateur : `tests/parcours-chapitre1.js`.
- `regles/des.js` : les tests au dé en 5 paliers.
- `plan-vue.js` : étapes 4 et 5, le plan de l'auberge à l'écran, la figurine, les cases atteignables et le déplacement au doigt (zoom sur téléphone).
- `jeu/plan.js` : le moteur de la grille (cases atteignables, chemin, escalier, galerie). Tests : `node app/jeu/plan.test.js`.
- `jeu/combat.js` : étape 5, le moteur de combat (initiative, tour, attaques, abris, opportunité, moral, aubergiste, tactiques des brigands). Tests : `node app/jeu/combat.test.js`. `plan-vue.js` affiche le combat : placement, cibles, dés, dégâts, PV dans le bandeau, tour des brigands choisi par l'IA.
- `table.js` : étape 6, jouer à plusieurs. Une table = le document `tables/<CODE>` de la db : l'hôte (son Claude raconte, son navigateur lance les dés et applique les règles) y écrit le récit et le combat ; chaque invité écrit ses gestes dans `tables/<CODE>/sieges/<son id>`. `mj.js` et `plan-vue.js` passent par `window.SkTable` : en solo, rien ne change. Le combat se rejoue chez chacun à partir du journal (chaque événement garde la position des figurines).
- **Le narrateur** (« À propos ») : « Mon VPS » (par défaut) appelle le connecteur MCP **Skailand narrateur** de l'hôte, qui fait raconter un modèle Ollama du VPS (`../serveur/narrateur/`) ; s'il ne répond pas, Claude Opus prend le relais. « Claude Opus » sert aux tests (quota Claude de l'hôte). Les tactiques des brigands passent par le même chemin, en rapide.
- `donnees/plan-auberge.js` : la grille de l'auberge (16 × 8 cases), une lettre par case : `.` sol, `T` table, `C` comptoir, `H` galerie, `E` escalier, `P` porte, `K` cuisine, `R` tapis, `#` bloqué. Calée sur `images/plan-auberge.webp`.
- `images/` : copies WebP des images gardées de `docs/jdr/visuels/essais/` (1600 px, héroïne 600 px).

Pour republier : publier `index.html`, `creation.js`, `table.js`, `mj.js`, `plan-vue.js`, `jeu/partie.js`, `jeu/plan.js`, `jeu/combat.js`, `donnees/plan-auberge.js`, `regles/regles.js`, `regles/des.js` et tout `images/` avec le même chemin.
L'artifact déclare les capacités `db`, `user`, `sample` et `mcp` (le connecteur « Skailand narrateur », outil `narrer`) (héros gardés par joueur, dans `data/users/<id>/heros/liste` ; tables de jeu dans `tables/<CODE>`). Pour jouer à plusieurs, chaque joueur doit pouvoir modifier l'artifact (partage : Contributeur).

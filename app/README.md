# Le prototype de Sk'AI_Land

Page de jeu publiée comme artifact Claude : https://claude.ai/artifact/7PATNEUurNdNRAqFq89es1
Plan et étapes : `docs/jdr/fiche-technique.md` (partie 12).

- `index.html` : la page (étape 1 : écran de jeu sans IA, textes d'exemple).
- `creation.js` : étape 2, création du héros en 7 étapes et liste « Mes héros » (db de l'artifact, sinon stockage du navigateur).
- `regles/regles.js` : le moteur de règles en JS pur (PV, CA, attaques, compétences, vérifications). Tests : `node app/regles/regles.test.js`.
- `images/` : copies WebP des images gardées de `docs/jdr/visuels/essais/` (1600 px, héroïne 600 px).

Pour republier : publier `index.html`, `creation.js`, `regles/regles.js` et tout `images/` avec le même chemin.
L'artifact déclare les capacités `db` et `user` (héros gardés par joueur, dans `data/users/<id>/heros/liste`).

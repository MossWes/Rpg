# Le prototype de Sk'AI_Land

Page de jeu publiée comme artifact Claude : https://claude.ai/artifact/7PATNEUurNdNRAqFq89es1
Plan et étapes : `docs/jdr/fiche-technique.md` (partie 12).

- `index.html` : la page (étape 1 : écran de jeu sans IA, textes d'exemple).
- `creation.js` : étape 2, création du héros en 7 étapes et liste « Mes héros » (db de l'artifact, sinon stockage du navigateur).
- `regles/regles.js` : le moteur de règles en JS pur (PV, CA, attaques, compétences, vérifications). Tests : `node app/regles/regles.test.js`.
- `mj.js` : étape 3, le MJ IA en solo (choix, texte libre, lancer du d20, pastilles d'actions, carnet). L'IA est le Claude du joueur (capacité `sample`).
- `jeu/partie.js` : l'état de la partie, le temps qui avance (3 actions par moment), le prompt du MJ et la vérification de ses réponses (JSON). Tests : `node app/jeu/partie.test.js`.
- `regles/des.js` : les tests au dé en 5 paliers.
- `images/` : copies WebP des images gardées de `docs/jdr/visuels/essais/` (1600 px, héroïne 600 px).

Pour republier : publier `index.html`, `creation.js`, `mj.js`, `jeu/partie.js`, `regles/regles.js`, `regles/des.js` et tout `images/` avec le même chemin.
L'artifact déclare les capacités `db`, `user` et `sample` (héros gardés par joueur, dans `data/users/<id>/heros/liste`).

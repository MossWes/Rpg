# Fiche technique du prototype — « Une soirée à l'auberge »

> Rédigée le 2026-12-04 par Claude. **Validée par Wesley le 2026-12-04** (page de vote) : toutes les recommandations retenues.
> Elle respecte `decisions.md`, `visuels/bible-visuelle.md` et `lore/prototype.md`.

## En bref
- **Ce qu'on construit** : une page de jeu en paysage, jouable à plusieurs, chacun sur son appareil, en direct.
- **Le déroulé** : création des héros → zoom monde → région → port → l'auberge → jeu de rôle avec l'IA → une bagarre
  sur le plan de l'auberge → la fin de la scène lance l'aventure.
- **Le principe** : **le code applique les règles** (dés, déplacements, points de vie), **l'IA raconte et met en
  scène** (récit, 3 choix, choix de l'image, sortie du plan). L'IA ne lance jamais un dé et ne change jamais un
  chiffre elle-même.
- **Techno retenue** : d'abord un **artifact Claude** (0 €, l'IA est le Claude de chacun, pas de serveur),
  avec le code rangé dans ce dépôt. Si le prototype plaît, on passe à une vraie app web avec Supabase.

## 1. La techno

| | A. Artifact Claude ⭐ | B. App web + Supabase | C. Serveur sur le VPS |
|---|---|---|---|
| Ce que c'est | Une page publiée sur claude.ai, partagée avec Greg | Un site (GitHub Pages ou Netlify) + Supabase (comptes, base, temps réel) | Un serveur Node sur le VPS Hostinger + Ollama |
| L'IA | Le Claude de chaque joueur (capacité `sample`) | Une fonction serveur qui appelle un modèle (Ollama Cloud, puis Claude Haiku) | Ollama local (gemma4:31b) ou Ollama Cloud |
| Multijoueur | `db` (état partagé) + `room` (temps réel) | Supabase Realtime + Postgres | WebSocket maison |
| Coût | 0 € | 0 € (offres gratuites), IA à 0 € avec Ollama | 0 € de plus (VPS déjà payé) |
| Temps pour un premier jeu | Le plus court | Moyen | Le plus long |
| Limites | Joueurs : comptes claude.ai, Greg invité comme contributeur ; dépend de claude.ai | Plus de code (comptes, sécurité) | Maintenance, sécurité du VPS (l'adresse Ollama publique répond déjà sans clé) |

**Pourquoi A d'abord** : c'est le chemin le plus court vers une vraie partie à deux. Le budget est respecté, il n'y a
aucune clé à protéger, et Greg et toi avez déjà Claude. Le code reste dans `MossWes/Rpg` (`app/`) : rien n'est enfermé
dans claude.ai. Le moteur de règles est du JavaScript pur, qu'on réutilisera tel quel en B.
**Ce qu'il faudra vérifier au premier essai** : que Greg, invité, peut jouer (lire, écrire l'état, envoyer ses actions).

## 2. L'architecture
Quatre blocs séparés : on peut changer l'un sans toucher aux autres.

```
[Écrans]  ←affiche—  [État de la partie (JSON)]  ←modifie—  [Moteur de règles (code)]
    │ action du joueur                ↑ lit / écrit                     ↑ demande un jet, un déplacement
    └──────────────→  [MJ IA]  ——————┘  (récit, choix, mise en scène, intentions)
```

- **État de la partie** : un seul document JSON. Il contient les héros, les PNJ, le lieu, l'heure du jeu, le mode
  (récit ou plan), les positions sur la grille, l'ordre d'initiative, le carnet et les mémoires. C'est la vérité.
  Il est sauvegardé à chaque tour, et la partie peut reprendre n'importe quand (durée libre).
- **Moteur de règles** : des fonctions pures et testées (jets, tests, attaques, dégâts, déplacements, initiative).
  Aucune IA dedans.
- **MJ IA** : il reçoit l'état utile et l'action du joueur, et répond en **JSON structuré** (voir 5). Le code vérifie
  la réponse avant de l'appliquer.
- **L'hôte** : un seul appareil fait tourner le MJ et le moteur (celui de Wesley pour le prototype). Les autres
  envoient leurs actions et reçoivent l'état. C'est simple et sans conflit. Si l'hôte part, la partie se met en pause.

## 3. Les écrans (paysage, ordinateur et téléphone)

### Création du héros (avant la partie)
Les étapes sont guidées, une par écran :
1. **Peuple**
2. **Classe**
3. **Caractéristiques**
4. **Historique**
5. **Nom et apparence**
6. **Résumé**

Chaque héros est rangé dans la collection du joueur : on le reprend pour les parties suivantes.
Le portrait et les figurines viennent d'une banque d'images faites à l'avance (une par peuple et par classe pour
commencer), dans le style fixé.

### L'écran de jeu, mode récit
```
┌───────────────────────────────────────────┬──────────────────────┐
│                                           │ Port · Jour 1 · soir │
│        IMAGE DU LIEU (≈ 65 %)             │ RÉCIT DU NARRATEUR   │
│   (auberge, soirée animée)                │ …                    │
│                                           │ ① choix  ② choix     │
│                                           │ ③ choix              │
│                                           │ [ texte libre…    ] ▶│
├───────────────────────────────────────────┴──────────────────────┤
│ HÉROS : portrait · PV · (qui doit jouer)          [Carnet] [Carte]│
└──────────────────────────────────────────────────────────────────┘
```
- Le texte n'est jamais posé sur l'image (elle est trop chargée) : il a son propre panneau.
- Le titre de scène indique le lieu, le jour et l'heure. L'image change selon l'heure du jeu (matin, après-midi,
  soirée, nuit).
- Sur téléphone, c'est la même disposition en paysage : le panneau du narrateur passe en tiroir et l'image reste
  en grand.

### L'écran de jeu, mode plan (combat et scènes tendues)
- Le plan de l'auberge (`plan-auberge-v2.png`) remplace l'image. La grille est posée par-dessus, et les figurines
  passent **en posture de combat**.
- À droite : l'ordre d'initiative, puis le récit réduit à 2 ou 3 lignes.
- En bas : les actions du héros dont c'est le tour, à savoir **Se déplacer** (les cases atteignables s'allument),
  **Attaquer** (les cibles à portée s'allument), **Autre action** (liste) et **Fin du tour**.
- Les **dés** roulent au centre, **visibles par tous**, dans la couleur du joueur.

### La carte (début de partie et bouton « Carte »)
Elle s'ouvre sur un zoom monde → région de départ → ville portuaire. Dans le prototype, il n'y a qu'un lieu où aller.
Le voyage de lieu en lieu viendra après.

## 4. Le déroulé d'une partie
1. **Salle d'attente** : les joueurs arrivent et choisissent leur héros dans leur collection, ou en créent un.
2. **Ouverture** : zoom sur les cartes, puis le port vu de la mer et la rue de l'auberge. L'IA présente le monde en
   quelques phrases.
3. **L'auberge, soirée animée** : chaque héros a une raison d'être là. L'IA la propose, le joueur l'accepte ou
   l'écrit lui-même.
4. **Jeu de rôle** : les joueurs parlent à l'aubergiste, observent, écoutent les rumeurs. L'IA répond et propose
   3 choix à chaque fois. Les tests (Perception, Persuasion…) se font au dé. Chaque héros a **3 actions** pour la
   soirée (une action = une scène, voir le temps qui avance, partie 12).
5. **Le déclencheur** : quand les actions de la soirée sont jouées, des brigands entrent et cherchent quelqu'un ou quelque chose. Le contenu sera écrit avec
   Greg (lore). L'IA fait monter la tension, puis le plan sort.
6. **La bagarre** sur le plan : initiative, puis tour par tour, jusqu'à ce que les brigands soient hors de combat
   ou s'enfuient.
7. **La fin** : un brigand assommé ou un objet tombé révèle un indice qui mène vers la suite (l'île sauvage ?).
   L'image de l'auberge passe à la nuit, et le carnet résume la soirée.

## 5. Ce que fait l'IA à chaque étape

| Étape | L'IA fait | Le code fait |
|---|---|---|
| Création | Propose un nom, une apparence, une raison d'être à l'auberge (si le joueur le demande) | Applique les règles du peuple et de la classe, calcule les chiffres |
| Ouverture | Écrit la présentation du monde et de la scène | Enchaîne les images |
| Action libre | Traduit le texte en **intention** : parler, observer, test (compétence, difficulté), attaquer, se déplacer | Vérifie l'intention, lance le dé, applique le résultat |
| Après chaque action | Raconte le résultat, propose 3 choix (avec un risque faible, moyen ou élevé), choisit l'image, décide si le plan sort | Met à jour l'état, l'heure, l'image |
| PNJ qui parle | Joue le PNJ avec sa mémoire (ce qu'il a vu et ce qu'on lui a dit) | Fournit la mémoire du PNJ |
| Combat | Raconte chaque coup en une phrase ; choisit la tactique des brigands parmi les actions possibles | Calcule tout : cases atteignables, toucher, dégâts, PV |
| Fin de scène | Écrit le résumé du carnet et les nouveaux souvenirs des PNJ | Range le carnet et les mémoires |

**Réponse type de l'IA** (le code refuse tout ce qui sort de ce format) :
```json
{ "recit": "…", "choix": [{"texte":"…","risque":"faible"}, …],
  "intention": {"type":"test","competence":"perception","dd":12} ,
  "image": "auberge-soiree", "plan": false, "souvenirs": [{"pnj":"P-01","fait":"…"}] }
```
**Rapidité** : quand le joueur clique sur un des 3 choix, l'intention est déjà connue. Il ne faut alors qu'un appel à
l'IA par tour (comme aiga_ : « tout en une passe »). Le texte libre peut en demander deux : comprendre, puis raconter.

## 6. Le combat sur le plan
- **La grille** : des cases carrées de 1,5 m, calées une fois pour toutes sur `plan-auberge-v2.png` par un fichier
  `plan-auberge.json`. Il donne l'origine, la taille d'une case, et les cases **bloquées** (murs, cheminée, comptoir,
  tonneaux). Il donne aussi les cases **difficiles**, celles des tables (chaque case coûte double), les cases
  **en hauteur** (la galerie), et les passages : la porte d'entrée, les arches, l'escalier.
  On en tire à peu près 15 × 7 cases pour la grande salle.
  **Fait (étape 4, 2026-12-05)** : 16 × 8 cases dans `app/donnees/plan-auberge.js` (une lettre par case, la galerie en
  rangée 0). Une diagonale coûte 1 case (grille du SRD), une table ou le comptoir 2 ; pas de coin de mur coupé ;
  l'escalier se prend droit et seul lui mène à la galerie.
- **Les figurines** sont calées sur leur **socle**, une case chacune. L'arc et la cape peuvent déborder. Elles sont
  au repos hors combat et passent en posture de combat dès que l'initiative est lancée.
- **Le tour d'un héros** : un déplacement jusqu'à sa vitesse (9 m = 6 cases ; nains et halfelins : 7,5 m = 5 cases),
  une action (attaquer, foncer, se désengager, esquiver, aider, se cacher), et une action bonus si sa classe en a une.
- **Les attaques** : d20 + modificateur + maîtrise contre la CA ; dégâts selon l'arme. Une table donne une
  **demi-couverture** (+2 à la CA). Attaque d'opportunité quand on quitte le contact d'un ennemi.
- **Bagarre d'auberge** : on frappe pour **assommer**. La règle SRD le permet : un coup de mêlée qui fait tomber
  un ennemi à 0 PV peut le laisser inconscient au lieu de le tuer. Les brigands n'achèvent personne. Ça colle à une
  première soirée et garde des prisonniers à interroger.
- **Les brigands** : des bandits et un malfrat (fiches SRD), en nombre selon les joueurs (tableau dans
  `regles/adaptation-monde.md`, partie 4), à ajuster après le premier essai.
- **Fait (étape 5, 2026-12-05)** : `app/jeu/combat.js`, moteur en JS pur testé (19 tests, dont 100 combats simulés :
  ~70 % de victoires pour un héros qui joue simplement). Avant l'initiative, le joueur pose sa figurine (à 3 cases au
  moins des brigands, galerie comprise). Initiative de groupe pour les brigands ; déplacement, action (attaquer,
  foncer, se désengager, esquiver, se cacher, soins), action bonus (second souffle, seconde arme, mot de guérison,
  bouclier de la foi) ; abri calculé sur la ligne de tir (on tire par-dessus la table contre soi) ; attaque
  d'opportunité automatique ; moral ; aubergiste une fois. L'IA choisit la tactique de chaque brigand parmi celles que
  le code propose (frapper, tirer, se mettre à l'abri, fuir) et dit leur intention en une phrase ; sans réponse en
  12 s, le code joue seul. À la fin, l'IA raconte la suite et le carnet note le résultat. À plusieurs (étape 6) :
  « Aider » donne l'avantage à un allié, les soins relèvent un allié à terre, la défaite vient quand tous les héros
  sont à terre.
- **Les angles d'attaque** (bonus de côté ou de dos) : pas dans le prototype. On tranchera la question des
  hexagones à ce moment-là.

## 7. Les dés
- **Le jeu lance**, et le joueur appuie pour lancer. Le dé roule à l'écran, visible par tous les joueurs, dans
  la couleur du joueur.
- **Le d20 de D&D** pour les tests et les attaques, contre une difficulté (DD) ou une CA.
- **Hors combat, 5 paliers** (décidé par Wesley le 2026-12-04) : réussite critique sur un 20 naturel, réussite,
  « presque » (réussite avec un inconvénient, marge selon l'aptitude), échec simple jamais bloquant, échec critique
  sur un 1 naturel. Détail et exemple : `regles/adaptation-monde.md`, partie 6.
- **En combat** : les règles du SRD (toucher la CA, critique sur 20, raté sur 1).

## 8. Les règles SRD retenues pour le prototype
> Le détail des règles (chiffres, sorts, armes, brigands) est dans `regles/regles-prototype.md` ;
> l'adaptation à notre monde (décor de l'auberge, historiques, questions de lore) dans `regles/adaptation-monde.md`.

Les règles viennent du SRD 5.1 (CC-BY 4.0), qui est le seul à avoir le demi-elfe et le demi-orc de nos images.
- **Peuples (7)** : humain, nain, elfe, halfelin, demi-elfe, demi-orc, tieffelin. Ce sont les peuples visibles
  sur nos images. Un peuple bestial maison à plusieurs lignées (félin, loup, ours…) viendra plus tard (vote du 2026-12-05).
- **Classes (4)** : guerrier, rôdeur, roublard, clerc. Pour équilibrer : un qui tape, un qui tire, un qui se faufile,
  un qui soigne. Le magicien viendra plus tard, car ses sorts demandent beaucoup de règles.
- **Niveau 1** seulement.
- **Caractéristiques** : la répartition fixe 15, 14, 13, 12, 10, 8. Le SRD la propose, et elle est rapide et
  équitable. La répartition par points viendra plus tard.
- **Compétences** : les 18 du SRD, avec maîtrise selon la classe et l'historique.
- **Combat** : initiative, actions de base, couverture, attaque d'opportunité, inconscience, jets contre la mort
  (rarement utiles si on assomme).
- **Pas dans le prototype** : sorts au-delà des cantrips et sorts de niveau 1 du clerc, montée de niveau,
  équipement détaillé (un paquetage par classe), voyage, repos longs.

## 9. Le carnet et la mémoire
- **Le carnet de partie** contient le lieu, le jour et l'heure, et un résumé roulant (10 lignes au plus).
  On y trouve aussi les faits importants (une ligne chacun, avec le tour) et les PNJ rencontrés, classés allié,
  neutre ou hostile.
- **La mémoire de chaque PNJ** est une liste de faits courts (« tour 4 : la rôdeuse a promis de payer demain »).
  Elle est envoyée à l'IA quand le PNJ est dans la scène. Pas de recherche par le sens dans le prototype :
  les listes sont courtes.
- Le carnet s'affiche avec le bouton **Carnet**, comme le « livre de jeu » d'aiga_.
- **Fait à l'étape 7** : à chaque fin de scène (moment qui passe, après la bagarre, fin de soirée), l'IA réécrit le
  résumé (10 lignes au plus) et met à jour les souvenirs des PNJ. Après la bagarre, la nuit tombe (image de nuit,
  3 actions), puis la soirée se ferme. Ce que cherchent les brigands et l'indice sont dans `SCENARIO`
  (`app/jeu/partie.js`) : vides tant que Greg ne les a pas écrits, et l'IA a ordre de ne pas les inventer.

## 10. Le multijoueur dans l'artifact
Fait à l'étape 6 (2026-12-05), dans `app/table.js`.
- **Une table = un document `tables/<CODE>`** de la `db` (code de 4 lettres, 4 joueurs au plus). L'hôte crée la table et
  donne le code ; les autres l'entrent dans « Jouer à plusieurs » (la 2e carte du bandeau), sur le même lien.
- **L'hôte arbitre** : son Claude raconte, son navigateur applique les règles et fait jouer les brigands, puis il écrit
  l'état complet (récit, temps, combat) dans le document. Un joueur qui arrive en retard ou recharge sa page retrouve tout.
- **Les invités** écrivent leurs gestes (choix, texte libre, dé, déplacement, attaque, fin du tour) dans leur siège
  `tables/<CODE>/sieges/<id>` ; l'hôte les applique dans l'ordre et vérifie que c'est bien leur tour.
- **Les dés** : celui qui lance voit son d20 rouler ; au combat, chaque écran rejoue le journal (dés, pas, dégâts).
- **Le droit d'écrire** : chaque joueur doit pouvoir modifier l'artifact (partage en Contributeur). `room` n'est pas
  utilisé : la `db` suffit et garde l'état.
- Deux joueurs avec le même héros : le second prend un numéro (« L'archère 2 »).
- **Le mode décalé** viendra après le prototype : l'état est déjà sauvegardé à chaque geste.

## 11. Les fichiers dans le dépôt
```
app/
  index.html          la page (publiée comme artifact)
  regles/             moteur de règles (JS pur) + tests
  mj/                 prompts du MJ, schéma de réponse, vérification
  donnees/            peuples, classes, brigands, plan-auberge.json, lieux et moments
  images/             copies optimisées des images gardées (WebP)
```
Les images sont publiées avec la page : elles viennent de `docs/jdr/visuels/essais/`, compressées.

## 12. Les étapes de construction
Chaque étape se termine par quelque chose qu'on peut ouvrir et tester.

| # | Étape | On peut tester |
|---|---|---|
| 1 | Écran de jeu sans IA : images, panneau du narrateur, changement d'heure, carte | L'ambiance, la mise en page sur téléphone |
| 2 | Création du héros (7 peuples, 4 classes) | Créer son héros et le retrouver dans sa collection |
| 3 | MJ IA en solo : la soirée à l'auberge, 3 choix + texte libre, tests au dé | Jouer seul la partie jeu de rôle |
| 4 | Plan : grille calée, figurines, déplacements | Bouger sa figurine dans l'auberge |
| 5 | Combat complet contre les brigands (2 en solo) | Gagner ou perdre la bagarre. **Fait le 2026-12-05** : `app/jeu/combat.js` (19 tests), `app/plan-vue.js` |
| 6 | Multijoueur : hôte, actions des autres, dés visibles par tous | Jouer à deux avec Greg. **Fait le 2026-12-05** : `app/table.js`, testé à deux navigateurs |
| 7 | Carnet, mémoires, fin de scène | Une soirée complète, de l'ouverture à l'indice. **Fait le 2026-12-05, sauf l'indice** : épilogue, nuit, fin de soirée, résumé du carnet (`app/jeu/partie.js`, 21 tests). L'indice attend le lore de Greg (`SCENARIO` dans `partie.js`) |
| 8 | La journée en ville (après le prototype) : choisir où aller (marché, forge, armurerie, port), boutique | Préparer une mission sur une journée entière |

**Le temps qui avance** (vote du 2026-12-05, `decisions.md`) : 4 moments par jour, 3 actions par moment, une action = une
scène. Codé dès l'étape 3 : la soirée a 3 actions, puis les brigands entrent. L'étape 8 demande d'abord les images des
lieux (à chaque moment) et leur lore (Greg).

## 13. Ce que chacun doit fournir
- **Wesley** : valider cette fiche (page de vote), envoyer ses fichiers D&D, et faire les images manquantes. Il
  manque les portraits et figurines par peuple et par classe, les brigands, l'aubergiste en figurine, et la rue et
  le port corrigés.
- **Greg** : le lore de la soirée. Qui sont les brigands, ce qu'ils cherchent, l'indice, le nom de l'auberge et de
  l'aubergiste.
- **Claude** : le code, étape par étape, et les prompts des images manquantes.

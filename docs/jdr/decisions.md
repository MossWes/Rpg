# Décisions — notre JDR avec MJ IA

> Mis à jour le 2026-11-22, après les deux tours de questions (Wesley et Greg). **Tout est décidé.**
> Détail des réponses : `reponses-2026-11-22.md`. Ce qui n'est pas écrit ici n'est pas décidé.

## Décidé (Wesley et Greg d'accord)

### Jouer
- **En ligne, chacun sur son appareil.** Une page web (ou application) en paysage, jouable au téléphone.
  Deux affichages : ordinateur détaillé, téléphone plus simple (idée de Greg).
- **Deux modes** : en direct, et **en décalé** juste après le prototype (chacun joue quand il peut).
  L'histoire n'attend le groupe que pour les vraies décisions collectives, qui se votent ; on peut fixer des horaires ;
  un **mode automatique** fait agir le héros d'un joueur absent selon ses choix enregistrés ou passés (idée de Wesley).
- **Durée libre** : on met en pause et on reprend quand on veut.

### Règles
- **D&D 5e allégée**, à partir des règles libres (SRD 5.1 / 5.2, CC-BY 4.0), plus les idées d'aiga_.
- **Les dés sont lancés par le jeu**, animés à l'écran.
- **Tests hors combat en 5 paliers** (Wesley, 2026-12-04) : 20 naturel = réussite critique, 1 naturel = échec
  critique, toujours ; entre les deux, réussite, « presque » (réussite avec inconvénient, marge selon l'aptitude) ou
  échec simple jamais bloquant (on ne sait pas ce qu'on a manqué, le narrateur oriente autrement).
  En combat, règles du SRD. Détail : `regles/adaptation-monde.md`, partie 6. **Greg à informer.**
- **Création guidée complète dès le prototype** (race, classe, caractéristiques), avant la partie ; chacun garde sa collection de héros.

### La fiche technique du prototype (Wesley, 2026-12-04)
> Vote sur la page de vote ; détail dans `fiche-technique.md` et `regles/`. **Greg à informer.**
- **Techno** : une page Claude (artifact), 0 €, l'IA est le Claude de l'hôte ; le code reste dans ce dépôt (`app/`).
- **Hôte** : l'appareil de Wesley fait tourner la partie ; les autres envoient leurs actions.
- **Bagarre** : on assomme, personne ne meurt ; les brigands fuient quand la moitié est à terre ; l'aubergiste aide une fois par combat.
- **Brigands** selon le nombre de joueurs : 2 joueurs, 3 bandits ; 3 joueurs, 3 bandits et un malfrat ; 4 joueurs, 4 bandits et un malfrat.
- **Règles** : SRD 5.1 français ; 7 peuples, 4 classes (guerrier, rôdeur, roublard, clerc ; magicien plus tard), niveau 1,
  caractéristiques fixes 15, 14, 13, 12, 10, 8 ; 5 historiques maison + l'Acolyte.
- **Décor de l'auberge en règles** (abris, galerie, escalier, chopes lancées) ; **lumière selon l'heure** ;
  rôdeur : ennemi juré = deux peuples, terrain = littoral.
- **Ordre de construction en 7 étapes** validé (première : l'écran de jeu sans IA).

### Le temps qui avance (Wesley, 2026-12-05)
> Vote sur la page de vote ; détail dans `fiche-technique.md`, partie 4. **Greg à informer.**
- **Moments à actions comptées** : la journée a 4 moments (matin, après-midi, soirée, nuit) ; **3 actions par moment**,
  affichées en pastilles. Quand la dernière est jouée, on passe au moment suivant et l'image change.
- **Une action = une scène** : aborder quelqu'un (la conversation continue avec lui jusqu'à 3 échanges sans coût de plus),
  aller dans un lieu, acheter, fouiller ou enquêter. Gratuit : carte, carnet, fiche, regarder autour de soi.
- **La nuit** sert au repos (PV et sorts reviennent, repos long du SRD) ; on peut veiller pour une scène de nuit.
- **En groupe**, chacun a ses actions ; le moment passe quand tout le monde a fini ou a touché « Passer ».
- **Lieux** : le système est codé dès l'étape 3 sur l'auberge (la soirée : 3 actions, puis les brigands entrent).
  La journée en ville (choisir où aller : marché, forge, armurerie, port) devient l'**étape 8**, juste après le prototype.

### Un peuple bestial (Wesley, 2026-12-05, demande de Greg)
- Ni le lore ni le SRD 5.1 n'ont de peuple félin ; les félins de D&D sont dans des livres payants : ce sera un **peuple maison**.
- **Plus tard**, un peuple bestial à **plusieurs lignées** (félin, loup, ours…), sur le modèle nain des collines / haut-elfe.
- **Lignée féline, base validée** : Dex +2, Sag +1 ; 9 m ; vision dans le noir 18 m ; griffes (mains nues 1d4 + For, tranchant) ;
  maîtrise de Perception ; retombe sur ses pattes (aucun dégât de chute jusqu'à 6 m s'il n'est pas neutralisé) ;
  commun + langue féline. Greg écrit l'histoire, les autres lignées et le nom.

### Le monde et les cartes
- **Fantasy médiévale** d'abord ; d'autres univers ensuite (science-fiction, choix à la création du monde).
- **Un style graphique par monde**, qui correspond à son ambiance (plus tard ; le prototype en a un seul).
- **3 niveaux** : carte du monde → image du lieu → plan de la scène.
- **Voyage de lieu en lieu** d'abord, distance maximale par jour ensuite.
- **Plan vu de dessus, cases carrées de 1,5 m** (9 m par tour = 6 cases) ; la perspective isométrique viendra pour l'habillage.
- **Le plan sort en combat et dans les scènes tendues** ; le reste du temps, l'image du lieu.
- **Images** : plans en tuiles et lieux préparés à l'avance ; l'IA illustre certaines scènes pendant la partie.
- **Jetons : figurines dessinées vues de dessus.**

### Le MJ IA
- **L'IA raconte et met en scène, le jeu applique les règles** (dés, déplacements, points de vie).
- **Texte libre + 3 choix proposés.**
- **Carnet de partie + mémoire de chaque personnage.**

### Le projet
- **Premier prototype : « Une soirée à l'auberge »** (1 ville, 1 auberge, 1 bagarre sur le plan), avec la création de personnage complète.
- **Budget IA : 0 € pour démarrer**, jusqu'à 20 €/mois si le prototype plaît.
- **Rôles** : Wesley décide de la vision ; Greg teste et vérifie que l'univers tient la route ; Claude écrit les documents et le code.

## Tranché par Wesley (2026-11-22)
1. **Le direct** : on commence par **chacun chez soi**. L'écran de table (TV + téléphones en accessoires) viendra plus tard.
2. **Le nom** : *Sk'AI_Land* (proposition de Greg) **pour l'instant** ; le nom définitif sera choisi plus tard.

## Images (2026-12-04, Wesley)
- **Style fixé** : peinture numérique détaillée, couleurs chaudes, relief, bords de parchemin (celui de `visuels/essais/2026-12-04-carte-monde-v3.png`).
  Il remplace « un style par monde, plus tard » pour le premier monde. Plus de variantes de style.
- **Un lieu, plusieurs moments** : chaque lieu a plusieurs images avec le même décor et le même cadrage (matin calme,
  après-midi, soirée animée, nuit vide…). Le jeu montre celle qui va avec l'heure et la situation dans l'histoire.
- **Foules variées** : peuples, âges, sexes, peaux et visages tous différents dans les images avec du monde.
  Attitudes variées aussi : surtout des gens occupés, pas tous souriants (fatigués, méfiants, pensifs, agacés).
- **Scènes spécifiques** (bagarre, fin de chapitre…) : faites au besoin de l'histoire.
- **Figurines à deux postures** : au repos hors combat, en action pendant le combat (arme en main selon la classe).
- **Cohérence d'abord** : monde, région, ville, lieux et plans doivent se correspondre (relief, côtes, bâtiments, blason).
  Chaque image gardée devient une référence, décrite dans `visuels/bible-visuelle.md` ; on joint toujours l'image parent.

## Le lore (2026-12-04, Wesley)
- **Une seule référence** : `lore/prototype.md` (versionné, codes [L-…] pour chaque élément). Les cartes font foi.
- Greg développe le lore avec son Claude (`lore/projet-greg.md`), envoie un fichier d'apport ; le Claude de Wesley le
  fusionne et signale les contradictions (procédure : `lore/README.md`).
- **2026-12-11** : lore de Greg fusionné en `prototype.md` v6 (sceau, entité, femme du seigneur, ville cosmopolite, voies maritimes). Six points à trancher listés dans la partie 8 du fichier ; l'apport du 11/12 remplace celui du 05/12 (les deux sont gardés dans `lore/apports/`). Quatrième apport le même jour (chapitre 1 de la campagne) : brigands = rescapés de la brume, vieux de la cheminée, parchemin ancien comme indice, fête de l'oiseau doré ; les ★ A1, A2 et A6 sont répondues, A3, A4 et A5 en partie (comment les héros reçoivent le parchemin reste à décider).

## Idées tirées des commentaires (2026-12-04, pas encore décidées)
> Relues dans les réponses détaillées de Wesley et Greg. À reprendre quand on construira la partie concernée.
- **Dés visibles par tous, avec des couleurs** (Wesley et Greg) : chaque joueur voit les dés des autres rouler ;
  la couleur indique la capacité ou la technique utilisée ; le bon dé selon l'action (d20, d100, plusieurs d6…).
  C'est toujours le joueur qui appuie pour lancer.
- **Récap de fin de journée** (Greg) : en mode décalé, chacun fait ses actions quand il peut, sans attendre les autres ;
  le soir, un petit résumé montre où en est l'histoire.
- **Grosses séances et petites actions** (Wesley et Greg) : des moments intenses d'environ 30 min ensemble, et
  le reste de la journée 2 ou 3 actions seul (s'équiper, parler à quelqu'un, avancer une enquête).
- **Voyage réaliste, plus tard** (Wesley) : se déplacer librement hors des routes (forêt, camp la nuit),
  avec une distance par jour qui dépend du moyen de transport (à pied, charrette, cheval, créature).
- **Attaques selon l'angle** (Wesley) : un petit bonus quand on attaque de côté ou de dos, et tenir une ligne
  contre plus nombreux. Vérifier d'abord ce que prévoit la 5e (règle optionnelle de prise en tenaille) avant une règle maison.
  **Décidé le 2026-12-04** : cases carrées pour le prototype ; la question des hexagones se tranchera quand on codera les angles d'attaque.
  **Vérifié le 2026-12-04** : le SRD 5.1 n'a pas de règle de prise en tenaille (elle est dans le Guide du maître, pas libre).
  Une règle d'angle sera donc une règle maison (`regles/adaptation-monde.md`, partie 7).
- **Images gardées, pas régénérées** (Wesley) : on stocke les images d'un scénario ; la carte du monde évolue
  à certaines étapes de l'histoire.
- **Le nom définitif** : il doit évoquer « monde » (Wesley) et contenir « IA » (Greg).
- **Le monde a plusieurs terres** (Wesley, 2026-12-04) : îles et grands continents entourés d'eau. La première carte générée
  (`visuels/essais/2026-12-04-carte-region-v2.png`, port au sud et 4 villages) est **une région** de ce monde.
  On aurait donc : monde → région → lieu → plan de la scène. À confirmer avec Greg.
  Carte du monde gardée par Wesley comme base (à montrer à Greg) : `visuels/essais/2026-12-04-carte-monde-v3.png` (v2 + l'île sauvage au centre) (5 continents :
  glace et prairies à l'ouest, grande forêt au nord, volcan au nord-est, désert au sud, région de départ au sud-est).
- **Une terre sauvage et isolée** (Wesley, 2026-12-04) : une île sans ville, coupée du reste du monde, avec des monstres,
  une cité abandonnée et des aventures à part. Son histoire (lore) reste à écrire.

## À noter
- Création complète dès le prototype + budget 0 € : le prototype sera plus long à construire qu'avec des héros prêts à jouer. Pas un problème, juste à savoir.

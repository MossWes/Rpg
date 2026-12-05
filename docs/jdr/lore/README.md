# Le lore — comment on garde le monde cohérent

> Pour le Claude de Wesley (et tout agent qui touche au lore). Côté Greg, les mêmes règles sont dans `projet-greg.md`.

## Les fichiers
| Fichier | Rôle | Qui le modifie |
|---|---|---|
| `prototype.md` | **La référence** : tout ce qui est fixé ou à trouver, avec les codes [L-…], [P-…], [F-…], [S-…], [Z-…] | Seulement le Claude de Wesley, après validation de Wesley et Greg |
| `projet-greg.md` | Le rôle du Claude de Greg et le modèle du fichier d'apport | Claude de Wesley, sur demande |
| `questionnaire-ile-sauvage.md` | Les questions à Greg pour l'île et les deux premières aventures (3e fichier de son projet) ; chaque réponse porte son numéro (A1…G) | Claude de Wesley, sur demande |
| `apports/lore-greg-AAAA-MM-JJ-<sujet>.md` | Les apports de Greg, tels qu'il les envoie | Personne (archive, on ne les réécrit pas) |
| `../visuels/bible-visuelle.md` | Les traits visuels fixés de chaque image | Claude de Wesley |

## Les règles
1. **Une seule référence** : `prototype.md`. Ce qui n'y est pas n'est pas fixé.
2. **Les cartes font foi** : tout lieu est placé sur la carte du monde ou de la région ; il ne contredit pas ce
   qu'elles montrent (relief, côtes, climat, villes).
   Le Claude de Greg ne voit pas les cartes : la partie 3 de `prototype.md` les décrit en mots. **À chaque nouvelle
   carte ou image gardée, mettre cette description à jour**, sinon Greg travaille sur une carte fausse.
3. **Les codes ne changent jamais** : un élément garde son code même quand il reçoit son vrai nom.
4. **Fixé ne bouge pas en passant** : pour le changer, une demande de changement explicite, validée par les deux.
5. **Les idées de Wesley suivent le même chemin** que celles de Greg : vérifiées contre `prototype.md`, puis ajoutées.

## Fusionner un apport (Greg ou Wesley)
1. Ranger le fichier reçu dans `apports/` sans le modifier.
2. Noter sur quelle version de `prototype.md` il s'appuie. Si elle est ancienne, vérifier aussi ce qui a changé depuis.
3. Comparer chaque élément à `prototype.md`, aux cartes et à `bible-visuelle.md` :
   - **compatible** : on peut l'ajouter ;
   - **contradiction** : il heurte un élément fixé ou une carte ;
   - **demande de changement** : il veut modifier un élément fixé.
4. Montrer à Wesley une **page de vote** : chaque élément, coché « ajouter » par défaut s'il est compatible.
   Pour chaque contradiction, 2 ou 3 façons de concilier, avec une recommandation.
5. Après le « ok » de Wesley (et de Greg pour ce qui touche ses idées) : mettre à jour `prototype.md`, donner un code
   à chaque nouvel élément, monter le numéro de version, ajouter une ligne au journal des versions.
6. Si un apport touche une image (un lieu à dessiner, un détail visible), mettre à jour `bible-visuelle.md`.
7. Dire à Wesley d'envoyer la nouvelle version de `prototype.md` à Greg.

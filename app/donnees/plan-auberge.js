/* Sk'AI_Land — le plan de combat de l'auberge, calé sur images/plan-auberge.webp (docs/jdr/visuels/essais/2026-12-04-plan-auberge-v2.png).
   Cases de 1,5 m. Origine et taille d'une case en fraction de l'image (largeur, hauteur).
   Une ligne de texte par rangée de cases, de haut en bas ; une lettre par case, de gauche à droite.
   Règles du décor : docs/jdr/regles/adaptation-monde.md, partie 3. */
(function (racine) {
  const PLAN = {
    nom: "L'auberge du port",
    image: 'images/plan-auberge.webp',
    origine: [0.0868, 0.0978],
    taille: [0.05326, 0.09458],
    colonnes: 16,
    lignes: 8,
    cases: [
      '#HHHHHHHHHHHHHHH',   // 0 : la galerie, en hauteur (on n'y monte que par l'escalier)
      '##T.#T#KT#E.####',   // 1 : la seconde salle sous les arches, piliers, porte de la cuisine (K)
      '##...T....E.C.##',   // 2 : la cheminée à gauche, l'escalier (E), le comptoir (C), les étagères
      '##.TT.T.R.E.C.##',   // 3
      '##......R...CCCC',   // 4 : le comptoir en L
      '##......R.T....#',   // 5 : les tonneaux à droite
      '..TT.T..R...T..#',   // 6
      '.......PP...T..#'    // 7 : la porte d'entrée (P), au milieu du mur du bas
    ],
    legende: {
      '.': { nom: 'Sol' },
      'R': { nom: 'Tapis', note: 'tirer le tapis sous un ennemi : Force contre sa Dextérité, il tombe' },
      'K': { nom: 'Porte de la cuisine' },
      'P': { nom: "Porte d'entrée", note: 'le goulet où entrent les brigands' },
      'T': { nom: 'Table', difficile: true, abri: 2, note: 'abri partiel (+2 CA) ; la renverser : abri supérieur (+5)' },
      'C': { nom: 'Comptoir', difficile: true, abri: 5, note: 'abri supérieur (+5 CA) pour qui est derrière' },
      'H': { nom: 'Galerie', hauteur: true, note: "tirer d'en haut vers la salle : pas de malus" },
      'E': { nom: 'Escalier', escalier: true, note: "une case de large : un seul héros peut le tenir" },
      '#': { nom: 'Mur, cheminée, pilier, tonneaux ou étagères', bloque: true }
    },
    sorties: [[7, 7], [8, 7]],   // la porte d'entrée : par où fuient les brigands
    departs: {
      heros: [[11, 5], [11, 4], [13, 5], [9, 4]],
      brigands: [[7, 7], [8, 7], [6, 7], [9, 7], [8, 6]]
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PLAN;
  else racine.PlanAuberge = PLAN;
})(typeof window !== 'undefined' ? window : this);

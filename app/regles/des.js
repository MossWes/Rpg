/* Sk'AI_Land — les tests au dé en 5 paliers (règle maison, docs/jdr/regles/adaptation-monde.md, partie 6).
   JS pur : utilisable dans la page (window.Des) et dans Node (require). */
(function (racine) {
  'use strict';

  const MAITRISE = 2;
  /* Observer, chercher ou se souvenir : en cas d'échec simple, on ne sait pas qu'on a manqué quelque chose. */
  const OBSERVATION = ['perception', 'investigation', 'intuition', 'histoire', 'arcanes', 'nature', 'religion'];

  const NOMS = {
    critique: 'Réussite critique', reussite: 'Réussite', presque: 'Presque',
    echec: 'Échec', fumble: 'Échec critique'
  };

  /* Un d20, avec un tirage injectable pour les tests (rng renvoie un nombre dans [0, 1[). */
  function d20(rng) { return 1 + Math.floor((rng || Math.random)() * 20); }

  /* La marge du « presque » : 3, 5 avec la maîtrise, 7 avec l'Expertise. */
  function marge(competence) {
    if (competence && competence.expertise) return 3 + 2 * MAITRISE;
    if (competence && competence.maitrise) return 3 + MAITRISE;
    return 3;
  }

  /* Résout un test : competence = { id, bonus, maitrise, expertise } (fiche calculée), dd = difficulté. */
  function resoudre(competence, dd, de) {
    const bonus = competence.bonus;
    const total = de + bonus;
    const m = marge(competence);
    let palier;
    if (de === 20) palier = 'critique';
    else if (de === 1) palier = 'fumble';
    else if (total >= dd) palier = 'reussite';
    else if (dd - total <= m) palier = 'presque';
    else palier = 'echec';
    const observation = OBSERVATION.includes(competence.id);
    return {
      competence: competence.id, de, bonus, total, dd, marge: m, palier, observation,
      /* Ce que le joueur voit : un échec simple d'observation ne dit pas son nom. */
      affiche: palier === 'echec' && observation ? '' : NOMS[palier]
    };
  }

  const API = { MAITRISE, OBSERVATION, NOMS, d20, marge, resoudre };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Des = API;
})(typeof window !== 'undefined' ? window : this);

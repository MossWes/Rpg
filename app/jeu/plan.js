/* Sk'AI_Land — étape 4 : le plan de combat, les cases atteignables et les chemins.
   JS pur : utilisable dans la page (window.Plan) et dans Node (require).
   Règles : 1 case = 1,5 m ; une diagonale coûte 1 case comme une ligne droite (règle de la grille du SRD) ;
   une case difficile (table, comptoir) coûte double ; on ne coupe pas le coin d'un mur ;
   la galerie (en hauteur) ne se rejoint que par l'escalier, qui se prend dans le sens de la marche. */
(function (racine) {
  'use strict';

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const k = (x, y) => x + ',' + y;

  function lettre(plan, x, y) {
    if (x < 0 || y < 0 || x >= plan.colonnes || y >= plan.lignes) return '#';
    return plan.cases[y][x] || '#';
  }
  function info(plan, x, y) { return plan.legende[lettre(plan, x, y)] || { bloque: true }; }
  const bloque = (plan, x, y) => !!info(plan, x, y).bloque;

  /* Peut-on faire un pas de (x, y) vers (x + dx, y + dy) ? */
  function pasPermis(plan, x, y, dx, dy) {
    const nx = x + dx, ny = y + dy;
    if (bloque(plan, nx, ny)) return false;
    if (dx && dy && (bloque(plan, x + dx, y) || bloque(plan, x, y + dy))) return false; // pas de coin coupé
    const a = info(plan, x, y), b = info(plan, nx, ny);
    if ((a.escalier || b.escalier) && dx !== 0) return false;                       // l'escalier se prend droit
    if (a.hauteur && !b.hauteur && !b.escalier) return false;                        // pas de saut de la galerie
    if (b.hauteur && !a.hauteur && !a.escalier) return false;
    return true;
  }

  function coutCase(plan, x, y) { return info(plan, x, y).difficile ? 2 : 1; }

  /* Exploration à coût croissant (Dijkstra) : toutes les cases où l'on peut passer, alliés compris. */
  function explorer(plan, depart, cases, occ) {
    const res = new Map([[k(depart[0], depart[1]), { x: depart[0], y: depart[1], cout: 0, prec: null }]]);
    const file = [[0, depart[0], depart[1]]];
    while (file.length) {
      file.sort((a, b) => a[0] - b[0]);
      const [c, x, y] = file.shift();
      if (c > res.get(k(x, y)).cout) continue;
      for (const [dx, dy] of DIRS) {
        if (!pasPermis(plan, x, y, dx, dy)) continue;
        const nx = x + dx, ny = y + dy, nk = k(nx, ny);
        if (occ[nk] === 'ennemi') continue;
        const nc = c + coutCase(plan, nx, ny);
        if (nc > cases) continue;
        const deja = res.get(nk);
        if (deja && deja.cout <= nc) continue;
        res.set(nk, { x: nx, y: ny, cout: nc, prec: k(x, y) });
        file.push([nc, nx, ny]);
      }
    }
    return res;
  }

  /* Les cases où l'on peut finir son déplacement avec `cases` de mouvement.
     occupees : { "x,y": "allie" | "ennemi" } ; on traverse un allié, pas un ennemi ; on ne s'arrête sur personne.
     Renvoie une Map "x,y" → { x, y, cout } (la case de départ incluse, coût 0). */
  function atteignables(plan, depart, cases, occupees) {
    const occ = occupees || {}, dk = k(depart[0], depart[1]);
    const res = explorer(plan, depart, cases, occ);
    for (const cle of [...res.keys()]) if (occ[cle] && cle !== dk) res.delete(cle);
    return res;
  }

  /* Le chemin vers une case où l'on peut finir : { cases: [[x, y], …] départ compris, cout }, ou null. */
  function chemin(plan, depart, arrivee, cases, occupees) {
    const occ = occupees || {}, dk = k(depart[0], depart[1]), ak = k(arrivee[0], arrivee[1]);
    const res = explorer(plan, depart, cases, occ);
    if (!res.has(ak) || (occ[ak] && ak !== dk)) return null;
    const out = [];
    for (let c = ak; c; c = res.get(c).prec) out.unshift(c.split(',').map(Number));
    return { cases: out, cout: res.get(ak).cout };
  }

  /* Le centre d'une case, en fraction de l'image du plan. */
  function centre(plan, x, y) {
    return [plan.origine[0] + (x + 0.5) * plan.taille[0], plan.origine[1] + (y + 0.5) * plan.taille[1]];
  }

  /* La case sous un point de l'image (fractions), ou null. */
  function caseSous(plan, fx, fy) {
    const x = Math.floor((fx - plan.origine[0]) / plan.taille[0]);
    const y = Math.floor((fy - plan.origine[1]) / plan.taille[1]);
    if (x < 0 || y < 0 || x >= plan.colonnes || y >= plan.lignes) return null;
    return [x, y];
  }

  /* Les cases depuis la vitesse en mètres (9 m = 6 cases). */
  const casesDeVitesse = m => Math.floor(m / 1.5);

  const API = { lettre, info, pasPermis, atteignables, chemin, centre, caseSous, casesDeVitesse, cle: k };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Plan = API;
})(typeof window !== 'undefined' ? window : this);

// Tests de l'étape 4 (grille de l'auberge, déplacements) : node app/jeu/plan.test.js
const assert = require('assert');
const G = require('./plan.js');
const PLAN = require('../donnees/plan-auberge.js');
let ok = 0;
const test = (nom, f) => { f(); ok++; console.log('✓ ' + nom); };
const has = (m, x, y) => m.has(G.cle(x, y));

test('le plan a 16 × 8 cases, toutes connues de la légende', () => {
  assert.strictEqual(PLAN.cases.length, PLAN.lignes);
  PLAN.cases.forEach(l => { assert.strictEqual(l.length, PLAN.colonnes); [...l].forEach(c => assert.ok(PLAN.legende[c], c)); });
  [...PLAN.departs.heros, ...PLAN.departs.brigands].forEach(([x, y]) => assert.ok(!G.info(PLAN, x, y).bloque && !G.info(PLAN, x, y).hauteur));
});
test('vitesse en cases : 9 m = 6, 7,5 m = 5, 6 m = 4', () => {
  assert.deepStrictEqual([9, 7.5, 6].map(G.casesDeVitesse), [6, 5, 4]);
});
test('sur sol libre, la diagonale coûte 1 : un elfe fait 6 cases en tout sens', () => {
  const m = G.atteignables(PLAN, [6, 5], 6);
  assert.ok(has(m, 0, 7));          // 6 vers la gauche, en diagonale
  assert.strictEqual(m.get(G.cle(4, 5)).cout, 2);
});
test('un nain (5 cases) va moins loin qu\'un elfe (6 cases)', () => {
  const nain = G.atteignables(PLAN, [6, 5], 5), elfe = G.atteignables(PLAN, [6, 5], 6);
  assert.ok(elfe.size > nain.size);
  assert.ok(has(elfe, 0, 7) && !has(nain, 0, 7));
});
test('une table coûte double', () => {
  // (5,6) est une table : depuis (5,5), 1 pas mais coût 2
  const m = G.atteignables(PLAN, [5, 5], 6);
  assert.strictEqual(m.get(G.cle(5, 6)).cout, 2);
  assert.ok(!has(G.atteignables(PLAN, [5, 5], 1), 5, 6));
});
test('murs, cheminée et tonneaux bloquent', () => {
  const m = G.atteignables(PLAN, [2, 5], 6);
  assert.ok(!has(m, 1, 5) && !has(m, 0, 3));
  assert.ok(!has(G.atteignables(PLAN, [14, 6], 6), 15, 6));
});
test('la galerie ne se rejoint que par l\'escalier', () => {
  const m = G.atteignables(PLAN, [10, 4], 6);
  assert.ok(has(m, 10, 3) && has(m, 10, 1) && has(m, 10, 0));
  assert.strictEqual(m.get(G.cle(10, 0)).cout, 4);
  assert.ok(has(m, 9, 0) && has(m, 11, 0));            // la galerie, par le palier
  assert.ok(!has(G.atteignables(PLAN, [3, 1], 6), 3, 0)); // pas de la salle du bas à la galerie
  const p = G.chemin(PLAN, [10, 4], [8, 0], 6);
  assert.deepStrictEqual(p.cases, [[10, 4], [10, 3], [10, 2], [10, 1], [10, 0], [9, 0], [8, 0]]);
});
test('l\'escalier se prend droit, pas par le côté', () => {
  assert.strictEqual(G.pasPermis(PLAN, 9, 2, 1, 0), false);
  assert.strictEqual(G.pasPermis(PLAN, 11, 3, -1, 0), false);
  assert.strictEqual(G.pasPermis(PLAN, 9, 4, 1, -1), false);
});
test('pas de coin coupé contre un mur', () => {
  // de (13,3) vers (14,4), le comptoir : (14,3) est une étagère, on ne passe pas en diagonale
  assert.strictEqual(G.pasPermis(PLAN, 13, 3, 1, 1), false);
  assert.strictEqual(G.pasPermis(PLAN, 13, 3, 0, 1), true);
});
test('on traverse un allié, pas un ennemi, et on ne s\'arrête sur personne', () => {
  const occ = { '7,5': 'allie', '7,6': 'ennemi' };
  const m = G.atteignables(PLAN, [6, 5], 2, occ);
  assert.ok(!has(m, 7, 5) && !has(m, 7, 6));
  assert.ok(has(m, 8, 5));
  const ferme = { '5,4': 'ennemi', '6,4': 'ennemi', '7,4': 'ennemi', '5,5': 'ennemi', '7,5': 'ennemi', '5,6': 'ennemi', '6,6': 'ennemi', '7,6': 'ennemi' };
  assert.strictEqual(G.atteignables(PLAN, [6, 5], 6, ferme).size, 1);
});
test('le chemin suit le coût le plus bas et respecte la vitesse', () => {
  const p = G.chemin(PLAN, [11, 5], [8, 7], 6);
  assert.strictEqual(p.cout, 3);
  assert.strictEqual(G.chemin(PLAN, [11, 5], [0, 7], 6), null);
});
test('centre et case sous le doigt se répondent', () => {
  const [fx, fy] = G.centre(PLAN, 7, 3);
  assert.deepStrictEqual(G.caseSous(PLAN, fx, fy), [7, 3]);
  assert.strictEqual(G.caseSous(PLAN, 0.01, 0.01), null);
});
console.log(`\n${ok} tests réussis`);

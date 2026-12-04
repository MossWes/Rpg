// Tests du moteur de règles : node app/regles/regles.test.js
const assert = require('assert');
const R = require('./regles.js');
let ok = 0;
const test = (nom, f) => { f(); ok++; console.log('✓ ' + nom); };

// L'héroïne d'exemple (regles-prototype.md, partie 10)
const heroine = {
  nom: 'L\'archère', peuple: 'demielfe', classe: 'rodeur', historique: 'artisan',
  base: { dex: 15, sag: 14, con: 13, for: 12, int: 10, cha: 8 }, bonusLibres: ['dex', 'sag'],
  competencesClasse: ['discretion', 'perception', 'survie'], competencesLibres: ['intuition', 'athletisme'],
  ennemis: ['humain', 'demiorc']
};

test('l\'héroïne est valide', () => assert.deepStrictEqual(R.verifier(heroine), []));
test('l\'héroïne sort à l\'identique de la fiche d\'exemple', () => {
  const f = R.calculer(heroine);
  assert.deepStrictEqual(f.valeurs, { for: 12, dex: 16, con: 13, int: 10, sag: 15, cha: 10 });
  assert.strictEqual(f.pv, 11);
  assert.strictEqual(f.ca, 14);
  assert.strictEqual(f.initiative, 3);
  assert.strictEqual(f.vitesse, 9);
  assert.strictEqual(f.cases, 6);
  assert.strictEqual(f.perceptionPassive, 14);
  assert.strictEqual(f.attaques.find(a => a.id === 'arclong').texte, '+5 pour toucher, 1d8 +3');
  assert.strictEqual(f.attaques.find(a => a.id === 'epeecourte').texte, '+5 pour toucher, 1d6 +3');
});

test('modificateurs', () => {
  assert.deepStrictEqual([8, 9, 10, 11, 12, 15, 16, 18].map(R.mod), [-1, -1, 0, 0, 1, 2, 3, 4]);
});

test('répartition invalide refusée', () => {
  const h = { ...heroine, base: { ...heroine.base, cha: 15 } };
  assert.ok(R.verifier(h).some(p => p.includes('15, 14, 13')));
});

test('doublon peuple / historique : une compétence libre en plus', () => {
  const acq = R.competencesAcquises({ peuple: 'demiorc', historique: 'garde' });
  assert.deepStrictEqual(acq.fixes.sort(), ['athletisme', 'intimidation']);
  assert.strictEqual(acq.libres, 1);
});

test('nain guerrier : chiffres exacts', () => {
  // conseil guerrier : for 15, con 14, dex 13, sag 12, cha 10, int 8 ; nain con +2, sag +1
  const h = { nom: 'Borin', peuple: 'nain', classe: 'guerrier', historique: 'garde', style: 'defense',
    base: R.repartitionConseillee('guerrier'), competencesClasse: ['perception', 'survie'], competencesLibres: [] };
  const f = R.calculer(h);
  assert.strictEqual(f.valeurs.con, 16);
  assert.strictEqual(f.pv, 10 + 3 + 1);
  assert.strictEqual(f.ca, 16 + 2 + 1);
  assert.strictEqual(f.vitesse, 7.5);
  assert.strictEqual(f.attaques[0].texte, '+4 pour toucher, 1d8 +2');
});

test('clerc : un seul sort préparé refusé quand il en faut 3', () => {
  const h = { nom: 'Ilda', peuple: 'humain', classe: 'clerc', historique: 'acolyte',
    base: R.repartitionConseillee('clerc'), competencesClasse: ['medecine', 'persuasion'], competencesLibres: [],
    sorts: ['motdeguerison'] };
  assert.strictEqual(R.nbSortsClerc(h), 3);
  assert.ok(R.verifier(h).some(p => p.includes('Prépare 3')));
});

test('clerc nain : DD des sorts', () => {
  const h = { nom: 'Ilda', peuple: 'nain', classe: 'clerc', historique: 'acolyte',
    base: R.repartitionConseillee('clerc'), competencesClasse: ['medecine', 'persuasion'], competencesLibres: [],
    sorts: ['motdeguerison', 'bouclierfoi', 'rayontracant'] };
  // Sag 15 + 1 = 16 → +3 → 4 sorts, plafonné aux 3 proposés
  const pb = R.verifier(h);
  assert.deepStrictEqual(pb, [], pb.join(' | '));
  const f = R.calculer(h);
  assert.strictEqual(f.sorts.dd, 13);
  assert.strictEqual(f.sorts.prepares.length, 5);
});

test('roublard halfelin : expertise et finesse', () => {
  const h = { nom: 'Pip', peuple: 'halfelin', classe: 'roublard', historique: 'rues',
    base: R.repartitionConseillee('roublard'),
    competencesClasse: ['acrobaties', 'perception', 'tromperie', 'investigation'], competencesLibres: [],
    expertise: ['discretion', 'perception'] };
  assert.deepStrictEqual(R.verifier(h), []);
  const f = R.calculer(h);
  assert.strictEqual(f.valeurs.dex, 17);
  assert.strictEqual(f.competences.find(c => c.id === 'discretion').bonus, 3 + 4);
  assert.strictEqual(f.attaques.find(a => a.id === 'rapiere').texte, '+5 pour toucher, 1d8 +3');
  assert.strictEqual(f.vitesse, 7.5);
});

test('cotte de mailles sans Force 13 : vitesse −3 m', () => {
  const h = { nom: 'Ser', peuple: 'elfe', classe: 'clerc', historique: 'acolyte',
    base: { sag: 15, con: 14, dex: 13, cha: 12, int: 10, for: 8 }, competencesClasse: ['medecine', 'religion'],
    competencesLibres: ['histoire'], sorts: ['motdeguerison', 'bouclierfoi', 'rayontracant'] };
  const f = R.calculer(h);
  assert.strictEqual(f.vitesse, 6);
  assert.ok(f.alertes.length === 2);
});

console.log(`\n${ok} tests réussis`);

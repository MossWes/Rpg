// Tests de l'étape 3 (dés en 5 paliers, temps, contrat avec l'IA) : node app/jeu/partie.test.js
const assert = require('assert');
const D = require('../regles/des.js');
const P = require('./partie.js');
const R = require('../regles/regles.js');
let ok = 0;
const test = (nom, f) => { f(); ok++; console.log('✓ ' + nom); };

/* ---------- les dés ---------- */
const perception = { id: 'perception', bonus: 4, maitrise: true };
test('exemple du document : Perception +4 maîtrisée, DD 15', () => {
  assert.strictEqual(D.resoudre(perception, 15, 12).palier, 'reussite');   // 16
  assert.strictEqual(D.resoudre(perception, 15, 8).palier, 'presque');     // 12 : 3 sous le DD, marge 5
  assert.strictEqual(D.resoudre(perception, 15, 4).palier, 'echec');       // 8
  assert.strictEqual(D.resoudre(perception, 15, 1).palier, 'fumble');
});
test('20 et 1 naturels l\'emportent sur le total', () => {
  assert.strictEqual(D.resoudre({ id: 'athletisme', bonus: -1 }, 25, 20).palier, 'critique');
  assert.strictEqual(D.resoudre({ id: 'athletisme', bonus: 9 }, 5, 1).palier, 'fumble');
});
test('marge du presque : 3, 5 maîtrisé, 7 expertise', () => {
  assert.strictEqual(D.marge({}), 3);
  assert.strictEqual(D.marge({ maitrise: true }), 5);
  assert.strictEqual(D.marge({ maitrise: true, expertise: true }), 7);
});
test('l\'échec d\'observation ne dit pas son nom', () => {
  assert.strictEqual(D.resoudre(perception, 15, 4).affiche, '');
  assert.strictEqual(D.resoudre({ id: 'athletisme', bonus: 0 }, 15, 4).affiche, 'Échec');
});
test('d20 entre 1 et 20', () => {
  assert.strictEqual(D.d20(() => 0), 1);
  assert.strictEqual(D.d20(() => 0.9999), 20);
});
// 11 + 0 = 11, DD 15 : 4 sous le DD, marge 3
test('presque hors marge = échec', () => assert.strictEqual(D.resoudre({ id: 'persuasion', bonus: 0 }, 15, 11).palier, 'echec'));

/* ---------- le temps ---------- */
test('la soirée a 3 actions ; aborder quelqu\'un coûte 1, la suite est gratuite 3 fois', () => {
  const e = P.creer({ moment: 'soiree' });
  assert.strictEqual(P.moment(e).id, 'soiree');
  assert.strictEqual(e.actions, 3);
  assert.deepStrictEqual(P.depenser(e, 'nouvelle', "L'aubergiste"), { cout: 1, type: 'nouvelle', momentFini: false });
  for (let i = 0; i < 3; i++) assert.strictEqual(P.depenser(e, 'suite', 'aubergiste').cout, 0);
  assert.strictEqual(P.depenser(e, 'suite', 'aubergiste').cout, 1, '4e échange = nouvelle scène');
  assert.strictEqual(e.actions, 1);
});
test('une suite avec une autre personne est une nouvelle scène', () => {
  const e = P.creer();
  P.depenser(e, 'nouvelle', 'aubergiste');
  assert.strictEqual(P.depenser(e, 'suite', 'homme encapuchonné').type, 'nouvelle');
});
test('regarder autour : gratuit une fois de suite, pas deux', () => {
  const e = P.creer();
  assert.strictEqual(P.depenser(e, 'gratuit').cout, 0);
  assert.strictEqual(P.depenser(e, 'gratuit').cout, 1);
});
test('la dernière action finit le moment ; la soirée déclenche les brigands', () => {
  const e = P.creer();
  P.depenser(e, 'nouvelle'); P.depenser(e, 'nouvelle');
  assert.strictEqual(P.depenser(e, 'nouvelle').momentFini, true);
  assert.strictEqual(e.fin, 'moment');
  assert.strictEqual(P.passer(e).declencheur, true);
  assert.strictEqual(e.fin, 'declencheur');
});
test('hors prototype : matin → après-midi → soirée → nuit → matin du jour 2 avec repos', () => {
  const e = P.creer({ moment: 'matin' });
  P.passer(e); assert.strictEqual(P.moment(e).id, 'apres-midi');
  P.passer(e); assert.strictEqual(P.moment(e).id, 'soiree');
  P.passer(e, { prototype: false }); assert.strictEqual(P.moment(e).id, 'nuit');
  const r = P.passer(e);
  assert.deepStrictEqual([e.jour, P.moment(e).id, r.repos, e.actions], [2, 'matin', true, 3]);
  P.passer(e); P.passer(e); P.passer(e, { prototype: false });
  assert.strictEqual(P.passer(e, { veille: true }).repos, false);
});
test('l\'image suit le lieu et le moment', () => {
  const e = P.creer();
  assert.strictEqual(P.image(e), 'auberge-soiree');
  e.lieu = 'rue'; assert.strictEqual(P.image(e), 'rue-soir');
  e.moment = 3; assert.strictEqual(P.image(e), 'rue-nuit');
});

/* ---------- le contrat avec l'IA ---------- */
const COMPS = Object.keys(R.COMPETENCES);
test('une bonne réponse passe et se nettoie', () => {
  const v = P.valider({
    recit: 'La salle est pleine.', test: { competence: 'perception', dd: 13 },
    scene: { type: 'suite', avec: 'aubergiste', lieu: 'auberge' },
    choix: [{ texte: 'Écouter', risque: 'faible', scene: 'gratuit', test: null },
            { texte: 'Fouiller la galerie', risque: 'élevé', scene: 'nouvelle', test: { competence: 'Investigation', dd: 40 } },
            'Partir'],
    pnj: [{ nom: 'Un marin borgne', statut: 'hostile', souvenir: 'le héros l\'a bousculé' }], fait: 'Arrivée.'
  }, COMPS, 'recit');
  assert.ok(v.ok, v.erreurs.join());
  assert.strictEqual(v.rep.test, null, 'test ignoré hors réponse à un texte libre');
  assert.strictEqual(v.rep.choix[1].risque, 'eleve');
  assert.deepStrictEqual(v.rep.choix[1].test, { competence: 'investigation', dd: 25 });
  assert.strictEqual(v.rep.choix[2].texte, 'Partir');
  assert.strictEqual(v.rep.pnj[0].cle, 'marin-borgne');
});
test('réponses refusées : pas un objet, récit vide, aucun choix', () => {
  assert.strictEqual(P.valider('texte', COMPS).ok, false);
  assert.strictEqual(P.valider({ recit: '', choix: ['a'] }, COMPS).ok, false);
  assert.strictEqual(P.valider({ recit: 'x', choix: [] }, COMPS, 'recit').ok, false);
  assert.strictEqual(P.valider({ recit: 'x', choix: [], test: { competence: 'perception', dd: 12 } }, COMPS, 'test').ok, true);
});
test('compétence inconnue = pas de test', () => {
  const v = P.valider({ recit: 'x', choix: ['a'], test: { competence: 'pilotage', dd: 12 } }, COMPS, 'test');
  assert.strictEqual(v.rep.test, null);
});
test('noter range le carnet, les souvenirs et les inventés', () => {
  const e = P.creer();
  const v = P.valider({ recit: 'r', choix: ['a', 'b', 'c'], fait: 'Le héros a parlé à l\'aubergiste.',
    pnj: [{ cle: 'aubergiste', nom: "L'aubergiste", statut: 'allie', souvenir: 'promesse de payer demain' },
          { nom: 'Le marin borgne', statut: 'neutre' }] }, COMPS, 'recit');
  P.noter(e, 'Parler', v.rep, null);
  assert.strictEqual(e.pnjs.aubergiste.statut, 'allie');
  assert.deepStrictEqual(e.pnjs.aubergiste.souvenirs, ['tour 1 : promesse de payer demain']);
  assert.strictEqual(e.pnjs['marin-borgne'].invente, true);
  assert.strictEqual(e.faits.length, 1);
  assert.strictEqual(e.choix.length, 3);
});
test('le prompt contient le héros, le moment, les paliers et la tâche', () => {
  const h = { nom: 'Borin', peuple: 'nain', classe: 'guerrier', historique: 'garde', style: 'defense',
    base: R.repartitionConseillee('guerrier'), competencesClasse: ['perception', 'survie'], competencesLibres: [] };
  const e = P.creer();
  const p = P.prompt(e, R.calculer(h), { type: 'resultat', texte: 'Fouiller', resultat: D.resoudre({ id: 'perception', bonus: 3, maitrise: true }, 13, 8) }, COMPS);
  ['Borin', 'soirée', 'Actions restantes ce moment-ci : 3', 'palier PRESQUE', 'JSON', 'NOMS À NE PAS INVENTER'].forEach(s =>
    assert.ok(p.includes(s), 'manque : ' + s));
  const deux = P.prompt(e, [R.calculer(h), R.calculer({ ...h, nom: 'Ilda' })], { type: 'choix', texte: 'Fouiller', par: 'Ilda' }, COMPS);
  ['LES HÉROS (2 joueurs', 'Borin', 'Ilda', 'le joueur de Ilda a choisi'].forEach(x => assert.ok(deux.includes(x), 'manque : ' + x));
  const d = P.prompt(e, R.calculer(h), { type: 'declencheur', joueurs: 1 }, COMPS);
  assert.ok(d.includes('2 bandits'));
});

/* ---------- étape 7 : la fin de soirée ---------- */
test('après la bagarre : la nuit, 3 actions, puis la soirée finit', () => {
  const e = P.creer();
  e.fin = 'declencheur'; e.brigands = true; e.actions = 0;
  P.apresCombat(e, 'victoire');
  assert.strictEqual(P.moment(e).id, 'nuit');
  assert.strictEqual(e.actions, 3); assert.strictEqual(e.fin, null); assert.strictEqual(e.combat, 'victoire');
  assert.strictEqual(P.image(e), 'auberge-nuit');
  e.actions = 0; e.fin = 'moment';
  const r = P.passer(e);
  assert.ok(r.finScene); assert.strictEqual(e.fin, 'scene'); assert.strictEqual(e.jour, 1);
  const f = P.creer({ moment: 'nuit' });   // sans bagarre, la nuit mène au jour suivant
  assert.ok(P.passer(f).nouveauJour);
});
test('le résumé roulant : 10 lignes au plus, gardé dans l\'état', () => {
  const e = P.creer();
  const v = P.valider({ recit: 'La nuit tombe.', choix: ['Dormir', 'Veiller', 'Fouiller'], resume: Array.from({ length: 14 }, (_, i) => 'ligne ' + i) }, COMPS, 'recit');
  assert.ok(v.ok); assert.strictEqual(v.rep.resume.length, 10);
  P.noter(e, null, v.rep, null);
  assert.strictEqual(e.resume.length, 10);
  const sans = P.valider({ recit: 'Encore.', choix: ['A', 'B', 'C'] }, COMPS, 'recit');
  P.noter(e, null, sans.rep, null);
  assert.strictEqual(e.resume.length, 10, 'une réponse sans résumé garde l\'ancien');
});
test('la finale se passe de choix', () => {
  assert.ok(P.valider({ recit: 'Le calme revient.', choix: [] }, COMPS, 'fin').ok);
  assert.ok(!P.valider({ recit: 'Le calme revient.', choix: [] }, COMPS, 'recit').ok);
  assert.deepStrictEqual(P.valider({ recit: 'Fin.', choix: ['A', 'B', 'C'] }, COMPS, 'fin').rep.choix, []);
});
test('épilogue : l\'IA n\'invente pas l\'indice tant qu\'il n\'est pas écrit', () => {
  const h = { nom: 'Borin', peuple: 'nain', classe: 'guerrier', historique: 'garde', style: 'defense',
    base: R.repartitionConseillee('guerrier'), competencesClasse: ['perception', 'survie'], competencesLibres: [] };
  const e = P.creer(); P.apresCombat(e, 'victoire');
  const p = P.prompt(e, R.calculer(h), { type: 'epilogue', bilan: 'Bandit 1 hors de combat', recit: 'Le dernier bandit s\'effondre.' }, COMPS);
  ['VICTOIRE', 'Bandit 1 hors de combat', 'Ne la répète pas', 'N\'invente ni l\'un ni l\'autre', '"resume"', 'nuit'].forEach(s => assert.ok(p.includes(s), 'manque : ' + s));
  assert.ok(!p.includes('CE QUI SE PRÉPARE'), 'plus de secret sur les brigands après la bagarre');
  P.SCENARIO.indice = 'INDICE DE TEST';
  assert.ok(P.prompt(e, R.calculer(h), { type: 'choix', texte: 'Fouiller' }, COMPS).includes('INDICE DE TEST'));
  P.SCENARIO.indice = null;
  assert.ok(P.prompt(e, R.calculer(h), { type: 'finale' }, COMPS).includes('"choix" : []'));
});

console.log(`\n${ok} tests réussis`);

// Tests de l'étape 5 (le combat sur le plan) : node app/jeu/combat.test.js
const assert = require('assert');
const C = require('./combat.js');
const R = require('../regles/regles.js');
const PLAN = require('../donnees/plan-auberge.js');
let ok = 0;
const test = (nom, f) => { f(); ok++; console.log('✓ ' + nom); };

/* Des dés pipés : chaque paire [faces, valeur] donne le prochain tirage ; ensuite, la moitié. */
const pipe = (...p) => { let i = 0; return () => { const x = p[i++]; return x ? (x[1] - 0.5) / x[0] : 0.5; }; };
/* Un hasard reproductible pour les combats simulés. */
const graine = s => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };

const archere = { id: 'exemple', nom: "L'archère", peuple: 'demielfe', classe: 'rodeur', historique: 'marin',
  base: { dex: 15, sag: 14, con: 13, for: 12, int: 10, cha: 8 }, bonusLibres: ['dex', 'sag'],
  competencesClasse: ['discretion', 'survie', 'nature'], competencesLibres: ['intuition', 'persuasion'], ennemis: ['humain', 'demiorc'] };
const pip = { nom: 'Pip', peuple: 'halfelin', classe: 'roublard', historique: 'rues', base: R.repartitionConseillee('roublard'),
  competencesClasse: ['acrobaties', 'perception', 'tromperie', 'investigation'], competencesLibres: [], expertise: ['discretion', 'perception'] };
const borin = { nom: 'Borin', peuple: 'nain', classe: 'guerrier', historique: 'garde', style: 'defense',
  base: R.repartitionConseillee('guerrier'), competencesClasse: ['perception', 'survie'], competencesLibres: [] };
const ilda = { nom: 'Ilda', peuple: 'nain', classe: 'clerc', historique: 'acolyte', base: R.repartitionConseillee('clerc'),
  competencesClasse: ['medecine', 'persuasion'], competencesLibres: [], sorts: ['motdeguerison', 'bouclierfoi', 'rayontracant'] };

/* Un combat solo ; initiative pipée : héros 15, brigands 5 (sauf si précisé). */
function combat(h, opts) {
  const o = opts || {};
  const c = C.creer({ plan: PLAN, heros: [{ id: 'h1', h, fiche: R.calculer(h), pos: o.pos }], brigands: o.brigands },
    pipe([20, o.initH || 15], [20, o.initB || 5]));
  (o.places || []).forEach((p, i) => { c.acteurs.find(a => a.id === 'b' + (i + 1)).pos = p; });
  return c;
}
const A = (c, id) => C.acteur(c, id);

test('solo : 2 bandits (CA 12, 11 PV), le héros joue d\'abord si son initiative est plus haute', () => {
  const c = combat(archere);
  assert.deepStrictEqual(c.acteurs.filter(a => a.camp === 'brigands').map(b => [b.nom, b.ca, b.pv]), [['Bandit 1', 12, 11], ['Bandit 2', 12, 11]]);
  assert.deepStrictEqual(c.ordre, ['h1', 'brigands']);
  assert.deepStrictEqual(C.tour(c), { camp: 'heros', id: 'h1' });
  assert.strictEqual(A(c, 'h1').pv, 11); assert.strictEqual(A(c, 'h1').ca, 14);
  const c2 = combat(archere, { initH: 2, initB: 18 });
  assert.deepStrictEqual(c2.ordre, ['brigands', 'h1']);
});
test('placement avant l\'initiative : à 3 cases au moins des brigands, pas sur une table', () => {
  const c = C.creer({ plan: PLAN, heros: [{ id: 'h1', h: archere, fiche: R.calculer(archere) }], placement: true });
  assert.strictEqual(c.phase, 'placement');
  assert.deepStrictEqual(c.ordre, []);
  assert.strictEqual(C.placer(c, 'h1', [7, 5]), false, 'trop près de la porte');
  assert.strictEqual(C.placer(c, 'h1', [5, 6]), false, 'une table');
  assert.strictEqual(C.placer(c, 'h1', [3, 0]), true, 'la galerie, oui');
  C.commencer(c, pipe([20, 15], [20, 5]));
  assert.deepStrictEqual([c.phase, c.ordre, C.acteur(c, 'h1').pos], [null, ['h1', 'brigands'], [3, 0]]);
  assert.strictEqual(C.placer(c, 'h1', [12, 2]), false, 'plus après l\'initiative');
});
test('à égalité d\'initiative, le héros d\'abord ; le tableau des brigands suit le nombre de joueurs', () => {
  const c = combat(archere, { initH: 4, initB: 6 });   // 4 + 3 = 7 contre 6 + 1 = 7
  assert.deepStrictEqual(c.ordre, ['h1', 'brigands']);
  assert.deepStrictEqual(C.BRIGANDS[3], ['malfrat', 'bandit', 'bandit', 'bandit']);
});
test('arc long : d20 + 5 contre la CA, dégâts 1d8 + 3', () => {
  const c = combat(archere, { places: [[11, 2], [2, 7]] });
  const [ev] = C.attaquer(c, 'h1', 'b1', 'arclong', pipe([20, 7], [8, 4]));
  assert.deepStrictEqual([ev.total, ev.ca, ev.touche, ev.degats], [12, 12, true, 7]);
  assert.strictEqual(A(c, 'b1').pv, 4);
  assert.strictEqual(A(c, 'h1').action, false);
  assert.deepStrictEqual(C.attaquer(c, 'h1', 'b1', 'arclong'), [], 'une seule action par tour');
});
test('20 naturel : critique, dés doublés ; 1 naturel : raté', () => {
  const c = combat(archere, { places: [[11, 2], [2, 7]] });
  const [ev] = C.attaquer(c, 'h1', 'b1', 'arclong', pipe([20, 20], [8, 2], [8, 3]));
  assert.deepStrictEqual([ev.crit, ev.degats], [true, 2 + 3 + 3]);
  const c2 = combat(archere, { places: [[11, 2], [2, 7]] });
  c2.acteurs[1].ca = 1;
  assert.strictEqual(C.attaquer(c2, 'h1', 'b1', 'arclong', pipe([20, 1]))[0].touche, false);
});
test('abri : +2 derrière une table, +5 derrière le comptoir, rien depuis la galerie', () => {
  assert.strictEqual(C.entre(PLAN, [5, 7], [5, 5]).abri, 2);     // la table (5,6) juste devant la cible
  assert.strictEqual(C.entre(PLAN, [11, 5], [8, 5]).abri, 0);    // la table (10,5) est contre le tireur : il tire par-dessus
  assert.strictEqual(C.entre(PLAN, [10, 4], [13, 4]).abri, 5);   // le comptoir (12,4)
  assert.strictEqual(C.entre(PLAN, [5, 0], [5, 4]).abri, 0);     // de la galerie
  const c = combat(archere, { pos: [5, 7], places: [[5, 5], [0, 7]] });
  const t = C.cibles(c, 'h1', 'arclong').find(x => x.id === 'b1');
  assert.deepStrictEqual([t.ca, t.abri], [14, 2]);
});
test('tirer avec un ennemi au contact : désavantage ; l\'épée courte demande le contact', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  assert.strictEqual(C.cibles(c, 'h1', 'arclong').find(x => x.id === 'b1').mode, -1);
  assert.deepStrictEqual(C.cibles(c, 'h1', 'epeecourte').map(x => x.id), ['b1']);
  const [ev] = C.attaquer(c, 'h1', 'b1', 'arclong', pipe([20, 18], [20, 3]));
  assert.deepStrictEqual([ev.jets, ev.de], [[18, 3], 3]);
});
test('pas de corps à corps entre la galerie et la salle', () => {
  assert.strictEqual(C.contact(PLAN, [3, 0], [3, 1]), false);
  assert.strictEqual(C.contact(PLAN, [10, 1], [10, 0]), true);    // en haut de l'escalier
});
test('on assomme (au contact) ou on met hors de combat (à distance) ; à la moitié, les brigands fuient', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  A(c, 'b1').pv = 3;
  const [ev] = C.attaquer(c, 'h1', 'b1', 'epeecourte', pipe([20, 15], [6, 3]));
  assert.strictEqual(ev.horsCombat, 'ko');
  assert.strictEqual(c.fuite, true);
  assert.deepStrictEqual(C.tactiques(c, 'b2').map(t => t.id), ['fuir']);
  const c2 = combat(archere, { places: [[11, 2], [2, 7]] });
  A(c2, 'b1').pv = 3;
  const ev2 = C.attaquer(c2, 'h1', 'b1', 'arclong', pipe([20, 15], [8, 3]))[0];
  assert.deepStrictEqual([ev2.horsCombat, ev2.blesse], ['ko', true], 'personne ne meurt dans la bagarre');
});
test('le brigand en fuite sort par la porte : victoire', () => {
  const c = combat(archere, { pos: [11, 5], places: [[8, 5], [2, 4]] });
  A(c, 'b1').etat = 'ko'; c.fuite = true;
  C.finTour(c);
  assert.deepStrictEqual(C.tour(c), { camp: 'brigands', ids: ['b2'] });
  const r = C.jouerBrigand(c, 'b2', 'frapper', pipe());
  assert.strictEqual(r.tactique, 'fuir', 'en fuite, il ne peut que fuir');
  assert.strictEqual(A(c, 'b2').etat, 'fui');
  assert.strictEqual(c.fin, 'victoire');
  assert.deepStrictEqual(C.bilan(c).enFuite, ['Bandit 2']);
});
test('attaque d\'opportunité en quittant le contact ; pas après Se désengager', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  const m = C.deplacer(c, 'h1', [11, 5], pipe([20, 15], [6, 2]));
  assert.strictEqual(m.evenements.length, 1);
  assert.strictEqual(m.evenements[0].type, 'opportunite');
  assert.strictEqual(A(c, 'h1').pv, 11 - 3);
  assert.strictEqual(A(c, 'b1').reaction, false);
  const c2 = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  C.agir(c2, 'h1', 'desengager');
  assert.strictEqual(C.deplacer(c2, 'h1', [11, 5]).evenements.length, 0);
});
test('on ne traverse pas un brigand ; Foncer double le déplacement', () => {
  const c = combat(archere);
  assert.strictEqual(C.deplacements(c, 'h1').has('7,7'), false);
  assert.strictEqual(A(c, 'h1').reste, 6);
  C.agir(c, 'h1', 'foncer');
  assert.strictEqual(A(c, 'h1').reste, 12);
});
test('les brigands assomment le héros : défaite', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  A(c, 'h1').pv = 2;
  C.finTour(c);
  const r = C.jouerBrigand(c, 'b1', 'frapper', pipe([20, 15], [6, 4]));
  assert.strictEqual(r.evenements[0].horsCombat, 'ko');
  assert.strictEqual(c.fin, 'defaite');
  assert.strictEqual(C.jouerBrigand(c, 'b2', 'tirer'), null, 'plus rien après la fin');
});
test('esquiver : désavantage contre le héros ; l\'aubergiste aide une seule fois', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  C.agir(c, 'h1', 'esquiver');
  C.finTour(c);
  assert.strictEqual(C.cibles(c, 'b1', 'cimeterre')[0].mode, -1);
  C.finTour(c);
  assert.strictEqual(A(c, 'h1').esquive, false, 'l\'esquive tombe à son tour suivant');
  assert.ok(C.aubergiste(c, 'h1'));
  assert.strictEqual(C.cibles(c, 'h1', 'epeecourte')[0].mode, 1);
  assert.strictEqual(C.aubergiste(c, 'h1'), null);
  C.attaquer(c, 'h1', 'b1', 'epeecourte', pipe([20, 2], [20, 2]));
  assert.strictEqual(A(c, 'h1').avantage, 0, 'l\'avantage est consommé');
});
test('rôdeur : seconde arme en action bonus, sans le modificateur aux dégâts', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  C.attaquer(c, 'h1', 'b1', 'epeecourte', pipe([20, 2]));
  assert.ok(C.possibles(c, 'h1').bonusListe.some(b => b.id === 'secondeArme'));
  const ev = C.agir(c, 'h1', 'secondeArme', pipe([20, 15], [6, 4]));
  assert.strictEqual(ev.degats, 4);
});
test('roublard : attaque sournoise avec l\'avantage (caché)', () => {
  const c = combat(pip, { pos: [11, 5], places: [[7, 5], [2, 7]] });
  const ev0 = C.agir(c, 'h1', 'cacher', pipe([20, 10]));
  assert.strictEqual(A(c, 'h1').cache, true, ev0.texte);
  C.finTour(c); C.finTour(c);
  const [ev] = C.attaquer(c, 'h1', 'b1', 'arccourt', pipe([20, 12], [20, 4], [6, 2], [6, 5]));
  assert.deepStrictEqual([ev.mode, ev.touche, ev.sournoise, ev.degats], [1, true, 5, 2 + 3 + 5]);
  assert.strictEqual(A(c, 'h1').cache, false, 'attaquer révèle');
});
test('guerrier : second souffle une fois ; clerc : flamme sacrée et mot de guérison', () => {
  const c = combat(borin);
  A(c, 'h1').pv = 3;
  assert.ok(C.agir(c, 'h1', 'secondSouffle', pipe([10, 6])).texte.includes('+7'));
  C.finTour(c); C.finTour(c);
  assert.strictEqual(C.agir(c, 'h1', 'secondSouffle'), null);
  const k = combat(ilda, { places: [[8, 5], [2, 7]] });
  // sauvegarde de Dex du bandit : 9 + 1 = 10, sous le DD 13
  const [f] = C.attaquer(k, 'h1', 'b1', 'flamme', pipe([20, 9], [8, 5]));
  assert.deepStrictEqual([f.sauvegarde, f.total, f.dd, f.touche, f.degats], [true, 10, 13, true, 5]);
  A(k, 'h1').pv = 4;
  C.agir(k, 'h1', 'motGuerison', pipe([4, 2]));
  assert.strictEqual(A(k, 'h1').pv, 4 + 2 + 3 + 3);
  assert.strictEqual(A(k, 'h1').sorts.emplacements, 1);
});
test('le tour des brigands : tactiques proposées, l\'un fonce, l\'autre tire à l\'abri', () => {
  const c = combat(archere, { initH: 2, initB: 18 });
  const t1 = C.tactiques(c, 'b1').map(t => t.id), t2 = C.tactiques(c, 'b2').map(t => t.id);
  assert.ok(t1.includes('frapper') && t1.includes('tirer'), t1.join());
  assert.strictEqual(C.tactiqueParDefaut(c, 'b1'), 'frapper');
  assert.ok(['abri', 'tirer'].includes(C.tactiqueParDefaut(c, 'b2')));
  const r = C.jouerBrigand(c, 'b1', 'inconnue', pipe([20, 15], [6, 3]));
  assert.strictEqual(r.tactique, 'frapper', 'une tactique inconnue retombe sur le défaut');
  assert.ok(C.contact(PLAN, A(c, 'b1').pos, A(c, 'h1').pos), 'il est au contact après son tour');
});
/* ---------- à plusieurs (étape 6) ---------- */
function duo(opts) {
  const o = opts || {};
  const c = C.creer({ plan: PLAN, heros: [{ id: 'h1', h: archere, fiche: R.calculer(archere) }, { id: 'h2', h: ilda, fiche: R.calculer(ilda) }] },
    pipe([20, o.i1 || 15], [20, o.i2 || 10], [20, o.ib || 3]));
  (o.places || []).forEach((p, i) => { if (p) c.acteurs.find(a => a.id === 'b' + (i + 1)).pos = p; });
  (o.heros || []).forEach((p, i) => { c.acteurs.find(a => a.id === 'h' + (i + 1)).pos = p; });
  return c;
}
test('à deux : 3 bandits, chacun son tour, pas d\'action hors de son tour', () => {
  const c = duo();
  assert.strictEqual(c.acteurs.filter(a => a.camp === 'brigands').length, 3);
  assert.deepStrictEqual(c.ordre, ['h1', 'h2', 'brigands']);
  assert.strictEqual(C.agir(c, 'h2', 'esquiver'), null, 'h2 attend son tour');
  assert.strictEqual(C.deplacer(c, 'h2', [12, 6]), null);
  assert.ok(C.agir(c, 'h1', 'esquiver'));
  C.finTour(c);
  assert.deepStrictEqual(C.tour(c), { camp: 'heros', id: 'h2' });
  assert.ok(C.agir(c, 'h2', 'esquiver'));
});
test('aider : l\'allié a l\'avantage ; soins : le clerc relève un héros à terre', () => {
  const c = duo({ i1: 2, i2: 18, heros: [[9, 4], [8, 4]], places: [[7, 4], [2, 7], [3, 7]] });
  assert.strictEqual(C.tour(c).id, 'h2');
  const p = C.possibles(c, 'h2');
  assert.ok(p.autres.some(x => x.id === 'aider' && x.cible === 'h1'));
  C.agir(c, 'h2', 'aider', pipe(), 'h1');
  assert.strictEqual(C.acteur(c, 'h1').avantage, 1);
  const k = duo({ i1: 2, i2: 18, heros: [[9, 4], [8, 4]] });
  Object.assign(C.acteur(k, 'h1'), { pv: 0, etat: 'ko' });
  assert.ok(C.possibles(k, 'h2').autres.some(x => x.id === 'soins' && x.cible === 'h1' && x.aide === 'le relève'));
  const ev = C.agir(k, 'h2', 'soins', pipe([8, 3]), 'h1');
  assert.deepStrictEqual([C.acteur(k, 'h1').etat, C.acteur(k, 'h1').pv, ev.cible], ['actif', 3 + 3 + 3, 'h1']);
});
test('la défaite seulement quand tous les héros sont à terre ; le tour saute un héros à terre', () => {
  const c = duo({ heros: [[9, 5], [12, 6]], places: [[8, 5], [2, 7], [3, 7]] });
  C.acteur(c, 'h1').pv = 1;
  C.finTour(c); C.finTour(c);
  C.jouerBrigand(c, 'b1', 'frapper', pipe([20, 15], [6, 3]));
  assert.strictEqual(C.acteur(c, 'h1').etat, 'ko');
  assert.strictEqual(c.fin, null, 'Ilda est encore debout');
  C.finTour(c);
  assert.deepStrictEqual(C.tour(c), { camp: 'heros', id: 'h2' }, 'on saute l\'archère');
});
test('le journal se rejoue : un pas par case, un instantané après chaque événement', () => {
  const c = combat(archere, { pos: [9, 5], places: [[8, 5], [2, 7]] });
  const n = c.journal.length;
  C.deplacer(c, 'h1', [11, 5], pipe([20, 2]));
  const evs = c.journal.slice(n);
  assert.deepStrictEqual(evs.map(e => e.type), ['opportunite', 'pas', 'pas']);
  const fin = evs[2].apres.find(x => x[0] === 'h1');
  assert.deepStrictEqual(fin.slice(1, 3), [11, 5]);
  assert.ok(JSON.stringify(c).length < 60000, 'l\'état tient dans un document partagé');
});
test('125 combats simulés (seul et à deux) finissent tous (victoire ou défaite), sans erreur', () => {
  const fins = { victoire: 0, defaite: 0 }, duoFins = { victoire: 0, defaite: 0 };
  for (const [nom, h] of [['archère', archere], ['Pip', pip], ['Borin', borin], ['Ilda', ilda], ['duo', null]]) {
    for (let s = 1; s <= 25; s++) {
      const rng = graine(s * 7919);
      const hs = h ? [{ id: 'h1', h, fiche: R.calculer(h) }] : [{ id: 'h1', h: borin, fiche: R.calculer(borin) }, { id: 'h2', h: pip, fiche: R.calculer(pip) }];
      const c = C.creer({ plan: PLAN, heros: hs }, rng);
      let garde = 0;
      while (!c.fin && garde++ < 200) {
        const t = C.tour(c);
        if (t.camp === 'brigands') t.ids.forEach(id => C.jouerBrigand(c, id, C.tactiqueParDefaut(c, id), rng));
        else {
          // un héros simple : il frappe s'il peut, sinon il va au contact du brigand le plus proche
          const p = C.possibles(c, t.id), att = p.attaques.find(a => a.cibles.length && !a.bloquee);
          if (att) C.attaquer(c, t.id, att.cibles[0].id, att.id, rng);
          else {
            const cible = C.actifs(c, 'brigands')[0];
            const m = [...C.deplacements(c, t.id).values()].sort((a, b) => C.dist([a.x, a.y], cible.pos) - C.dist([b.x, b.y], cible.pos))[0];
            if (m && m.cout) C.deplacer(c, t.id, [m.x, m.y], rng);
            const att2 = C.possibles(c, t.id) && C.possibles(c, t.id).attaques.find(a => a.cibles.length);
            if (att2) C.attaquer(c, t.id, att2.cibles[0].id, att2.id, rng);
          }
          C.finTour(c);
        }
        if (t.camp === 'brigands') C.finTour(c);
      }
      assert.ok(c.fin, `${nom}, graine ${s} : pas fini`);
      if (h) fins[c.fin]++; else duoFins[c.fin]++;
    }
  }
  console.log('   (seul, sur 100 : ' + fins.victoire + ' victoires ; à deux contre 3 bandits, sur 25 : ' + duoFins.victoire + ' victoires)');
});

console.log(`\n${ok} tests réussis`);

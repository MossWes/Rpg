/* Sk'AI_Land — étape 5 : le moteur de combat sur le plan (JS pur, testé : node app/jeu/combat.test.js).
   Règles : docs/jdr/regles/regles-prototype.md parties 7 à 9 (SRD 5.1), docs/jdr/regles/adaptation-monde.md parties 3 et 4.
   - Initiative : d20 + Dex ; les brigands ont une seule initiative de groupe. À égalité, les héros d'abord.
   - Le tour : un déplacement (Plan), une action, une action bonus si une aptitude en donne, une réaction par round.
   - Attaque : d20 + bonus contre la CA (+2 derrière une table, +5 derrière le comptoir) ; 20 = critique (dés doublés), 1 = raté.
   - À distance avec un ennemi au contact, ou au-delà de la portée courte : désavantage.
   - Attaque d'opportunité quand on quitte le contact d'un ennemi (sauf après « Se désengager »).
   - Bagarre d'auberge : on assomme. Au corps à corps, c'est la règle SRD ; à distance, règle maison :
     le brigand tombe blessé, hors de combat (on garde des prisonniers). Les brigands ne tuent personne.
   - Moral : quand la moitié des brigands est hors de combat, les autres fuient vers la porte.
   - L'aubergiste aide une fois par combat : avantage à la prochaine attaque du héros.
   Le hasard passe par rng (Math.random par défaut) : les tests le remplacent par une suite fixe. */
(function (racine) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const G = NODE ? require('./plan.js') : racine.Plan;
  const R = NODE ? require('../regles/regles.js') : racine.Regles;

  /* ---------- les fiches des brigands (SRD : Bandit, Malfrat) ---------- */
  const MONSTRES = {
    bandit: { nom: 'Bandit', ca: 12, pv: 11, cases: 6, dex: 1, perception: 10,
      attaques: [{ id: 'cimeterre', nom: 'Cimeterre', toucher: 3, de: '1d6', degats: 1, melee: true },
                 { id: 'arbalete', nom: 'Arbalète légère', toucher: 3, de: '1d8', degats: 1, portee: [16, 64] }] },
    malfrat: { nom: 'Malfrat', ca: 11, pv: 32, cases: 6, dex: 0, perception: 10, meute: true,
      attaques: [{ id: 'masse', nom: "Masse d'armes", toucher: 4, de: '1d6', degats: 2, melee: true, fois: 2 },
                 { id: 'arbalete', nom: 'Arbalète lourde', toucher: 2, de: '1d10', degats: 0, portee: [20, 80] }] }
  };
  /* Combien de brigands selon le nombre de joueurs (adaptation-monde.md, partie 4). */
  const BRIGANDS = { 1: ['bandit', 'bandit'], 2: ['bandit', 'bandit', 'bandit'],
    3: ['malfrat', 'bandit', 'bandit', 'bandit'], 4: ['malfrat', 'bandit', 'bandit', 'bandit', 'bandit'] };

  /* « 24/96 m » → [16, 64] cases. */
  const portee = t => t ? t.replace(/\s*m$/, '').split('/').map(n => Math.floor(Number(n) / 1.5)) : null;
  const signe = n => (n >= 0 ? '+' : '') + n;

  /* ---------- les dés ---------- */
  const tirer = (rng, f) => 1 + Math.floor(rng() * f);
  function d20(rng, mode) {
    const a = tirer(rng, 20);
    if (!mode) return { de: a, jets: [a] };
    const b = tirer(rng, 20);
    return { de: mode > 0 ? Math.max(a, b) : Math.min(a, b), jets: [a, b] };
  }
  function lancerDes(expr, rng, crit) {
    const [n, f] = expr.split('d').map(Number);
    const jets = [];
    for (let i = 0; i < n * (crit ? 2 : 1); i++) jets.push(tirer(rng, f));
    return { total: jets.reduce((s, v) => s + v, 0), jets };
  }
  const modeDe = (av, des) => (av && !des ? 1 : des && !av ? -1 : 0);

  /* ---------- le héros, depuis sa fiche (regles.js) ---------- */
  function depuisFiche(id, h, f, pos) {
    const attaques = f.attaques.map(a => {
      const arme = R.ARMES[a.id] || {};
      return { id: a.id, nom: a.nom, toucher: a.toucher, de: a.de, degats: a.degats,
        melee: !arme.distance, portee: portee(arme.distance), legere: a.id === 'epeecourte' || a.id === 'dague',
        finesse: !!arme.finesse || !!arme.distance };
    });
    const prep = (f.sorts && f.sorts.prepares) || [];
    const a = { id, nom: f.nom || 'Héros', camp: 'heros', type: 'heros', classe: h.classe,
      pv: f.pv, pvMax: f.pvMax, ca: f.ca, pos: pos.slice(), cases: f.cases, init: f.initiative, dex: f.mods.dex,
      attaques, etat: 'actif',
      discretion: (f.competences.find(c => c.id === 'discretion') || { bonus: f.mods.dex }).bonus,
      discretionDes: /Cotte/.test(f.armure),
      sournoise: h.classe === 'roublard' ? '1d6' : null,
      deuxArmes: h.classe === 'rodeur' || h.classe === 'roublard',
      secondSouffle: h.classe === 'guerrier' };
    if (f.sorts) {
      a.sorts = { dd: f.sorts.dd, attaque: f.sorts.attaque, sag: f.mods.sag, emplacements: f.sorts.emplacements,
        motGuerison: prep.some(s => s.startsWith('Mot de guérison')),
        bouclierFoi: prep.some(s => s.startsWith('Bouclier de la foi')) };
      a.attaques.push({ id: 'flamme', nom: 'Flamme sacrée', sauvegarde: 'dex', dd: f.sorts.dd, de: '1d8', degats: 0, portee: [12, 12], sort: true });
      if (prep.some(s => s.startsWith('Rayon traçant')))
        a.attaques.push({ id: 'rayon', nom: 'Rayon traçant', toucher: f.sorts.attaque, de: '4d6', degats: 0, portee: [24, 24], sort: true, emplacement: true });
    }
    return a;
  }
  function brigand(type, n, pos) {
    const m = MONSTRES[type];
    return { id: 'b' + n, nom: m.nom + ' ' + n, camp: 'brigands', type, pv: m.pv, pvMax: m.pv, ca: m.ca,
      pos: pos.slice(), cases: m.cases, init: m.dex, dex: m.dex, perception: m.perception, meute: !!m.meute,
      attaques: m.attaques.map(x => Object.assign({}, x)), etat: 'actif' };
  }

  /* ---------- créer le combat ---------- */
  /* opts : { plan, heros: [{ id, h, fiche, pos }], brigands: ['bandit', …] (sinon selon le nombre de héros) } */
  function creer(opts, rng) {
    rng = rng || Math.random;
    const plan = opts.plan;
    const heros = opts.heros.map((x, i) => depuisFiche(x.id || 'h' + (i + 1), x.h, x.fiche, x.pos || plan.departs.heros[i]));
    const types = opts.brigands || BRIGANDS[Math.min(4, heros.length)];
    let nb = 0;
    const brigands = types.map((t, i) => brigand(t, ++nb, plan.departs.brigands[i]));
    const c = { v: 1, round: 1, rang: 0, ordre: [], initiatives: {}, acteurs: [...heros, ...brigands],
      journal: [], fin: null, fuite: false, aubergiste: true, phase: opts.placement ? 'placement' : null };
    Object.defineProperty(c, 'plan', { value: plan, writable: true, enumerable: false });
    return c.phase ? c : commencer(c, rng);
  }
  /* Avant l'initiative : le joueur pose sa figurine là où son héros se trouvait (à 3 cases au moins des brigands). */
  function placesLibres(c) {
    const out = [];
    for (let y = 0; y < c.plan.lignes; y++) for (let x = 0; x < c.plan.colonnes; x++) {
      const inf = G.info(c.plan, x, y);
      if (inf.bloque || inf.difficile) continue;
      if (c.acteurs.some(a => a.camp === 'brigands' && dist(a.pos, [x, y]) < 3)) continue;
      out.push([x, y]);
    }
    return out;
  }
  function placer(c, aId, pos) {
    const a = acteur(c, aId);
    if (c.phase !== 'placement' || !a || a.camp !== 'heros') return false;
    if (!placesLibres(c).some(q => q[0] === pos[0] && q[1] === pos[1])) return false;
    if (c.acteurs.some(x => x !== a && x.pos[0] === pos[0] && x.pos[1] === pos[1])) return false;
    a.pos = pos.slice();
    return true;
  }
  function commencer(c, rng) {
    rng = rng || Math.random;
    c.phase = null;
    const heros = c.acteurs.filter(a => a.camp === 'heros'), brigands = c.acteurs.filter(a => a.camp === 'brigands');
    heros.forEach(h => { const d = d20(rng); c.initiatives[h.id] = { de: d.de, total: d.de + h.init }; });
    const db = d20(rng); c.initiatives.brigands = { de: db.de, total: db.de + Math.max(...brigands.map(b => b.init)) };
    c.ordre = Object.keys(c.initiatives).sort((a, b) => (c.initiatives[b].total - c.initiatives[a].total)
      || ((a === 'brigands') - (b === 'brigands')));
    noter(c, { type: 'initiative', texte: 'Initiative : ' + c.ordre.map(k => `${k === 'brigands' ? 'les brigands' : acteur(c, k).nom} ${c.initiatives[k].total}`).join(', ') + '.' });
    c.acteurs.forEach(a => Object.assign(a, { reste: a.cases, action: true, bonus: true, reaction: true }));
    debutTour(c);
    return c;
  }
  /* Après un JSON.parse (sauvegarde) : rebrancher le plan. */
  function reprendre(obj, plan) { Object.defineProperty(obj, 'plan', { value: plan, writable: true, enumerable: false }); return obj; }

  const acteur = (c, id) => c.acteurs.find(a => a.id === id);
  const actifs = (c, camp) => c.acteurs.filter(a => a.camp === camp && a.etat === 'actif');
  const ennemis = (c, a) => actifs(c, a.camp === 'heros' ? 'brigands' : 'heros');
  /* Chaque événement garde un instantané des figurines (id, x, y, état, PV) : l'écran peut rejouer le combat pas à pas,
     chez l'hôte comme chez les autres joueurs. */
  function noter(c, ev) {
    ev.round = c.round;
    ev.apres = c.acteurs.map(a => [a.id, a.pos[0], a.pos[1], a.etat, a.pv]);
    c.journal.push(ev);
    return ev;
  }
  /* Un héros n'agit qu'à son tour (les brigands, eux, sont joués par l'hôte). */
  function sonTour(c, a) {
    if (!a || a.etat !== 'actif' || c.fin || c.phase) return false;
    if (a.camp !== 'heros') return true;
    const t = tour(c);
    return t.camp === 'heros' && t.id === a.id;
  }

  /* À qui le tour : { camp: 'heros', id } ou { camp: 'brigands', ids: [...] }. */
  function tour(c) {
    const k = c.ordre[c.rang];
    if (k === 'brigands') return { camp: 'brigands', ids: actifs(c, 'brigands').map(b => b.id) };
    return { camp: 'heros', id: k };
  }
  function debutTour(c) {
    const t = tour(c);
    const qui = t.camp === 'brigands' ? t.ids.map(id => acteur(c, id)) : [acteur(c, t.id)];
    qui.forEach(a => Object.assign(a, { reste: a.cases, action: true, bonus: true, reaction: true,
      esquive: false, desengage: false, sournoiseFaite: false, attaqueLegere: false, foncer: false }));
    // la réaction revient au début de son propre tour ; les autres la gardent jusque-là
  }
  function finTour(c) {
    if (c.fin) return c;
    for (let n = 0; n < c.ordre.length; n++) {
      c.rang++;
      if (c.rang >= c.ordre.length) { c.rang = 0; c.round++; }
      const t = tour(c);
      if (t.camp === 'brigands' ? t.ids.length : acteur(c, t.id).etat === 'actif') break;
    }
    debutTour(c);
    return c;
  }

  /* ---------- la géométrie ---------- */
  const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  function contact(plan, p, q) {
    if (dist(p, q) !== 1) return false;
    const a = G.info(plan, p[0], p[1]), b = G.info(plan, q[0], q[1]);
    return !!a.hauteur === !!b.hauteur || !!a.escalier || !!b.escalier;
  }
  /* Ce qui se trouve entre deux cases : abri (0, 2, 5) et ligne de vue. D'en haut (galerie), pas d'abri. */
  function entre(plan, p, q) {
    const n = Math.max(1, dist(p, q) * 4);
    let abri = 0, vue = true;
    const haut = G.info(plan, p[0], p[1]).hauteur || G.info(plan, q[0], q[1]).hauteur;
    for (let i = 1; i < n; i++) {
      const x = Math.floor(p[0] + 0.5 + (q[0] - p[0]) * i / n), y = Math.floor(p[1] + 0.5 + (q[1] - p[1]) * i / n);
      if ((x === p[0] && y === p[1]) || (x === q[0] && y === q[1])) continue;
      const inf = G.info(plan, x, y);
      if (haut) continue;
      if (dist([x, y], p) <= 1 && dist([x, y], q) > 1 && !inf.bloque) continue;   // on se penche par-dessus ce qui est contre soi
      if (inf.bloque) vue = false;
      if (inf.abri) abri = Math.max(abri, inf.abri);
    }
    return { abri, vue };
  }
  const auContact = (c, a) => ennemis(c, a).filter(e => contact(c.plan, a.pos, e.pos));
  /* Les cases occupées, vues par a : ennemis infranchissables, alliés et corps à terre franchissables. */
  function occupees(c, a) {
    const o = {};
    c.acteurs.forEach(x => {
      if (x === a || x.etat === 'fui') return;
      o[G.cle(x.pos[0], x.pos[1])] = x.etat === 'actif' && x.camp !== a.camp ? 'ennemi' : 'allie';
    });
    return o;
  }

  /* ---------- viser ---------- */
  /* Les cibles possibles de a avec l'attaque attId : [{ id, nom, ca, abri, mode, raisons }] */
  function cibles(c, aId, attId) {
    const a = acteur(c, aId), att = a.attaques.find(x => x.id === attId);
    if (!att) return [];
    const proches = auContact(c, a).length > 0;
    const out = [];
    for (const e of ennemis(c, a)) {
      const d = dist(a.pos, e.pos);
      let av = 0, des = 0; const raisons = [];
      if (att.melee) {
        if (!contact(c.plan, a.pos, e.pos)) continue;
      } else {
        const g = entre(c.plan, a.pos, e.pos);
        if (!g.vue || d > att.portee[1]) continue;
        if (d > att.portee[0]) { des++; raisons.push('loin'); }
        if (proches && !att.sauvegarde) { des++; raisons.push('ennemi au contact'); }
      }
      const abri = att.melee ? 0 : entre(c.plan, a.pos, e.pos).abri;
      if (abri) raisons.push(abri === 5 ? 'abri supérieur +5' : 'abri partiel +2');
      if (a.avantage) { av++; raisons.push("l'aubergiste t'aide"); }
      if (a.cache) { av++; raisons.push('caché'); }
      if (e.esquive) { des++; raisons.push('il esquive'); }
      if (e.cache) { des++; raisons.push('caché'); }
      if (a.meute && c.acteurs.some(x => x !== a && x.camp === a.camp && x.etat === 'actif' && contact(c.plan, x.pos, e.pos))) { av++; raisons.push('tactique de meute'); }
      out.push({ id: e.id, nom: e.nom, ca: e.ca + abri + (e.bouclierFoi ? 2 : 0), abri, distance: d, mode: att.sauvegarde ? 0 : modeDe(av, des), raisons });
    }
    return out;
  }

  /* ---------- frapper ---------- */
  function toucherUne(c, a, e, att, rng, opts) {
    const o = opts || {};
    const vise = cibles(c, a.id, att.id).find(x => x.id === e.id);
    if (!vise) return null;
    const ev = { type: o.opportunite ? 'opportunite' : 'attaque', par: a.id, cible: e.id, arme: att.nom, ca: vise.ca, raisons: vise.raisons };
    let touche, crit = false;
    if (att.sauvegarde) {
      const s = d20(rng), bonus = e.dex + vise.abri;
      Object.assign(ev, { sauvegarde: true, de: s.de, jets: s.jets, bonus, total: s.de + bonus, dd: att.dd });
      touche = s.de + bonus < att.dd;
    } else {
      const r = d20(rng, vise.mode);
      Object.assign(ev, { de: r.de, jets: r.jets, mode: vise.mode, bonus: att.toucher, total: r.de + att.toucher });
      crit = r.de === 20;
      touche = crit || (r.de !== 1 && r.de + att.toucher >= vise.ca);
    }
    if (a.avantage && !att.sauvegarde) a.avantage = 0;
    if (a.cache) a.cache = false;
    ev.touche = touche; ev.crit = crit;
    if (touche) {
      const dg = lancerDes(att.de, rng, crit);
      let total = dg.total + (o.mainGauche ? Math.min(0, att.degats) : att.degats);
      const jets = dg.jets.slice();
      if (a.sournoise && !a.sournoiseFaite && att.finesse && (vise.mode > 0 ||
          c.acteurs.some(x => x !== a && x.camp === a.camp && x.etat === 'actif' && contact(c.plan, x.pos, e.pos)))) {
        const s = lancerDes(a.sournoise, rng, crit);
        total += s.total; a.sournoiseFaite = true; ev.sournoise = s.total;
      }
      total = Math.max(1, total);
      ev.degats = total; ev.desDegats = jets;
      blesser(c, a, e, total, !!att.melee, ev);
    }
    ev.texte = texteAttaque(c, a, e, att, ev);
    noter(c, ev);
    if (ev.horsCombat) { moral(c); verifierFin(c); }
    return ev;
  }
  function blesser(c, a, e, n, melee, ev) {
    e.pv = Math.max(0, e.pv - n);
    if (e.pv > 0) return;
    // bagarre d'auberge (validé le 2026-12-04) : tout le monde frappe pour assommer.
    // Au corps à corps, c'est la règle SRD ; à distance, règle maison : le brigand tombe, blessé, hors de combat.
    e.etat = 'ko';
    if (!melee) ev.blesse = true;
    e.esquive = false; e.cache = false;
    ev.horsCombat = e.etat;
  }
  function texteAttaque(c, a, e, att, ev) {
    const qui = a.nom;
    const de = ev.jets.length > 1 ? `${ev.jets.join(' et ')} → ${ev.de}` : ev.de;
    let t;
    if (ev.sauvegarde) t = `${qui} : ${att.nom} sur ${e.nom}. Sauvegarde de Dex : ${de} ${signe(ev.bonus)} = ${ev.total} contre DD ${ev.dd}`;
    else t = `${qui}${ev.type === 'opportunite' ? ' (attaque d\'opportunité)' : ''} : ${att.nom} sur ${e.nom}. ${de} ${signe(ev.bonus)} = ${ev.total} contre CA ${ev.ca}`;
    if (!ev.touche) return t + (ev.de === 1 && !ev.sauvegarde ? ' : raté (1 naturel).' : ' : raté.');
    t += ev.crit ? ' : CRITIQUE ! ' : ' : touché, ';
    t += `${ev.degats} dégâts${ev.sournoise ? ` (dont ${ev.sournoise} d'attaque sournoise)` : ''}.`;
    if (ev.horsCombat === 'ko') t += e.camp === 'heros' ? ` ${e.nom} tombe, hors de combat.` : ev.blesse ? ` ${e.nom} s'écroule, blessé, hors de combat.` : ` ${e.nom} s'effondre, assommé.`;
    if (ev.horsCombat === 'mort') t += ` ${e.nom} ne se relèvera pas.`;
    return t;
  }

  /* L'action Attaquer (le malfrat frappe deux fois au corps à corps). */
  function attaquer(c, aId, cibleId, attId, rng) {
    rng = rng || Math.random;
    const a = acteur(c, aId), e = acteur(c, cibleId), att = a && a.attaques.find(x => x.id === attId);
    if (!a || !e || !att || !a.action || !sonTour(c, a) || e.etat !== 'actif') return [];
    if (att.emplacement && !(a.sorts && a.sorts.emplacements > 0)) return [];
    if (!cibles(c, aId, attId).some(x => x.id === cibleId)) return [];
    a.action = false;
    if (att.emplacement) a.sorts.emplacements--;
    const evs = [];
    for (let i = 0; i < (att.fois || 1); i++) {
      const cible = e.etat === 'actif' ? e : null;
      if (!cible) break;
      const ev = toucherUne(c, a, cible, att, rng);
      if (ev) evs.push(ev);
    }
    if (att.melee && att.legere) a.attaqueLegere = true;
    return evs;
  }

  /* ---------- se déplacer ---------- */
  /* Les cases où a peut finir son déplacement : Map (voir Plan.atteignables). */
  function deplacements(c, aId) {
    const a = acteur(c, aId);
    return G.atteignables(c.plan, a.pos, a.reste, occupees(c, a));
  }
  /* Marcher le long d'un chemin, case par case, avec les attaques d'opportunité. */
  function marcherChemin(c, a, cases, rng) {
    const evs = [], faits = [a.pos.slice()];
    for (let i = 1; i < cases.length; i++) {
      const avant = a.pos, apres = cases[i];
      if (!a.desengage) {
        for (const e of ennemis(c, a)) {
          if (!e.reaction || !contact(c.plan, avant, e.pos) || contact(c.plan, apres, e.pos)) continue;
          const arme = e.attaques.find(x => x.melee);
          if (!arme) continue;
          e.reaction = false;
          const ev = toucherUne(c, e, a, arme, rng, { opportunite: true });
          if (ev) evs.push(ev);
          if (a.etat !== 'actif') break;
        }
      }
      if (a.etat !== 'actif') break;
      a.reste -= G.info(c.plan, apres[0], apres[1]).difficile ? 2 : 1;
      a.pos = apres.slice(); faits.push(apres.slice());
      noter(c, { type: 'pas', par: a.id, vers: apres.slice() });
    }
    a.reste = Math.max(0, a.reste);
    return { cases: faits, evenements: evs };
  }
  function deplacer(c, aId, dest, rng) {
    rng = rng || Math.random;
    const a = acteur(c, aId);
    if (!sonTour(c, a)) return null;
    const p = G.chemin(c.plan, a.pos, dest, a.reste, occupees(c, a));
    if (!p || p.cout === 0) return null;
    return marcherChemin(c, a, p.cases, rng);
  }

  /* ---------- les autres actions et les actions bonus ---------- */
  /* Soigner : soi-même, ou un allié (au contact pour Soins, à 18 m pour Mot de guérison). Un héros à terre se relève. */
  function soigner(c, a, cibleId, portee, de, rng, nom) {
    const b = cibleId ? acteur(c, cibleId) : a;
    if (!b || b.camp !== a.camp || b.etat === 'fui' || dist(a.pos, b.pos) > portee) return null;
    const s = lancerDes(de, rng).total + a.sorts.sag + 3, avant = b.pv;
    b.pv = Math.min(b.pvMax, b.pv + s);
    const releve = b.etat === 'ko' && b.pv > 0;
    if (releve) b.etat = 'actif';
    return { soin: b.pv - avant, cible: b.id,
      texte: `${nom} ${b === a ? '' : 'sur ' + b.nom + ' '}: +${b.pv - avant} PV (${b.pv}/${b.pvMax})${releve ? ', ' + b.nom + ' se relève' : ''}.` };
  }
  function agir(c, aId, quoi, rng, cibleId) {
    rng = rng || Math.random;
    const a = acteur(c, aId);
    if (!sonTour(c, a)) return null;
    const ev = { type: quoi, par: aId };
    if (quoi === 'foncer' && a.action) { a.action = false; a.foncer = true; a.reste += a.cases; ev.texte = `${a.nom} fonce : déplacement doublé.`; }
    else if (quoi === 'desengager' && a.action) { a.action = false; a.desengage = true; ev.texte = `${a.nom} se désengage : pas d'attaque d'opportunité ce tour-ci.`; }
    else if (quoi === 'esquiver' && a.action) { a.action = false; a.esquive = true; ev.texte = `${a.nom} esquive : les attaques contre lui ont le désavantage jusqu'à son prochain tour.`; }
    else if (quoi === 'cacher' && a.action && !auContact(c, a).length) {
      a.action = false;
      const r = d20(rng, a.discretionDes ? -1 : 0), dd = Math.max(10, ...ennemis(c, a).map(e => e.perception || 10));
      Object.assign(ev, { de: r.de, jets: r.jets, bonus: a.discretion, total: r.de + a.discretion, dd });
      a.cache = ev.total >= dd;
      ev.texte = `${a.nom} se cache : Discrétion ${r.jets.length > 1 ? r.jets.join(' et ') + ' → ' : ''}${r.de} ${signe(a.discretion)} = ${ev.total} contre ${dd}. ${a.cache ? 'Ils te perdent de vue.' : 'Ils te voient encore.'}`;
    }
    else if (quoi === 'secondSouffle' && a.bonus && a.secondSouffle) {
      a.bonus = false; a.secondSouffle = false;
      const s = lancerDes('1d10', rng).total + 1, avant = a.pv;
      a.pv = Math.min(a.pvMax, a.pv + s);
      ev.texte = `${a.nom}, second souffle : +${a.pv - avant} PV (${a.pv}/${a.pvMax}).`; ev.soin = a.pv - avant;
    }
    else if (quoi === 'secondeArme' && a.bonus && a.attaqueLegere && a.deuxArmes) {
      const arme = a.attaques.find(x => x.legere);
      const cible = cibles(c, aId, arme.id)[0];
      if (!cible) return null;
      a.bonus = false;
      const e2 = toucherUne(c, a, acteur(c, cible.id), arme, rng, { mainGauche: true });
      e2.texte = 'Seconde arme. ' + e2.texte;
      return e2;
    }
    else if (quoi === 'motGuerison' && a.bonus && a.sorts && a.sorts.motGuerison && a.sorts.emplacements > 0) {
      const r = soigner(c, a, cibleId, 12, '1d4', rng, 'Mot de guérison');
      if (!r) return null;
      a.bonus = false; a.sorts.emplacements--; Object.assign(ev, r);
    }
    else if (quoi === 'soins' && a.action && a.sorts && a.sorts.emplacements > 0) {
      const r = soigner(c, a, cibleId, 1, '1d8', rng, 'Soins');
      if (!r) return null;
      a.action = false; a.sorts.emplacements--; Object.assign(ev, r);
    }
    else if (quoi === 'aider' && a.action) {
      // Aider (SRD) : un allié a l'avantage à sa prochaine attaque contre un ennemi au contact de celui qui aide
      const b = cibleId && acteur(c, cibleId);
      if (!b || b === a || b.camp !== a.camp || b.etat !== 'actif' || !auContact(c, a).length) return null;
      a.action = false; b.avantage = 1; ev.cible = b.id;
      ev.texte = `${a.nom} distrait l'ennemi : ${b.nom} a l'avantage à sa prochaine attaque.`;
    }
    else if (quoi === 'bouclierFoi' && a.bonus && a.sorts && a.sorts.bouclierFoi && a.sorts.emplacements > 0 && !a.bouclierFoi) {
      a.bonus = false; a.sorts.emplacements--; a.bouclierFoi = true;
      ev.texte = `${a.nom}, bouclier de la foi : +2 CA jusqu'à la fin du combat.`;
    }
    else return null;
    return noter(c, ev);
  }
  /* L'aubergiste, une fois par combat : avantage à la prochaine attaque du héros. */
  function aubergiste(c, heroId) {
    const a = acteur(c, heroId);
    if (!c.aubergiste || !sonTour(c, a)) return null;
    c.aubergiste = false; a.avantage = 1;
    return noter(c, { type: 'aubergiste', par: 'aubergiste', cible: heroId,
      texte: `L'aubergiste lance une chope et crie : ${a.nom} a l'avantage à sa prochaine attaque.` });
  }

  /* Ce que le héros peut faire maintenant (pour les boutons). */
  function possibles(c, aId) {
    const a = acteur(c, aId);
    if (!sonTour(c, a)) return null;
    const allies = c.acteurs.filter(x => x !== a && x.camp === a.camp && x.etat !== 'fui');
    const att = a.attaques.map(x => ({ id: x.id, nom: x.nom, cibles: cibles(c, aId, x.id),
      bloquee: x.emplacement && !(a.sorts && a.sorts.emplacements > 0) }));
    const out = { action: a.action, bonus: a.bonus, reste: a.reste, attaques: a.action ? att : [], autres: [], bonusListe: [] };
    if (a.action) {
      out.autres.push({ id: 'foncer', nom: 'Foncer', aide: 'double déplacement' });
      out.autres.push({ id: 'desengager', nom: 'Se désengager', aide: "pas d'attaque d'opportunité" });
      out.autres.push({ id: 'esquiver', nom: 'Esquiver', aide: 'désavantage contre toi' });
      if (!auContact(c, a).length) out.autres.push({ id: 'cacher', nom: 'Se cacher', aide: 'Discrétion' });
      if (a.sorts && a.sorts.emplacements > 0 && a.pv < a.pvMax) out.autres.push({ id: 'soins', nom: 'Soins', aide: '1 emplacement' });
      if (a.sorts && a.sorts.emplacements > 0) allies.filter(b => b.pv < b.pvMax && dist(a.pos, b.pos) <= 1)
        .forEach(b => out.autres.push({ id: 'soins', cible: b.id, nom: 'Soins : ' + b.nom, aide: b.etat === 'ko' ? 'le relève' : '1 emplacement' }));
      if (auContact(c, a).length) allies.filter(b => b.etat === 'actif')
        .forEach(b => out.autres.push({ id: 'aider', cible: b.id, nom: 'Aider ' + b.nom, aide: 'avantage pour lui' }));
    }
    if (a.bonus) {
      if (a.secondSouffle && a.pv < a.pvMax) out.bonusListe.push({ id: 'secondSouffle', nom: 'Second souffle', aide: '1d10 + 1 PV' });
      if (a.deuxArmes && a.attaqueLegere) {
        const arme = a.attaques.find(x => x.legere);
        if (arme && cibles(c, aId, arme.id).length) out.bonusListe.push({ id: 'secondeArme', nom: 'Seconde arme', aide: arme.nom });
      }
      if (a.sorts && a.sorts.motGuerison && a.sorts.emplacements > 0 && a.pv < a.pvMax) out.bonusListe.push({ id: 'motGuerison', nom: 'Mot de guérison', aide: '1 emplacement' });
      if (a.sorts && a.sorts.motGuerison && a.sorts.emplacements > 0) allies.filter(b => b.pv < b.pvMax && dist(a.pos, b.pos) <= 12)
        .forEach(b => out.bonusListe.push({ id: 'motGuerison', cible: b.id, nom: 'Mot de guérison : ' + b.nom, aide: b.etat === 'ko' ? 'le relève' : '1 emplacement' }));
      if (a.sorts && a.sorts.bouclierFoi && a.sorts.emplacements > 0 && !a.bouclierFoi) out.bonusListe.push({ id: 'bouclierFoi', nom: 'Bouclier de la foi', aide: '+2 CA' });
    }
    return out;
  }

  /* ---------- le moral et la fin ---------- */
  function moral(c) {
    const bs = c.acteurs.filter(a => a.camp === 'brigands');
    const hors = bs.filter(b => b.etat === 'ko' || b.etat === 'mort').length;
    if (!c.fuite && hors * 2 >= bs.length && bs.some(b => b.etat === 'actif')) {
      c.fuite = true;
      noter(c, { type: 'moral', texte: 'Les brigands encore debout perdent courage : ils vont fuir vers la porte.' });
    }
  }
  function verifierFin(c) {
    if (c.fin) return c.fin;
    if (!actifs(c, 'heros').length) c.fin = 'defaite';
    else if (!actifs(c, 'brigands').length) c.fin = 'victoire';
    if (c.fin) noter(c, { type: 'fin', fin: c.fin, bilan: bilan(c),
      texte: c.fin === 'victoire' ? 'Le combat est fini : plus un brigand debout dans la salle.' : (c.acteurs.filter(a => a.camp === 'heros').length > 1 ? 'Tous les héros sont à terre. Le combat est perdu.' : 'Le héros est à terre. Le combat est perdu.') });
    return c.fin;
  }
  function bilan(c) {
    const b = c.acteurs.filter(a => a.camp === 'brigands');
    const n = e => b.filter(x => x.etat === e).map(x => x.nom);
    return { assommes: n('ko'), morts: n('mort'), enFuite: n('fui'), debout: n('actif'), rounds: c.round,
      heros: c.acteurs.filter(a => a.camp === 'heros').map(h => ({ nom: h.nom, pv: h.pv, pvMax: h.pvMax, etat: h.etat })) };
  }

  /* ---------- le tour d'un brigand ---------- */
  const SORTIES = plan => plan.sorties || [];
  /* Le coût de chaque case vers lesquelles on peut aller, sans limite (pour viser loin). */
  function versCase(c, a, dest, budget, rng) {
    const p = G.chemin(c.plan, a.pos, dest, 99, occupees(c, a));
    if (!p) return null;
    let cout = 0, n = 1;
    for (; n < p.cases.length; n++) {
      const [x, y] = p.cases[n];
      const k = G.info(c.plan, x, y).difficile ? 2 : 1;
      if (cout + k > budget) break;
      cout += k;
    }
    // ne pas finir sur une case occupée
    const occ = occupees(c, a);
    while (n > 1 && occ[G.cle(p.cases[n - 1][0], p.cases[n - 1][1])]) n--;
    return p.cases.slice(0, n);
  }
  function plusProche(c, a, cases) {
    const tout = G.atteignables(c.plan, a.pos, 99, occupees(c, a));
    let best = null;
    for (const [x, y] of cases) {
      const v = tout.get(G.cle(x, y));
      if (v && (!best || v.cout < best.cout)) best = { x, y, cout: v.cout };
    }
    return best;
  }
  function casesContact(c, cible) {
    const out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const q = [cible.pos[0] + dx, cible.pos[1] + dy];
      if (contact(c.plan, q, cible.pos)) out.push(q);
    }
    return out;
  }
  /* Une case à l'abri de la cible, atteignable ce tour, pas au contact d'un héros. */
  function caseAbri(c, a, cible) {
    const m = G.atteignables(c.plan, a.pos, a.reste, occupees(c, a));
    const arme = a.attaques.find(x => !x.melee);
    let best = null;
    for (const v of m.values()) {
      const q = [v.x, v.y];
      if (ennemis(c, a).some(e => contact(c.plan, q, e.pos))) continue;
      const g = entre(c.plan, cible.pos, q);
      if (!g.vue || !g.abri || dist(q, cible.pos) > arme.portee[0]) continue;
      const score = g.abri * 10 - v.cout;
      if (!best || score > best.score) best = { q, score, cout: v.cout };
    }
    return best;
  }
  function cibleDe(c, a) {
    const hs = actifs(c, 'heros');
    return hs.sort((p, q) => dist(a.pos, p.pos) - dist(a.pos, q.pos) || p.pv - q.pv)[0];
  }
  /* Les tactiques possibles pour ce brigand, pour l'IA. */
  function tactiques(c, aId) {
    const a = acteur(c, aId), cible = cibleDe(c, a);
    if (!a || a.etat !== 'actif' || !cible) return [];
    if (c.fuite) return [{ id: 'fuir', texte: 'Fuir vers la porte (le moral a lâché)' }];
    const out = [];
    const auC = contact(c.plan, a.pos, cible.pos);
    const proche = plusProche(c, a, casesContact(c, cible));
    out.push({ id: 'frapper', texte: auC ? 'Frapper au corps à corps (déjà au contact)'
      : proche && proche.cout <= a.reste ? 'Aller au contact et frapper' : 'Foncer vers le héros (trop loin pour frapper ce tour-ci)' });
    if (!auC) {
      if (cibles(c, aId, a.attaques.find(x => !x.melee).id).length) out.push({ id: 'tirer', texte: "Tirer à l'arbalète d'où il est" });
      if (caseAbri(c, a, cible)) out.push({ id: 'abri', texte: "Se mettre à l'abri (table ou comptoir) puis tirer" });
    }
    return out;
  }
  /* La tactique par défaut, si l'IA ne répond pas : le premier fonce, le second tire à l'abri. */
  function tactiqueParDefaut(c, aId) {
    const ts = tactiques(c, aId).map(t => t.id);
    if (!ts.length) return null;
    if (ts.includes('fuir')) return 'fuir';
    const a = acteur(c, aId), cible = cibleDe(c, a);
    if (contact(c.plan, a.pos, cible.pos)) return 'frapper';
    const n = Number(aId.slice(1));
    if (n % 2 === 0 && ts.includes('abri')) return 'abri';
    if (n % 2 === 0 && ts.includes('tirer')) return 'tirer';
    return 'frapper';
  }
  /* Jouer le tour d'un brigand : { tactique, cases (chemin), evenements }. */
  function jouerBrigand(c, aId, tactique, rng) {
    rng = rng || Math.random;
    const a = acteur(c, aId);
    if (!a || a.etat !== 'actif' || c.fin) return null;
    const ok = tactiques(c, aId).map(t => t.id);
    const t = ok.includes(tactique) ? tactique : tactiqueParDefaut(c, aId);
    const res = { par: aId, tactique: t, cases: [a.pos.slice()], evenements: [] };
    const marcher = chemin => {
      if (!chemin || chemin.length < 2) return;
      const m = marcherChemin(c, a, chemin, rng);
      res.cases = m.cases; res.evenements.push(...m.evenements);
    };
    const cible = cibleDe(c, a);
    const melee = a.attaques.find(x => x.melee), dist_ = a.attaques.find(x => !x.melee);
    if (t === 'fuir') {
      a.action = false; a.reste = a.cases * 2;
      const s = plusProche(c, a, SORTIES(c.plan));
      if (s) marcher(versCase(c, a, [s.x, s.y], a.reste, rng));
      if (a.etat === 'actif' && SORTIES(c.plan).some(([x, y]) => x === a.pos[0] && y === a.pos[1])) {
        a.etat = 'fui';
        res.evenements.push(noter(c, { type: 'fuite', par: aId, texte: `${a.nom} s'enfuit par la porte.` }));
        verifierFin(c);
      } else if (a.etat === 'actif') res.evenements.push(noter(c, { type: 'fuite', par: aId, texte: `${a.nom} court vers la porte.` }));
    } else if (t === 'frapper') {
      if (!contact(c.plan, a.pos, cible.pos)) {
        const p = plusProche(c, a, casesContact(c, cible));
        if (p && p.cout <= a.reste) marcher(versCase(c, a, [p.x, p.y], a.reste, rng));
        else if (p) { a.action = false; a.reste += a.cases; marcher(versCase(c, a, [p.x, p.y], a.reste, rng));
          res.evenements.push(noter(c, { type: 'foncer', par: aId, texte: `${a.nom} fonce vers ${cible.nom}.` })); }
      }
      if (a.etat === 'actif' && a.action && cible.etat === 'actif' && contact(c.plan, a.pos, cible.pos))
        res.evenements.push(...attaquer(c, aId, cible.id, melee.id, rng));
    } else {
      if (t === 'abri') { const b = caseAbri(c, a, cible); if (b) marcher(versCase(c, a, b.q, a.reste, rng)); }
      if (a.etat === 'actif' && cible.etat === 'actif') {
        const evs = attaquer(c, aId, cible.id, dist_.id, rng);
        if (!evs.length && contact(c.plan, a.pos, cible.pos)) res.evenements.push(...attaquer(c, aId, cible.id, melee.id, rng));
        res.evenements.push(...evs);
      }
    }
    return res;
  }

  /* ---------- le résumé pour l'IA ---------- */
  function resume(c) {
    return c.acteurs.filter(a => a.etat !== 'fui').map(a =>
      `${a.id} ${a.nom} (${a.camp}) : ${a.etat === 'actif' ? `${a.pv}/${a.pvMax} PV` : a.etat === 'ko' ? 'assommé' : 'mort'}, case ${a.pos.join(',')} (${G.info(c.plan, a.pos[0], a.pos[1]).nom})`).join('\n');
  }

  const API = { sonTour, MONSTRES, BRIGANDS, creer, placesLibres, placer, commencer, reprendre, acteur, actifs, tour, finTour, contact, entre, cibles, attaquer,
    deplacements, deplacer, agir, aubergiste, possibles, tactiques, tactiqueParDefaut, jouerBrigand, verifierFin, bilan, resume,
    d20, lancerDes, dist };
  if (NODE) module.exports = API;
  else racine.Combat = API;
})(typeof window !== 'undefined' ? window : globalThis);

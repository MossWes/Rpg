/* Sk'AI_Land — moteur de règles de création (JS pur, sans IA).
   Source : SRD 5.1 français (CC-BY 4.0) + adaptations validées le 2026-12-04
   (docs/jdr/regles/regles-prototype.md et adaptation-monde.md). */
(function (racine) {
  'use strict';

  const CARACS = ['for', 'dex', 'con', 'int', 'sag', 'cha'];
  const NOM_CARAC = { for: 'Force', dex: 'Dextérité', con: 'Constitution', int: 'Intelligence', sag: 'Sagesse', cha: 'Charisme' };
  const REPARTITION = [15, 14, 13, 12, 10, 8];
  const MAITRISE = 2; // niveau 1

  const COMPETENCES = {
    acrobaties: ['Acrobaties', 'dex'], arcanes: ['Arcanes', 'int'], athletisme: ['Athlétisme', 'for'],
    discretion: ['Discrétion', 'dex'], dressage: ['Dressage', 'sag'], escamotage: ['Escamotage', 'dex'],
    histoire: ['Histoire', 'int'], intimidation: ['Intimidation', 'cha'], intuition: ['Intuition', 'sag'],
    investigation: ['Investigation', 'int'], medecine: ['Médecine', 'sag'], nature: ['Nature', 'int'],
    perception: ['Perception', 'sag'], persuasion: ['Persuasion', 'cha'], religion: ['Religion', 'int'],
    representation: ['Représentation', 'cha'], survie: ['Survie', 'sag'], tromperie: ['Tromperie', 'cha']
  };

  const PEUPLES = {
    humain: { nom: 'Humain', bonus: { for: 1, dex: 1, con: 1, int: 1, sag: 1, cha: 1 }, vitesse: 9, vision: false,
      competences: [], langues: 'Commun + une au choix', traits: [] },
    nain: { nom: 'Nain des collines', bonus: { con: 2, sag: 1 }, vitesse: 7.5, vision: true, pvParNiveau: 1,
      competences: [], langues: 'Commun, nain',
      traits: ['Résistance naine : avantage contre le poison, résistance aux dégâts de poison',
               'Ténacité naine : +1 PV par niveau', 'Pas ralenti par une armure lourde'] },
    elfe: { nom: 'Haut-elfe', bonus: { dex: 2, int: 1 }, vitesse: 9, vision: true,
      competences: ['perception'], langues: 'Commun, elfique + une au choix',
      traits: ['Ascendance féerique : avantage contre le charme, la magie ne peut pas l\'endormir',
               'Transe : 4 h de méditation remplacent le sommeil', 'Un sort mineur de magicien'] },
    halfelin: { nom: 'Halfelin pied-léger', bonus: { dex: 2, cha: 1 }, vitesse: 7.5, vision: false, petit: true,
      competences: [], langues: 'Commun, halfelin',
      traits: ['Chanceux : relance un 1 au d20', 'Brave : avantage contre la peur',
               'Agilité halfeline : passe à travers l\'espace d\'un plus grand',
               'Discrétion naturelle : peut se cacher derrière plus grand que lui'] },
    demielfe: { nom: 'Demi-elfe', bonus: { cha: 2 }, bonusLibres: 2, competencesLibres: 2, vitesse: 9, vision: true,
      competences: [], langues: 'Commun, elfique + une au choix',
      traits: ['Ascendance féerique : avantage contre le charme, la magie ne peut pas l\'endormir'] },
    demiorc: { nom: 'Demi-orc', bonus: { for: 2, con: 1 }, vitesse: 9, vision: true,
      competences: ['intimidation'], langues: 'Commun, orc',
      traits: ['Acharnement : une fois par repos long, tombe à 1 PV au lieu de 0',
               'Sauvagerie : un dé de dégâts en plus sur un critique au corps à corps'] },
    tieffelin: { nom: 'Tieffelin', bonus: { cha: 2, int: 1 }, vitesse: 9, vision: true,
      competences: [], langues: 'Commun, infernal',
      traits: ['Résistance infernale : résistance aux dégâts de feu', 'Sort mineur thaumaturgie'] }
  };

  const ARMES = {
    dague: { nom: 'Dague', de: '1d4', finesse: true, lancer: '6/18 m' },
    masse: { nom: 'Masse d\'armes', de: '1d6' },
    epeecourte: { nom: 'Épée courte', de: '1d6', finesse: true },
    epeelongue: { nom: 'Épée longue', de: '1d8' },
    rapiere: { nom: 'Rapière', de: '1d8', finesse: true },
    arccourt: { nom: 'Arc court', de: '1d6', distance: '24/96 m' },
    arclong: { nom: 'Arc long', de: '1d8', distance: '45/180 m', lourde: true },
    arbalete: { nom: 'Arbalète légère', de: '1d8', distance: '24/96 m' }
  };

  const ARMURES = {
    cuir: { nom: 'Armure de cuir', base: 11, dexMax: Infinity },
    mailles: { nom: 'Cotte de mailles', base: 16, dexMax: 0, force: 13, discretion: true }
  };

  const CLASSES = {
    guerrier: { nom: 'Guerrier', role: 'Il tape et encaisse', de: 10, sauvegardes: ['for', 'con'],
      nbCompetences: 2, liste: ['acrobaties', 'athletisme', 'dressage', 'histoire', 'intimidation', 'intuition', 'perception', 'survie'],
      armure: 'mailles', bouclier: true, armes: ['epeelongue', 'arbalete'],
      conseil: ['for', 'con', 'dex', 'sag', 'cha', 'int'],
      styles: { defense: 'Défense : +1 CA en armure', duel: 'Duel : +2 dégâts avec une arme à une main', archerie: 'Archerie : +2 pour toucher à distance' },
      aptitudes: ['Second souffle : action bonus, récupère 1d10 + 1 PV, une fois par repos'] },
    rodeur: { nom: 'Rôdeur', role: 'Il tire de loin et piste', de: 10, sauvegardes: ['for', 'dex'],
      nbCompetences: 3, liste: ['athletisme', 'discretion', 'dressage', 'intuition', 'investigation', 'nature', 'perception', 'survie'],
      armure: 'cuir', bouclier: false, armes: ['arclong', 'epeecourte'],
      conseil: ['dex', 'sag', 'con', 'for', 'int', 'cha'],
      aptitudes: ['Ennemi juré : deux peuples au choix (avantage pour les pister et s\'en souvenir)',
                  'Explorateur-né : terrain de prédilection, le littoral'] },
    roublard: { nom: 'Roublard', role: 'Il se faufile et frappe en traître', de: 8, sauvegardes: ['dex', 'int'],
      nbCompetences: 4, liste: ['acrobaties', 'athletisme', 'discretion', 'escamotage', 'intimidation', 'intuition', 'investigation', 'perception', 'persuasion', 'representation', 'tromperie'],
      armure: 'cuir', bouclier: false, armes: ['rapiere', 'arccourt', 'dague'], expertise: 2,
      conseil: ['dex', 'con', 'int', 'cha', 'sag', 'for'],
      aptitudes: ['Attaque sournoise : +1d6 une fois par tour (avantage, ou un allié au contact de la cible)',
                  'Argot des voleurs', 'Outils de voleur'] },
    clerc: { nom: 'Clerc', role: 'Il soigne et soutient', de: 8, sauvegardes: ['sag', 'cha'],
      nbCompetences: 2, liste: ['histoire', 'intuition', 'medecine', 'persuasion', 'religion'],
      armure: 'mailles', bouclier: true, armes: ['masse'],
      conseil: ['sag', 'con', 'for', 'cha', 'dex', 'int'],
      aptitudes: ['Domaine de la Vie : maîtrise des armures lourdes',
                  'Disciple de la Vie : chaque soin rend 2 + niveau du sort PV en plus'] }
  };

  const SORTS_CLERC = {
    mineurs: ['Flamme sacrée (18 m, sauvegarde de Dex, 1d8 radiants)', 'Thaumaturgie (petit effet surnaturel)',
              'Assistance (+1d4 au prochain test d\'un allié)'],
    toujours: ['Soins (contact, 1d8 + Sag + 3 PV)', 'Bénédiction (3 alliés, +1d4 aux attaques et sauvegardes)'],
    auChoix: { motdeguerison: 'Mot de guérison (action bonus, 18 m, 1d4 + Sag + 3 PV)',
               bouclierfoi: 'Bouclier de la foi (action bonus, +2 CA, concentration)',
               rayontracant: 'Rayon traçant (36 m, attaque de sort, 4d6 radiants)' }
  };

  const HISTORIQUES = {
    acolyte: { nom: 'Acolyte', competences: ['intuition', 'religion'], accroche: 'Il attend un pèlerin, ou une lettre de son temple.' },
    marin: { nom: 'Marin du port', competences: ['athletisme', 'perception'], accroche: 'Il cherche un embarquement et connaît les quais.' },
    garde: { nom: 'Garde de la ville', competences: ['athletisme', 'intimidation'], accroche: 'Il n\'est pas en service ce soir… ou si ?' },
    rues: { nom: 'Enfant des rues', competences: ['escamotage', 'discretion'], accroche: 'Il connaît tous les recoins et toutes les rumeurs.' },
    voyageur: { nom: 'Voyageur d\'une autre terre', competences: ['survie', 'histoire'], accroche: 'Il arrive d\'un autre continent, par le dernier bateau.' },
    artisan: { nom: 'Artisan', competences: ['investigation', 'persuasion'], accroche: 'Il livre une commande à l\'aubergiste.' }
  };

  const mod = v => Math.floor((v - 10) / 2);
  const signe = n => (n >= 0 ? '+' : '−') + Math.abs(n);

  /* Compétences déjà acquises avant le choix de classe : peuple + historique.
     Un doublon peuple/historique donne une compétence libre de plus (adaptation-monde, partie 2). */
  function competencesAcquises(h) {
    const p = PEUPLES[h.peuple], hist = HISTORIQUES[h.historique];
    const set = new Set(p ? p.competences : []);
    let libres = p && p.competencesLibres ? p.competencesLibres : 0;
    (hist ? hist.competences : []).forEach(c => { if (set.has(c)) libres++; else set.add(c); });
    return { fixes: [...set], libres };
  }

  function valeurs(h) {
    const p = PEUPLES[h.peuple];
    const v = {};
    CARACS.forEach(c => {
      let x = (h.base && h.base[c]) || 10;
      x += (p && p.bonus[c]) || 0;
      if (p && p.bonusLibres && (h.bonusLibres || []).includes(c)) x += 1;
      v[c] = x;
    });
    return v;
  }

  /* Vérifie un héros ; renvoie la liste des problèmes (vide = valide). */
  function verifier(h) {
    const pb = [];
    const p = PEUPLES[h.peuple], k = CLASSES[h.classe];
    if (!p) pb.push('Choisis un peuple.');
    if (!k) pb.push('Choisis une classe.');
    const vals = CARACS.map(c => h.base && h.base[c]).filter(Boolean).sort((a, b) => b - a);
    if (vals.join() !== REPARTITION.join()) pb.push('Place une fois chaque valeur 15, 14, 13, 12, 10 et 8.');
    if (p && p.bonusLibres) {
      const bl = h.bonusLibres || [];
      if (bl.length !== p.bonusLibres || new Set(bl).size !== bl.length || bl.some(c => c === 'cha' || !CARACS.includes(c)))
        pb.push('Choisis deux caractéristiques différentes (hors Charisme) pour le +1 du demi-elfe.');
    }
    if (!HISTORIQUES[h.historique]) pb.push('Choisis un historique.');
    if (k && HISTORIQUES[h.historique]) {
      const acq = competencesAcquises(h);
      const cl = h.competencesClasse || [], lib = h.competencesLibres || [];
      if (cl.length !== k.nbCompetences || cl.some(c => !k.liste.includes(c) || acq.fixes.includes(c)) || new Set(cl).size !== cl.length)
        pb.push(`Choisis ${k.nbCompetences} compétences de classe différentes, pas déjà acquises.`);
      const toutes = new Set([...acq.fixes, ...cl]);
      if (lib.length !== acq.libres || lib.some(c => !COMPETENCES[c] || toutes.has(c)) || new Set(lib).size !== lib.length)
        pb.push(`Choisis ${acq.libres} compétence(s) libre(s), pas déjà acquises.`);
      if (k.expertise) {
        const ex = h.expertise || [], maitr = new Set([...toutes, ...lib]);
        if (ex.length !== k.expertise || ex.some(c => !maitr.has(c)) || new Set(ex).size !== ex.length)
          pb.push('Choisis 2 compétences maîtrisées pour l\'Expertise.');
      }
      if (k.styles && !k.styles[h.style]) pb.push('Choisis un style de combat.');
      if (h.classe === 'clerc') {
        const nb = nbSortsClerc(h);
        const s = h.sorts || [];
        if (s.length !== nb || s.some(x => !SORTS_CLERC.auChoix[x]) || new Set(s).size !== s.length)
          pb.push(`Prépare ${nb} sort(s) du 1er niveau.`);
      }
      if (h.classe === 'rodeur') {
        const e = h.ennemis || [];
        if (e.length !== 2 || e.some(x => !PEUPLES[x]) || new Set(e).size !== 2) pb.push('Choisis deux peuples comme ennemis jurés.');
      }
    }
    if (!h.nom || !String(h.nom).trim()) pb.push('Donne un nom à ton héros.');
    return pb;
  }

  /* Sorts préparés au choix : mod. Sag + 1 (au moins 1), plafonné aux 3 sorts proposés. */
  function nbSortsClerc(h) { return Math.min(Object.keys(SORTS_CLERC.auChoix).length, Math.max(1, mod(valeurs(h).sag) + 1)); }

  /* Calcule la fiche complète à partir des choix. */
  function calculer(h) {
    const p = PEUPLES[h.peuple], k = CLASSES[h.classe];
    const v = valeurs(h);
    const m = {}; CARACS.forEach(c => { m[c] = mod(v[c]); });
    const acq = competencesAcquises(h);
    const maitrises = new Set([...acq.fixes, ...(h.competencesClasse || []), ...(h.competencesLibres || [])]);
    const expertise = new Set(h.expertise || []);
    const competences = Object.keys(COMPETENCES).map(id => {
      const [nom, c] = COMPETENCES[id];
      const bonus = m[c] + (maitrises.has(id) ? MAITRISE : 0) + (expertise.has(id) ? MAITRISE : 0);
      return { id, nom, carac: c, maitrise: maitrises.has(id), expertise: expertise.has(id), bonus };
    });
    const comp = id => competences.find(x => x.id === id).bonus;

    const armure = ARMURES[k.armure];
    let ca = armure.base + Math.min(m.dex, armure.dexMax) + (k.bouclier ? 2 : 0);
    if (h.style === 'defense') ca += 1;

    const attaques = k.armes.map(id => {
      const a = ARMES[id];
      const carac = a.distance ? 'dex' : (a.finesse ? (m.dex >= m.for ? 'dex' : 'for') : 'for');
      let toucher = m[carac] + MAITRISE;
      if (a.distance && h.style === 'archerie') toucher += 2;
      let degats = m[carac];
      if (!a.distance && h.style === 'duel') degats += 2;
      const notes = [];
      if (a.lourde && p.petit) notes.push('désavantage (lourde, petite taille)');
      if (a.distance) notes.push(a.distance);
      if (a.lancer) notes.push('lancer ' + a.lancer);
      return { id, nom: a.nom, toucher, de: a.de, degats, texte: `${signe(toucher)} pour toucher, ${a.de} ${signe(degats)}`, notes };
    });

    const pv = k.de + m.con + (p.pvParNiveau || 0);
    const fiche = {
      nom: String(h.nom || '').trim(), peuple: p.nom, classe: k.nom, historique: HISTORIQUES[h.historique].nom,
      niveau: 1, maitrise: MAITRISE, valeurs: v, mods: m, pv, pvMax: pv, ca,
      initiative: m.dex, vitesse: p.vitesse, cases: Math.round(p.vitesse / 1.5),
      visionNoir: p.vision, perceptionPassive: 10 + comp('perception'),
      sauvegardes: CARACS.map(c => ({ carac: c, bonus: m[c] + (k.sauvegardes.includes(c) ? MAITRISE : 0), maitrise: k.sauvegardes.includes(c) })),
      competences, attaques,
      armure: armure.nom + (k.bouclier ? ' + bouclier' : ''),
      alertes: [],
      traits: [...p.traits, ...k.aptitudes], langues: p.langues,
      accroche: HISTORIQUES[h.historique].accroche, apparence: String(h.apparence || '').trim()
    };
    if (armure.force && v.for < armure.force) fiche.alertes.push(`Force ${v.for} : la cotte de mailles demande 13, ta vitesse baisse de 3 m.`);
    if (armure.force && v.for < armure.force) { fiche.vitesse -= 3; fiche.cases = Math.round(fiche.vitesse / 1.5); }
    if (armure.discretion) fiche.alertes.push('Cotte de mailles : désavantage en Discrétion.');
    if (k.styles) fiche.traits.unshift('Style de combat — ' + k.styles[h.style]);
    if (h.classe === 'rodeur') fiche.traits = fiche.traits.map(t => t.startsWith('Ennemi juré')
      ? 'Ennemi juré : ' + (h.ennemis || []).map(e => PEUPLES[e].nom).join(' et ') : t);
    if (h.classe === 'clerc') {
      fiche.sorts = { dd: 8 + MAITRISE + m.sag, attaque: MAITRISE + m.sag, emplacements: 2,
        mineurs: SORTS_CLERC.mineurs, prepares: [...SORTS_CLERC.toujours, ...(h.sorts || []).map(s => SORTS_CLERC.auChoix[s])] };
    }
    return fiche;
  }

  /* Répartition conseillée (15 sur la caractéristique principale de la classe…). */
  function repartitionConseillee(classe) {
    const o = {}; CLASSES[classe].conseil.forEach((c, i) => { o[c] = REPARTITION[i]; }); return o;
  }

  const API = { CARACS, NOM_CARAC, REPARTITION, MAITRISE, COMPETENCES, PEUPLES, CLASSES, ARMES, ARMURES, HISTORIQUES,
    SORTS_CLERC, nbSortsClerc, mod, signe, valeurs, competencesAcquises, verifier, calculer, repartitionConseillee };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Regles = API;
})(typeof window !== 'undefined' ? window : globalThis);

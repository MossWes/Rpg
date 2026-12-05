/* Sk'AI_Land — étape 3 : l'état de la partie, le temps qui avance, et le contrat avec le MJ IA.
   JS pur, sans page : utilisable dans la page (window.Partie) et dans Node (require).
   Règles du temps : docs/jdr/decisions.md, « Le temps qui avance » (vote du 2026-12-05).
   L'IA raconte ; ce fichier vérifie tout ce qu'elle renvoie et garde l'état. */
(function (racine) {
  'use strict';

  const MOMENTS = [
    { id: 'matin', nom: 'Matin' }, { id: 'apres-midi', nom: 'Après-midi' },
    { id: 'soiree', nom: 'Soirée' }, { id: 'nuit', nom: 'Nuit' }
  ];
  const ACTIONS_PAR_MOMENT = 3;
  const SUITES_MAX = 3;      // échanges gratuits après avoir abordé quelqu'un
  const GRATUITS_MAX = 1;    // « regarder autour » : une fois de suite, pas plus
  const RISQUES = ['faible', 'moyen', 'eleve'];
  const TYPES_SCENE = ['nouvelle', 'suite', 'gratuit'];
  const LIEUX = ['auberge', 'rue', 'port'];
  const STATUTS = ['allie', 'neutre', 'hostile'];
  const HISTOIRE_MAX = 6;    // derniers tours envoyés à l'IA
  const FAITS_MAX = 12;      // lignes du carnet envoyées à l'IA
  const RESUME_MAX = 10;     // lignes du résumé roulant du carnet
  /* Le scénario de la soirée : ce que les brigands cherchent et l'indice qu'ils laissent.
     À écrire avec Greg (docs/jdr/lore/prototype.md, partie 5). Tant que c'est null, l'IA ne l'invente pas. */
  const SCENARIO = { cherchent: null, indice: null };
  const SOUVENIRS_MAX = 6;   // souvenirs par PNJ

  /* Les personnes connues au départ (lore/prototype.md, partie 4 ; bible visuelle). */
  const PNJ_DEPART = {
    aubergiste: { nom: "L'aubergiste", code: 'P-01', statut: 'neutre', invente: false,
      portrait: 'Femme aux cheveux bruns bouclés, foulard rouge, gilet de cuir, toujours souriante. Son nom est à trouver.',
      souvenirs: [] },
    chat: { nom: 'Le chat tigré', code: '', statut: 'neutre', invente: false,
      portrait: 'Chat tigré gris qui dort sur les tonneaux près du comptoir.', souvenirs: [] }
  };

  const clone = o => JSON.parse(JSON.stringify(o));
  const texte = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  const cle = v => texte(v, 40).toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/^(l'|le |la |les |un |une )/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ---------- l'état ---------- */
  function creer(options) {
    const o = options || {};
    const i = Math.max(0, MOMENTS.findIndex(m => m.id === (o.moment || 'soiree')));
    return {
      v: 1, jour: o.jour || 1, moment: i, actions: ACTIONS_PAR_MOMENT,
      lieu: 'auberge', scene: null, gratuits: 0, tour: 0,
      histoire: [], faits: [], pnjs: clone(PNJ_DEPART),
      enAttente: null,   // un test demandé par l'IA, en attente du dé
      choix: [],         // les 3 choix proposés
      fin: null,         // 'moment' (les actions sont jouées), 'declencheur' (les brigands sont entrés), 'scene' (la soirée est finie)
      resume: [],        // le résumé roulant du carnet, écrit par l'IA en fin de scène
      combat: null,      // 'victoire' ou 'defaite' quand la bagarre est jouée
      heroId: o.heroId || null
    };
  }

  function moment(etat) { return MOMENTS[etat.moment]; }

  /* ---------- le temps ---------- */
  /* Ce que coûte une action, selon son type et la scène en cours. Ne change rien. */
  function cout(etat, type, avec) {
    const k = avec ? cle(avec) : '';
    if (type === 'suite' && etat.scene && etat.scene.echanges < SUITES_MAX &&
        (!k || !etat.scene.avec || k === etat.scene.avec)) return { cout: 0, type: 'suite' };
    if (type === 'gratuit' && etat.gratuits < GRATUITS_MAX) return { cout: 0, type: 'gratuit' };
    return { cout: 1, type: 'nouvelle' };
  }

  /* Applique le coût d'une action jouée. Renvoie { cout, type, momentFini }. */
  function depenser(etat, type, avec) {
    const c = cout(etat, type, avec);
    if (c.type === 'suite') { etat.scene.echanges++; etat.gratuits = 0; }
    else if (c.type === 'gratuit') etat.gratuits++;
    else { etat.scene = { avec: avec ? cle(avec) : null, echanges: 0 }; etat.gratuits = 0; }
    etat.actions = Math.max(0, etat.actions - c.cout);
    const momentFini = etat.actions === 0;
    if (momentFini) etat.fin = 'moment';
    return { cout: c.cout, type: c.type, momentFini };
  }

  /* Passe au moment suivant. Dans le prototype, la fin de la soirée déclenche l'entrée des brigands. */
  function passer(etat, options) {
    const o = options || {};
    const r = { declencheur: false, nouveauJour: false, repos: false };
    if (moment(etat).id === 'soiree' && o.prototype !== false) {
      etat.fin = 'declencheur'; etat.actions = 0; r.declencheur = true; return r;
    }
    if (moment(etat).id === 'nuit' && etat.combat && o.prototype !== false) {
      etat.fin = 'scene'; etat.actions = 0; r.finScene = true; return r;   // le prototype s'arrête après la nuit
    }
    if (moment(etat).id === 'nuit') {
      etat.jour++; etat.moment = 0; r.nouveauJour = true; r.repos = !o.veille;
    } else {
      etat.moment++;
    }
    etat.actions = ACTIONS_PAR_MOMENT; etat.scene = null; etat.gratuits = 0; etat.fin = null;
    return r;
  }

  /* Après la bagarre : la nuit tombe sur l'auberge, 3 actions pour souffler, interroger, chercher. */
  function apresCombat(etat, fin) {
    etat.combat = fin === 'defaite' ? 'defaite' : 'victoire';
    etat.moment = MOMENTS.findIndex(m => m.id === 'nuit');
    etat.actions = ACTIONS_PAR_MOMENT; etat.scene = null; etat.gratuits = 0; etat.fin = null;
    etat.lieu = 'auberge'; etat.enAttente = null;
  }

  /* L'image du lieu, choisie par le code d'après le lieu et le moment. */
  function image(etat) {
    const m = moment(etat).id;
    if (etat.lieu === 'rue') return m === 'nuit' ? 'rue-nuit' : 'rue-soir';
    if (etat.lieu === 'port') return 'port';
    return 'auberge-' + m;
  }

  /* ---------- le contrat avec l'IA ---------- */
  /* Vérifie et nettoie une réponse du MJ. competences = ids autorisés.
     attendu : 'test' (réponse à un texte libre : l'IA peut demander un test), 'recit', ou 'fin' (la scène finit : pas de choix). */
  function valider(rep, competences, attendu) {
    const erreurs = [];
    if (!rep || typeof rep !== 'object' || Array.isArray(rep)) return { ok: false, erreurs: ['pas un objet JSON'] };
    const out = {};
    out.recit = texte(rep.recit, 1500);
    if (!out.recit) erreurs.push('récit vide');

    const normTest = t => {
      if (!t || typeof t !== 'object') return null;
      const id = cle(t.competence).replace(/-/g, '');
      const comp = competences.find(c => c.replace(/-/g, '') === id);
      if (!comp) return null;
      let dd = Math.round(Number(t.dd));
      if (!Number.isFinite(dd)) dd = 12;
      dd = Math.min(25, Math.max(5, dd));
      return { competence: comp, dd };
    };

    out.test = attendu === 'test' ? normTest(rep.test) : null;

    const sc = rep.scene && typeof rep.scene === 'object' ? rep.scene : {};
    out.scene = {
      type: TYPES_SCENE.includes(sc.type) ? sc.type : 'nouvelle',
      avec: texte(sc.avec, 40) || null,
      lieu: LIEUX.includes(sc.lieu) ? sc.lieu : null
    };

    out.choix = (Array.isArray(rep.choix) ? rep.choix : []).slice(0, 3).map(c => {
      if (typeof c === 'string') c = { texte: c };
      if (!c || typeof c !== 'object') return null;
      const t = texte(c.texte, 90);
      if (!t) return null;
      return {
        texte: t,
        risque: RISQUES.includes(c.risque) ? c.risque : (c.risque === 'élevé' ? 'eleve' : 'faible'),
        scene: TYPES_SCENE.includes(c.scene) ? c.scene : 'nouvelle',
        avec: texte(c.avec, 40) || null,
        test: normTest(c.test)
      };
    }).filter(Boolean);
    if (attendu === 'fin') out.choix = [];
    else if (!out.test && out.choix.length === 0) erreurs.push('aucun choix');
    out.resume = (Array.isArray(rep.resume) ? rep.resume : []).map(l => texte(l, 160)).filter(Boolean).slice(0, RESUME_MAX);

    out.pnj = (Array.isArray(rep.pnj) ? rep.pnj : []).slice(0, 4).map(p => {
      if (!p || typeof p !== 'object') return null;
      const nom = texte(p.nom, 40);
      if (!nom) return null;
      return {
        cle: cle(p.cle || nom), nom,
        statut: STATUTS.includes(p.statut) ? p.statut : (p.statut === 'allié' ? 'allie' : 'neutre'),
        souvenir: texte(p.souvenir, 160) || null,
        portrait: texte(p.portrait, 160) || null
      };
    }).filter(Boolean);
    out.fait = texte(rep.fait, 160) || null;

    return { ok: erreurs.length === 0, erreurs, rep: out };
  }

  /* Range une réponse validée dans l'état (après le coût de l'action). */
  function noter(etat, entree, rep, resultat) {
    etat.tour++;
    if (rep.scene.lieu) etat.lieu = rep.scene.lieu;
    etat.histoire.push({
      tour: etat.tour, moment: moment(etat).id,
      action: entree ? texte(entree, 200) : null,
      test: resultat ? `${resultat.competence} : ${resultat.palier} (${resultat.de} + ${resultat.bonus} = ${resultat.total}, DD ${resultat.dd})` : null,
      recit: texte(rep.recit, 600)
    });
    if (etat.histoire.length > HISTOIRE_MAX) etat.histoire.splice(0, etat.histoire.length - HISTOIRE_MAX);
    if (rep.fait) {
      etat.faits.push({ tour: etat.tour, jour: etat.jour, moment: moment(etat).nom, texte: rep.fait });
      if (etat.faits.length > 40) etat.faits.splice(0, etat.faits.length - 40);
    }
    rep.pnj.forEach(p => {
      const k = Object.keys(etat.pnjs).find(x => x === p.cle || cle(etat.pnjs[x].nom) === p.cle) || p.cle;
      const fiche = etat.pnjs[k] || (etat.pnjs[k] = { nom: p.nom, code: '', statut: p.statut, invente: true, portrait: p.portrait || '', souvenirs: [] });
      fiche.statut = p.statut;
      if (p.portrait && !fiche.portrait) fiche.portrait = p.portrait;
      if (p.souvenir) {
        fiche.souvenirs.push(`tour ${etat.tour} : ${p.souvenir}`);
        if (fiche.souvenirs.length > SOUVENIRS_MAX) fiche.souvenirs.splice(0, fiche.souvenirs.length - SOUVENIRS_MAX);
      }
    });
    if (rep.resume && rep.resume.length) etat.resume = rep.resume.slice(0, RESUME_MAX);
    etat.choix = rep.choix;
  }

  /* ---------- le prompt ---------- */
  const LORE = `LE MONDE (fantasy médiévale chaleureuse et vivante, avec des zones sombres) :
- La région de départ, au sud-est d'un monde à 5 continents : montagnes enneigées au nord, cinq villages, des champs, une tour de garde à bannière rouge.
- La ville portuaire : remparts clairs, tours rondes aux toits rouges, un phare, un château en haut de la ville où vit le seigneur du port (juste, ambitieux, avec un secret). Gardes au blason de l'oiseau doré.
- L'oiseau doré : un oiseau légendaire apparu avant la ville, disparu depuis des siècles ; le blason en garde le souvenir.
- L'île sauvage, au loin dans la brume : ruines, nids géants, un dragon qui y vit et chasse en mer. Personne n'y va.
- Au nord du continent de l'est, sous un volcan, une cité naine (forges de lave guidées par des runes, pas de machines).
L'AUBERGE DU PORT (le lieu de la scène) : au bord du quai, colombages, enseigne en forme de chope. Dedans : grande cheminée de pierre à gauche avec une tête de cerf, des épées croisées et deux bannières à l'oiseau doré ; une galerie à l'étage au fond ; un escalier de bois ; un long comptoir à droite, des chopes de cuivre suspendues, des tonneaux ; tapis rouges, lanternes, vigne aux poutres ; trois arches vers une seconde salle et la cuisine. Clients de tous les peuples (humains, nains, elfes, halfelins, demi-orcs, tieffelins), chacun à ses affaires : certains rient, d'autres sont fatigués, méfiants, pensifs ou agacés. Le soir, c'est chaleureux et un peu louche.
NOMS À NE PAS INVENTER (pas encore écrits par les auteurs) : l'aubergiste, la ville, l'auberge, le seigneur, l'oiseau, la région. Dis « l'aubergiste », « la ville », « l'auberge du port ». Tu peux inventer des personnages secondaires (un client, un marin) : signale-les dans "pnj".`;

  const FORMAT = `RÉPONDS UNIQUEMENT PAR UN OBJET JSON, sans texte autour :
{
  "recit": "2 à 4 courts paragraphes séparés par \\n\\n, 50 à 120 mots en tout, au présent, à la 2e personne du singulier (tu)",
  "test": null,
  "scene": {"type": "nouvelle", "avec": "aubergiste", "lieu": "auberge"},
  "choix": [
    {"texte": "Demander à l'aubergiste qui est l'homme du fond", "risque": "faible", "scene": "suite", "avec": "aubergiste", "test": null},
    {"texte": "Observer les mains de l'homme encapuchonné", "risque": "moyen", "scene": "nouvelle", "avec": null, "test": {"competence": "perception", "dd": 13}},
    {"texte": "S'asseoir à sa table sans y être invité", "risque": "eleve", "scene": "nouvelle", "avec": "homme encapuchonné", "test": null}
  ],
  "pnj": [{"cle": "aubergiste", "nom": "L'aubergiste", "statut": "neutre", "souvenir": "le héros lui a posé des questions sur l'homme du fond"}],
  "fait": "Une ligne pour le carnet du joueur, ou null"
}
RÈGLES DU FORMAT :
- "scene" décrit l'action qui vient d'être jouée : "nouvelle" (aborder quelqu'un, aller ailleurs, fouiller, enquêter : coûte 1 action), "suite" (continuer la conversation ou la scène en cours : gratuit, 3 fois au plus), "gratuit" (seulement regarder autour de soi, sans rien faire). "avec" = la personne concernée ou null. "lieu" = "auberge", "rue" ou "port".
- "choix" : exactement 3, variés (par exemple un social, une observation, un audacieux), 70 caractères au plus, vus du héros (verbe à l'infinitif). Chaque choix dit son "scene" et son "avec". Mets un "test" sur un choix seulement si son issue est incertaine et compte.
- "test" (au niveau du récit) : null, sauf indication contraire plus bas.
- Compétences autorisées pour les tests : %COMPETENCES%. "dd" : 10 facile, 13 moyen, 15 difficile, 18 très difficile.
- "pnj" : les personnes qui ont appris ou vécu quelque chose ce tour-ci (un souvenir court, vu de leur côté), ou qui viennent d'apparaître. "statut" : "allie", "neutre" ou "hostile". Liste vide si personne.`;

  const PALIERS = `LES 5 PALIERS D'UN TEST (le code a déjà lancé le dé ; raconte strictement selon le palier) :
- critique : réussite avec un bonus (un détail en plus, du temps gagné, un avantage pour la suite).
- reussite : le héros réussit.
- presque : il réussit à moitié, avec un inconvénient (il fait du bruit, trébuche, perd du temps, le PNJ se méfie).
- echec : il rate, mais l'histoire continue. Pour observer, chercher ou se souvenir : ne parle PAS de ce qu'il a manqué, raconte seulement ce qu'il voit de banal et oriente autrement.
- fumble : échec critique, il se plante totalement, avec une complication (il casse quelque chose, renverse une table, se fait repérer).`;

  function resumeHeros(fiche) {
    const comps = fiche.competences.filter(c => c.maitrise).map(c => `${c.nom} ${c.bonus >= 0 ? '+' : ''}${c.bonus}`).join(', ');
    const lignes = [
      `${fiche.nom || 'Le héros'} : ${fiche.peuple}, ${fiche.classe} niveau 1, historique ${fiche.historique}.`,
      fiche.apparence ? `Apparence : ${fiche.apparence}` : '',
      `Raison d'être à l'auberge (historique) : ${fiche.accroche} (accorde le genre au héros d'après son nom et son apparence)`,
      `PV ${fiche.pv}, CA ${fiche.ca}. Compétences maîtrisées : ${comps}.`,
      `Armes : ${fiche.attaques.map(a => a.nom).join(', ')}. Langues : ${[].concat(fiche.langues || []).join(', ')}.`,
      fiche.sorts ? `Sorts : ${[...fiche.sorts.mineurs, ...fiche.sorts.prepares].join(', ')}.` : ''
    ];
    return lignes.filter(Boolean).join('\n');
  }

  function resumePnjs(etat) {
    return Object.keys(etat.pnjs).map(k => {
      const p = etat.pnjs[k];
      return `- ${k} (${p.nom}, ${p.statut}${p.invente ? ', inventé par toi' : ''}) : ${p.portrait || ''}` +
        (p.souvenirs.length ? ` Souvenirs : ${p.souvenirs.join(' ; ')}` : '');
    }).join('\n');
  }

  /* Après la bagarre : ce que l'IA sait (et ne doit pas inventer) des brigands. */
  function apresBagarre(etat) {
    const issue = etat.combat === 'victoire' ? 'les héros ont gagné' : 'les héros ont perdu, assommés';
    const secret = SCENARIO.cherchent || SCENARIO.indice
      ? `CE QUE LES AUTEURS ONT ÉCRIT (à faire découvrir peu à peu, seulement si les héros cherchent) :${SCENARIO.cherchent ? ` les brigands cherchaient ${SCENARIO.cherchent}.` : ''}${SCENARIO.indice ? ` L'indice : ${SCENARIO.indice}.` : ''}`
      : `CE QUE CHERCHAIENT LES BRIGANDS ET L'INDICE QU'ILS LAISSENT : pas encore écrits par les auteurs. N'invente ni l'un ni l'autre : un brigand interrogé se tait, ment grossièrement ou s'évanouit ; une fouille ne trouve que des choses banales (quelques pièces, un couteau, une flasque). Tu peux montrer que l'aubergiste en sait un peu plus qu'il ne le dit.`;
    return `LA BAGARRE A EU LIEU : ${issue}. Les brigands n'ont tué personne. Les brigands hors de combat restent dans la salle (ligotés si les héros ont gagné) ; ceux qui ont fui sont partis dans la nuit.\n${secret}`;
  }
  const RESUME = `"resume" : un tableau de ${RESUME_MAX} lignes au plus qui résume TOUTE la partie depuis l'ouverture, pour le carnet des joueurs (une ligne = un moment marquant, au passé composé, 15 mots au plus, sans rien inventer).`;

  /* entree = { type: 'ouverture' | 'action' | 'resultat' | 'moment' | 'declencheur', texte, choix, resultat, joueurs } */
  /* fiche : la fiche du héros (solo) ou la liste des fiches (à plusieurs) ; entree.par : le nom du héros qui agit. */
  function prompt(etat, fiche, entree, competences) {
    const m = moment(etat);
    const fiches = [].concat(fiche);
    const groupe = fiches.length > 1;
    const qui = entree.par ? `le joueur de ${texte(entree.par, 60)}` : 'le joueur';
    const parts = [
      `Tu es le maître du jeu (MJ) d'un jeu de rôle en ligne, en français. Le code applique les règles et lance les dés ; toi, tu racontes. Tu ne décides jamais seul du résultat d'une action incertaine.`,
      LORE,
      groupe ? `LES HÉROS (${fiches.length} joueurs, chacun joue le sien ; adresse-toi à eux par leur nom, au « vous » de groupe ou au « tu » pour celui qui agit) :\n${fiches.map(resumeHeros).join('\n\n')}`
        : `LE HÉROS (solo) :\n${resumeHeros(fiche)}`,
      `LES PERSONNES CONNUES :\n${resumePnjs(etat)}`,
      `LE MOMENT : jour ${etat.jour}, ${m.nom.toLowerCase()}, lieu : ${etat.lieu}. Actions restantes ce moment-ci : ${etat.actions} sur ${ACTIONS_PAR_MOMENT}.` +
        (etat.scene ? ` Scène en cours : ${etat.scene.avec ? 'avec ' + etat.scene.avec : 'sans interlocuteur'}, ${SUITES_MAX - etat.scene.echanges} échange(s) gratuit(s) restant(s).` : ' Pas de scène en cours.'),
      etat.faits.length ? `LE CARNET :\n${etat.faits.slice(-FAITS_MAX).map(f => `- ${f.texte}`).join('\n')}` : '',
      etat.histoire.length ? `LES DERNIERS TOURS :\n${etat.histoire.map(h => `- tour ${h.tour}${h.action ? ` · le joueur : ${h.action}` : ''}${h.test ? ` · test ${h.test}` : ''} · récit : ${h.recit}`).join('\n')}` : '',
      etat.combat ? apresBagarre(etat)
        : `CE QUI SE PRÉPARE (secret, ne le dis pas) : à la fin de la soirée, des brigands entreront dans l'auberge ; c'est le code qui le déclenche, pas toi. Tu peux faire monter une tension discrète (un homme encapuchonné seul au fond, qui fixe la porte et ne touche pas à sa bière), sans rien révéler.`,
      etat.resume && etat.resume.length ? `LE RÉSUMÉ DE LA PARTIE (écrit par toi plus tôt) :\n${etat.resume.map(l => `- ${l}`).join('\n')}` : '',
      PALIERS,
      FORMAT.replace('%COMPETENCES%', competences.join(', '))
    ];

    let tache;
    if (entree.type === 'ouverture') {
      tache = `TÂCHE : ouvre la partie. ${groupe ? "Les héros sont dans l'auberge du port (ils ne se connaissent pas encore, ou à peine)" : "Le héros arrive dans l'auberge du port"}, la soirée commence. Présente le lieu en quelques touches et donne ${groupe ? 'à chacun' : 'au héros'} une raison d'être là tirée de son historique. "scene" : {"type": "gratuit", "avec": null, "lieu": "auberge"}. Propose 3 choix.`;
    } else if (entree.type === 'action') {
      tache = `TÂCHE : ${qui} écrit librement : « ${texte(entree.texte, 300)} ».
- Si l'issue est incertaine et compte, ne la raconte pas : écris seulement la mise en place (1 ou 2 phrases, le héros commence son geste), mets "test" à {"competence": "...", "dd": N} et "choix" à [].
- Sinon, raconte la suite et propose 3 choix ("test" : null).
- Si le joueur demande une chose impossible pour son héros, dis-le avec douceur dans le récit et propose autre chose.`;
    } else if (entree.type === 'choix') {
      tache = `TÂCHE : ${qui} a choisi « ${texte(entree.texte, 200)} ». Raconte la suite et propose 3 nouveaux choix. "test" : null.`;
    } else if (entree.type === 'resultat') {
      const r = entree.resultat;
      tache = `TÂCHE : ${qui} a voulu « ${texte(entree.texte, 300)} ». Le code a lancé le dé : test de ${r.competence}, palier ${r.palier.toUpperCase()} (dé ${r.de} + ${r.bonus} = ${r.total}, DD ${r.dd}). Raconte l'issue selon ce palier, puis propose 3 nouveaux choix. "test" : null.`;
    } else if (entree.type === 'moment') {
      tache = `TÂCHE : le temps a passé, c'est maintenant le moment « ${m.nom.toLowerCase()} » du jour ${etat.jour}. Décris le changement (lumière, monde, ambiance) et propose 3 choix. "scene" : {"type": "gratuit", "avec": null, "lieu": "${etat.lieu}"}. ${RESUME}`;
    } else if (entree.type === 'epilogue') {
      tache = `TÂCHE : la bagarre vient de finir (${etat.combat === 'victoire' ? 'VICTOIRE' : 'DÉFAITE'}). Bilan du code : ${texte(entree.bilan, 400)}${entree.recit ? `\nLa fin du combat a déjà été racontée ainsi : « ${texte(entree.recit, 700)} ». Ne la répète pas : enchaîne.` : ''}
Raconte l'après, en 2 ou 3 paragraphes : la salle qui se remet, l'aubergiste, ce que deviennent les brigands à terre${etat.combat === 'defaite' ? ' (les héros se réveillent plus tard, soignés par l\'aubergiste ; les brigands sont partis)' : ''}. La nuit tombe : l'auberge se vide. Propose 3 choix pour la nuit (par exemple interroger un brigand, parler à l'aubergiste, fouiller, se reposer). "scene" : {"type": "gratuit", "avec": null, "lieu": "auberge"}. Mets à jour la mémoire des PNJ qui ont vu la bagarre ("pnj"). "fait" : une ligne sur l'issue de la bagarre. ${RESUME}`;
    } else if (entree.type === 'finale') {
      tache = `TÂCHE : la nuit s'achève et la soirée du prototype se termine ici. Écris la fin de la scène en 2 courts paragraphes (le calme revient, ${groupe ? 'les héros vont' : 'le héros va'} dormir ; une note d'attente pour la suite, sans rien inventer de ce qui n'est pas écrit). "choix" : []. "scene" : {"type": "gratuit", "avec": null, "lieu": "auberge"}. Mets à jour la mémoire des PNJ ("pnj") avec ce qu'ils retiendront de la soirée. ${RESUME}`;
    } else if (entree.type === 'declencheur') {
      const n = entree.joueurs || 1;
      const nb = n <= 1 ? '2 bandits' : n === 2 ? '3 bandits' : n === 3 ? '3 bandits et leur chef' : '4 bandits et leur chef';
      tache = `TÂCHE : la soirée touche à sa fin. La porte de l'auberge s'ouvre brutalement : ${nb} entrent, armés, et cherchent quelqu'un ou quelque chose (ne dis pas quoi : les auteurs ne l'ont pas encore écrit). Fais monter la tension en 2 ou 3 paragraphes et arrête-toi juste avant le premier coup. "scene" : {"type": "gratuit", "avec": null, "lieu": "auberge"}. "choix" : 3 choix pour réagir (ils serviront à l'étape du combat). Ajoute les brigands dans "pnj" (statut "hostile").`;
    }
    parts.push(tache);
    return parts.filter(Boolean).join('\n\n');
  }

  const API = { MOMENTS, ACTIONS_PAR_MOMENT, SUITES_MAX, GRATUITS_MAX, PNJ_DEPART,
    RESUME_MAX, SCENARIO, creer, moment, cout, depenser, passer, apresCombat, image, valider, noter, prompt, cle };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Partie = API;
})(typeof window !== 'undefined' ? window : this);

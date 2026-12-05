/* Sk'AI_Land — étape 3 : le MJ IA en solo.
   Le moteur (jeu/partie.js) garde l'état et vérifie l'IA ; les dés (regles/des.js) ; ici, l'écran.
   L'IA : capacité « sample » de l'artifact (le Claude du joueur). */
{
const P = window.Partie, D = window.Des, R = window.Regles;
const $ = id => document.getElementById(id);
const CLE_PARTIE = 'skailand-partie', CLE_TIER = 'skailand-mj-tier';
const COMPS = Object.keys(R.COMPETENCES);
const NOM_COMP = id => (R.COMPETENCES[id] || [id])[0];
const INTRO = [
  "La nuit tombe sur le port et l'auberge est pleine. On chante près de la cheminée, sous la tête de cerf ; à la galerie, quelqu'un rit trop fort.",
  "Derrière le comptoir, l'aubergiste au foulard rouge remplit des chopes de cuivre. Sur les tonneaux, le chat tigré dort, une patte sur le museau."
];

let imageVue = '', partie = null, sample = null, pret = false, occupe = false, derniere = null, journal = [];

/* ---------- sauvegarde ---------- */
function sauver() {
  try { localStorage.setItem(CLE_PARTIE, JSON.stringify({ partie, journal: journal.slice(-60) })); } catch (e) {}
}
function charger(heroId) {
  try {
    const s = JSON.parse(localStorage.getItem(CLE_PARTIE) || 'null');
    if (s && s.partie && s.partie.v === 1 && s.partie.heroId === heroId) { partie = s.partie; journal = s.journal || []; return; }
  } catch (e) {}
  nouvelle(heroId);
}
function nouvelle(heroId) {
  partie = P.creer({ moment: 'soiree', heroId });
  journal = INTRO.map(t => ({ c: '', t }));
  derniere = null;
  sauver();
}
function fiche() { return R.calculer(window.SkHeros.actif()); }
function tier() { try { return localStorage.getItem(CLE_TIER) === 'default' ? 'default' : 'quick'; } catch (e) { return 'quick'; } }

/* ---------- l'affichage ---------- */
function ligne(t, c) { journal.push({ c: c || '', t }); afficherLigne({ c, t }); }
function afficherLigne(l) {
  const p = document.createElement('p');
  if (l.c) p.className = l.c;
  p.textContent = l.t;
  $('recit').appendChild(p);
  $('recit').scrollTop = $('recit').scrollHeight;
}
function recit(texte) { String(texte).split(/\n{2,}|\n/).map(s => s.trim()).filter(Boolean).forEach(s => ligne(s)); }

function afficherTemps() {
  const m = P.moment(partie);
  $('titre').textContent = `L'auberge du port · Jour ${partie.jour} · ${m.nom}`;
  const pastilles = Array.from({ length: P.ACTIONS_PAR_MOMENT }, (_, i) =>
    `<i class="${i < partie.actions ? 'pleine' : ''}"></i>`).join('');
  $('heures').innerHTML = `<span class="temps" aria-label="${m.nom} : ${partie.actions} action(s) sur ${P.ACTIONS_PAR_MOMENT}">${m.nom}<span class="pastilles">${pastilles}</span></span>` +
    (partie.tour > 0 && !partie.fin && !partie.enAttente ? '<button type="button" id="b-passer">Passer</button>' : '');
  const b = $('b-passer');
  if (b) b.onclick = () => { if (occupe) return; partie.actions = 0; partie.fin = 'moment'; ligne('Tu laisses filer le temps.', 'note'); maj(); };
  const img = P.image(partie);
  if (img !== imageVue) { imageVue = img; window.SkScene.montrerImage(img); }
}

function etiquette(c) {
  const coutTxt = { nouvelle: '1 action', suite: 'suite de la scène', gratuit: 'gratuit' };
  const k = P.cout(partie, c.scene, c.avec);
  const parts = [`risque ${c.risque === 'eleve' ? 'élevé' : c.risque}`, k.cout ? coutTxt.nouvelle : coutTxt[k.type]];
  if (c.test) parts.push(`test de ${NOM_COMP(c.test.competence)}`);
  return parts.join(' · ');
}

function boutons(html) { $('choix').innerHTML = html; }
function afficherChoix() {
  const f = $('form-libre');
  f.hidden = true;
  if (!pret) { boutons('<p class="info attente">Connexion au narrateur…</p>'); return; }
  if (!sample) {
    boutons(`<p class="info">Le narrateur IA marche quand la page est ouverte dans Claude. Ouvre le lien de l'artifact dans l'app Claude ou sur claude.ai.</p>`);
    return;
  }
  if (occupe) { boutons('<p class="info attente">Le narrateur réfléchit…</p>'); return; }
  if (derniere && derniere.erreur) {
    boutons(`<p class="info">${derniere.erreur}</p><button type="button" class="grand" id="b-reessayer">Réessayer</button>`);
    $('b-reessayer').onclick = () => demander(derniere.entree);
    return;
  }
  if (partie.fin === 'declencheur' && !partie.brigands) {
    boutons(`<button type="button" class="grand" id="b-brigands">La porte s'ouvre…</button>`);
    $('b-brigands').onclick = () => demander({ type: 'declencheur', joueurs: 1 });
    return;
  }
  if (partie.fin === 'declencheur') {
    const txt = partie.combat ? `Combat fini : ${partie.combat === 'victoire' ? 'victoire' : 'défaite'}. La suite de l'histoire viendra aux prochaines étapes.`
      : 'Le plan sort : le combat commence.';
    boutons(`<p class="info">${txt}</p><button type="button" class="grand" id="b-plan">${partie.combat ? 'Revoir le plan' : 'Sortir le plan'}</button><button type="button" id="b-rejouer">Rejouer la soirée</button>`);
    // un combat déjà fini d'une soirée précédente : on en recommence un ; sinon on reprend où on en était
    $('b-plan').onclick = () => { const k = window.SkPlan && window.SkPlan.etat(); window.SkPlan.ouvrir({ neuf: !partie.combat && !!(k && k.fin) }); };
    $('b-rejouer').onclick = recommencer;
    return;
  }
  if (partie.tour === 0) {
    const f = fiche();
    boutons(`<button type="button" class="grand" id="b-commencer">Commencer la soirée avec ${esc(f.nom)}</button><p class="info">Le narrateur est le Claude de ton compte : la première fois, Claude te demande l'autorisation.</p>`);
    $('b-commencer').onclick = () => demander({ type: 'ouverture' });
    return;
  }
  if (partie.enAttente) {
    const t = partie.enAttente.test;
    boutons(`<div class="lancer"><div class="d20" id="d20" aria-hidden="true">20</div><div><b>Test de ${esc(NOM_COMP(t.competence))}</b><span class="info">C'est toi qui lances.</span></div><button type="button" class="grand" id="b-lancer">Lancer le d20</button></div>`);
    $('b-lancer').onclick = lancer;
    return;
  }
  if (partie.fin === 'moment') {
    const soir = P.moment(partie).id === 'soiree';
    boutons(`<button type="button" class="grand" id="b-suite">${soir ? 'La soirée avance…' : 'Le temps passe…'}</button>`);
    $('b-suite').onclick = finMoment;
    return;
  }
  boutons(partie.choix.map((c, i) =>
    `<button type="button" data-i="${i}"><b>${i + 1}</b><span><span class="t">${esc(c.texte)}</span><span class="risque">${esc(etiquette(c))}</span></span></button>`).join(''));
  f.hidden = false;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function maj() { afficherTemps(); afficherChoix(); sauver(); }

/* ---------- l'IA ---------- */
async function demander(entree) {
  if (occupe || !sample) return;
  occupe = true; derniere = { entree };
  afficherChoix();
  const attendu = entree.type === 'action' ? 'test' : 'recit';
  let rep;
  try {
    const brut = await sample.json(P.prompt(partie, fiche(), entree, COMPS), { modelTier: tier(), cache: false });
    const v = P.valider(brut, COMPS, attendu);
    if (!v.ok) throw { code: 'format', message: v.erreurs.join(', ') };
    rep = v.rep;
  } catch (e) {
    occupe = false;
    const code = e && e.code;
    if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled') {
      sample = null; derniere = null;
    } else {
      derniere = { entree, erreur: code === 'rate_limited' ? 'Trop de demandes pour l\'instant : attends un peu, puis réessaie.'
        : code === 'session_expired' ? 'Ta session Claude a expiré : reconnecte-toi, puis réessaie.'
        : 'Le narrateur s\'est embrouillé.' };
      console.warn('MJ :', e);
    }
    maj(); return;
  }
  occupe = false; derniere = null;
  appliquer(entree, rep);
}

function appliquer(entree, rep) {
  /* Texte libre dont l'issue est incertaine : la mise en place, puis le dé. */
  if (entree.type === 'action' && rep.test) {
    recit(rep.recit);
    partie.enAttente = { texte: entree.texte, test: rep.test };
    maj(); return;
  }
  const action = entree.type === 'action' || entree.type === 'choix' || entree.type === 'resultat';
  if (action) {
    /* Un choix proposé garde le coût affiché sur son bouton ; un texte libre prend celui que dit l'IA. */
    if (entree.scene) P.depenser(partie, entree.scene, entree.avec);
    else P.depenser(partie, rep.scene.type, rep.scene.avec);
  }
  recit(rep.recit);
  P.noter(partie, entree.texte || null, rep, entree.resultat || null);
  if (entree.type === 'declencheur') { partie.fin = 'declencheur'; partie.brigands = true; }
  maj();
}

/* ---------- les gestes du joueur ---------- */
function jouerChoix(i) {
  const c = partie.choix[i]; if (!c || occupe) return;
  ligne(c.texte, 'moi');
  if (c.test) { partie.enAttente = { texte: c.texte, test: c.test, scene: c.scene, avec: c.avec }; maj(); return; }
  demander({ type: 'choix', texte: c.texte, scene: c.scene, avec: c.avec });
}

function lancer() {
  if (occupe || !partie.enAttente) return;
  const { texte, test, scene, avec } = partie.enAttente;
  const comp = fiche().competences.find(c => c.id === test.competence);
  const de = D.d20();
  const r = D.resoudre(comp, test.dd, de);
  const fin = () => {
    partie.enAttente = null;
    ligne(`Dé : ${r.de} ${r.bonus >= 0 ? '+' : '−'} ${Math.abs(r.bonus)} = ${r.total}${r.affiche ? ' · ' + r.affiche : ''}`, 'de ' + r.palier);
    demander({ type: 'resultat', texte, resultat: r, scene, avec });
  };
  const el = $('d20'), b = $('b-lancer');
  b.disabled = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = de; setTimeout(fin, 300); return; }
  let n = 0;
  const t = setInterval(() => {
    el.textContent = n < 9 ? D.d20() : de;
    el.classList.toggle('roule', n < 9);
    if (++n > 9) { clearInterval(t); setTimeout(fin, 500); }
  }, 70);
}

function finMoment() {
  if (occupe) return;
  const r = P.passer(partie);
  if (r.declencheur) {
    ligne('— La porte de l\'auberge s\'ouvre —', 'note');
    demander({ type: 'declencheur', joueurs: 1 });
  } else {
    ligne(`— ${P.moment(partie).nom}${r.nouveauJour ? `, jour ${partie.jour}` : ''} —`, 'note');
    if (r.repos) ligne('La nuit t\'a reposé : PV et sorts reviennent.', 'note');
    demander({ type: 'moment' });
  }
}

function recommencer() {
  if (occupe) return;
  nouvelle(window.SkHeros.actif().id);
  $('recit').replaceChildren(); journal.forEach(afficherLigne);
  maj();
}

/* ---------- le carnet ---------- */
function carnet() {
  const m = P.moment(partie);
  $('k-lieu').textContent = `La ville portuaire, l'auberge du port. Jour ${partie.jour}, ${m.nom.toLowerCase()} : ${partie.actions} action(s) sur ${P.ACTIONS_PAR_MOMENT}.`;
  const faits = ["Arrivée à l'auberge du port.", ...partie.faits.map(f => f.texte)];
  $('k-faits').replaceChildren(...faits.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
  const statut = { allie: 'allié', neutre: 'neutre', hostile: 'hostile' };
  $('k-pnj').replaceChildren(...Object.values(partie.pnjs).map(p => {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = p.nom;
    li.append(b, ` (${statut[p.statut] || p.statut}${p.invente ? ', inventé par le MJ' : ''})${p.portrait ? ' : ' + p.portrait : ''}`);
    if (p.souvenirs.length) { const s = document.createElement('small'); s.textContent = ' Se souvient : ' + p.souvenirs.map(x => x.replace(/^tour \d+ : /, '')).join(' ; '); li.append(s); }
    return li;
  }));
  window.SkScene.ouvrir($('v-carnet'));
}

/* ---------- démarrage ---------- */
$('choix').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) jouerChoix(+b.dataset.i); });
$('form-libre').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('libre').value.trim(); if (!t || occupe) return;
  $('libre').value = '';
  ligne(t, 'moi');
  demander({ type: 'action', texte: t });
});
$('b-carnet').addEventListener('click', carnet);
$('b-recommencer').addEventListener('click', () => { recommencer(); window.SkScene.fermer($('v-apropos')); });
$('mj-tier').value = tier();
$('mj-tier').addEventListener('change', e => { try { localStorage.setItem(CLE_TIER, e.target.value); } catch (x) {} });

window.addEventListener('skailand-heros', e => {
  if (!partie || occupe || e.detail.id === partie.heroId) return;
  nouvelle(e.detail.id);
  $('recit').replaceChildren(); journal.forEach(afficherLigne);
  ligne(`Nouveau héros : la soirée recommence avec ${fiche().nom}.`, 'note');
  maj();
});

/* La fin du combat (plan-vue.js) : un fait dans le carnet, et la suite. */
window.addEventListener('skailand-combat-fin', e => {
  if (!partie || partie.fin !== 'declencheur' || partie.combat) return;
  partie.combat = e.detail.fin;
  partie.faits.push({ tour: partie.tour, jour: partie.jour, moment: P.moment(partie).nom,
    texte: `Bagarre à l'auberge : ${e.detail.fin === 'victoire' ? 'victoire' : 'défaite'} (${e.detail.texte.replace(/\.$/, '')}).` });
  ligne(`— Le combat est fini : ${e.detail.fin === 'victoire' ? 'victoire' : 'défaite'} —`, 'note');
  maj();
});
window.SkMJ = { sample: () => sample, tier };

charger(window.SkHeros.actif().id);
journal.forEach(afficherLigne);
maj();
(async () => {
  try { sample = await window.claude?.use?.('sample'); } catch (e) { sample = null; }
  pret = true;
  maj();
})();
}

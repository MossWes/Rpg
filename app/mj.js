/* Sk'AI_Land — étapes 3 et 6 : le MJ IA, en solo ou à plusieurs.
   Le moteur (jeu/partie.js) garde l'état et vérifie l'IA ; les dés (regles/des.js) ; ici, l'écran.
   L'IA : capacité « sample » de l'artifact (le Claude du joueur ; à plusieurs, celui de l'hôte).
   À plusieurs (table.js) : l'hôte joue ce fichier comme en solo et publie l'état ; les autres l'affichent
   et lui envoient leurs gestes (choix, texte libre, dé). */
{
const P = window.Partie, D = window.Des, R = window.Regles, T = window.SkTable;
const $ = id => document.getElementById(id);
const CLE_PARTIE = 'skailand-partie', CLE_TIER = 'skailand-mj-tier';
const COMPS = Object.keys(R.COMPETENCES);
const NOM_COMP = id => (R.COMPETENCES[id] || [id])[0];
const INTRO = [
  "La nuit tombe sur le port et l'auberge est pleine. On chante près de la cheminée, sous la tête de cerf ; à la galerie, quelqu'un rit trop fort.",
  "Derrière le comptoir, l'aubergiste au foulard rouge remplit des chopes de cuivre. Sur les tonneaux, le chat tigré dort, une patte sur le museau."
];

let imageVue = '', partie = null, sample = null, pret = false, occupe = false, derniere = null, journal = [];
let envoye = false;       // invité : un geste parti, en attente de l'hôte
let hote = null;          // invité : { occupe, erreur } lus dans l'état partagé

const mode = () => T.mode();
const invite = () => mode() === 'invite';
const multi = () => mode() !== 'solo';
const moi = () => T.monHeroId();

/* ---------- sauvegarde ---------- */
function sauver() {
  if (invite()) return;
  try { localStorage.setItem(CLE_PARTIE, JSON.stringify({ partie, journal: journal.slice(-60) })); } catch (e) {}
}
function publier() {
  if (mode() !== 'hote') return;
  T.publier('mj', { partie, journal: journal.slice(-60), occupe, erreur: derniere && derniere.erreur || null });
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
/* Les fiches des héros à la table (en solo, le héros actif). */
function fiches() { return T.joueurs().map(j => R.calculer(j.heros)); }
function ficheDe(heroId) { const h = T.heros(heroId) || window.SkHeros.actif(); return R.calculer(h); }
const nomDe = heroId => ficheDe(heroId).nom || 'Un héros';
/* Le narrateur : le meilleur modèle Claude par défaut (Opus), via le compte de l'hôte (capacité sample).
   Si Opus n'est pas disponible pour ce compte, Claude prend le meilleur palier qu'il peut (modelTier complex). */
function tier() { try { const v = localStorage.getItem(CLE_TIER); return v === 'quick' || v === 'default' || v === 'meilleur' ? v : 'vps'; } catch (e) { return 'vps'; } }
function reglages() {
  const t = tier();
  return t === 'meilleur' || t === 'vps' ? { model: 'claude-opus-5-5', modelTier: 'complex', effort: 'medium' } : { modelTier: t };
}
/* Le narrateur du VPS : un connecteur MCP de l'hôte (serveur/narrateur dans le dépôt), qui fait raconter un modèle Ollama.
   S'il ne répond pas, Claude prend le relais (Opus) et une note le dit. */
const MCP_SERVEUR = 'Skailand narrateur';
let mcp, secours = false;
function jsonDe(texte) {
  const t = String(texte || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw { code: 'format', message: 'pas de JSON' };
  return JSON.parse(t.slice(a, b + 1));
}
async function viaVPS(prompt) {
  if (mcp === undefined) { try { mcp = await window.claude?.use?.('mcp'); } catch (e) { mcp = null; } }
  if (!mcp) throw { code: 'mcp_absent' };
  const r = await mcp.callTool(MCP_SERVEUR, 'narrer', { prompt, json: true });
  const p = r && r.payload !== undefined ? r.payload : r;
  const texte = typeof p === 'string' ? p
    : p && typeof p.texte === 'string' ? p.texte
    : p && p.structuredContent && typeof p.structuredContent.texte === 'string' ? p.structuredContent.texte
    : p && Array.isArray(p.content) ? p.content.map(c => c && c.text || '').join('') : '';
  return jsonDe(texte);
}
/* Un appel à l'IA, pour le récit (narrateur : true) ou pour la tactique des brigands (narrateur : false, rapide). */
async function appel(prompt, narrateur) {
  if (tier() === 'vps') {
    try { const v = await viaVPS(prompt); secours = false; return v; }
    catch (e) { console.warn('Narrateur du VPS :', e); secours = true; }
  }
  return sample.json(prompt, Object.assign(narrateur ? reglages() : { modelTier: 'quick' }, { cache: false }));
}

/* ---------- l'affichage ---------- */
function ligne(t, c, par) { const l = { c: c || '', t }; if (par) l.par = par; journal.push(l); afficherLigne(l); }
function afficherLigne(l) {
  const p = document.createElement('p');
  let c = l.c;
  if (l.par && c === 'moi' && l.par !== moi()) c = 'autre';
  if (c) p.className = c;
  p.textContent = l.par && multi() && c !== 'note' && !/^de /.test(c) ? `${nomDe(l.par)} : ${l.t}` : l.t;
  $('recit').appendChild(p);
  $('recit').scrollTop = $('recit').scrollHeight;
}
function toutLeRecit() { $('recit').replaceChildren(); journal.forEach(afficherLigne); }
function recit(texte) { String(texte).split(/\n{2,}|\n/).map(s => s.trim()).filter(Boolean).forEach(s => ligne(s)); }

function afficherTemps() {
  const m = P.moment(partie);
  const ou = { auberge: "L'auberge du port", rue: partie.jour >= 2 && m.id === 'soiree' ? "La place de la ville" : 'La rue du port', port: 'Le quai' }[partie.lieu] || "L'auberge du port";
  $('titre').textContent = `${ou} · Jour ${partie.jour} · ${m.nom}`;
  const pastilles = Array.from({ length: P.ACTIONS_PAR_MOMENT }, (_, i) =>
    `<i class="${i < partie.actions ? 'pleine' : ''}"></i>`).join('');
  $('heures').innerHTML = `<span class="temps" aria-label="${m.nom} : ${partie.actions} action(s) sur ${P.ACTIONS_PAR_MOMENT}">${m.nom}<span class="pastilles">${pastilles}</span></span>` +
    (partie.tour > 0 && !partie.fin && !partie.enAttente ? '<button type="button" id="b-passer">Passer</button>' : '');
  const b = $('b-passer');
  if (b) b.onclick = () => geste({ type: 'passer' });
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
  if (invite()) {
    if (!hote) { boutons(`<p class="info attente">En attente de l'hôte de la table ${esc(T.code())}…</p>`); return; }
    if (hote.occupe || envoye) { boutons(`<p class="info attente">${hote.occupe ? 'Le narrateur réfléchit…' : "L'hôte reçoit ton geste…"}</p>`); return; }
    if (hote.erreur) { boutons(`<p class="info">${esc(hote.erreur)} L'hôte peut réessayer.</p>`); return; }
  } else {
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
  }
  if (partie.fin === 'scene') {
    const fini = partie.chapitreFini ? "Fin du chapitre 1 : vous embarquez pour le volcan des nains. Le carnet résume l'aventure." : 'La soirée est finie : le carnet la résume.';
    boutons(`<p class="info">${fini}</p><button type="button" class="grand" id="b-carnet-fin">Ouvrir le carnet</button>${invite() ? '' : '<button type="button" id="b-rejouer">Rejouer depuis le début</button>'}`);
    $('b-carnet-fin').onclick = carnet;
    if ($('b-rejouer')) $('b-rejouer').onclick = recommencer;
    return;
  }
  if (partie.epilogue) {
    boutons(`<button type="button" class="grand" id="b-epilogue">La nuit tombe sur l'auberge…</button>`);
    $('b-epilogue').onclick = () => geste({ type: 'epilogue' });
    return;
  }
  if (partie.fin === 'declencheur' && !partie.brigands) {
    boutons(`<button type="button" class="grand" id="b-brigands">La porte s'ouvre…</button>`);
    $('b-brigands').onclick = () => geste({ type: 'brigands' });
    return;
  }
  if (partie.fin === 'declencheur') {
    const txt = partie.combat ? `Combat fini : ${partie.combat === 'victoire' ? 'victoire' : 'défaite'}. La suite de l'histoire viendra aux prochaines étapes.`
      : 'Le plan sort : le combat commence.';
    boutons(`<p class="info">${txt}</p><button type="button" class="grand" id="b-plan">${partie.combat ? 'Revoir le plan' : 'Sortir le plan'}</button>${invite() ? '' : '<button type="button" id="b-rejouer">Rejouer la soirée</button>'}`);
    // un combat déjà fini d'une soirée précédente : on en recommence un ; sinon on reprend où on en était
    $('b-plan').onclick = () => { const k = window.SkPlan && window.SkPlan.etat(); window.SkPlan.ouvrir({ neuf: !invite() && !partie.combat && !!(k && k.fin) }); };
    if ($('b-rejouer')) $('b-rejouer').onclick = recommencer;
    return;
  }
  if (partie.tour === 0) {
    const nom = multi() ? 'toute la table' : ficheDe(moi()).nom;
    boutons(`<button type="button" class="grand" id="b-commencer">Commencer la soirée avec ${esc(nom)}</button><p class="info">${invite() ? "Le narrateur est le Claude de l'hôte." : 'Le narrateur est le Claude de ton compte : la première fois, Claude te demande l\'autorisation.'}</p>`);
    $('b-commencer').onclick = () => geste({ type: 'commencer' });
    return;
  }
  if (partie.enAttente) {
    const t = partie.enAttente.test, par = partie.enAttente.par || moi();
    if (par !== moi()) { boutons(`<p class="info attente">${esc(nomDe(par))} lance le d20 (test de ${esc(NOM_COMP(t.competence))})…</p>`); return; }
    boutons(`<div class="lancer"><div class="d20" id="d20" aria-hidden="true">20</div><div><b>Test de ${esc(NOM_COMP(t.competence))}</b><span class="info">C'est toi qui lances.</span></div><button type="button" class="grand" id="b-lancer">Lancer le d20</button></div>`);
    $('b-lancer').onclick = lancer;
    return;
  }
  if (partie.fin === 'moment') {
    const soir = P.moment(partie).id === 'soiree';
    const texteSuite = soir ? (partie.jour >= 2 ? 'La fête touche à sa fin…' : 'La soirée avance…') : 'Le temps passe…';
    boutons(`<button type="button" class="grand" id="b-suite">${texteSuite}</button>`);
    $('b-suite').onclick = () => geste({ type: 'suite' });
    return;
  }
  boutons(partie.choix.map((c, i) =>
    `<button type="button" data-i="${i}"><b>${i + 1}</b><span><span class="t">${esc(c.texte)}</span><span class="risque">${esc(etiquette(c))}</span></span></button>`).join(''));
  f.hidden = false;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function maj() { afficherTemps(); afficherChoix(); sauver(); publier(); }

/* ---------- l'IA ---------- */
async function demander(entree) {
  if (occupe || !sample) return;
  occupe = true; derniere = { entree };
  maj();
  const attendu = entree.type === 'action' ? 'test' : entree.type === 'finale' ? 'fin' : 'recit';
  if (entree.par && multi()) entree = Object.assign({}, entree, { parId: entree.par, par: nomDe(entree.par) });
  let rep;
  try {
    const f = multi() ? fiches() : ficheDe(moi());
    const avant = secours;
    const brut = await appel(P.prompt(partie, f, entree, COMPS), true);
    if (secours && !avant) ligne("Le narrateur du VPS ne répond pas : Claude prend le relais. Vérifie le connecteur « Skailand narrateur ».", 'note');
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
  /* Texte libre dont l'issue est incertaine : la mise en place, puis le dé (lancé par celui qui a agi). */
  if (entree.type === 'action' && rep.test) {
    recit(rep.recit);
    partie.enAttente = { texte: entree.texte, test: rep.test, par: entree.parId || moi() };
    maj(); return;
  }
  const action = entree.type === 'action' || entree.type === 'choix' || entree.type === 'resultat';
  if (action) {
    /* Un choix proposé garde le coût affiché sur son bouton ; un texte libre prend celui que dit l'IA. */
    if (entree.scene) P.depenser(partie, entree.scene, entree.avec);
    else P.depenser(partie, rep.scene.type, rep.scene.avec);
  }
  recit(rep.recit);
  P.noter(partie, entree.texte ? (entree.par && multi() ? entree.par + ' : ' : '') + entree.texte : null, rep, entree.resultat || null);
  if (entree.type === 'declencheur') { partie.fin = 'declencheur'; partie.brigands = true; }
  if (entree.type === 'epilogue') delete partie.epilogue;
  if (entree.type === 'finale') { partie.fin = 'scene'; partie.choix = []; }
  maj();
}

/* ---------- les gestes ---------- */
/* Un geste du joueur : appliqué ici (solo, hôte), ou envoyé à l'hôte (invité). */
function geste(g) {
  if (invite()) {
    if (envoye || (hote && hote.occupe)) return;
    envoye = true; afficherChoix();
    T.envoyer(Object.assign({ cible: 'mj' }, g));
    setTimeout(() => { if (envoye) { envoye = false; afficherChoix(); } }, 15000);
    return;
  }
  executer(g, moi());
}
/* L'hôte (ou le solo) applique un geste, d'où qu'il vienne. */
function executer(g, par) {
  if (occupe) return;
  if (g.type === 'choix') return jouerChoix(g.i, par);
  if (g.type === 'libre') {
    const t = String(g.texte || '').trim().slice(0, 300); if (!t) return;
    ligne(t, 'moi', par);
    return demander({ type: 'action', texte: t, par });
  }
  if (g.type === 'lancer') return resoudreDe(par, g.de);
  if (g.type === 'commencer' && partie.tour === 0) return demander({ type: 'ouverture' });
  if (g.type === 'brigands' && partie.fin === 'declencheur' && !partie.brigands) return demander({ type: 'declencheur', joueurs: T.joueurs().length });
  if (g.type === 'suite' && partie.fin === 'moment') return finMoment();
  if (g.type === 'epilogue' && partie.epilogue) return demander(Object.assign({ type: 'epilogue' }, partie.epilogue));
  if (g.type === 'passer' && partie.tour > 0 && !partie.fin && !partie.enAttente) {
    partie.actions = 0; partie.fin = 'moment';
    ligne(multi() ? `${nomDe(par)} propose de laisser filer le temps.` : 'Tu laisses filer le temps.', 'note');
    maj();
  }
}
function jouerChoix(i, par) {
  const c = partie.choix[i]; if (!c || occupe) return;
  ligne(c.texte, 'moi', par);
  if (c.test) { partie.enAttente = { texte: c.texte, test: c.test, scene: c.scene, avec: c.avec, par }; maj(); return; }
  demander({ type: 'choix', texte: c.texte, scene: c.scene, avec: c.avec, par });
}

/* Le d20 roule chez celui qui lance ; le résultat est calculé chez l'hôte (ou en solo). */
function lancer() {
  if (!partie.enAttente) return;
  const el = $('d20'), b = $('b-lancer');
  b.disabled = true;
  const de = D.d20();
  const fin = () => geste({ type: 'lancer', de });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = de; setTimeout(fin, 300); return; }
  let n = 0;
  const t = setInterval(() => {
    el.textContent = n < 9 ? D.d20() : de;
    el.classList.toggle('roule', n < 9);
    if (++n > 9) { clearInterval(t); setTimeout(fin, 500); }
  }, 70);
}
function resoudreDe(par, deRecu) {
  if (!partie.enAttente || (partie.enAttente.par || moi()) !== par) return;
  const { texte, test, scene, avec } = partie.enAttente;
  const comp = ficheDe(par).competences.find(c => c.id === test.competence);
  // le dé vient du joueur qui a lancé (il l'a vu rouler) ; l'hôte vérifie qu'il est bien entre 1 et 20
  const de = Number.isInteger(deRecu) && deRecu >= 1 && deRecu <= 20 ? deRecu : D.d20();
  const r = D.resoudre(comp, test.dd, de);
  partie.enAttente = null;
  ligne(`${multi() ? nomDe(par) + ', d' : 'D'}é : ${r.de} ${r.bonus >= 0 ? '+' : '−'} ${Math.abs(r.bonus)} = ${r.total}${r.affiche ? ' · ' + r.affiche : ''}`, 'de ' + r.palier);
  demander({ type: 'resultat', texte, resultat: r, scene, avec, par });
}

function finMoment() {
  if (occupe) return;
  const r = P.passer(partie);
  if (r.finScene) {
    ligne(r.chapitre ? '— La fête s\'achève : le bateau attend à l\'aube —' : '— Le jour va se lever : la soirée s\'achève —', 'note');
    demander({ type: 'finale' });
  } else if (r.declencheur) {
    ligne('— La porte de l\'auberge s\'ouvre —', 'note');
    demander({ type: 'declencheur', joueurs: T.joueurs().length });
  } else {
    ligne(`— ${P.moment(partie).nom}${r.nouveauJour ? `, jour ${partie.jour}` : ''} —`, 'note');
    if (r.repos) ligne(multi() ? 'La nuit vous a reposés : PV et sorts reviennent.' : 'La nuit t\'a reposé : PV et sorts reviennent.', 'note');
    const d = P.debutMoment(partie);
    if (d && d.objet === 'parchemin') ligne(multi() ? 'Le parchemin ancien est maintenant dans votre carnet.' : 'Le parchemin ancien est maintenant dans ton carnet.', 'note');
    demander({ type: 'moment' });
  }
}

function recommencer() {
  if (occupe || invite()) return;
  nouvelle(window.SkHeros.actif().id);
  toutLeRecit();
  if (mode() === 'hote') ligne(`Table ${T.code()} : la soirée recommence pour tout le monde.`, 'note');
  maj();
}

/* ---------- le carnet ---------- */
function carnet() {
  const m = P.moment(partie);
  $('k-lieu').textContent = `La ville portuaire, ${({ auberge: "l'auberge du port", rue: 'la ville', port: 'le quai' })[partie.lieu] || "l'auberge du port"}. Jour ${partie.jour}, ${m.nom.toLowerCase()} : ${partie.actions} action(s) sur ${P.ACTIONS_PAR_MOMENT}.`;
  const faits = ["Arrivée à l'auberge du port.", ...partie.faits.map(f => f.texte)];
  const objets = partie.objets || [];
  $('k-objets-bloc').hidden = !objets.length;
  $('k-objets').replaceChildren(...objets.map(o => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = o.nom; li.append(b, ' : ' + o.desc); if (o.img) { const a = document.createElement('a'); a.href = `images/${o.img}.webp`; a.target = '_blank'; a.rel = 'noopener'; const im = document.createElement('img'); im.src = `images/${o.img}.webp`; im.alt = o.nom; im.className = 'objet-img'; a.append(im); li.append(a); } return li; }));
  const res = partie.resume || [];
  $('k-resume-bloc').hidden = !res.length;
  $('k-resume').replaceChildren(...res.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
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

/* ---------- à plusieurs ---------- */
/* Invité : l'état partagé de l'hôte arrive. */
function recevoir(etat) {
  const mj = etat && etat.mj;
  if (!invite() || !mj || !mj.partie) { hote = null; afficherChoix(); return; }
  const neuf = JSON.stringify(mj.journal) !== JSON.stringify(journal);
  partie = mj.partie; journal = mj.journal || [];
  hote = { occupe: !!mj.occupe, erreur: mj.erreur || null };
  envoye = false;
  if (neuf) toutLeRecit();
  afficherTemps(); afficherChoix();
}
T.on('etat', recevoir);
/* Hôte : les gestes des autres joueurs. */
T.on('cmd', (c, j) => { if (c.cible === 'mj' && mode() === 'hote') executer(c, j.heroId); });
T.on('mode', (m, creation) => {
  hote = null; envoye = false;
  if (m === 'hote') {
    const mj = T.partage('mj');
    if (!creation && mj && mj.partie) { partie = mj.partie; journal = mj.journal || []; }
    else {
      nouvelle(window.SkHeros.actif().id);
      journal.push({ c: 'note', t: `Table ${T.code()} : la soirée commence pour tout le monde. Donne le code aux autres joueurs.` });
    }
  } else if (m === 'invite') { journal = []; recevoir({ mj: T.partage('mj') }); }
  else charger(window.SkHeros.actif().id);
  toutLeRecit();
  maj();
});
T.on('joueurs', () => { if (multi()) { toutLeRecit(); afficherChoix(); } });

/* ---------- démarrage ---------- */
$('choix').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) geste({ type: 'choix', i: +b.dataset.i }); });
$('form-libre').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('libre').value.trim(); if (!t || occupe) return;
  $('libre').value = '';
  geste({ type: 'libre', texte: t });
});
$('b-carnet').addEventListener('click', carnet);
$('b-recommencer').addEventListener('click', () => { recommencer(); window.SkScene.fermer($('v-apropos')); });
$('mj-tier').value = tier();
$('mj-tier').addEventListener('change', e => { try { localStorage.setItem(CLE_TIER, e.target.value); } catch (x) {} });

window.addEventListener('skailand-heros', e => {
  if (multi() || !partie || occupe || e.detail.id === partie.heroId) return;
  nouvelle(e.detail.id);
  toutLeRecit();
  ligne(`Nouveau héros : la soirée recommence avec ${ficheDe(moi()).nom}.`, 'note');
  maj();
});

/* La fin du combat (plan-vue.js) : un fait dans le carnet, et la suite. */
window.addEventListener('skailand-combat-fin', e => {
  if (invite() || !partie || partie.fin !== 'declencheur' || partie.combat) return;
  P.apresCombat(partie, e.detail.fin);
  partie.choix = [];
  partie.epilogue = { bilan: e.detail.texte, recit: e.detail.recit || '' };
  partie.faits.push({ tour: partie.tour, jour: partie.jour, moment: P.moment(partie).nom,
    texte: `Bagarre à l'auberge : ${e.detail.fin === 'victoire' ? 'victoire' : 'défaite'} (${e.detail.texte.replace(/\.$/, '')}).` });
  ligne(`— Le combat est fini : ${e.detail.fin === 'victoire' ? 'victoire' : 'défaite'} —`, 'note');
  if (e.detail.recit) recit(e.detail.recit);
  maj();
  demander(Object.assign({ type: 'epilogue' }, partie.epilogue));
});
window.SkMJ = { sample: () => sample, tier, reglages, appel, partie: () => partie };

charger(window.SkHeros.actif().id);
toutLeRecit();
maj();
(async () => {
  try { sample = await window.claude?.use?.('sample'); } catch (e) { sample = null; }
  pret = true;
  maj();
})();
}

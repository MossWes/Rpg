/* Sk'AI_Land — étapes 4 et 5 : le plan de l'auberge à l'écran et le combat contre les brigands.
   Grille : donnees/plan-auberge.js ; déplacements : jeu/plan.js ; règles du combat : jeu/combat.js.
   L'IA (le Claude du joueur, via mj.js) choisit la tactique des brigands et raconte la fin ; le code calcule tout. */
{
const G = window.Plan, PLAN = window.PlanAuberge, R = window.Regles, K = window.Combat;
const $ = id => document.getElementById(id);
const CLE = 'skailand-combat';
const COULEUR = { guerrier: '#a8322a', rodeur: '#4f7a3a', roublard: '#5a4a7a', clerc: '#c89a2e' };
/* Où est le centre du socle dans l'image de la figurine (fractions). */
const SOCLE = { repos: [0.498, 0.585], combat: [0.513, 0.733] };
const LENT = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const attendre = ms => new Promise(r => setTimeout(r, LENT() ? ms : 0));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let c = null, heroC = null, ouvert = false, occupe = false, zoom = false, mode = null, recitFin = '', ia = '';

function heros() { return window.SkHeros.actif(); }
function moi() { return c && K.acteur(c, 'h1'); }
function sauver() { try { localStorage.setItem(CLE, JSON.stringify({ heroId: heros().id, c, recitFin })); } catch (e) {} }
function nouveau() {
  const h = heros();
  c = K.creer({ plan: PLAN, heros: [{ id: 'h1', h, fiche: R.calculer(h) }], placement: true });
  heroC = h.id; mode = null; recitFin = ''; ia = '';
  sauver();
}
function charger() {
  try {
    const s = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (s && s.c && s.c.v === 1 && s.heroId === heros().id) { c = K.reprendre(s.c, PLAN); heroC = s.heroId; recitFin = s.recitFin || ''; return true; }
  } catch (e) {}
  return false;
}
const pct = v => (v * 100).toFixed(3) + '%';
const posCase = (x, y) => `left:${pct(PLAN.origine[0] + x * PLAN.taille[0])};top:${pct(PLAN.origine[1] + y * PLAN.taille[1])}`;

/* ---------- le dessin du plan ---------- */
function construire() {
  const cadre = $('plan-cadre');
  cadre.innerHTML = `<img src="${PLAN.image}" alt="Le plan de l'auberge, vu de dessus"><div class="cases" id="plan-cases"></div><div class="figs" id="plan-figs"></div>`;
  cadre.querySelector('img').addEventListener('load', () => { if (zoom) centrer(); });
  $('plan-cases').addEventListener('click', toucher);
  if (!$('de-combat')) {
    const d = document.createElement('div');
    d.id = 'de-combat'; d.className = 'de-combat'; d.hidden = true; d.setAttribute('aria-hidden', 'true');
    $('plan').parentElement.appendChild(d);
  }
}
function monTour() { return c && !c.fin && !c.phase && K.tour(c).camp === 'heros' && moi().etat === 'actif'; }

function dessinerCases() {
  const html = [];
  if (c.phase === 'placement') K.placesLibres(c).forEach(([x, y]) => html.push(`<i class="atteignable" style="${posCase(x, y)}"></i>`));
  else if (monTour() && !occupe) {
    if (mode && mode.attaque) {
      K.cibles(c, 'h1', mode.attaque).forEach(t => { const e = K.acteur(c, t.id); html.push(`<i class="cible" style="${posCase(e.pos[0], e.pos[1])}"></i>`); });
    } else if (moi().reste > 0) {
      for (const v of K.deplacements(c, 'h1').values()) {
        if (v.cout === 0) continue;
        html.push(`<i class="atteignable${v.cout === moi().reste ? ' bord' : ''}" style="${posCase(v.x, v.y)}"></i>`);
      }
    }
  }
  $('plan-cases').innerHTML = html.join('');
}

function placer(el, pos) {
  const [fx, fy] = G.centre(PLAN, pos[0], pos[1]);
  el.style.left = pct(fx); el.style.top = pct(fy);
}
function dessinerFigurines() {
  const h = heros(), figs = $('plan-figs');
  figs.replaceChildren();
  c.acteurs.forEach(a => {
    if (a.etat === 'fui') return;
    const d = document.createElement('div');
    d.id = 'fig-' + a.id; d.title = a.nom;
    if (a.camp === 'brigands') {
      d.className = 'pion ennemi' + (a.etat !== 'actif' ? ' ko' : '') + (a.pv < a.pvMax && a.etat === 'actif' ? ' blesse' : '');
      d.innerHTML = `<span>${a.type === 'malfrat' ? 'M' : 'B'}${a.id.slice(1)}</span>`;
    } else if (h.figurine) {
      const combat = !!h.figurineCombat && !c.phase;   // posture de combat dès l'initiative
      d.className = 'fig' + (a.etat !== 'actif' ? ' ko' : '');
      const img = document.createElement('img');
      img.src = combat ? h.figurineCombat : h.figurine; img.alt = a.nom;
      const s = combat ? SOCLE.combat : SOCLE.repos;
      d.style.transform = `translate(${-s[0] * 100}%, ${-s[1] * 100}%)`;
      d.appendChild(img);
    } else {
      d.className = 'pion heros' + (a.etat !== 'actif' ? ' ko' : '');
      d.style.setProperty('--c', COULEUR[h.classe] || '#555');
      const s = document.createElement('span'); s.textContent = (a.nom || '?').charAt(0).toUpperCase(); d.appendChild(s);
    }
    placer(d, a.pos);
    figs.appendChild(d);
  });
}

/* ---------- le panneau sous le récit ---------- */
function bouton(id, texte, aide, cls) {
  return `<button type="button" data-k="${id}"${cls ? ` class="${cls}"` : ''}>${esc(texte)}${aide ? `<small>${esc(aide)}</small>` : ''}</button>`;
}
function dessinerPanneau() {
  const a = moi();
  const ordre = c.ordre.map((k, i) => {
    const nom = k === 'brigands' ? 'Brigands' : K.acteur(c, k).nom;
    return `<span class="${i === c.rang && !c.fin ? 'actif' : ''}">${esc(nom)} ${c.initiatives[k].total}</span>`;
  }).join('');
  const lignes = c.journal.filter(e => e.texte).slice(-4).map(e => `<li class="${e.type === 'fin' || e.type === 'moral' ? 'note' : ''}">${esc(e.texte)}</li>`).join('');
  let bas = '';
  if (c.phase === 'placement') {
    bas = `<p><b>Où étais-tu quand la porte s'est ouverte ?</b> Touche une case dorée pour poser ta figurine (pas collée aux brigands : ils viennent d'entrer). La galerie se rejoint par l'escalier.</p>
      <div class="boutons-plan">${bouton('commencer', "Lancer l'initiative", '', 'grand')}${bouton('zoom', zoom ? 'Vue entière' : 'Zoomer')}</div>`;
  } else if (c.fin) {
    bas = `<div class="fin-combat ${c.fin}"><b>${c.fin === 'victoire' ? 'Victoire' : 'Défaite'}</b>
      <span>${esc(texteBilan())}</span>${recitFin ? `<p>${esc(recitFin)}</p>` : occupe ? '<p class="info attente">Le narrateur raconte la suite…</p>' : ''}</div>
      <div class="boutons-plan">${bouton('rejouer', 'Rejouer le combat')}${bouton('salle', 'Retour à la salle')}</div>`;
  } else if (!monTour() || occupe) {
    bas = `<p class="info attente">${occupe && monTour() ? 'Les dés roulent…' : ia || 'Les brigands jouent…'}</p>`;
  } else {
    const p = K.possibles(c, 'h1');
    const jauge = `<div class="ligne-plan"><b>Ton tour</b><span class="jauge" aria-label="Déplacement restant">${Array.from({ length: Math.max(a.cases, a.reste) }, (_, i) => `<i class="${i < a.reste ? 'pleine' : ''}"></i>`).join('')}</span><span>${a.reste} case${a.reste > 1 ? 's' : ''}</span><span class="mut">${p.action ? 'action dispo' : 'action faite'}${a.bonus && p.bonusListe.length ? ' · action bonus dispo' : ''}</span></div>`;
    let actions = '';
    if (mode && mode.attaque) {
      const att = a.attaques.find(x => x.id === mode.attaque);
      const cs = K.cibles(c, 'h1', mode.attaque);
      actions = `<p class="mut">${esc(att.nom)} : touche une cible rouge sur le plan, ou choisis ici.</p><div class="boutons-plan">${
        cs.map(t => bouton('cible:' + t.id, t.nom, `${att.sauvegarde ? 'sauvegarde DD ' + att.dd : 'CA ' + t.ca}${t.mode > 0 ? ' · avantage' : t.mode < 0 ? ' · désavantage' : ''}${t.raisons.length ? ' (' + t.raisons.join(', ') + ')' : ''}`, 'cible')).join('')
      }${bouton('annuler', 'Annuler')}</div>`;
    } else {
      if (p.action) {
        actions += `<p class="titre-ctl">Attaquer</p><div class="boutons-plan">${p.attaques.map(x =>
          `<button type="button" data-k="att:${x.id}"${!x.cibles.length || x.bloquee ? ' disabled' : ''}>${esc(x.nom)}<small>${x.bloquee ? 'plus d\'emplacement' : x.cibles.length ? x.cibles.length + ' cible' + (x.cibles.length > 1 ? 's' : '') : 'hors de portée'}</small></button>`).join('')}</div>`;
        actions += `<p class="titre-ctl">Autre action</p><div class="boutons-plan">${p.autres.map(x => bouton('agir:' + x.id, x.nom, x.aide)).join('')}</div>`;
      }
      if (p.bonusListe.length) actions += `<p class="titre-ctl">Action bonus</p><div class="boutons-plan">${p.bonusListe.map(x => bouton('agir:' + x.id, x.nom, x.aide)).join('')}</div>`;
      if (c.aubergiste) actions += `<div class="boutons-plan">${bouton('aubergiste', "Appeler l'aubergiste", 'une fois : avantage')}</div>`;
    }
    bas = jauge + actions + `<div class="boutons-plan">${bouton('fin', 'Fin du tour', '', 'grand')}${bouton('zoom', zoom ? 'Vue entière' : 'Zoomer')}</div>`;
  }
  $('plan-ctl').innerHTML = `<div class="ordre-combat"><b>Round ${c.round}</b>${ordre}</div><ul class="journal-combat">${lignes}</ul>${bas}`;
  bandeauPV();
}
function texteBilan() {
  const b = K.bilan(c), parts = [];
  if (b.assommes.length) parts.push(b.assommes.join(' et ') + ' assommé' + (b.assommes.length > 1 ? 's' : ''));
  if (b.morts.length) parts.push(b.morts.join(' et ') + ' mort' + (b.morts.length > 1 ? 's' : ''));
  if (b.enFuite.length) parts.push(b.enFuite.join(' et ') + ' en fuite');
  if (b.debout.length && c.fin === 'defaite') parts.push(b.debout.join(' et ') + ' debout');
  return parts.join(', ') + ` · ${b.rounds} round${b.rounds > 1 ? 's' : ''} · tes PV : ${moi().pv}/${moi().pvMax}.`;
}
function bandeauPV() { if (window.SkHeros.pv) window.SkHeros.pv(moi().pv, moi().pvMax); }

function tout() { dessinerCases(); dessinerFigurines(); dessinerPanneau(); }

/* ---------- les dés et les dégâts à l'écran ---------- */
async function montrerDe(ev) {
  if (ev.de == null) return;
  const d = $('de-combat');
  const vise = ev.sauvegarde ? `DD ${ev.dd}` : ev.ca != null ? `CA ${ev.ca}` : ev.dd != null ? `${ev.dd}` : '';
  d.className = 'de-combat ' + (ev.par === 'h1' ? 'moi' : 'eux');
  d.hidden = false;
  if (LENT()) for (let i = 0; i < 7; i++) { d.innerHTML = `<b>${1 + Math.floor(Math.random() * 20)}</b>`; await attendre(55); }
  const res = ev.type === 'cacher' ? (ev.total >= ev.dd ? 'Caché' : 'Vu') : ev.sauvegarde ? (ev.touche ? 'Raté pour lui' : 'Il résiste')
    : ev.crit ? 'Critique !' : ev.touche ? 'Touché' : 'Raté';
  d.innerHTML = `<b>${ev.de}</b><span>${ev.jets && ev.jets.length > 1 ? `${ev.jets.join(' · ')} ` : ''}${ev.bonus != null ? `${ev.bonus >= 0 ? '+' : ''}${ev.bonus} = ${ev.total}` : ''} ${vise ? 'contre ' + vise : ''}</span><i>${res}</i>`;
  await attendre(900);
  d.hidden = true;
}
function flottant(pos, texte, cls) {
  const el = document.createElement('b');
  el.className = 'flottant ' + (cls || '');
  el.textContent = texte;
  placer(el, pos);
  $('plan-figs').appendChild(el);
  setTimeout(() => el.remove(), 1400);
}
async function jouerEvenements(evs) {
  for (const ev of evs) {
    if (!ev) continue;
    await montrerDe(ev);
    const cible = ev.cible && K.acteur(c, ev.cible);
    dessinerFigurines();
    if (cible && ev.degats) flottant(cible.pos, '−' + ev.degats, ev.crit ? 'crit' : '');
    else if (cible && (ev.type === 'attaque' || ev.type === 'opportunite')) flottant(cible.pos, 'raté', 'rate');
    if (ev.soin) flottant(moi().pos, '+' + ev.soin, 'soin');
    dessinerPanneau();
    await attendre(ev.degats || ev.soin ? 500 : 250);
  }
}
async function marcherAnime(id, cases) {
  const el = $('fig-' + id);
  if (!el || cases.length < 2) return;
  for (let i = 1; i < cases.length; i++) { placer(el, cases[i]); await attendre(170); }
}

/* ---------- les gestes du héros ---------- */
function toucher(e) {
  const r = $('plan-cadre').getBoundingClientRect();
  const q = G.caseSous(PLAN, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  if (!q) return;
  if (c.phase === 'placement') { if (K.placer(c, 'h1', q)) { sauver(); tout(); } return; }
  if (!monTour() || occupe) return;
  const ennemi = K.actifs(c, 'brigands').find(b => b.pos[0] === q[0] && b.pos[1] === q[1]);
  if (ennemi) {
    let att = mode && mode.attaque;
    if (!att) {   // toucher un brigand : la meilleure attaque possible contre lui
      const p = K.possibles(c, 'h1');
      const ok = p.attaques.filter(x => !x.bloquee && x.cibles.some(t => t.id === ennemi.id));
      const best = ok.sort((x, y) => (y.cibles.find(t => t.id === ennemi.id).mode - x.cibles.find(t => t.id === ennemi.id).mode))[0];
      att = best && best.id;
    }
    if (att && K.cibles(c, 'h1', att).some(t => t.id === ennemi.id)) return frapper(att, ennemi.id);
    return;
  }
  if (mode && mode.attaque) { mode = null; tout(); return; }
  bouger(q);
}
async function bouger(q) {
  const avant = moi().pos.slice();
  const m = K.deplacer(c, 'h1', q);
  if (!m) return;
  occupe = true; tout();
  const pos = moi().pos; moi().pos = avant;               // on anime depuis le départ
  dessinerFigurines(); moi().pos = pos;
  await marcherAnime('h1', m.cases);
  await jouerEvenements(m.evenements);
  occupe = false; sauver(); tout();
  if (zoom) centrer();
  await suite();
}
async function frapper(attId, cibleId) {
  mode = null;
  const evs = K.attaquer(c, 'h1', cibleId, attId);
  if (!evs.length) return tout();
  occupe = true; tout();
  await jouerEvenements(evs);
  occupe = false; sauver(); tout();
  await suite();
}
async function agir(quoi) {
  const ev = quoi === 'aubergiste' ? K.aubergiste(c, 'h1') : K.agir(c, 'h1', quoi);
  if (!ev) return;
  occupe = true; tout();
  await jouerEvenements([ev]);
  occupe = false; sauver(); tout();
  await suite();
}
async function finTour() {
  if (occupe || !monTour()) return;
  mode = null;
  K.finTour(c); sauver(); tout();
  await suite();
}
/* Après chaque geste : la fin, ou le tour des brigands. */
async function suite() {
  if (c.phase) return;
  if (c.fin) return conclure();
  if (K.tour(c).camp === 'brigands') return tourBrigands();
}

$('plan-ctl').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (!b || b.disabled) return;
  const [k, v] = b.dataset.k.split(':');
  if (k === 'zoom') { zoom = !zoom; appliquerZoom(); dessinerPanneau(); return; }
  if (k === 'salle') { fermer(); return; }
  if (k === 'rejouer') { ouvrir({ neuf: true }); return; }
  if (occupe) return;
  if (k === 'att') { mode = { attaque: v }; tout(); return; }
  if (k === 'annuler') { mode = null; tout(); return; }
  if (k === 'cible') { frapper(mode.attaque, v); return; }
  if (k === 'agir') { agir(v); return; }
  if (k === 'aubergiste') { agir('aubergiste'); return; }
  if (k === 'fin') finTour();
  if (k === 'commencer') { K.commencer(c); sauver(); tout(); suite(); }
});

/* ---------- le tour des brigands ---------- */
function promptBrigands(ids) {
  const f = R.calculer(heros());
  const opts = ids.map(id => `- ${id} (${K.acteur(c, id).nom}) : ${K.tactiques(c, id).map(t => `"${t.id}" = ${t.texte}`).join(' ; ')}`).join('\n');
  return `Tu es le maître du jeu de Sk'AI_Land, un jeu de rôle (règles D&D 5e allégées). Une bagarre éclate dans l'auberge du port, de nuit.
Des brigands sont entrés ; ils veulent quelque chose, ils ne cherchent pas à tuer : ils assomment.
Le héros : ${f.nom}, ${f.peuple} ${f.classe}.
Où en est le combat (round ${c.round}) :
${K.resume(c)}
Derniers événements : ${c.journal.slice(-4).map(e => e.texte).filter(Boolean).join(' / ') || 'le combat commence.'}

C'est le tour des brigands. Pour chacun, choisis UNE tactique parmi celles proposées (le code calcule les déplacements et les dés) :
${opts}

Réponds en JSON uniquement :
{"ordres": [{"brigand": "b1", "tactique": "frapper"}], "recit": "une ou deux phrases au présent, en français, tutoiement : ce que les brigands tentent (un geste, un cri). Ne dis PAS si leurs coups touchent : les dés le diront."}`;
}
async function demanderIA(prompt, ms) {
  const mj = window.SkMJ, s = mj && mj.sample();
  if (!s) return null;
  try {
    return await Promise.race([s.json(prompt, { modelTier: mj.tier(), cache: false }), new Promise((_, ko) => setTimeout(() => ko({ code: 'delai' }), ms))]);
  } catch (e) { console.warn('IA combat :', e); return null; }
}
async function tourBrigands() {
  if (occupe) return;
  occupe = true;
  const ids = K.tour(c).ids;
  ia = 'Les brigands réfléchissent…'; tout();
  const rep = await demanderIA(promptBrigands(ids), 12000);
  const ordres = {};
  if (rep && Array.isArray(rep.ordres)) rep.ordres.forEach(o => { if (o && ids.includes(o.brigand)) ordres[o.brigand] = String(o.tactique || ''); });
  ia = '';
  if (rep && typeof rep.recit === 'string' && rep.recit.trim()) c.journal.push({ type: 'recit', round: c.round, texte: rep.recit.trim().slice(0, 300) });
  tout();
  await attendre(400);
  for (const id of ids) {
    if (c.fin) break;
    const avant = K.acteur(c, id).pos.slice();
    const r = K.jouerBrigand(c, id, ordres[id] || K.tactiqueParDefaut(c, id));
    if (!r) continue;
    const apres = K.acteur(c, id).pos; K.acteur(c, id).pos = avant;
    const etat = K.acteur(c, id).etat; K.acteur(c, id).etat = 'actif';
    dessinerFigurines();
    K.acteur(c, id).pos = apres; K.acteur(c, id).etat = etat;
    await marcherAnime(id, r.cases);
    await jouerEvenements(r.evenements);
    dessinerFigurines();
  }
  if (!c.fin) K.finTour(c);
  occupe = false; sauver(); tout();
  if (c.fin) return conclure();
  if (K.tour(c).camp === 'brigands') return tourBrigands();
}

/* ---------- la fin ---------- */
async function conclure() {
  if (occupe) return;
  if (!c.signale) {
    c.signale = true; sauver();
    window.dispatchEvent(new CustomEvent('skailand-combat-fin', { detail: { fin: c.fin, bilan: K.bilan(c), texte: texteBilan() } }));
  }
  if (recitFin) return tout();
  occupe = true; tout();
  const f = R.calculer(heros());
  const rep = await demanderIA(`Tu es le maître du jeu de Sk'AI_Land. La bagarre de l'auberge du port vient de finir.
Le héros : ${f.nom}, ${f.peuple} ${f.classe}. Résultat : ${c.fin === 'victoire' ? 'VICTOIRE du héros' : 'DÉFAITE : le héros est assommé'}.
Bilan : ${texteBilan()}
Écris la fin de la scène en 3 ou 4 phrases au présent, en français, tutoiement, sans inventer de nom propre.
${c.fin === 'victoire' ? "Un brigand assommé peut être interrogé plus tard ; l'aubergiste remercie le héros." : "Le héros se réveille plus tard, soigné par l'aubergiste ; les brigands sont partis avec ce qu'ils voulaient, sans dire quoi."}
Réponds en JSON uniquement : {"recit": "..."}`, 15000);
  recitFin = rep && typeof rep.recit === 'string' ? rep.recit.trim().slice(0, 700) : '';
  occupe = false; sauver(); tout();
}

/* ---------- le zoom ---------- */
function appliquerZoom() {
  $('plan').classList.toggle('zoom', zoom);
  if (zoom) requestAnimationFrame(() => requestAnimationFrame(centrer));
}
function centrer() {
  const v = $('plan'), el = $('fig-h1');
  if (!v || !el) return;
  v.scrollLeft = el.offsetLeft - v.clientWidth / 2;
  v.scrollTop = el.offsetTop - v.clientHeight / 2;
}

/* ---------- ouvrir, fermer ---------- */
function ouvrir(options) {
  const o = options || {};
  if (o.neuf || heroC !== heros().id) { if (o.neuf || !charger()) nouveau(); }
  if (!ouvert) construire();
  ouvert = true; occupe = false; mode = null;
  zoom = matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
  document.body.classList.add('mode-plan');
  $('plan').hidden = false;
  tout();
  appliquerZoom();
  $('plan').closest('.scene').scrollIntoView({ block: 'start' });
  suite();
}
function fermer() {
  document.body.classList.remove('mode-plan');
  $('plan').hidden = true;
  if ($('de-combat')) $('de-combat').hidden = true;
  ouvert = false; $('plan-cadre').replaceChildren();
}

window.SkPlan = { ouvrir, fermer, etat: () => c };
$('b-plan-essai').addEventListener('click', () => { window.SkScene.fermer($('v-apropos')); ouvrir({ neuf: true }); });
window.addEventListener('skailand-heros', () => { if (ouvert) ouvrir({ neuf: true }); });
charger();
}

/* Sk'AI_Land — étapes 4 à 6 : le plan de l'auberge et le combat contre les brigands, en solo ou à plusieurs.
   Grille : donnees/plan-auberge.js ; déplacements : jeu/plan.js ; règles du combat : jeu/combat.js.
   L'arbitre (le joueur seul, ou l'hôte de la table) applique les gestes et fait jouer les brigands (l'IA choisit leur
   tactique, le code calcule). L'écran rejoue le journal du combat, événement par événement, chez tout le monde :
   chaque événement garde un instantané des figurines (voir noter() dans combat.js). */
{
const G = window.Plan, PLAN = window.PlanAuberge, R = window.Regles, K = window.Combat, T = window.SkTable;
const $ = id => document.getElementById(id);
const CLE = 'skailand-combat';
const COULEUR = { guerrier: '#a8322a', rodeur: '#4f7a3a', roublard: '#5a4a7a', clerc: '#c89a2e' };
/* Où est le centre du socle dans l'image de la figurine (fractions). */
/* Les figurines des brigands (images/*.webp, détourées) : [fichier, x, y du centre du socle]. */
const FIG_BRIGANDS = {
  malfrat: ['malfrat-combat', 0.511, 0.745],
  bandit: [['bandit-cimeterre-combat', 0.471, 0.763], ['bandite-arbalete-combat', 0.565, 0.765], ['bandit2-cimeterre-combat', 0.525, 0.795]]
};
function figBrigand(a) {
  if (a.type === 'malfrat') return FIG_BRIGANDS.malfrat;
  const n = Math.max(1, parseInt(String(a.id).slice(1), 10) || 1);
  return FIG_BRIGANDS.bandit[(n - 1) % FIG_BRIGANDS.bandit.length];
}
const SOCLE = { repos: [0.498, 0.585], combat: [0.513, 0.733] };
const LENT = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const attendre = ms => new Promise(r => setTimeout(r, LENT() ? ms : 0));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let c = null, ouvert = false, zoom = false, mode = null;
let vu = 0, lecture = false, envoye = false, arbitreOccupe = false;

const arbitre = () => T.mode() !== 'invite';
const moi = () => T.monHeroId();
const heroObj = id => T.heros(id) || {};

/* ---------- l'état ---------- */
function sauver() {
  if (!arbitre() || !c) return;
  try { localStorage.setItem(CLE, JSON.stringify({ table: T.code() || null, c })); } catch (e) {}
  T.publier('combat', c);
}
function nouveau() {
  const hs = T.joueurs().map(j => ({ id: j.heroId, h: j.heros, fiche: R.calculer(j.heros) }));
  c = K.creer({ plan: PLAN, heros: hs, placement: true });
  c.cree = Date.now(); c.recitFin = ''; c.ia = '';
  vu = 0;
  sauver();
}
function charger() {
  if (!arbitre()) { const p = T.partage('combat'); if (p) { adopter(p); vu = c.journal.length; } return !!p; }
  try {
    const s = JSON.parse(localStorage.getItem(CLE) || 'null');
    const ids = T.joueurs().map(j => j.heroId + ':' + R.calculer(j.heros).nom).join();
    if (s && s.c && s.c.v === 1 && (s.table || null) === (T.code() || null) &&
        s.c.acteurs.filter(a => a.camp === 'heros').map(a => a.id + ':' + a.nom).join() === ids) {
      c = K.reprendre(s.c, PLAN); vu = c.journal.length; return true;
    }
  } catch (e) {}
  c = null; return false;
}
/* Invité : un nouvel état du combat arrive de l'hôte. */
function adopter(data) {
  c = K.reprendre(JSON.parse(JSON.stringify(data)), PLAN);
  if (vu > c.journal.length) vu = c.journal.length;
  envoye = false;
}
const pct = v => (v * 100).toFixed(3) + '%';
const posCase = (x, y) => `left:${pct(PLAN.origine[0] + x * PLAN.taille[0])};top:${pct(PLAN.origine[1] + y * PLAN.taille[1])}`;
function monActeur() { return c && K.acteur(c, moi()); }
function monTour() {
  if (!c || c.fin || c.phase || lecture || envoye || arbitreOccupe || c.ia) return false;
  const t = K.tour(c), a = monActeur();
  return t.camp === 'heros' && t.id === moi() && a && a.etat === 'actif';
}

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

function dessinerCases() {
  const html = [];
  const a = monActeur();
  if (c.phase === 'placement' && a && !lecture) K.placesLibres(c).forEach(([x, y]) => html.push(`<i class="atteignable" style="${posCase(x, y)}"></i>`));
  else if (monTour()) {
    if (mode && mode.attaque) {
      K.cibles(c, moi(), mode.attaque).forEach(t => { const e = K.acteur(c, t.id); html.push(`<i class="cible" style="${posCase(e.pos[0], e.pos[1])}"></i>`); });
    } else if (a.reste > 0) {
      for (const v of K.deplacements(c, moi()).values()) {
        if (v.cout === 0) continue;
        html.push(`<i class="atteignable${v.cout === a.reste ? ' bord' : ''}" style="${posCase(v.x, v.y)}"></i>`);
      }
    }
  }
  $('plan-cases').innerHTML = html.join('');
}

function placer(el, pos) {
  const [fx, fy] = G.centre(PLAN, pos[0], pos[1]);
  el.style.left = pct(fx); el.style.top = pct(fy);
}
/* Les figurines, d'après l'état (ou l'instantané d'un événement : [[id, x, y, etat, pv], …]). */
function dessinerFigurines(instantane) {
  const figs = $('plan-figs');
  if (!figs) return;
  const vue = {};
  (instantane || c.acteurs.map(a => [a.id, a.pos[0], a.pos[1], a.etat, a.pv])).forEach(([id, x, y, etat, pv]) => { vue[id] = { pos: [x, y], etat, pv }; });
  figs.querySelectorAll('.pion,.fig').forEach(el => el.remove());
  c.acteurs.forEach(a => {
    const s = vue[a.id] || { pos: a.pos, etat: a.etat, pv: a.pv };
    if (s.etat === 'fui') return;
    const d = document.createElement('div');
    d.id = 'fig-' + a.id; d.title = a.nom;
    if (a.camp === 'brigands') {
      const fb = figBrigand(a);
      d.className = 'fig ennemi' + (s.etat !== 'actif' ? ' ko' : '') + (s.pv < a.pvMax && s.etat === 'actif' ? ' blesse' : '');
      d.style.transform = `translate(${-fb[1] * 100}%, ${-fb[2] * 100}%)`;
      const img = document.createElement('img');
      img.src = `images/${fb[0]}.webp`; img.alt = a.nom;
      d.appendChild(img);
      const tag = document.createElement('span'); tag.className = 'num'; tag.textContent = (a.type === 'malfrat' ? 'M' : 'B') + a.id.slice(1);
      d.appendChild(tag);
    } else {
      const h = heroObj(a.id);
      if (h.figurine) {
        const combat = !!h.figurineCombat && !c.phase;   // posture de combat dès l'initiative
        d.className = 'fig' + (s.etat !== 'actif' ? ' ko' : '') + (a.id === moi() ? ' moi' : '');
        const img = document.createElement('img');
        img.src = combat ? h.figurineCombat : h.figurine; img.alt = a.nom;
        const so = combat ? SOCLE.combat : SOCLE.repos;
        d.style.transform = `translate(${-so[0] * 100}%, ${-so[1] * 100}%)`;
        d.appendChild(img);
      } else {
        d.className = 'pion heros' + (s.etat !== 'actif' ? ' ko' : '') + (a.id === moi() ? ' moi' : '');
        d.style.setProperty('--c', COULEUR[a.classe] || '#555');
        const sp = document.createElement('span'); sp.textContent = (a.nom || '?').charAt(0).toUpperCase(); d.appendChild(sp);
      }
    }
    placer(d, s.pos);
    figs.appendChild(d);
  });
}

/* ---------- le panneau sous le récit ---------- */
function bouton(id, texte, aide, cls) {
  return `<button type="button" data-k="${esc(id)}"${cls ? ` class="${cls}"` : ''}>${esc(texte)}${aide ? `<small>${esc(aide)}</small>` : ''}</button>`;
}
function dessinerPanneau() {
  if (!$('plan-ctl') || !c) return;
  const a = monActeur();
  const ordre = c.phase ? '<span>avant l\'initiative</span>' : c.ordre.map((k, i) => {
    const nom = k === 'brigands' ? 'Brigands' : K.acteur(c, k).nom;
    return `<span class="${i === c.rang && !c.fin ? 'actif' : ''}${k === moi() ? ' toi' : ''}">${esc(nom)} ${c.initiatives[k].total}</span>`;
  }).join('');
  const lignes = c.journal.slice(0, vu).filter(e => e.texte).slice(-4).map(e => `<li class="${e.type === 'fin' || e.type === 'moral' ? 'note' : e.type === 'recit' ? 'recit-ia' : ''}">${esc(e.texte)}</li>`).join('');
  let bas = '';
  if (c.phase === 'placement') {
    const qui = T.mode() === 'solo' ? '' : `<p class="mut">À la table : ${c.acteurs.filter(x => x.camp === 'heros').map(x => esc(x.nom)).join(', ')}. Chacun pose sa figurine, puis l'un de vous lance l'initiative.</p>`;
    bas = `<p><b>Où étais-tu quand la porte s'est ouverte ?</b> Touche une case dorée pour poser ta figurine (pas collée aux brigands : ils viennent d'entrer). La galerie se rejoint par l'escalier.</p>${qui}
      <div class="boutons-plan">${bouton('commencer', "Lancer l'initiative", '', 'grand')}${bouton('zoom', zoom ? 'Vue entière' : 'Zoomer')}</div>`;
  } else if (c.fin && vu >= c.journal.length) {
    bas = `<div class="fin-combat ${c.fin}"><b>${c.fin === 'victoire' ? 'Victoire' : 'Défaite'}</b>
      <span>${esc(texteBilan())}</span>${c.recitFin ? `<p>${esc(c.recitFin)}</p>` : !c.signale ? '<p class="info attente">Le narrateur raconte la fin…</p>' : ''}</div>
      <div class="boutons-plan">${arbitre() ? bouton('rejouer', 'Rejouer le combat') : ''}${bouton('salle', 'Retour à la salle')}</div>`;
  } else if (!monTour()) {
    const t = K.tour(c);
    const txt = lecture ? 'Les dés roulent…' : c.ia ? esc(c.ia) : envoye ? "L'hôte reçoit ton geste…"
      : t.camp === 'brigands' ? 'Les brigands jouent…' : a && a.etat !== 'actif' ? 'Tu es à terre : un allié peut te relever.'
      : `Au tour de ${esc(K.acteur(c, t.id).nom)}…`;
    bas = `<p class="info attente">${txt}</p><div class="boutons-plan">${bouton('zoom', zoom ? 'Vue entière' : 'Zoomer')}</div>`;
  } else {
    const p = K.possibles(c, moi());
    const jauge = `<div class="ligne-plan"><b>Ton tour</b><span class="jauge" aria-label="Déplacement restant">${Array.from({ length: Math.max(a.cases, a.reste) }, (_, i) => `<i class="${i < a.reste ? 'pleine' : ''}"></i>`).join('')}</span><span>${a.reste} case${a.reste > 1 ? 's' : ''}</span><span class="mut">${p.action ? 'action dispo' : 'action faite'}${a.bonus && p.bonusListe.length ? ' · action bonus dispo' : ''}</span></div>`;
    let actions = '';
    if (mode && mode.attaque) {
      const att = a.attaques.find(x => x.id === mode.attaque);
      const cs = K.cibles(c, moi(), mode.attaque);
      actions = `<p class="mut">${esc(att.nom)} : touche une cible rouge sur le plan, ou choisis ici.</p><div class="boutons-plan">${
        cs.map(t => bouton('cible:' + t.id, t.nom, `${att.sauvegarde ? 'sauvegarde DD ' + att.dd : 'CA ' + t.ca}${t.mode > 0 ? ' · avantage' : t.mode < 0 ? ' · désavantage' : ''}${t.raisons.length ? ' (' + t.raisons.join(', ') + ')' : ''}`, 'cible')).join('')
      }${bouton('annuler', 'Annuler')}</div>`;
    } else {
      if (p.action) {
        actions += `<p class="titre-ctl">Attaquer</p><div class="boutons-plan">${p.attaques.map(x =>
          `<button type="button" data-k="att:${esc(x.id)}"${!x.cibles.length || x.bloquee ? ' disabled' : ''}>${esc(x.nom)}<small>${x.bloquee ? 'plus d\'emplacement' : x.cibles.length ? x.cibles.length + ' cible' + (x.cibles.length > 1 ? 's' : '') : 'hors de portée'}</small></button>`).join('')}</div>`;
        actions += `<p class="titre-ctl">Autre action</p><div class="boutons-plan">${p.autres.map(x => bouton('agir:' + x.id + (x.cible ? ':' + x.cible : ''), x.nom, x.aide)).join('')}</div>`;
      }
      if (p.bonusListe.length) actions += `<p class="titre-ctl">Action bonus</p><div class="boutons-plan">${p.bonusListe.map(x => bouton('agir:' + x.id + (x.cible ? ':' + x.cible : ''), x.nom, x.aide)).join('')}</div>`;
      if (c.aubergiste) actions += `<div class="boutons-plan">${bouton('aubergiste', "Appeler l'aubergiste", 'une fois : avantage')}</div>`;
    }
    bas = jauge + actions + `<div class="boutons-plan">${bouton('fin', 'Fin du tour', '', 'grand')}${bouton('zoom', zoom ? 'Vue entière' : 'Zoomer')}</div>`;
  }
  $('plan-ctl').innerHTML = `<div class="ordre-combat"><b>${c.phase ? 'Placement' : 'Round ' + c.round}</b>${ordre}</div><ul class="journal-combat">${lignes}</ul>${bas}`;
  bandeauPV();
}
function texteBilan() {
  const b = K.bilan(c), parts = [];
  if (b.assommes.length) parts.push(b.assommes.join(' et ') + ' hors de combat');
  if (b.morts.length) parts.push(b.morts.join(' et ') + ' mort' + (b.morts.length > 1 ? 's' : ''));
  if (b.enFuite.length) parts.push(b.enFuite.join(' et ') + ' en fuite');
  if (b.debout.length && c.fin === 'defaite') parts.push(b.debout.join(' et ') + ' debout');
  const pv = b.heros.map(h => `${h.nom} ${h.pv}/${h.pvMax} PV`).join(', ');
  return parts.join(', ') + ` · ${b.rounds} round${b.rounds > 1 ? 's' : ''} · ${pv}.`;
}
function bandeauPV() {
  if (!c) return;
  const map = {};
  c.acteurs.filter(a => a.camp === 'heros').forEach(a => { map[a.id] = [a.pv, a.pvMax]; });
  const m = map[moi()];
  if (m && window.SkHeros.pv) window.SkHeros.pv(m[0], m[1]);
  T.pv(map);
}

function tout() { if (!ouvert || !c) return; dessinerCases(); dessinerFigurines(); dessinerPanneau(); }

/* ---------- rejouer le journal : les dés, les pas, les dégâts ---------- */
async function montrerDe(ev) {
  const d = $('de-combat');
  if (!d) return;
  const vise = ev.sauvegarde ? `DD ${ev.dd}` : ev.ca != null ? `CA ${ev.ca}` : ev.dd != null ? `${ev.dd}` : '';
  const qui = K.acteur(c, ev.par);
  d.className = 'de-combat ' + (qui && qui.camp === 'heros' ? 'moi' : 'eux');
  d.hidden = false;
  if (LENT()) for (let i = 0; i < 7; i++) { d.innerHTML = `<b>${1 + Math.floor(Math.random() * 20)}</b>`; await attendre(55); }
  const res = ev.type === 'cacher' ? (ev.total >= ev.dd ? 'Caché' : 'Vu') : ev.sauvegarde ? (ev.touche ? 'Raté pour lui' : 'Il résiste')
    : ev.crit ? 'Critique !' : ev.touche ? 'Touché' : 'Raté';
  d.innerHTML = `<small>${esc(qui ? qui.nom : '')}</small><b>${ev.de}</b><span>${ev.jets && ev.jets.length > 1 ? `${ev.jets.join(' · ')} ` : ''}${ev.bonus != null ? `${ev.bonus >= 0 ? '+' : ''}${ev.bonus} = ${ev.total}` : ''} ${vise ? 'contre ' + vise : ''}</span><i>${res}</i>`;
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
const posDans = (inst, id) => { const x = inst && inst.find(s => s[0] === id); return x ? [x[1], x[2]] : K.acteur(c, id).pos; };
async function animer(ev) {
  if (ev.type === 'pas') {
    let el = $('fig-' + ev.par);
    if (!el) { dessinerFigurines(ev.apres); el = $('fig-' + ev.par); }
    if (el) placer(el, ev.vers);
    await attendre(170);
    return;
  }
  if (ev.de != null) await montrerDe(ev);
  dessinerFigurines(ev.apres);
  if (ev.cible && ev.degats) flottant(posDans(ev.apres, ev.cible), '−' + ev.degats, ev.crit ? 'crit' : '');
  else if (ev.cible && (ev.type === 'attaque' || ev.type === 'opportunite')) flottant(posDans(ev.apres, ev.cible), 'raté', 'rate');
  if (ev.soin) flottant(posDans(ev.apres, ev.cible || ev.par), '+' + ev.soin, 'soin');
  dessinerPanneau();
  await attendre(ev.degats || ev.soin ? 500 : ev.texte ? 250 : 0);
}
/* Rejouer ce qui n'a pas encore été montré, puis (arbitre) enchaîner la suite. */
async function lire() {
  if (lecture) return;
  if (!ouvert) { if (c) vu = c.journal.length; return suite(); }
  lecture = true;
  if (c && vu < c.journal.length) { dessinerCases(); dessinerPanneau(); }
  while (c && vu < c.journal.length) {
    const ev = c.journal[vu++];
    try { await animer(ev); } catch (e) { console.error(e); }
  }
  lecture = false;
  tout();
  if (zoom && monTour()) centrer();
  suite();
}

/* ---------- les gestes ---------- */
/* Un geste du joueur : appliqué ici (solo, hôte), ou envoyé à l'hôte (invité). */
function geste(g) {
  if (!c || lecture) return;
  mode = null;
  if (!arbitre()) {
    if (envoye) return;
    envoye = true; tout();
    T.envoyer(Object.assign({ cible: 'combat', cree: c.cree }, g));
    setTimeout(() => { if (envoye) { envoye = false; tout(); } }, 15000);
    return;
  }
  executer(g, moi());
}
/* L'arbitre applique un geste, d'où qu'il vienne ; le moteur vérifie que c'est bien le tour de ce héros. */
function executer(g, hid) {
  if (!c || (g.cree && g.cree !== c.cree)) return;
  const n = c.journal.length;
  let change = false;
  if (g.op === 'placer') change = K.placer(c, hid, g.pos);
  else if (g.op === 'commencer' && c.phase) { K.commencer(c); change = true; }
  else if (g.op === 'deplacer') change = !!K.deplacer(c, hid, g.pos);
  else if (g.op === 'attaquer') change = K.attaquer(c, hid, g.cible, g.att).length > 0;
  else if (g.op === 'agir') change = !!K.agir(c, hid, g.quoi, undefined, g.cible);
  else if (g.op === 'aubergiste') change = !!K.aubergiste(c, hid);
  else if (g.op === 'fin' && !c.fin && !c.phase && K.tour(c).id === hid) { K.finTour(c); change = true; }
  if (!change && c.journal.length === n) return;
  sauver();
  if (ouvert) { if (!lecture) tout(); lire(); } else { vu = c.journal.length; suite(); }
}

function toucher(e) {
  if (!c || lecture) return;
  const r = $('plan-cadre').getBoundingClientRect();
  const q = G.caseSous(PLAN, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  if (!q) return;
  if (c.phase === 'placement') { if (monActeur()) geste({ op: 'placer', pos: q }); return; }
  if (!monTour()) return;
  const ennemi = K.actifs(c, 'brigands').find(b => b.pos[0] === q[0] && b.pos[1] === q[1]);
  if (ennemi) {
    let att = mode && mode.attaque;
    if (!att) {   // toucher un brigand : la meilleure attaque possible contre lui
      const p = K.possibles(c, moi());
      const ok = p.attaques.filter(x => !x.bloquee && x.cibles.some(t => t.id === ennemi.id));
      const best = ok.sort((x, y) => (y.cibles.find(t => t.id === ennemi.id).mode - x.cibles.find(t => t.id === ennemi.id).mode))[0];
      att = best && best.id;
    }
    if (att && K.cibles(c, moi(), att).some(t => t.id === ennemi.id)) geste({ op: 'attaquer', att, cible: ennemi.id });
    return;
  }
  if (mode && mode.attaque) { mode = null; tout(); return; }
  if (K.deplacements(c, moi()).has(G.cle(q[0], q[1]))) geste({ op: 'deplacer', pos: q });
}

$('plan-ctl').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (!b || b.disabled) return;
  const [k, v, w] = b.dataset.k.split(':');
  if (k === 'zoom') { zoom = !zoom; appliquerZoom(); dessinerPanneau(); return; }
  if (k === 'salle') { fermer(); return; }
  if (k === 'rejouer') { if (arbitre()) { nouveau(); tout(); } return; }
  if (k === 'commencer') { geste({ op: 'commencer' }); return; }
  if (!monTour()) return;
  if (k === 'att') { mode = { attaque: v }; tout(); return; }
  if (k === 'annuler') { mode = null; tout(); return; }
  if (k === 'cible') { geste({ op: 'attaquer', att: mode.attaque, cible: v }); return; }
  if (k === 'agir') { geste({ op: 'agir', quoi: v, cible: w }); return; }
  if (k === 'aubergiste') { geste({ op: 'aubergiste' }); return; }
  if (k === 'fin') geste({ op: 'fin' });
});

/* ---------- l'arbitre : le tour des brigands et la fin ---------- */
async function suite() {
  if (!arbitre() || !c || arbitreOccupe || c.phase) return;
  if (c.fin) return conclure();
  if (K.tour(c).camp === 'brigands') return tourBrigands();
}
const nomsHeros = () => c.acteurs.filter(a => a.camp === 'heros').map(a => { const f = R.calculer(heroObj(a.id)); return `${f.nom}, ${f.peuple} ${f.classe}`; });
function promptBrigands(ids) {
  const hs = nomsHeros();
  const opts = ids.map(id => `- ${id} (${K.acteur(c, id).nom}) : ${K.tactiques(c, id).map(t => `"${t.id}" = ${t.texte}`).join(' ; ')}`).join('\n');
  return `Tu es le maître du jeu de Sk'AI_Land, un jeu de rôle (règles D&D 5e allégées). Une bagarre éclate dans l'auberge du port, de nuit.
Des brigands sont entrés ; ils veulent quelque chose, ils ne cherchent pas à tuer : ils assomment.
${hs.length > 1 ? 'Les héros' : 'Le héros'} : ${hs.join(' ; ')}.
Où en est le combat (round ${c.round}) :
${K.resume(c)}
Derniers événements : ${c.journal.filter(e => e.texte).slice(-4).map(e => e.texte).join(' / ') || 'le combat commence.'}

C'est le tour des brigands. Pour chacun, choisis UNE tactique parmi celles proposées (le code calcule les déplacements et les dés) :
${opts}

Réponds en JSON uniquement :
{"ordres": [{"brigand": "b1", "tactique": "frapper"}], "recit": "une ou deux phrases au présent, en français : ce que les brigands tentent (un geste, un cri). Ne dis PAS si leurs coups touchent : les dés le diront."}`;
}
async function demanderIA(prompt, ms, narrateur) {
  const mj = window.SkMJ, s = mj && mj.sample();
  if (!s) return null;
  try {
    return await Promise.race([mj.appel(prompt, !!narrateur), new Promise((_, ko) => setTimeout(() => ko({ code: 'delai' }), ms))]);
  } catch (e) { console.warn('IA combat :', e); return null; }
}
async function tourBrigands() {
  arbitreOccupe = true;
  const ids = K.tour(c).ids, combat = c;
  c.ia = 'Les brigands réfléchissent…'; sauver(); tout();
  const rep = await demanderIA(promptBrigands(ids), 12000);
  arbitreOccupe = false;
  if (c !== combat) return;   // un autre combat a commencé entre-temps
  const ordres = {};
  if (rep && Array.isArray(rep.ordres)) rep.ordres.forEach(o => { if (o && ids.includes(o.brigand)) ordres[o.brigand] = String(o.tactique || ''); });
  c.ia = '';
  if (rep && typeof rep.recit === 'string' && rep.recit.trim()) c.journal.push({ type: 'recit', round: c.round, texte: rep.recit.trim().slice(0, 300) });
  for (const id of ids) { if (c.fin) break; K.jouerBrigand(c, id, ordres[id] || K.tactiqueParDefaut(c, id)); }
  if (!c.fin) K.finTour(c);
  sauver();
  if (ouvert) lire(); else { vu = c.journal.length; suite(); }
}
async function conclure() {
  if (c.signale || arbitreOccupe) return tout();
  const combat = c;
  if (!c.recitFin && !c.recitDemande) {
    arbitreOccupe = true; c.recitDemande = true; sauver(); tout();
    const hs = nomsHeros(), plusieurs = hs.length > 1;
    const rep = await demanderIA(`Tu es le maître du jeu de Sk'AI_Land. La bagarre de l'auberge du port vient de finir.
${plusieurs ? 'Les héros' : 'Le héros'} : ${hs.join(' ; ')}. Résultat : ${c.fin === 'victoire' ? 'VICTOIRE' : plusieurs ? 'DÉFAITE : les héros sont assommés' : 'DÉFAITE : le héros est assommé'}.
Bilan : ${texteBilan()}
Raconte les dernières secondes du combat en 2 ou 3 phrases au présent, en français, ${plusieurs ? 'au « vous »' : 'au « tu »'}, sans inventer de nom propre et sans aller plus loin (la suite sera racontée après).
Réponds en JSON uniquement : {"recit": "..."}`, 40000, true);
    arbitreOccupe = false;
    if (c !== combat) return;
    c.recitFin = rep && typeof rep.recit === 'string' ? rep.recit.trim().slice(0, 700) : '';
  }
  /* Le récit de la fin est prêt : la soirée peut enchaîner (mj.js raconte l'après, puis la nuit). */
  c.signale = true; sauver(); tout();
  window.dispatchEvent(new CustomEvent('skailand-combat-fin', { detail: { fin: c.fin, bilan: K.bilan(c), texte: texteBilan(), recit: c.recitFin } }));
}

/* ---------- le zoom ---------- */
function appliquerZoom() {
  $('plan').classList.toggle('zoom', zoom);
  if (zoom) requestAnimationFrame(() => requestAnimationFrame(centrer));
}
function centrer() {
  const v = $('plan'), el = $('fig-' + moi());
  if (!v || !el) return;
  v.scrollLeft = el.offsetLeft - v.clientWidth / 2;
  v.scrollTop = el.offsetTop - v.clientHeight / 2;
}

/* ---------- ouvrir, fermer ---------- */
function ouvrir(options) {
  const o = options || {};
  if (arbitre()) {
    if (o.neuf || (!c && !charger())) nouveau();
  } else if (!c) charger();
  if (!ouvert) construire();
  ouvert = true; mode = null;
  zoom = matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
  document.body.classList.add('mode-plan');
  $('plan').hidden = false;
  if (!c) {
    $('plan-ctl').innerHTML = `<p class="info attente">L'hôte sort le plan…</p><div class="boutons-plan">${bouton('salle', 'Retour à la salle')}</div>`;
    return;
  }
  vu = c.journal.length;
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

/* ---------- à plusieurs ---------- */
T.on('etat', etat => {
  if (T.mode() !== 'invite' || !etat.combat) return;
  const neuf = !c || c.cree !== etat.combat.cree;
  adopter(etat.combat);
  bandeauPV();
  const mj = etat.mj && etat.mj.partie;
  if (neuf) vu = c.journal.length;
  if (neuf && !ouvert && mj && mj.fin === 'declencheur') { ouvrir(); return; }   // l'hôte a sorti le plan
  if (!ouvert) { vu = c.journal.length; return; }
  if (neuf) { tout(); appliquerZoom(); return; }
  if (!lecture) tout();
  lire();
});
T.on('cmd', (g, j) => { if (g.cible === 'combat' && T.mode() === 'hote') executer(g, j.heroId); });
T.on('mode', () => { c = null; vu = 0; envoye = false; arbitreOccupe = false; if (ouvert) fermer(); charger(); });

window.SkPlan = { ouvrir, fermer, etat: () => c };
$('b-plan-essai').addEventListener('click', () => { window.SkScene.fermer($('v-apropos')); ouvrir({ neuf: arbitre() }); });
window.addEventListener('skailand-heros', () => { if (ouvert && T.mode() === 'solo') ouvrir({ neuf: true }); });
charger();
}

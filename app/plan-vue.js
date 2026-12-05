/* Sk'AI_Land — étape 4 : le plan de l'auberge à l'écran, les figurines et les déplacements.
   Grille : donnees/plan-auberge.js ; moteur : jeu/plan.js. Le combat (attaques, tours des brigands) viendra à l'étape 5. */
{
const G = window.Plan, PLAN = window.PlanAuberge, R = window.Regles;
const $ = id => document.getElementById(id);
const CLE = 'skailand-plan';
const COULEUR = { guerrier: '#a8322a', rodeur: '#4f7a3a', roublard: '#5a4a7a', clerc: '#c89a2e' };
/* Où est le centre du socle dans l'image de la figurine (fractions). */
const SOCLE = { repos: [0.498, 0.585], combat: [0.513, 0.733] };
const NB_BRIGANDS = 2; // un joueur : 2 bandits (adaptation-monde.md, partie 4)

let etat = null, ouvert = false, enMarche = false, zoom = false, vue = null;

function heros() { return window.SkHeros.actif(); }
function fiche() { return R.calculer(heros()); }
function sauver() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} }
function nouveau() {
  const f = fiche();
  etat = { v: 1, heroId: heros().id, heros: PLAN.departs.heros[0].slice(), reste: f.cases,
    brigands: PLAN.departs.brigands.slice(0, NB_BRIGANDS).map((p, i) => ({ nom: 'Bandit ' + (i + 1), pos: p.slice() })),
    tour: 1, choisie: null };
  sauver();
}
function charger() {
  try { const s = JSON.parse(localStorage.getItem(CLE) || 'null'); if (s && s.v === 1 && s.heroId === heros().id) { etat = s; return; } } catch (e) {}
  nouveau();
}
const occupees = () => Object.fromEntries(etat.brigands.map(b => [G.cle(b.pos[0], b.pos[1]), 'ennemi']));
const pct = v => (v * 100).toFixed(3) + '%';

/* ---------- le dessin ---------- */
function construire() {
  const cadre = $('plan-cadre');
  cadre.innerHTML = `<img src="${PLAN.image}" alt="Le plan de l'auberge, vu de dessus"><div class="cases" id="plan-cases"></div><div class="figs" id="plan-figs"></div>`;
  cadre.querySelector('img').addEventListener('load', () => { if (zoom) centrer(); });
  $('plan-cases').addEventListener('click', toucher);
}

function dessinerCases() {
  const m = G.atteignables(PLAN, etat.heros, etat.reste, occupees());
  const html = [];
  for (const c of m.values()) {
    if (c.cout === 0) continue;
    html.push(`<i class="atteignable${c.cout === etat.reste ? ' bord' : ''}" style="left:${pct(PLAN.origine[0] + c.x * PLAN.taille[0])};top:${pct(PLAN.origine[1] + c.y * PLAN.taille[1])}"></i>`);
  }
  if (etat.choisie) {
    const [x, y] = etat.choisie;
    html.push(`<i class="choisie" style="left:${pct(PLAN.origine[0] + x * PLAN.taille[0])};top:${pct(PLAN.origine[1] + y * PLAN.taille[1])}"></i>`);
  }
  $('plan-cases').innerHTML = html.join('');
  return m;
}

function figurine(el, pos) {
  const [fx, fy] = G.centre(PLAN, pos[0], pos[1]);
  el.style.left = pct(fx); el.style.top = pct(fy);
}

function dessinerFigurines() {
  const h = heros(), f = fiche();
  const figs = $('plan-figs');
  figs.replaceChildren();
  etat.brigands.forEach((b, i) => {
    const d = document.createElement('div');
    d.className = 'pion ennemi'; d.title = b.nom;
    d.innerHTML = `<span>B${i + 1}</span>`;
    figurine(d, b.pos); figs.appendChild(d);
  });
  const d = document.createElement('div');
  d.id = 'fig-heros';
  if (h.figurine) {
    d.className = 'fig';
    const img = document.createElement('img');
    img.src = h.figurine; img.alt = f.nom;
    d.style.transform = `translate(${-SOCLE.repos[0] * 100}%, ${-SOCLE.repos[1] * 100}%)`;
    d.appendChild(img);
  } else {
    d.className = 'pion heros';
    d.style.setProperty('--c', COULEUR[h.classe] || '#555');
    const s = document.createElement('span'); s.textContent = (f.nom || '?').charAt(0).toUpperCase(); d.appendChild(s);
  }
  d.title = f.nom;
  figurine(d, etat.heros);
  figs.appendChild(d);
}

function dessinerInfos() {
  const f = fiche();
  const info = etat.choisie ? G.info(PLAN, etat.choisie[0], etat.choisie[1]) : null;
  $('plan-ctl').innerHTML = `
    <div class="ligne-plan"><b>Tour ${etat.tour}</b><span class="jauge" aria-label="Déplacement restant">${Array.from({ length: f.cases }, (_, i) => `<i class="${i < etat.reste ? 'pleine' : ''}"></i>`).join('')}</span><span>${etat.reste} case${etat.reste > 1 ? 's' : ''} sur ${f.cases} (${f.vitesse} m)</span></div>
    <p class="mut" id="plan-aide">${info ? '' : 'Touche une case dorée pour y aller. Une table ou le comptoir coûte 2 cases ; la galerie se rejoint par l\'escalier.'}</p>
    <div class="boutons-plan">
      <button type="button" id="p-zoom">${zoom ? 'Vue entière' : 'Zoomer'}</button>
      <button type="button" id="p-fin">Fin du tour</button>
      <button type="button" id="p-salle">Retour à la salle</button>
    </div>`;
  if (info) $('plan-aide').textContent = `${info.nom}${info.difficile ? ' (coûte 2 cases)' : ''}${info.note ? ' : ' + info.note : ''}.`;
  $('p-zoom').onclick = () => { zoom = !zoom; appliquerZoom(); dessinerInfos(); };
  $('p-fin').onclick = () => { if (enMarche) return; etat.tour++; etat.reste = fiche().cases; etat.choisie = null; sauver(); tout(); };
  $('p-salle').onclick = fermer;
}

function tout() { dessinerCases(); dessinerFigurines(); dessinerInfos(); }

function appliquerZoom() {
  $('plan').classList.toggle('zoom', zoom);
  if (zoom) requestAnimationFrame(() => requestAnimationFrame(centrer));
}
function centrer() {
  const v = $('plan'), el = $('fig-heros');
  if (!v || !el) return;
  v.scrollLeft = el.offsetLeft - v.clientWidth / 2;
  v.scrollTop = el.offsetTop - v.clientHeight / 2;
}

/* ---------- le geste ---------- */
function toucher(e) {
  if (enMarche) return;
  const r = $('plan-cadre').getBoundingClientRect();
  const c = G.caseSous(PLAN, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  if (!c) return;
  etat.choisie = c;
  const p = G.chemin(PLAN, etat.heros, c, etat.reste, occupees());
  if (!p || p.cout === 0) { sauver(); tout(); if (!p) $('plan-aide').textContent += ' Hors de portée ce tour-ci.'; return; }
  marcher(p);
}

function marcher(p) {
  enMarche = true;
  const el = $('fig-heros');
  const lent = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 1;
  const pas = () => {
    figurine(el, p.cases[i]);
    if (++i < p.cases.length && lent) setTimeout(pas, 170);
    else setTimeout(fin, lent ? 200 : 0);
  };
  const fin = () => {
    etat.heros = p.cases[p.cases.length - 1].slice();
    etat.reste -= p.cout;
    enMarche = false; sauver(); tout();
    if (zoom) centrer();
  };
  if (!lent) { i = p.cases.length - 1; }
  pas();
}

/* ---------- ouvrir, fermer ---------- */
function ouvrir(options) {
  const o = options || {};
  if (!etat || etat.heroId !== heros().id || o.neuf) nouveau();
  if (!ouvert) construire();
  ouvert = true;
  zoom = matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
  document.body.classList.add('mode-plan');
  $('plan').hidden = false;
  tout();
  appliquerZoom();
  $('plan').closest('.scene').scrollIntoView({ block: 'start' });
}
function fermer() {
  document.body.classList.remove('mode-plan');
  $('plan').hidden = true;
  ouvert = false; $('plan-cadre').replaceChildren();
}

window.SkPlan = { ouvrir, fermer, etat: () => etat };
$('b-plan-essai').addEventListener('click', () => { window.SkScene.fermer($('v-apropos')); ouvrir({ neuf: true }); });
window.addEventListener('skailand-heros', () => { if (ouvert) ouvrir({ neuf: true }); });
charger();
}

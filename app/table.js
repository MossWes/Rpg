/* Sk'AI_Land — étape 6 : jouer à plusieurs, chacun sur son appareil.
   Une « table » = un document partagé tables/<CODE> dans la db de l'artifact.
   - L'hôte (celui qui crée la table) est l'arbitre : son Claude raconte, son navigateur lance les dés et applique les règles,
     puis il écrit l'état de la partie dans tables/<CODE> (récit, temps, combat).
   - Les autres joueurs lisent ce document en direct et envoient leurs gestes (choix, texte libre, dé, déplacement, attaque)
     dans leur « siège » : tables/<CODE>/sieges/<leur id>. L'hôte les applique dans l'ordre.
   Pour écrire dans la db, chaque joueur doit pouvoir modifier l'artifact (partage : Contributeur ou plus).
   Sans table, rien ne change : le jeu reste en solo. */
{
const $ = id => document.getElementById(id);
const CLE = 'skailand-table';
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_JOUEURS = 4;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));

let db = null, uid = null, pret = false, erreur = '';
let table = null;         // { code, hote }
let partage = null;       // le document tables/<CODE>, tel que je le connais
let enEcriture = false, aEcrire = false;
let desabo = [];
let mesCmds = [], dernierN = 0, fileSiege = Promise.resolve();
let pvs = {};             // heroId → [pv, max] pendant un combat (pour le bandeau)
const ecouteurs = { etat: [], cmd: [], joueurs: [], mode: [] };
const emettre = (t, ...a) => ecouteurs[t].forEach(f => { try { f(...a); } catch (e) { console.error(e); } });

const chemin = code => 'tables/' + code;
function actif() { return window.SkHeros.actif(); }
function mode() { return !table ? 'solo' : table.hote === uid ? 'hote' : 'invite'; }

/* ---------- l'hôte écrit l'état partagé (une écriture à la fois, la dernière gagne) ---------- */
async function pousser() {
  if (mode() !== 'hote') return;
  if (enEcriture) { aEcrire = true; return; }
  enEcriture = true;
  do {
    aEcrire = false;
    partage.maj = Date.now();
    try { await db.doc(chemin(table.code)).set(clone(partage)); }
    catch (e) { console.warn('table :', e); if (e && e.code === 'invalid_argument') { erreur = "L'écriture est refusée : vérifie que tu peux modifier l'artifact (Contributeur)."; dessiner(); } }
  } while (aEcrire);
  enEcriture = false;
}

/* ---------- l'invité écrit son siège ---------- */
function ecrireSiege() {
  if (mode() !== 'invite') return;
  const corps = { heros: clone(actif()), cmds: mesCmds.slice(-12), maj: Date.now() };
  fileSiege = fileSiege.then(() => db.doc(chemin(table.code) + '/sieges/' + uid).set(corps))
    .catch(e => { console.warn('siège :', e); erreur = "Ton geste n'a pas pu partir : vérifie que tu peux modifier l'artifact (Contributeur)."; dessiner(); });
}

/* Deux joueurs avec le même héros (l'exemple, souvent) : le second prend un numéro, pour que le récit et le combat les distinguent. */
function distinct(heros, heroId) {
  const h = clone(heros);
  const autres = new Set(partage.joueurs.filter(x => x.heroId !== heroId && x.heroId < heroId).map(x => x.heros.nom));
  if (autres.has(h.nom)) h.nom = `${h.nom} ${heroId.slice(1)}`;
  return h;
}

/* ---------- l'hôte lit les sièges ---------- */
function traiterSieges(snap) {
  let change = false;
  const presents = new Set();
  snap.docs.forEach(d => {
    if (!d.exists || d.id === uid) return;
    presents.add(d.id);
    const s = d.data() || {};
    let j = partage.joueurs.find(x => x.uid === d.id);
    if (!j) {
      if (partage.joueurs.length >= MAX_JOUEURS || !s.heros) return;
      const pris = new Set(partage.joueurs.map(x => x.heroId));
      let n = 2; while (pris.has('h' + n)) n++;
      j = { uid: d.id, heroId: 'h' + n, heros: distinct(s.heros, 'h' + n) };
      partage.joueurs.push(j); change = true;
    } else if (s.heros) {
      const h = distinct(s.heros, j.heroId);
      if (JSON.stringify(h) !== JSON.stringify(j.heros)) { j.heros = h; change = true; }
    }
    const vu = partage.vus[d.id] || 0;
    const nouvelles = (Array.isArray(s.cmds) ? s.cmds : []).filter(c => c && c.n > vu).sort((a, b) => a.n - b.n);
    nouvelles.forEach(c => { partage.vus[d.id] = c.n; change = true; emettre('cmd', c, j); });
  });
  const avant = partage.joueurs.length;
  partage.joueurs = partage.joueurs.filter(j => j.uid === uid || presents.has(j.uid));
  if (partage.joueurs.length !== avant) change = true;
  if (change) { pousser(); emettre('joueurs', partage.joueurs); dessiner(); }
}

/* ---------- s'abonner ---------- */
function stop() { desabo.forEach(f => { try { f(); } catch (e) {} }); desabo = []; }
function suivre() {
  stop();
  const code = table.code;
  if (mode() === 'hote') {
    desabo.push(db.collection(chemin(code) + '/sieges').onSnapshot(traiterSieges, e => console.warn('sièges :', e)));
  } else {
    desabo.push(db.doc(chemin(code)).onSnapshot(snap => {
      if (!snap.exists) return;
      const d = clone(snap.data());
      if (d.fermee) { partir("L'hôte a fermé la table."); return; }
      const avantJ = JSON.stringify(partage && partage.joueurs);
      partage = d;
      emettre('etat', partage);
      if (JSON.stringify(partage.joueurs) !== avantJ) emettre('joueurs', partage.joueurs);
      dessiner();
    }, e => console.warn('table :', e)));
  }
}

/* ---------- créer, rejoindre, quitter ---------- */
async function creer() {
  if (!db || !uid) return;
  let code = '';
  for (let i = 0; i < 4; i++) code += LETTRES[Math.floor(Math.random() * LETTRES.length)];
  table = { code, hote: uid };
  partage = { v: 1, code, hote: uid, cree: Date.now(), joueurs: [{ uid, heroId: 'h1', heros: clone(actif()) }], vus: {}, mj: null, combat: null };
  erreur = '';
  await pousser();
  try { localStorage.setItem(CLE, JSON.stringify(table)); } catch (e) {}
  suivre();
  emettre('mode', mode(), true); emettre('joueurs', partage.joueurs);
  dessiner();
}
async function rejoindre(code, silencieux) {
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (!db || !uid || code.length !== 4) { erreur = 'Le code a 4 lettres.'; dessiner(); return; }
  let snap;
  try { snap = await db.doc(chemin(code)).get(); } catch (e) { snap = null; }
  if (!snap || !snap.exists || snap.data().fermee) {
    if (!silencieux) { erreur = `Pas de table ${code} ouverte.`; dessiner(); }
    try { localStorage.removeItem(CLE); } catch (e) {}
    return;
  }
  const d = clone(snap.data());
  table = { code, hote: d.hote };
  partage = d; erreur = '';
  try { localStorage.setItem(CLE, JSON.stringify(table)); } catch (e) {}
  if (mode() === 'invite') ecrireSiege();
  suivre();
  emettre('mode', mode()); emettre('joueurs', partage.joueurs);
  if (mode() === 'invite') emettre('etat', partage);
  dessiner();
}
function partir(message) {
  const m = mode();
  if (m === 'hote' && partage) { partage.fermee = true; pousser(); }
  if (m === 'invite') db.doc(chemin(table.code) + '/sieges/' + uid).delete().catch(() => {});
  stop();
  table = null; partage = null; mesCmds = []; pvs = {};
  erreur = message || '';
  try { localStorage.removeItem(CLE); } catch (e) {}
  emettre('mode', 'solo'); emettre('joueurs', T.joueurs());
  dessiner();
}

/* ---------- l'API pour mj.js et plan-vue.js ---------- */
const T = {
  mode,
  code: () => table && table.code,
  uid: () => uid,
  /* Les joueurs : [{ uid, heroId, heros }] ; en solo, le héros actif seul, en h1. */
  joueurs() {
    if (!partage) return [{ uid, heroId: 'h1', heros: actif() }];
    return partage.joueurs;
  },
  monHeroId() {
    if (!partage) return 'h1';
    const j = partage.joueurs.find(x => x.uid === uid);
    return j ? j.heroId : null;
  },
  heros(heroId) { const j = T.joueurs().find(x => x.heroId === heroId); return j ? j.heros : null; },
  /* L'hôte publie une partie de l'état : 'mj' (le récit) ou 'combat'. */
  publier(part, data) { if (mode() !== 'hote') return; partage[part] = clone(data); pousser(); },
  partage: part => (partage ? partage[part] : null),
  /* Un invité envoie un geste à l'hôte : { cible: 'mj' | 'combat', ... }. */
  envoyer(cmd) {
    if (mode() !== 'invite') return;
    dernierN = Math.max(Date.now(), dernierN + 1);
    mesCmds.push(Object.assign({ n: dernierN }, clone(cmd)));
    ecrireSiege();
  },
  on(t, f) { ecouteurs[t].push(f); },
  /* Les PV en combat, pour les cartes du bandeau. */
  pv(map) { pvs = map || {}; dessinerBandeau(); },
  ouvrirVue() { dessiner(); window.SkScene.ouvrir($('v-table')); }
};
window.SkTable = T;

/* ---------- l'écran ---------- */
function dessinerBandeau() {
  const el = $('hero-autres');
  if (!el) return;
  const autres = T.joueurs().filter(j => j.uid !== uid);
  if (mode() === 'solo' || !autres.length) {
    el.innerHTML = `<div class="vide">+</div><div><div class="nom">${mode() === 'solo' ? 'Jouer à plusieurs' : 'Table ' + esc(table.code)} <small>${mode() === 'solo' ? 'créer ou rejoindre une table' : 'en attente des autres joueurs'}</small></div></div>`;
    return;
  }
  el.innerHTML = autres.slice(0, 3).map(j => {
    const f = window.Regles.calculer(j.heros);
    const p = pvs[j.heroId];
    const pv = p ? p[0] : f.pv, max = p ? p[1] : f.pvMax;
    return `<div class="autre"><div class="nom">${esc(f.nom)} <small>${esc(f.peuple)} · ${esc(f.classe)}<br>PV ${pv}/${max}${j.uid === partage.hote ? ' · hôte' : ''}</small></div><div class="pv${pv * 3 <= max ? ' bas' : ''}"><i style="width:${Math.round(100 * pv / max)}%"></i></div></div>`;
  }).join('');
}
function dessiner() {
  dessinerBandeau();
  const v = $('t-corps');
  if (!v) return;
  const err = erreur ? `<p class="alerte">${esc(erreur)}</p>` : '';
  if (!pret) { v.innerHTML = '<p class="mut">Connexion…</p>'; return; }
  if (!db || !uid) {
    v.innerHTML = `<p>Jouer à plusieurs passe par la page publiée dans Claude : ouvre le lien de l'artifact dans l'app Claude ou sur claude.ai, connecté à ton compte.</p>`;
    return;
  }
  const m = mode();
  if (m === 'solo') {
    v.innerHTML = `${err}
      <h3>Créer une table</h3>
      <p>Tu deviens l'hôte : le narrateur est ton Claude, et ton appareil lance les dés pour tout le monde. Donne le code aux autres.</p>
      <button type="button" class="grand" id="t-creer">Créer une table</button>
      <h3>Rejoindre une table</h3>
      <form id="t-form" class="t-form"><input id="t-code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Code à 4 lettres" aria-label="Code de la table"><button type="submit">Rejoindre</button></form>
      <p class="mut">Chacun joue le héros choisi dans « Héros ». Pour jouer, chaque joueur doit pouvoir modifier l'artifact : dans Partager, mets-le en Contributeur.</p>`;
    $('t-creer').onclick = creer;
    $('t-form').onsubmit = e => { e.preventDefault(); rejoindre($('t-code').value); };
    return;
  }
  const liste = partage.joueurs.map(j => {
    const f = window.Regles.calculer(j.heros);
    return `<li><b>${esc(f.nom)}</b> ${esc(f.peuple)} · ${esc(f.classe)}${j.uid === partage.hote ? ' <span class="mut">(hôte)</span>' : ''}${j.uid === uid ? ' <span class="mut">(toi)</span>' : ''}</li>`;
  }).join('');
  const attente = m === 'invite' && !partage.joueurs.some(j => j.uid === uid) ? `<p class="info attente">L'hôte va t'ajouter à la table…</p>` : '';
  v.innerHTML = `${err}
    <p class="code-table">Table <b>${esc(table.code)}</b></p>
    <p>${m === 'hote' ? "Donne ce code aux autres joueurs : ils l'entrent dans « Jouer à plusieurs », sur le même lien." : "Tu joues à la table de l'hôte : son Claude raconte, ses dés tombent pour tout le monde."}</p>
    ${attente}<h3>À la table (${partage.joueurs.length}/${MAX_JOUEURS})</h3><ul>${liste}</ul>
    <button type="button" id="t-quitter">${m === 'hote' ? 'Fermer la table' : 'Quitter la table'}</button>`;
  $('t-quitter').onclick = () => partir();
}

$('hero-autres').addEventListener('click', T.ouvrirVue);
$('hero-autres').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); T.ouvrirVue(); } });
window.addEventListener('skailand-heros', () => {
  if (mode() === 'hote') { const j = partage.joueurs.find(x => x.uid === uid); if (j) { j.heros = clone(actif()); pousser(); emettre('joueurs', partage.joueurs); } }
  if (mode() === 'invite') ecrireSiege();
  dessiner();
});
dessiner();
(async () => {
  try {
    db = await window.claude?.use?.('db');
    const user = await window.claude?.use?.('user');
    uid = user ? await user.id() : null;
  } catch (e) { db = null; uid = null; }
  pret = true;
  dessiner();
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e) {}
  if (db && uid && s && s.code) await rejoindre(s.code, true);
})();
}

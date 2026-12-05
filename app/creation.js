/* Sk'AI_Land — étape 2 : création du héros et collection.
   Règles : regles/regles.js. Collection : db de l'artifact (data/users/<id>/heros), sinon localStorage. */
{
const R = window.Regles;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COULEUR = { guerrier: '#a8322a', rodeur: '#4f7a3a', roublard: '#5a4a7a', clerc: '#c89a2e' };

const EXEMPLE = {
  id: 'exemple', exemple: true, nom: 'L\'archère', peuple: 'demielfe', classe: 'rodeur', historique: 'marin',
  base: { dex: 15, sag: 14, con: 13, for: 12, int: 10, cha: 8 }, bonusLibres: ['dex', 'sag'],
  competencesClasse: ['discretion', 'survie', 'nature'], competencesLibres: ['intuition', 'persuasion'],
  ennemis: ['humain', 'demiorc'], portrait: 'images/heroine-portrait.webp', figurine: 'images/heroine-figurine.webp',
  figurineCombat: 'images/heroine-figurine-combat.webp',
  apparence: 'Longs cheveux roux tressés, cape verte brodée de feuilles dorées, broche en soleil, arc long.'
};

/* ---------- la collection ---------- */
let collection = [EXEMPLE];
let actifId = 'exemple';
let stockage = null; // { lire(), ecrire(h), effacer(id) }

function stockageLocal() {
  const cle = 'skailand-heros';
  return {
    nom: 'cet appareil',
    async lire() { try { return JSON.parse(localStorage.getItem(cle) || '[]'); } catch (e) { return []; } },
    async ecrire(h) { const t = (await this.lire()).filter(x => x.id !== h.id); t.push(h); try { localStorage.setItem(cle, JSON.stringify(t)); } catch (e) {} },
    async effacer(id) { const t = (await this.lire()).filter(x => x.id !== id); try { localStorage.setItem(cle, JSON.stringify(t)); } catch (e) {} }
  };
}
async function stockageDb() {
  const db = await window.claude?.use?.('db');
  const user = await window.claude?.use?.('user');
  if (!db || !user) return null;
  const id = await user.id();
  if (!id) return null;
  const col = db.doc('data/users/' + id + '/heros').collection('liste');
  return {
    nom: 'ton compte Claude',
    async lire() { const r = await col.get(); return r.docs.filter(d => d.exists).map(d => JSON.parse(JSON.stringify(d.data()))); },
    async ecrire(h) { await col.doc(h.id).set(h); },
    async effacer(i) { await col.doc(i).delete(); }
  };
}
async function chargerCollection() {
  let s = null;
  try { s = await Promise.race([stockageDb(), new Promise(r => setTimeout(() => r(null), 10000))]); } catch (e) { s = null; }
  stockage = s || stockageLocal();
  try {
    const t = await stockage.lire();
    collection = [EXEMPLE, ...t.filter(h => h && h.id && R.verifier(h).length === 0)];
  } catch (e) { collection = [EXEMPLE]; }
  try { actifId = localStorage.getItem('skailand-actif') || actifId; } catch (e) {}
  if (!collection.some(h => h.id === actifId)) actifId = 'exemple';
  afficherBandeau();
}

/* ---------- portrait ---------- */
function portrait(h, taille) {
  if (h.portrait) return `<img src="${esc(h.portrait)}" alt="" style="width:${taille}px;height:${taille}px;border-radius:4px;object-fit:cover;object-position:50% 15%">`;
  const ini = esc((h.nom || '?').trim().charAt(0).toUpperCase() || '?');
  return `<span class="embleme" style="width:${taille}px;height:${taille}px;background:${COULEUR[h.classe] || '#555'};font-size:${Math.round(taille * .5)}px">${ini}</span>`;
}

/* ---------- le bandeau ---------- */
function afficherBandeau() {
  const h = collection.find(x => x.id === actifId) || EXEMPLE;
  const f = R.calculer(h);
  const carte = document.querySelector('.heros .hero');
  carte.innerHTML = `${portrait(h, 40)}<div><div class="nom">${esc(f.nom)} <small>${esc(f.peuple)} · ${esc(f.classe)}<br>CA ${f.ca} · <span class="pv-txt">PV ${f.pv}</span></small></div><div class="pv" title="${f.pv} PV sur ${f.pvMax}"><i style="width:100%"></i></div></div>`;
  carte.setAttribute('role', 'button'); carte.tabIndex = 0; carte.title = 'Mes héros';
  window.dispatchEvent(new CustomEvent('skailand-heros', { detail: h }));
}
/* Le héros en jeu, pour le MJ (mj.js) ; pv() montre les PV du combat dans le bandeau (plan-vue.js). */
window.SkHeros = { actif: () => collection.find(x => x.id === actifId) || EXEMPLE,
  pv(n, max) {
    const t = document.querySelector('.heros .hero .pv-txt'), b = document.querySelector('.heros .hero .pv');
    if (!t || !b) return;
    t.textContent = `PV ${n}/${max}`;
    b.title = `${n} PV sur ${max}`;
    b.firstElementChild.style.width = Math.round(100 * n / max) + '%';
    b.classList.toggle('bas', n * 3 <= max);
  } };

/* ---------- la fiche ---------- */
function htmlFiche(h) {
  const f = R.calculer(h);
  const caracs = R.CARACS.map(c => `<div class="carac"><b>${R.NOM_CARAC[c].slice(0, 3)}</b><span>${f.valeurs[c]}</span><i>${R.signe(f.mods[c])}</i></div>`).join('');
  const comps = f.competences.filter(c => c.maitrise).map(c => `${esc(c.nom)} ${R.signe(c.bonus)}${c.expertise ? ' (expertise)' : ''}`).join(', ');
  const sauv = f.sauvegardes.filter(s => s.maitrise).map(s => `${R.NOM_CARAC[s.carac]} ${R.signe(s.bonus)}`).join(', ');
  const att = f.attaques.map(a => `<li><b>${esc(a.nom)}</b> : ${esc(a.texte)}${a.notes.length ? ' <span class="mut">(' + esc(a.notes.join(', ')) + ')</span>' : ''}</li>`).join('');
  const sorts = f.sorts ? `<h3>Sorts</h3><p class="mut">DD ${f.sorts.dd} · attaque ${R.signe(f.sorts.attaque)} · ${f.sorts.emplacements} emplacements du 1er niveau</p><ul>${f.sorts.mineurs.map(s => `<li>${esc(s)} <span class="mut">(à volonté)</span></li>`).join('')}${f.sorts.prepares.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '';
  return `<div class="fiche-tete">${portrait(h, 72)}<div><h2>${esc(f.nom)}</h2><p class="mut">${esc(f.peuple)} · ${esc(f.classe)} niveau 1 · ${esc(f.historique)}</p></div></div>
  <div class="chiffres"><div><span>PV</span><b>${f.pv}</b></div><div><span>CA</span><b>${f.ca}</b></div><div><span>Init.</span><b>${R.signe(f.initiative)}</b></div><div><span>Vitesse</span><b>${String(f.vitesse).replace('.', ',')} m</b></div><div><span>Percep.</span><b>${f.perceptionPassive}</b></div></div>
  <div class="caracs">${caracs}</div>
  ${f.alertes.map(a => `<p class="alerte">${esc(a)}</p>`).join('')}
  <h3>Attaques</h3><ul>${att}</ul>
  ${sorts}
  <h3>Compétences maîtrisées</h3><p>${comps || '—'}</p>
  <h3>Jets de sauvegarde</h3><p>${sauv}</p>
  <h3>Aptitudes</h3><ul>${f.traits.map(t => `<li>${esc(t)}</li>`).join('')}${f.visionNoir ? '<li>Vision dans le noir (18 m)</li>' : ''}</ul>
  <p class="mut">${esc(f.armure)} · Langues : ${esc(f.langues)} · ${f.cases} cases par tour</p>
  <h3>À l'auberge</h3><p>${esc(f.accroche)}</p>
  ${f.apparence ? `<h3>Apparence</h3><p>${esc(f.apparence)}</p>` : ''}`;
}

/* ---------- Mes héros ---------- */
function ouvrirHeros(vue) {
  const v = $('v-heros'), corps = $('h-corps');
  if (vue) {
    const h = collection.find(x => x.id === vue);
    corps.innerHTML = `<button type="button" class="lien" id="h-retour">‹ Mes héros</button>${htmlFiche(h)}
      <div class="actions"><button type="button" class="btn" id="h-choisir">${h.id === actifId ? 'Déjà en jeu' : 'Jouer ce héros'}</button>${h.exemple ? '' : '<button type="button" id="h-suppr">Supprimer</button>'}</div>`;
    $('h-retour').onclick = () => ouvrirHeros();
    $('h-choisir').onclick = () => { actifId = h.id; try { localStorage.setItem('skailand-actif', h.id); } catch (e) {} afficherBandeau(); ouvrirHeros(h.id); };
    if ($('h-suppr')) $('h-suppr').onclick = async () => {
      if (!confirm(`Supprimer ${h.nom} de ta collection ?`)) return;
      collection = collection.filter(x => x.id !== h.id);
      if (actifId === h.id) actifId = 'exemple';
      afficherBandeau(); ouvrirHeros();
      try { await stockage.effacer(h.id); } catch (e) {}
    };
  } else {
    corps.innerHTML = `<h2>Mes héros</h2><p class="mut">Gardés sur ${esc(stockage ? stockage.nom : 'cet appareil')}. Touche un héros pour voir sa fiche.</p>
      <div class="liste">${collection.map(h => { const f = R.calculer(h); return `<button type="button" class="carte-heros${h.id === actifId ? ' actif' : ''}" data-id="${esc(h.id)}">${portrait(h, 48)}<span><b>${esc(f.nom)}</b><small>${esc(f.peuple)} · ${esc(f.classe)}${h.exemple ? ' · exemple' : ''}</small><small>PV ${f.pv} · CA ${f.ca}</small></span></button>`; }).join('')}</div>
      <div class="actions"><button type="button" class="btn" id="h-creer">Créer un héros</button></div>`;
    corps.querySelectorAll('.carte-heros').forEach(b => b.onclick = () => ouvrirHeros(b.dataset.id));
    $('h-creer').onclick = () => demarrerCreation();
  }
  v.classList.add('ouvert');
  v.querySelector('.feuille').scrollTop = 0;
}

/* ---------- l'assistant de création ---------- */
const ETAPES = ['Peuple', 'Classe', 'Caractéristiques', 'Historique', 'Compétences', 'Nom', 'Résumé'];
let h = null, etape = 0;

function demarrerCreation() {
  h = { id: 'h' + Date.now().toString(36), nom: '', peuple: null, classe: null, historique: null, base: {},
    bonusLibres: [], competencesClasse: [], competencesLibres: [], expertise: [], style: null, sorts: [], ennemis: [], apparence: '' };
  etape = 0; rendreEtape();
}

function erreursEtape() {
  const k = R.CLASSES[h.classe];
  switch (etape) {
    case 0: return h.peuple ? [] : ['Choisis un peuple.'];
    case 1: return h.classe ? [] : ['Choisis une classe.'];
    case 2: return R.verifier({ ...h, historique: null, nom: 'x' }).filter(p => p.includes('15, 14') || p.includes('demi-elfe'));
    case 3: return h.historique ? [] : ['Choisis un historique.'];
    case 4: return R.verifier({ ...h, nom: 'x' });
    case 5: return h.nom.trim() ? [] : ['Donne un nom à ton héros.'];
    default: return R.verifier(h);
  }
}

function cartesChoix(nom, items, choisi) {
  return `<div class="choix-grille">${items.map(([id, titre, detail]) => `<button type="button" class="opt${id === choisi ? ' pris' : ''}" data-${nom}="${id}" aria-pressed="${id === choisi}"><b>${titre}</b><span>${detail}</span></button>`).join('')}</div>`;
}
function cases(nom, ids, pris, max, interdits) {
  return `<div class="cases" data-groupe="${nom}" data-max="${max}">${ids.map(id => {
    const deja = interdits && interdits.includes(id);
    const on = pris.includes(id);
    const lib = R.COMPETENCES[id] ? R.COMPETENCES[id][0] : (R.PEUPLES[id] ? R.PEUPLES[id].nom : (R.CLASSES.guerrier.styles[id] || R.SORTS_CLERC.auChoix[id] || id));
    return `<label class="case${deja ? ' deja' : ''}"><input type="checkbox" value="${id}" ${on || deja ? 'checked' : ''} ${deja ? 'disabled' : ''}><span>${esc(lib)}${deja ? ' <i>(déjà acquise)</i>' : ''}</span></label>`;
  }).join('')}</div>`;
}

function rendreEtape() {
  const corps = $('w-corps');
  const k = R.CLASSES[h.classe], p = R.PEUPLES[h.peuple];
  let html = '';
  if (etape === 0) {
    html = `<p class="mut">Ton peuple donne des bonus de caractéristiques et des traits.</p>` + cartesChoix('peuple', Object.entries(R.PEUPLES).map(([id, x]) =>
      [id, x.nom, `${Object.entries(x.bonus).map(([c, n]) => R.NOM_CARAC[c] + ' +' + n).join(', ')}${x.bonusLibres ? ', +1 à deux au choix' : ''} · ${String(x.vitesse).replace('.', ',')} m${x.vision ? ' · voit dans le noir' : ''}<br>${x.traits.slice(0, 2).map(esc).join('<br>') || 'Polyvalent : +1 partout'}`]), h.peuple);
  } else if (etape === 1) {
    html = `<p class="mut">Ta classe décide de ton rôle dans le groupe.</p>` + cartesChoix('classe', Object.entries(R.CLASSES).map(([id, x]) =>
      [id, x.nom, `${x.role}<br>PV ${x.de} + Con · ${R.ARMURES[x.armure].nom}${x.bouclier ? ' + bouclier' : ''}<br>${x.armes.map(a => R.ARMES[a].nom).join(', ')}`]), h.classe);
  } else if (etape === 2) {
    const v = R.valeurs(h);
    const utilises = Object.values(h.base);
    html = `<p class="mut">Place chaque valeur 15, 14, 13, 12, 10 et 8 une fois. Le bonus du peuple s'ajoute.</p>
      <button type="button" class="lien" id="w-conseil">Répartition conseillée pour un ${esc(k.nom.toLowerCase())}</button>
      <div class="repart">${R.CARACS.map(c => `<div class="ligne"><span class="cn">${R.NOM_CARAC[c]}</span><div class="vals">${R.REPARTITION.map(n => `<button type="button" class="val${h.base[c] === n ? ' pris' : ''}" data-c="${c}" data-n="${n}" ${utilises.includes(n) && h.base[c] !== n ? 'disabled' : ''}>${n}</button>`).join('')}</div><span class="tot">${h.base[c] ? v[c] + ' <i>' + R.signe(R.mod(v[c])) + '</i>' : '—'}</span></div>`).join('')}</div>
      ${p.bonusLibres ? `<h3>Demi-elfe : +1 à deux caractéristiques (hors Charisme)</h3>` + cases('bonusLibres', ['for', 'dex', 'con', 'int', 'sag'], h.bonusLibres, 2).replace(/>(for|dex|con|int|sag)</g, (m, c) => '>' + R.NOM_CARAC[c] + '<') : ''}`;
  } else if (etape === 3) {
    html = `<p class="mut">D'où vient ton héros, et pourquoi il est à l'auberge ce soir.</p>` + cartesChoix('historique', Object.entries(R.HISTORIQUES).map(([id, x]) =>
      [id, x.nom, `${x.competences.map(c => R.COMPETENCES[c][0]).join(', ')}<br><i>${esc(x.accroche)}</i>`]), h.historique);
  } else if (etape === 4) {
    const acq = R.competencesAcquises(h);
    const toutes = new Set([...acq.fixes, ...h.competencesClasse]);
    html = `<p class="mut">Déjà acquises (peuple, historique) : ${acq.fixes.map(c => R.COMPETENCES[c][0]).join(', ') || 'aucune'}.</p>
      <h3>${k.nom} : choisis ${k.nbCompetences} compétences</h3>${cases('competencesClasse', k.liste, h.competencesClasse, k.nbCompetences, acq.fixes)}
      ${acq.libres ? `<h3>Au choix : ${acq.libres} compétence${acq.libres > 1 ? 's' : ''} libre${acq.libres > 1 ? 's' : ''}</h3>${cases('competencesLibres', Object.keys(R.COMPETENCES), h.competencesLibres, acq.libres, [...toutes])}` : ''}
      ${k.expertise ? `<h3>Expertise : 2 compétences maîtrisées (bonus doublé)</h3>${cases('expertise', [...new Set([...toutes, ...h.competencesLibres])], h.expertise, 2)}` : ''}
      ${k.styles ? `<h3>Style de combat</h3>${cartesChoix('style', Object.entries(k.styles).map(([id, t]) => [id, t.split(' : ')[0], t.split(' : ')[1]]), h.style)}` : ''}
      ${h.classe === 'clerc' ? `<h3>Sorts préparés : ${R.nbSortsClerc(h)} au choix</h3><p class="mut">Toujours préparés : soins, bénédiction. Sorts mineurs : flamme sacrée, thaumaturgie, assistance.</p>${cases('sorts', Object.keys(R.SORTS_CLERC.auChoix), h.sorts, R.nbSortsClerc(h))}` : ''}
      ${h.classe === 'rodeur' ? `<h3>Ennemi juré : deux peuples</h3>${cases('ennemis', Object.keys(R.PEUPLES), h.ennemis, 2)}<p class="mut">Terrain de prédilection : le littoral.</p>` : ''}`;
  } else if (etape === 5) {
    html = `<label class="champ" for="w-nom">Nom<input id="w-nom" maxlength="40" autocomplete="off" placeholder="Par exemple : Maëlis"></label>
      <label class="champ" for="w-app">Apparence (facultatif)<textarea id="w-app" maxlength="300" placeholder="Cheveux, vêtements, un détail qu'on remarque…"></textarea></label>
      <p class="mut">Le portrait et les figurines viendront de la banque d'images. En attendant, ton héros a un emblème à sa couleur de classe.</p>`;
  } else {
    html = htmlFiche(h);
  }
  corps.innerHTML = `<div class="etapes">${ETAPES.map((e, i) => `<span class="${i === etape ? 'ici' : i < etape ? 'fait' : ''}">${i + 1}. ${e}</span>`).join('')}</div><h2>${ETAPES[etape]}</h2>` + html;
  if (etape === 5) {
    $('w-nom').value = h.nom; $('w-app').value = h.apparence;
    $('w-nom').oninput = e => { h.nom = e.target.value; majNav(); };
    $('w-app').oninput = e => { h.apparence = e.target.value; };
  }
  if ($('w-conseil')) $('w-conseil').onclick = () => { h.base = R.repartitionConseillee(h.classe); rendreEtape(); };
  majNav();
  $('v-creer').classList.add('ouvert');
  $('v-heros').classList.remove('ouvert');
}

function majNav() {
  const err = erreursEtape();
  $('w-prec').disabled = false;
  $('w-prec').textContent = etape === 0 ? 'Annuler' : 'Précédent';
  $('w-suiv').disabled = err.length > 0;
  $('w-suiv').textContent = etape === ETAPES.length - 1 ? 'Garder ce héros' : 'Suivant';
  $('w-aide').textContent = err[0] || '';
}

$('w-corps').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  for (const champ of ['peuple', 'classe', 'historique', 'style']) {
    if (b.dataset[champ]) {
      const ancien = h[champ];
      h[champ] = b.dataset[champ];
      if (champ === 'peuple' && ancien !== h.peuple) { h.bonusLibres = []; h.competencesLibres = []; }
      if (champ === 'classe' && ancien !== h.classe) { h.competencesClasse = []; h.expertise = []; h.style = null; h.sorts = []; h.ennemis = []; if (Object.keys(h.base).length === 0) h.base = R.repartitionConseillee(h.classe); }
      if (champ === 'historique' && ancien !== h.historique) { h.competencesClasse = []; h.competencesLibres = []; h.expertise = []; }
      rendreEtape(); return;
    }
  }
  if (b.dataset.c) {
    const c = b.dataset.c, n = +b.dataset.n;
    if (h.base[c] === n) delete h.base[c]; else h.base[c] = n;
    h.sorts = []; rendreEtape();
  }
});
$('w-corps').addEventListener('change', e => {
  const g = e.target.closest('.cases'); if (!g) return;
  const nom = g.dataset.groupe, max = +g.dataset.max;
  const vals = [...g.querySelectorAll('input:checked:not(:disabled)')].map(i => i.value);
  if (vals.length > max) { e.target.checked = false; return; }
  h[nom] = vals;
  if (nom === 'competencesClasse' || nom === 'competencesLibres') h.expertise = h.expertise.filter(x => h.competencesClasse.includes(x) || h.competencesLibres.includes(x) || R.competencesAcquises(h).fixes.includes(x));
  if (nom === 'bonusLibres') h.sorts = [];
  if (nom === 'competencesClasse') rendreEtape(); else majNav();
});
$('w-prec').onclick = () => { if (etape === 0) { $('v-creer').classList.remove('ouvert'); ouvrirHeros(); } else { etape--; rendreEtape(); } };
$('w-suiv').onclick = async () => {
  if (erreursEtape().length) return;
  if (etape < ETAPES.length - 1) { etape++; rendreEtape(); $('w-corps').scrollTop = 0; return; }
  const garde = JSON.parse(JSON.stringify({ ...h, nom: h.nom.trim(), apparence: h.apparence.trim(), cree: new Date().toISOString() }));
  collection.push(garde); actifId = garde.id;
  try { localStorage.setItem('skailand-actif', garde.id); } catch (e) {}
  afficherBandeau();
  $('v-creer').classList.remove('ouvert');
  ouvrirHeros(garde.id);
  try { await stockage.ecrire(garde); } catch (e) { $('w-aide').textContent = 'Héros gardé pour cette visite, mais pas enregistré.'; }
};
$('w-fermer').onclick = () => $('v-creer').classList.remove('ouvert');

document.querySelector('.heros .hero').addEventListener('click', () => ouvrirHeros());
document.querySelector('.heros .hero').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirHeros(); } });
$('b-heros').addEventListener('click', () => ouvrirHeros());

afficherBandeau();
chargerCollection();
}

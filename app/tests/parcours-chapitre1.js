// Parcours du chapitre 1 dans un vrai navigateur, avec un narrateur simulé (aucun appel à une IA).
// Lancer : (cd app && python3 -m http.server 8765 &) puis NODE_PATH=$(npm root -g) node app/tests/parcours-chapitre1.js
// Vérifie : bagarre → nuit → matin (parchemin) → quai/marché → fête → fin ; aucun secret du lore dans les prompts.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.addInitScript(() => {
    window.__prompts = [];
    const lieuDe = t => /quai/i.test(t) ? 'port' : /march/i.test(t) ? 'rue' : null;
    const rep = (p) => {
      window.__prompts.push(p);
      const tache = p.slice(p.lastIndexOf('TÂCHE'));
      const m = /a choisi « (.*?) »/.exec(tache);
      const texte = m ? m[1] : '';
      let lieu = lieuDe(texte);
      const jour2 = /jour 2/.test(p), moment = (/LE MOMENT : jour \d, ([^,]+),/.exec(p) || [])[1] || '';
      if (!lieu) lieu = /LE MOMENT : jour 2, soirée/.test(p) ? 'rue' : 'auberge';
      const fin = /la fête s'achève/.test(tache);
      const o = {
        recit: `Récit simulé (${tache.slice(0, 40).replace(/\n/g, ' ')}).\n\nSuite.`,
        test: null,
        scene: { type: 'nouvelle', avec: null, lieu: fin ? 'port' : lieu },
        choix: fin || /la nuit s'achève/.test(tache) ? [] : [
          { texte: jour2 && /apr/.test(moment) ? 'Aller au quai' : 'Observer la salle', risque: 'faible', scene: 'nouvelle', avec: null, test: null },
          { texte: jour2 && /apr/.test(moment) ? 'Aller au marché' : 'Parler au vieux', risque: 'faible', scene: 'nouvelle', avec: null, test: null },
          { texte: 'Attendre', risque: 'faible', scene: 'nouvelle', avec: null, test: null }],
        pnj: [], fait: null, resume: ['Soirée à l\'auberge.']
      };
      return o;
    };
    window.claude = { use: async (n) => n === 'sample' ? { json: async (p) => rep(p) } : null };
  });
  await page.goto('http://localhost:8765/index.html');
  await page.waitForTimeout(800);
  const click = async (sel) => { await page.click(sel); await page.waitForTimeout(250); };
  const texteBtn = async () => (await page.locator('#choix').innerText()).replace(/\n+/g, ' | ');
  const etape = async (nom) => console.log(nom.padEnd(34), '→', (await page.locator('#titre').innerText()), '|', (await texteBtn()).slice(0, 110));

  await etape('départ');
  await click('#b-commencer'); await page.waitForTimeout(400);
  await etape('après ouverture');
  // 3 actions du soir
  for (let i = 0; i < 3; i++) { await click('#choix button[data-i="0"]'); await page.waitForTimeout(300); }
  await etape('soir : actions faites');
  await click('#b-suite'); await page.waitForTimeout(400);       // brigands
  await etape('brigands entrés');
  // combat fini : on simule l'événement du plan
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('skailand-combat-fin', { detail: { fin: 'victoire', texte: 'Bandit 1 hors de combat.', recit: '' } })));
  await page.waitForTimeout(600);
  await etape('nuit (épilogue)');
  for (let i = 0; i < 3; i++) { await click('#choix button[data-i="0"]'); await page.waitForTimeout(300); }
  await click('#b-suite'); await page.waitForTimeout(500);
  await etape('matin jour 2');
  await page.screenshot({ path: '' + require('os').tmpdir() + '/skailand-matin.png' });
  for (let i = 0; i < 3; i++) { await click('#choix button[data-i="0"]'); await page.waitForTimeout(300); }
  await click('#b-suite'); await page.waitForTimeout(500);
  await etape('après-midi');
  await click('#choix button[data-i="0"]'); await page.waitForTimeout(300);   // quai
  await etape('au quai');
  await page.screenshot({ path: '' + require('os').tmpdir() + '/skailand-quai.png' });
  await click('#choix button[data-i="1"]'); await page.waitForTimeout(300);   // marché
  await click('#choix button[data-i="2"]'); await page.waitForTimeout(300);
  await click('#b-suite'); await page.waitForTimeout(500);
  await etape('fête');
  await page.screenshot({ path: '' + require('os').tmpdir() + '/skailand-fete.png' });
  for (let i = 0; i < 3; i++) { await click('#choix button[data-i="0"]'); await page.waitForTimeout(300); }
  await click('#b-suite'); await page.waitForTimeout(600);
  await etape('FIN');
  await click('#b-carnet-fin'); await page.waitForTimeout(300);
  const carnet = await page.locator('#v-carnet').innerText();
  console.log('--- carnet ---\n' + carnet.split('\n').filter(Boolean).slice(0, 30).join('\n'));
  await page.screenshot({ path: '' + require('os').tmpdir() + '/skailand-carnet.png' });
  const prompts = await page.evaluate(() => window.__prompts);
  console.log('\nprompts envoyés :', prompts.length);
  const secrets = ['sceau', 'entité', 'scellé', 'descend', 'hypothèse'];
  secrets.forEach(w => { const n = prompts.filter(p => p.toLowerCase().includes(w)).length; if (n) console.log('FUITE', w, n); });
  console.log('prompts avec parchemin :', prompts.filter(p => p.includes('parchemin')).length);
  console.log('erreurs :', errs.length ? errs.join('\n') : 'aucune');
  await b.close();
})().catch(e => { console.error('ECHEC', e); process.exit(1); });

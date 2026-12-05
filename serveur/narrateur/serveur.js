/* Sk'AI_Land — le narrateur sur le VPS.
   Un connecteur MCP (HTTP « streamable », sans session) avec un seul outil, « narrer » : il envoie le prompt du jeu
   à un modèle Ollama et renvoie sa réponse. Le jeu (l'artifact) l'appelle par la capacité `mcp`, avec les droits
   de l'hôte de la table, qui a ajouté ce connecteur dans claude.ai.
   Réglages (variables d'environnement, fichier .env) :
     SECRET       obligatoire, 32 caractères au moins : il est dans l'adresse du connecteur (/mcp/<SECRET>)
     OLLAMA_URL   l'Ollama du VPS, vu depuis ce conteneur (défaut http://ollama:11434)
     MODELE       le modèle qui raconte (défaut kimi-k3:cloud)
     PORT         défaut 8080
   Aucune clé ici : l'Ollama du VPS garde la sienne. */
import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const SECRET = process.env.SECRET || '';
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://ollama:11434').replace(/\/$/, '');
const MODELE = process.env.MODELE || 'kimi-k3:cloud';
const PORT = Number(process.env.PORT || 8080);
const DELAI_MS = Number(process.env.DELAI_MS || 120000);
const PAR_MINUTE = Number(process.env.PAR_MINUTE || 40);

if (SECRET.length < 32 || !/^[A-Za-z0-9_-]+$/.test(SECRET)) {
  console.error('SECRET manquant ou trop court (32 caractères au moins, lettres, chiffres, - et _).');
  process.exit(1);
}

/* Un garde-fou simple : pas plus de PAR_MINUTE appels par minute, toutes tables confondues. */
let fenetre = Date.now(), appels = 0;
function tropDAppels() {
  const t = Date.now();
  if (t - fenetre > 60000) { fenetre = t; appels = 0; }
  return ++appels > PAR_MINUTE;
}

/* Le modèle raconte. json : on demande à Ollama une réponse en JSON (le format du jeu). */
export async function raconter(prompt, json, options = {}) {
  const url = options.url || OLLAMA_URL, modele = options.modele || MODELE;
  const r = await fetch(url + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: modele, stream: false,
      messages: [{ role: 'user', content: prompt }],
      ...(json ? { format: 'json' } : {}),
      options: { temperature: 0.8 }
    }),
    signal: AbortSignal.timeout(options.delai || DELAI_MS)
  });
  if (!r.ok) throw new Error(`Ollama a répondu ${r.status}`);
  const d = await r.json();
  const texte = d && d.message && typeof d.message.content === 'string' ? d.message.content.trim() : '';
  if (!texte) throw new Error('réponse vide');
  return { texte, modele };
}

function creerServeur(options) {
  const s = new McpServer({ name: 'skailand-narrateur', version: '1.0.0' });
  s.registerTool('narrer', {
    title: "Narrateur de Sk'AI_Land",
    description: "Fait raconter le maître du jeu de Sk'AI_Land par le modèle Ollama du VPS. Reçoit le prompt complet du jeu, renvoie le texte du modèle (du JSON si json est vrai).",
    inputSchema: { prompt: z.string().min(1).max(80000), json: z.boolean().optional() },
    outputSchema: { texte: z.string(), modele: z.string() },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, async ({ prompt, json }) => {
    if (tropDAppels()) return { isError: true, content: [{ type: 'text', text: 'Trop de demandes : attends une minute.' }] };
    try {
      const r = await raconter(prompt, json !== false, options);
      return { content: [{ type: 'text', text: r.texte }], structuredContent: r };
    } catch (e) {
      console.warn('narrer :', e.message);
      return { isError: true, content: [{ type: 'text', text: 'Le modèle ne répond pas : ' + e.message }] };
    }
  });
  return s;
}

export function application(options = {}) {
  const secret = options.secret || SECRET;
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.get('/sante', (req, res) => res.json({ ok: true }));
  app.post('/mcp/:secret', async (req, res) => {
    if (req.params.secret !== secret) return res.status(404).end();
    const serveur = creerServeur(options);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); serveur.close(); });
    try {
      await serveur.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'erreur interne' }, id: null });
    }
  });
  app.all('/mcp/:secret', (req, res) => res.status(req.params.secret === secret ? 405 : 404).end());
  app.use((req, res) => res.status(404).end());
  return app;
}

if (process.argv[1] && process.argv[1].endsWith('serveur.js')) {
  application().listen(PORT, () => console.log(`Narrateur prêt sur le port ${PORT}, modèle ${MODELE}, Ollama ${OLLAMA_URL}`));
}

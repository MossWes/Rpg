/* Test du narrateur sans VPS : un faux Ollama, puis un vrai client MCP. node test.js */
import assert from 'assert';
import http from 'http';
process.env.SECRET = 'x'.repeat(40);
const { application } = await import('./serveur.js');
const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');

const recus = [];
const faux = http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const d = JSON.parse(b); recus.push(d);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ message: { role: 'assistant', content: '{"recit":"La porte claque."}' } }));
  });
}).listen(0);
const ollama = 'http://127.0.0.1:' + faux.address().port;
const srv = application({ url: ollama, modele: 'modele-test' }).listen(0);
const base = 'http://127.0.0.1:' + srv.address().port;

const client = new Client({ name: 'test', version: '1' });
await client.connect(new StreamableHTTPClientTransport(new URL(base + '/mcp/' + 'x'.repeat(40))));
const outils = await client.listTools();
assert.deepStrictEqual(outils.tools.map(t => t.name), ['narrer']);
const r = await client.callTool({ name: 'narrer', arguments: { prompt: 'Raconte.', json: true } });
assert.strictEqual(r.isError, undefined);
assert.strictEqual(r.content[0].text, '{"recit":"La porte claque."}');
assert.deepStrictEqual(r.structuredContent, { texte: '{"recit":"La porte claque."}', modele: 'modele-test' });
assert.strictEqual(recus[0].model, 'modele-test'); assert.strictEqual(recus[0].format, 'json');
console.log('✓ le client MCP liste « narrer » et reçoit la réponse du modèle');

const mauvais = await fetch(base + '/mcp/mauvais', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
assert.strictEqual(mauvais.status, 404);
console.log('✓ une adresse sans le bon secret répond 404');
assert.strictEqual((await fetch(base + '/sante')).status, 200);
console.log('✓ /sante répond');

faux.close();
const panne = await client.callTool({ name: 'narrer', arguments: { prompt: 'Raconte.' } });
assert.strictEqual(panne.isError, true);
console.log('✓ Ollama arrêté : erreur propre, pas de plantage');
await client.close(); srv.close();
console.log('\n4 tests réussis');
process.exit(0);

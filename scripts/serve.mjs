// Tiny static server for the WarungSplit demo. Usage: npm run serve -> http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const root = new URL('../public/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
createServer(async (req, res) => {
  const path = req.url === '/' ? 'index.html' : req.url.slice(1);
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }).end(body);
  } catch { res.writeHead(404).end('not found'); }
}).listen(4173, () => console.log('WarungSplit demo: http://localhost:4173'));

// Local HTTPS static server for development: node scripts/serve.mjs [port] [--sample path/to/user_data_tiktok.json]
// --sample (dev only) exposes that export as /__dev/sample.js so a test browser can load it without a file picker.
// Use --cert/--key for a locally trusted localhost cert (e.g. mkcert). Otherwise generates a self-signed cert in .certs/ on first run (needs openssl on PATH).
import { createServer } from 'node:https';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const certDir = join(root, '.certs');
const args = process.argv.slice(2);
const si = args.indexOf('--sample');
const samplePath = si >= 0 ? args.splice(si, 2)[1] : null;
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const certFile = flag('--cert') || join(certDir, 'cert.pem');
const keyFile = flag('--key') || join(certDir, 'key.pem');
const port = Number(args[0]) || 8443;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain; charset=utf-8' };

async function exists(p) { try { await access(p); return true; } catch { return false; } }

if (!(await exists(certFile))) {
  await mkdir(certDir, { recursive: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout', join(certDir, 'key.pem'), '-out', join(certDir, 'cert.pem')], { stdio: 'ignore' });
}

const server = createServer({ key: await readFile(keyFile), cert: await readFile(certFile) }, async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'https://localhost').pathname);
  if (samplePath && path === '/__dev/sample.js') {
    const json = await readFile(samplePath, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }).end(`window.__TTW_SAMPLE = ${json};`);
    return;
  }
  if (samplePath && req.method === 'POST' && path === '/__dev/save') {
    // dev only: save renders (e.g. dev/render.html's soundtrack) into .dev-out/
    const name = new URL(req.url, 'https://localhost').searchParams.get('name') || '';
    if (!/^[\w.-]+\.(wav|json)$/.test(name)) { res.writeHead(400).end('bad name'); return; }
    const chunks = []; for await (const c of req) chunks.push(c);
    await mkdir(join(root, '.dev-out'), { recursive: true });
    await writeFile(join(root, '.dev-out', name), Buffer.concat(chunks));
    res.writeHead(204).end(); return;
  }
  if (!samplePath && path.startsWith('/dev/')) { res.writeHead(404).end('Not found'); return; }
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  // Stay inside the project; never serve certs or exports.
  if (!file.startsWith(root + sep) || file.includes(`${sep}.certs${sep}`) || /user_data.*\.json$/i.test(file)) {
    res.writeHead(404).end('Not found'); return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`TikTok Wrapped dev server: https://localhost:${port}`));

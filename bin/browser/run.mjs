// Does any text get lost? `node bin/browser/run.mjs` prints an address to open in any browser.
// With BROWSER_BIN set to a Chrome program, it runs there without a window and exits 1 on a failure.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const roots = { studio: path.resolve(process.env.STUDIO_DIR || path.join(here, '../../studio')), browser: here };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' };
let offline = false, browser;

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (name === '/online') { offline = false; return res.end('ok'); }
  if (offline) return req.socket.destroy();
  if (name === '/offline') { res.end('ok'); offline = true; return; }
  if (name === '/result' && req.method === 'POST') {
    let body = ''; req.on('data', d => { body += d; });
    req.on('end', () => {
      res.end('ok');
      const results = JSON.parse(body), bad = results.filter(r => r.error);
      for (const r of results) console.log(`${r.error ? 'FAIL' : 'pass'}  ${r.name}${r.error ? `\n      ${r.error}` : ''}`);
      console.log(`${results.length - bad.length} of ${results.length} pass`);
      if (browser) finish(bad.length || !results.length ? 1 : 0);
    });
    return;
  }
  const [, top, ...rest] = name.split('/'), root = Object.hasOwn(roots, top) && roots[top], file = root && path.join(root, ...rest);
  if (!file || !file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
  fs.createReadStream(file).pipe(res);
});
function finish(code) { browser?.kill(); server.close(); server.closeAllConnections?.(); process.exitCode = code; setTimeout(() => process.exit(code), 500); }

server.listen(+process.env.PORT || 0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/browser/lost-text.html${process.env.TEST_QUERY || ''}`;
  console.log(url);
  if (!process.env.BROWSER_BIN) return;
  browser = spawn(process.env.BROWSER_BIN, ['--headless=new', '--no-first-run', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'studio-test-'))}`, url], { stdio: 'ignore' });
  browser.on('error', e => { console.error(e.message); finish(1); });
  setTimeout(() => { console.error('The tests did not finish in four minutes.'); finish(1); }, 240000).unref();
});

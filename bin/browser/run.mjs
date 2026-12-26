// Does any text get lost? `node bin/browser/run.mjs` prints an address to open in any browser.
// It runs by itself, and exits 1 on a failure, with one of these set:
//   BROWSER_BIN=google-chrome   a Chrome program
//   PLAYWRIGHT=firefox          a browser that Playwright installed: firefox, webkit or chromium
//   WEBDRIVER=http://localhost:4444   a running safaridriver
//   OPEN_WITH='xcrun simctl openurl booted'   any command that opens an address, here in a simulated iPad
// EARLIER_DIR may point to an earlier studio folder, to test going back to it.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const roots = { studio: path.resolve(process.env.STUDIO_DIR || path.join(here, '../../studio')), browser: here, ...(process.env.EARLIER_DIR && { earlier: path.resolve(process.env.EARLIER_DIR) }) };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' };
let offline = false, stop, limit;
const asked = new Set();

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (name === '/online') { offline = false; return res.end('ok'); }
  if (offline) return req.socket.destroy();
  if (name === '/offline') { res.end('ok'); offline = true; return; }
  if (name === '/result' && req.method === 'POST') {
    let body = ''; req.on('data', d => { body += d; });
    req.on('end', () => {
      res.end('ok');
      const all = JSON.parse(body), results = all.filter(r => !r.skipped), bad = results.filter(r => r.error);
      for (const r of all) if (r.skipped) console.log(`skip  ${r.name}\n      ${r.skipped}`);
      for (const r of results) console.log(`${r.error ? 'FAIL' : 'pass'}  ${r.name}${r.error ? `\n      ${r.error}` : ''}`);
      console.log(`${results.length - bad.length} of ${results.length} pass`);
      if (stop) finish(bad.length || !results.length ? 1 : 0);
    });
    return;
  }
  if (name === '/ready') { asked.add(name); return res.end('Ready.'); }
  if (name === '/browser/lost-text.html') {
    // Two runs at once would share one storage.
    if (asked.has(name) && process.env.OPEN_WITH) return res.end('The tests are already running.');
    asked.add(name); limit?.refresh();
  }
  const [, top, ...rest] = name.split('/'), root = Object.hasOwn(roots, top) && roots[top], file = root && path.join(root, ...rest);
  if (!file || !file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
  fs.createReadStream(file).pipe(res);
});
async function finish(code) { process.exitCode = code; setTimeout(() => process.exit(code), 5000).unref(); await stop?.(); server.close(); server.closeAllConnections?.(); process.exit(code); }

const ask = async (path, body, method = 'POST') => { const r = await fetch(process.env.WEBDRIVER + path, { method, ...(body && { body: JSON.stringify(body) }) }), { value } = await r.json(); if (value?.error) throw Error(value.message); return value; };
async function start(url) {
  if (process.env.BROWSER_BIN) {
    const browser = spawn(process.env.BROWSER_BIN, ['--headless=new', '--no-first-run', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'studio-test-'))}`, url], { stdio: 'ignore' });
    browser.on('error', e => { console.error(e.message); finish(1); });
    stop = () => browser.kill();
  } else if (process.env.PLAYWRIGHT) {
    const browser = await (await import('playwright')).default[process.env.PLAYWRIGHT].launch();
    stop = () => browser.close(); console.log(process.env.PLAYWRIGHT, browser.version());
    await (await browser.newPage()).goto(url);
  } else if (process.env.OPEN_WITH) {
    const [command, ...args] = process.env.OPEN_WITH.split(' ');
    stop = () => {};
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const open = async (name, address) => {
      for (let n = 0; n < 8; n++) {
        await new Promise((done, fail) => spawn(command, [...args, address], { stdio: 'inherit' }).on('error', fail).on('close', done));
        for (let s = 0; s < 20; s++) { if (asked.has(name)) return console.log(`${name} opened at try ${n + 1}`); await wait(1000); }
      }
      throw Error(`${name} was never opened.`);
    };
    // A simulator that has just started gives up on an address, or opens it much later. A second try would then push
    // the running tests to the background, where an iPad stops them. So wake it with a small page first.
    await open('/ready', new URL('/ready', url).href); await wait(20000); limit?.refresh();
    await open('/browser/lost-text.html', url);
  } else {
    const { sessionId, capabilities } = await ask('/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
    stop = () => ask(`/session/${sessionId}`, null, 'DELETE'); console.log(capabilities.browserName, capabilities.browserVersion);
    await ask(`/session/${sessionId}/url`, { url });
  }
}

server.listen(+process.env.PORT || 0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/browser/lost-text.html${process.env.TEST_QUERY || ''}`;
  console.log(url);
  if (!['BROWSER_BIN', 'PLAYWRIGHT', 'WEBDRIVER', 'OPEN_WITH'].some(name => process.env[name])) return;
  start(url).catch(e => { console.error(e.message); finish(1); });
  limit = setTimeout(() => { console.error('The tests did not finish in eight minutes.'); finish(1); }, 480000); limit.unref();
});

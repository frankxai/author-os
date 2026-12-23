import { starMap } from './core/starmap.js';
import oz from './samples/oz-map.js';
const $ = id => document.getElementById(id);

// Join the two passages: the line runs between the real highlighted words at any screen size.
const thread = document.querySelector('.thread'), [line, gem] = thread.children;
function join() {
  const box = thread.getBoundingClientRect(), a = $('m1').getClientRects()[0], b = $('m2').getClientRects()[0];
  if (!a || !b) return;
  const x1 = a.right - box.left + 3, y1 = a.top + a.height / 2 - box.top, x2 = b.left + b.width / 2 - box.left, y2 = b.top - box.top + 2, bend = y2 - y1;
  line.setAttribute('d', `M${x1} ${y1}C${x1 + 90} ${y1} ${x2} ${y2 - bend * 0.9} ${x2} ${y2}`);
  gem.setAttribute('transform', `translate(${(x1 + 3 * (x1 + 90) + 4 * x2) / 8} ${(y1 * 4 + 4 * y2 - bend * 2.7) / 8})`);
}
join(); document.fonts?.ready.then(join); new ResizeObserver(join).observe(thread);
for (const leaf of document.querySelectorAll('.leaf')) leaf.addEventListener('animationend', join);

$('run').onclick = async () => {
  const button = $('run'), out = $('result');
  button.disabled = true; out.textContent = 'Reading both novels';
  try {
    const { default: book } = await import('./samples/holmes.js');
    const worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' }), start = performance.now();
    const { findings } = await new Promise((ok, no) => { worker.onmessage = e => e.data.error ? no(Error(e.data.error)) : ok(e.data); worker.onerror = () => no(Error('The checker could not start.')); worker.postMessage({ id: 1, chapters: book.chapters, cast: book.cast, hushed: [] }); });
    worker.terminate();
    out.textContent = '';
    const add = (tag, text, parent = out, name) => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; parent.append(e); return e; };
    for (const f of findings) {
      add('h3', f.title);
      for (const e of f.evidence) { const q = add('blockquote', ''); add('small', book.titles[e.chapter - 1], q); q.append(e.quote); }
    }
    add('p', `${findings.length} ${findings.length === 1 ? 'finding' : 'findings'} in 86,333 words. ${((performance.now() - start) / 1000).toFixed(1)} seconds on your computer.`, out, 'time');
    button.textContent = 'Check again';
  } catch (error) { out.textContent = `${error.message} Reload the page and try again.`; }
  button.disabled = false;
};

// Covers are drawn when the section comes near, so the first screen stays fast.
new IntersectionObserver(async (seen, watch) => {
  if (!seen.some(s => s.isIntersecting)) return;
  watch.disconnect();
  const { drawCover } = await import('./core/cover.js');
  await Promise.race([document.fonts.load('100px "Instrument Serif"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  for (const c of document.querySelectorAll('.covers canvas')) drawCover(c, { ...c.dataset, width: 720 });
}, { rootMargin: '500px' }).observe(document.querySelector('.covers'));

let at = 1, open = null;
const card = $('ozcard'), read = $('ozread');
function fill() {
  card.hidden = open === null; card.textContent = '';
  if (open === null) return;
  const n = oz.nodes[open], add = (tag, text, parent = card) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e; };
  card.classList.toggle('high', n.y > 0.55);
  add('h3', n.name);
  for (const f of n.facts.filter(f => f.chapter <= at)) { const p = add('p', f.text); add('small', `Chapter ${f.chapter}`, p); }
}
const map = starMap($('ozmap'), oz, { upTo: 1, onPick: i => { open = i; fill(); } });
read.oninput = () => { at = +read.value; map.show(at); $('ozwhere').textContent = at === 24 ? 'The whole book' : `Up to chapter ${at}, ${oz.titles[at - 1]}`; fill(); };
read.value = 5; read.oninput();

// The waiting list lives on arcanea.ai. A copy served anywhere else must not collect addresses it cannot save.
if (/(^|\.)arcanea\.ai$/.test(location.hostname)) { $('form').hidden = false; $('elsewhere').hidden = true; }
$('form').onsubmit = async e => {
  e.preventDefault();
  const email = $('email'), said = $('said'), button = e.target.querySelector('button');
  if (!email.value.trim() || !email.checkValidity()) { said.textContent = 'Enter an email address like you@example.com.'; email.focus(); return; }
  button.disabled = true; said.textContent = 'Adding you';
  try {
    const res = await fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.value.trim(), source: 'series_launch_kit' }), signal: AbortSignal.timeout(20000) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) throw Error(data?.error || 'That did not go through. Please try again in a minute.');
    said.textContent = 'You are on the list. We will write when the kit is ready.'; email.value = '';
  } catch (error) { said.textContent = error instanceof TypeError || error.name === 'TimeoutError' ? 'No connection. Please try again.' : error.message; }
  button.disabled = false;
};

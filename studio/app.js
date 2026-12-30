import { LANES, ruleOf, MODES, allowed, create, current, decide, authorEdit, addChapter, rebase, continues, hash, countWords } from './core/book.js';
import { scan, examine, namesOf } from './core/continuity.js';
import { readFile } from './core/import.js';
import { ROLES, brief, parseReply } from './core/briefs.js';
import { summary, amazon, RULES_CHECKED } from './core/record.js';
import { THEMES, PROVIDERS, readTheme, worldPage, worldData, safeUrl, escapeHtml as h } from './core/world.js';
import { starMap } from './core/starmap.js';
import { cleanStudio } from './core/clean.js';
import { habits } from './core/habits.js';
import { DECISIONS, SOURCES, source } from './core/path.js';
import { byHand, ideaScreen, pasteInto, steps } from './idea.js';
import { makeScreen } from './make.js';
import { docx, notes } from './core/word.js';
import { hasItalics, span } from './core/emphasis.js';
import { fetchBook, hold, keep, keepClosing, newId, onOtherTab, removeBook, shelved, unsaved } from './core/keep.js';

const $ = id => document.getElementById(id);
const AUTHOR = 'The author';
let book, view, at = 1, tab = 'check', findings = [], focused = null, role = 'reader', reply = '', refused = [];
let held = null, linked = null, linkedStamp = 0, saveTimer, typeTimer, reading = false, map = null;

// ── Small tools ─────────────────────────────────────────────────────
let noteTimer;
// `stay` is for news the author must not miss: it waits until it is closed or the next message comes.
function say(text, stay) {
  $('note').textContent = text;
  if (stay) { const close = document.createElement('button'); close.textContent = '×'; close.setAttribute('aria-label', 'Close this message'); $('note').prepend(close); }
  $('note').hidden = false;
  clearTimeout(noteTimer);
  if (!stay) noteTimer = setTimeout(() => { $('note').hidden = true; }, 5200);
}
$('note').onclick = () => { $('note').hidden = true; };
const attempt = fn => async (...args) => { try { return await fn(...args); } catch (error) { say(error.message); } };
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const area = document.createElement('textarea');
    area.value = text; document.body.append(area); area.select();
    const done = document.execCommand('copy'); area.remove(); return done;
  }
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
// The sealed record keeps the first title. The author can still rename the book.
const bookTitle = () => book.studio.cover.title || book.title;
// Only the file name is shortened. A long title itself is the author's text, so it is never cut.
const fileName = () => bookTitle().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 80).replace(/^-|-$/g, '') || 'book';

// ── Storage on this device ──────────────────────────────────────────
// core/keep.js decides what may be replaced, so two tabs on one book never erase each other.
const studio = () => book.studio;
const stored = () => ({ title: bookTitle(), words: countWords(view.chapters.join('\n')), at: Date.now(), book });
const COPY_KEPT = 'This book was also changed in another tab. Your version here is now a second copy in your books, so nothing is lost.';
// Safari, and every browser on an iPhone or iPad, clears what a website stored after seven days of use without a visit.
// https://webkit.org/tracking-prevention/ A studio on the home screen is exempt.
const forgets = 'GestureEvent' in self && !navigator.standalone;
const KEEP_A_COPY = 'This browser can clear the books kept here if you do not come back for a week. For a copy of your own, open Record and choose Save the book file.';
$('forgets').textContent = KEEP_A_COPY; $('forgets').hidden = !forgets;
function save() {
  held.edits++;
  $('saved').textContent = 'Saving';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 500);
}
async function persist(rev) {
  clearTimeout(saveTimer); saveTimer = null;
  // Hold on to this book and file: the author may open another one while the save runs.
  const mine = held, doc = book, target = linked, edits = mine.edits, item = stored();
  try {
    if (await keep(mine, item, rev)) say(COPY_KEPT, true);
    mine.kept = Math.max(mine.kept, edits);
    delete $('home').dataset.sure;
    if (mine.failed) { mine.failed = false; if (held === mine) say('Saving works again. Your text is on this device.'); }
  } catch {
    if (held !== mine) return;
    $('saved').textContent = 'Not saved';
    if (!mine.failed) say('This device could not save your last changes. Save the book file under Record now, and keep this tab open.', true);
    mine.failed = true;
    setTimeout(() => { if (held === mine && unsaved(mine) && !saveTimer) persist(); }, 4000);
    return;
  }
  try {
    // A note that arrived in the linked file while saving must also reach this device.
    // When this tab moved on to a newer version meanwhile, that version saves and takes the note in itself.
    const notes = target && await toLinked(target, doc), moved = held !== mine && held?.id === mine.id;
    if (notes && !moved && await keep(mine, held === mine ? stored() : item)) say(COPY_KEPT, true);
    if (held === mine && !unsaved(mine)) $('saved').textContent = target ? `Saved to ${target.name}` : 'Saved on this device';
  } catch (error) { if (held !== mine) return; $('saved').textContent = 'Saved on this device only'; say(`${error.message} Your book is still saved on this device.`); }
}
// A field that was typed in and not left yet has not told the book about it.
let typing = null;
document.addEventListener('input', e => { typing = e.target.matches('input,textarea') ? e.target : null; }, true);
document.addEventListener('change', () => { typing = null; }, true);
function takeIn() {
  try { if (typing?.isConnected) typing.dispatchEvent(new Event('change', { bubbles: true })); commit(); } catch { /* The last saved text stays. */ }
}
// Closing, reloading or switching away: write what was typed without waiting for the timers.
function flush() {
  takeIn();
  if (!unsaved(held) || held.noted === held.edits) return;
  const rev = newId();
  keepClosing(held, stored(), rev);
  persist(rev);
}
// The other tab saved this book. Show that version here, unless something here is not saved yet:
// then the next save keeps both.
async function catchUp() {
  const mine = held;
  if (!mine || $('desk').hidden) return;
  const { id, edits } = mine, item = await fetchBook(id).catch(() => null);
  // While reading, this tab may have saved, or moved to a second copy of its own.
  if (!item?.book || held !== mine || mine.id !== id || mine.edits !== edits || mine.seen.has(item.rev || item.at)) return;
  // A tab still running the earlier studio saves without looking, so its version may lack what is here.
  if (!item.rev) return save();
  if (unsaved(mine) || saveTimer || typing?.isConnected || !$('world').hidden || !$('make').hidden || pageText() !== view.chapters[at - 1]) return;
  held = hold(item);
  load(item.book); at = Math.min(at, view.chapters.length);
  drawPage(); drawChapters(); draw(); examineSoon();
  if (linked) save(); // The linked file has to follow as well.
  say('This book now shows what you wrote in your other tab.');
}
onOtherTab(id => { if (held?.id === id) catchUp(); });
// A linked file lets an agent, through the MCP server, leave suggestions while the studio is open.
function mergeProposals(mine, other) {
  if (!continues(mine, other)) return false;
  const known = new Set([...mine.studio.proposals.map(p => p.id), ...mine.studio.settled]);
  const fresh = cleanStudio(other.studio, mine.studio.titles.length).proposals.filter(p => !known.has(p.id));
  mine.studio.proposals.push(...fresh);
  return fresh.length;
}
// One write at a time, and never an older version after a newer one.
let writing = Promise.resolve();
const toLinked = (target, doc) => writing = writing.catch(() => {}).then(() => target === linked && doc !== book ? 0 : writeLinked(target, doc));
async function writeLinked(target, mine, tries = 0, got = 0) {
  const file = await target.getFile(), stamp = file.lastModified;
  if (target !== linked || stamp !== linkedStamp) {
    const fresh = mergeProposals(mine, JSON.parse(await file.text()));
    if (fresh === false) throw Error('The linked file was changed somewhere else, so it was left alone.');
    got += fresh;
  }
  const out = await target.createWritable();
  await out.write(JSON.stringify(mine, null, 2) + '\n');
  // An AI tool may have added a note while we were writing. Read again instead of replacing it.
  if ((await target.getFile()).lastModified !== stamp) { await out.abort(); if (tries > 4) throw Error('The linked file is busy.'); return writeLinked(target, mine, tries + 1, got); }
  await out.close();
  const written = (await target.getFile()).lastModified;
  // A newer version has not seen this file yet, so it must read it before it writes.
  if (target === linked && mine === book) linkedStamp = written;
  return got;
}
setInterval(async () => {
  const target = linked, mine = book;
  if (!target || document.hidden || saveTimer) return;
  try {
    const file = await target.getFile(), stamp = file.lastModified;
    if (stamp === linkedStamp) return;
    const other = JSON.parse(await file.text());
    if (target !== linked || mine !== book) return;
    const fresh = mergeProposals(mine, other);
    if (fresh === false) { linked = null; return say('The linked file was changed somewhere else. Your book is still saved on this device.'); }
    linkedStamp = stamp;
    if (fresh) { save(); say(`${plural(fresh, 'new suggestion')} from your AI tool.`); if (tab === 'editors') draw(); drawTabs(); }
  } catch { /* The file may be mid-write; the next check reads it. */ }
}, 2500);

// ── Opening ─────────────────────────────────────────────────────────
async function shelf() {
  let list = [];
  try {
    const found = await shelved(); list = found.list;
    if (found.waiting) say('Some text from your last visit is kept, but could not be put back into your book yet. Your device may be full. Make some room, then reload this page.', true);
  } catch { say('This browser did not let the studio read its books just now. Reload this page to try again. In a private window, books may not be kept.', true); }
  list.sort((a, b) => b.at - a.at);
  $('shelf').hidden = !list.length;
  $('shelf').querySelector('ul').innerHTML = list.map(b => `<li><button data-open="${h(b.id)}">${h(b.title)}<span>${b.copy ? 'Second copy, ' : ''}${b.path ? 'An idea in progress' : plural(b.words, 'word')}, ${new Date(b.at).toLocaleDateString()}</span></button><button class="icon" data-drop="${h(b.id)}" aria-label="Remove ${h(b.title)} from this device">×</button></li>`).join('');
}
$('shelf').addEventListener('click', attempt(async e => {
  const open = e.target.closest('[data-open]')?.dataset.open, drop = e.target.closest('[data-drop]');
  if (open) { await shelved(); const item = await fetchBook(open); if (!item) return shelf(); if (item.path) { $('start').hidden = true; ideas.open(item); } else begin(item.book, { mine: hold(item), fresh: false }); }
  if (drop) {
    if (drop.dataset.sure) { await removeBook(drop.dataset.drop); return shelf(); }
    drop.dataset.sure = 1; drop.textContent = 'Remove?'; drop.style.width = 'auto'; drop.style.fontSize = '15px';
    say('This removes the only copy on this device. Press again to remove it.');
  }
}));
function load(next) {
  view = current(next);
  book = next; book.studio = cleanStudio(next.studio, view.chapters.length); book.studio.mode = ruleOf(book) || book.studio.mode;
  job++; clearTimeout(examineTimer); guessing = false; // A scan of the previous book must not answer for this one.
  const s = studio();
  while (s.titles.length < view.chapters.length) s.titles.push(`Chapter ${s.titles.length + 1}`);
  $('title').value = bookTitle(); drawNext(); $('mode').value = s.mode; $('mode').disabled = book.lane === 'author'; $('mode').title = book.lane ? LANES[book.lane].rule : ''; document.title = `${bookTitle()}, Author Studio`;
}
// `fresh` is false for a book that is already on this device: only looking at it must not count as a change.
function begin(next, { mine = hold(), file = null, fresh = true } = {}) {
  load(next); held = mine; linked = file; linkedStamp = 0; delete $('home').dataset.sure;
  at = 1; tab = 'check'; findings = []; focused = null; refused = []; reply = '';
  $('start').hidden = true; $('world').hidden = true; $('make').hidden = true; $('path').hidden = true; $('desk').hidden = false;
  scrollTo(0, 0); drawPage(); drawChapters(); draw();
  held.fresh = fresh; if (fresh) save(); else $('saved').textContent = 'Saved on this device';
  examineSoon(!studio().cast);
}
async function openFiles(files, handle = null) {
  const list = [...files];
  if (!list.length) return;
  if (/\.json$/i.test(list[0].name)) {
    if (list[0].size > 60e6) throw Error('This book file is too large.');
    let data; try { data = JSON.parse(await list[0].text()); } catch { throw Error('This is not a book file from the studio.'); }
    return begin(data, { file: handle });
  }
  list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const chapters = [];
  let named = '', author = '', joined = false;
  for (const file of list) {
    if (file.size > 60e6) throw Error(`${file.name} is too large to open here.`);
    const parts = await readFile(file.name, await file.arrayBuffer()), book = (parts.book || file.name.replace(/\.\w+$/, '').replace(/_+/g, ' '));
    named ||= parts.book; author ||= parts.author;
    // Several files are the books of a series, or one chapter each when they have no headings.
    if (list.length > 1) for (const p of parts) p.title = parts.length === 1 ? book : `${book}: ${p.title}`;
    chapters.push(...parts); joined ||= parts.joined;
  }
  if (!chapters.length) throw Error('No text found in that file.');
  const next = create(list.length === 1 ? named || list[0].name.replace(/\.\w+$/, '') : 'Untitled series', chapters.map(c => c.text));
  next.studio = { titles: chapters.map(c => c.title), world: { author } };
  begin(next);
  const told = [chapters.some(c => c.early) && 'The text above your first heading is kept as a chapter called "Opening".', joined && 'Lines cut at a fixed width are joined into whole paragraphs.', chapters.some(c => hasItalics(c.text)) && 'Italics show as *asterisks* here and turn back into italics when you save.'].filter(Boolean);
  if (told.length) say(told.join(' '));
}
$('file').addEventListener('change', attempt(async e => { await openFiles(e.target.files); e.target.value = ''; }));
for (const type of ['dragenter', 'dragover']) addEventListener(type, e => { e.preventDefault(); $('drop').classList.add('over'); });
for (const type of ['dragleave', 'drop']) addEventListener(type, e => { e.preventDefault(); $('drop').classList.remove('over'); });
addEventListener('drop', attempt(e => { if (!$('start').hidden) return openFiles(e.dataTransfer.files); }));
// Real public-domain books, so the first thing a visitor sees is a real finding.
async function openSample(name) {
  const { default: s } = await import(`./samples/${name}.js`);
  const next = create(s.title, s.chapters);
  next.studio = { titles: s.titles, cast: structuredClone(s.cast), world: { author: s.author, hook: s.hook } };
  begin(next);
  if (name === 'oz') $('open-world').click();
}
$('start').addEventListener('click', attempt(async e => { const b = e.target.closest('[data-sample]'); if (b) { b.disabled = true; try { await openSample(b.dataset.sample); } finally { b.disabled = false; } } }));
const backToStart = () => { $('start').hidden = false; document.title = 'Arcanea Author Studio'; shelf(); };
const ideas = ideaScreen($('path'), { say, copy, attempt, begin, home: backToStart, copyKept: COPY_KEPT });
$('from-idea').onclick = () => { $('start').hidden = true; ideas.open(); scrollTo(0, 0); };
// The strip that keeps the next step in sight for a book that began as an idea.
function drawNext() {
  const o = studio().origin; $('next').hidden = !o; $('open-make').hidden = !!o; if (!o) return;
  $('next').innerHTML = `${steps(4)}<div class="row"><button class="quiet" data-next="second">${o.drafted === 'ai' ? 'Get a second reading' : 'Get questions from an editor'}</button><button class="solid" data-next="make">Make the e-book</button></div>`;
}
$('next').onclick = attempt(e => {
  const next = e.target.closest('[data-next]')?.dataset.next;
  if (next === 'make') $('open-make').click();
  if (next === 'second') { commit(); role = 'second'; tab = 'editors'; draw(); $('panel').scrollTop = 0; if (innerWidth <= 820) document.querySelector('.side').scrollIntoView(); $('panel').querySelector('[data-brief]').focus({ preventScroll: true }); }
});
$('blank').onclick = () => begin(create('Untitled book', ['Begin here.']));
if (self.showOpenFilePicker) {
  $('link').hidden = false;
  $('link').onclick = attempt(async () => {
    let handle; try { [handle] = await showOpenFilePicker({ types: [{ description: 'Book file', accept: { 'application/json': ['.json'] } }] }); } catch { return; }
    if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw Error('The studio needs permission to save to that file.');
    await openFiles([await handle.getFile()], handle);
  });
}
$('home').onclick = async () => {
  $('note').hidden = true; takeIn(); $('desk').hidden = true;
  if (unsaved(held)) await persist();
  if (unsaved(held) && !$('home').dataset.sure) {
    $('desk').hidden = false; $('home').dataset.sure = 1;
    return say('Your last changes are not saved. Save the book file under Record first. Press back again to leave without them.', true);
  }
  clearTimeout(saveTimer); saveTimer = null; job++; held = null; linked = null; backToStart();
  if ($('note').textContent.includes(KEEP_A_COPY)) $('note').hidden = true; // The shelf says the same.
};
$('mode').innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}">${{ own: 'only ask questions', edit: 'suggest small edits', draft: 'draft passages' }[k]}</option>`).join('');
$('mode').onchange = () => { studio().mode = $('mode').value; save(); draw(); say(MODES[studio().mode].label + '. AI suggestions outside this rule are refused.'); };
// Titles are kept while typing, because a closing tab never tells a field that it was left.
$('title').oninput = () => { studio().cover.title = $('title').value.trim(); document.title = `${bookTitle()}, Author Studio`; save(); };
$('title').onchange = () => { $('title').value = bookTitle(); };
const keepCopy = () => { commit(); download(`${fileName()}.book.json`, JSON.stringify(book, null, 2) + '\n', 'application/json'); };
const saveWord = (withNotes = true) => {
  commit();
  const titles = studio().titles, comments = withNotes ? notes(findings, view.chapters, titles) : [];
  download(`${fileName()}.docx`, docx({ title: bookTitle(), author: studio().world.author, chapters: view.chapters.map((text, i) => ({ title: titles[i], text })), comments }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  say(comments.length ? `Word file saved with ${plural(comments.length, 'comment')} in the margin.` : 'Word file saved.');
};
$('keep').onclick = attempt(() => saveWord());
const maker = makeScreen($('make'), { say, attempt, save, shrink, download, fileName, keep: keepCopy, get: () => ({ book, view, studio: studio(), title: bookTitle() }), close: () => { $('title').value = bookTitle(); (studio().origin ? document.querySelector('[data-next=make]') : $('open-make')).focus({ preventScroll: true }); } });
$('open-make').onclick = attempt(() => { commit(); maker.open(); });

// ── The page ────────────────────────────────────────────────────────
const page = $('page');
if (page.contentEditable !== 'plaintext-only') page.contentEditable = 'true'; // Older browsers.
page.addEventListener('paste', e => { if (page.contentEditable === 'plaintext-only') return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
const pageText = () => (page.querySelector('br,div') ? page.innerText : page.textContent).replace(/\r/g, '').replace(/\u00a0/g, ' ');
function drawPage() {
  page.textContent = view.chapters[at - 1];
  $('heading').textContent = studio().titles[at - 1];
  mark();
}
let typingSince = 0;
function commit() {
  clearTimeout(typeTimer); typingSince = 0;
  if (!book || $('desk').hidden) return false;
  const text = pageText();
  if (text === view.chapters[at - 1]) return false;
  if (!text.trim()) { say('A chapter needs at least one word. Your last saved text is kept.'); return false; }
  view = authorEdit(book, at, text, AUTHOR, view);
  save();
  // A save that fails now matters more than what may happen in a week, so its warning is not replaced.
  if (forgets && held.fresh && !held.failed) { held.fresh = false; say(KEEP_A_COPY, true); }
  return true;
}
// The key every writer knows. It puts the marks around the selection, or takes them away.
page.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'i') return;
  e.preventDefault();
  const text = String(getSelection()), [, a, core, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  if (!core || core.includes('\n')) return say('Select the words you want in italics first, within one paragraph.');
  document.execCommand('insertText', false, a + (/^\*[^*]+\*$/.test(core) ? core.slice(1, -1) : `*${core}*`) + b);
});
page.addEventListener('input', () => {
  $('saved').textContent = 'Writing';
  clearTimeout(typeTimer); typingSince ||= Date.now();
  // A pause is the best moment. Without one, take the text in every few seconds, because a tab can die without a word.
  typeTimer = setTimeout(attempt(() => { if (commit()) { examineSoon(); if (tab === 'record') draw(); } }), Date.now() - typingSince > 5000 ? 0 : 1600);
});
page.addEventListener('blur', attempt(() => { if (commit()) examineSoon(); }));
addEventListener('pagehide', flush);
addEventListener('beforeunload', e => { flush(); if (unsaved(held) && (held.failed || held.noted !== held.edits)) { e.preventDefault(); e.returnValue = true; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else catchUp(); });
addEventListener('pageshow', e => { if (e.persisted) catchUp(); });
// Two windows side by side: save at once when the author turns to the other one.
addEventListener('blur', attempt(() => { commit(); if (unsaved(held)) persist(); }));
$('heading').addEventListener('input', () => { studio().titles[at - 1] = $('heading').textContent.trim() || `Chapter ${at}`; save(); });
$('heading').addEventListener('blur', drawChapters);
$('heading').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); page.focus(); } });
function goTo(chapter, quote, place) {
  commit();
  if (chapter !== at) { at = chapter; drawPage(); drawChapters(); $('desk').querySelector('.sheet').scrollTop = 0; }
  if (quote) {
    const range = find(quote, place);
    if (range) { mark(range); const box = range.getBoundingClientRect(), sheet = document.querySelector('.sheet'); if (innerWidth > 820) sheet.scrollTop += box.top - sheet.getBoundingClientRect().top - 160; else scrollTo({ top: scrollY + box.top - 160 }); }
  }
}
function find(quote, place) {
  const node = page.firstChild;
  if (!node || node.nodeType !== 3) return null;
  const at = span(node.data, quote, place);
  if (!at) return null;
  const range = document.createRange();
  range.setStart(node, at.from); range.setEnd(node, at.to);
  return range;
}
function mark(focus) {
  if (!self.CSS?.highlights) return;
  const groups = { sure: [], check: [] };
  for (const f of findings) for (const e of f.evidence) if (e.chapter === at && e.length) { const r = find(e.quote, e.at); if (r) groups[f.strength === 'check' ? 'check' : 'sure'].push(r); }
  for (const p of studio().proposals) if (p.chapter === at) { const r = find(p.before); if (r) groups.check.push(r); }
  for (const [name, ranges] of Object.entries(groups)) CSS.highlights.set(name, new Highlight(...ranges));
  const top = new Highlight(...(focus ? [focus] : [])); top.priority = 2;
  CSS.highlights.set('focus', top);
}
function drawChapters() {
  const list = $('chapters');
  // "Book one: The Gate" and its neighbours read better under one heading.
  const titles = studio().titles, part = i => /^(.{3,60}?): (?=\S)/.exec(titles[i] || '')?.[1];
  const grouped = i => part(i) && (part(i) === part(i - 1) || part(i) === part(i + 1));
  list.innerHTML = view.chapters.map((_, i) => {
    const head = grouped(i) && part(i) !== part(i - 1) ? `<li class="part">${h(part(i))}</li>` : '';
    const mine = findings.filter(f => f.chapter === i + 1), serious = mine.some(f => f.strength !== 'check');
    return `${head}<li><button data-go="${i + 1}"${at === i + 1 ? ' aria-current="true"' : ''}><span>${h(grouped(i) ? titles[i].slice(part(i).length + 2) : titles[i])}</span>${mine.length ? `<span class="badge${serious ? '' : ' check'}" aria-label="${plural(mine.length, 'thing')} to look at">${mine.length}</span>` : ''}</button></li>`;
  }).join('');
  $('count').textContent = plural(countWords(view.chapters.join('\n')), 'word');
}
$('chapters').onclick = attempt(e => { const go = e.target.closest('[data-go]'); if (go) goTo(+go.dataset.go); });
$('add').onclick = attempt(() => { commit(); view = addChapter(book, 'Begin here.', AUTHOR, view); studio().titles.push(`Chapter ${view.chapters.length}`); goTo(view.chapters.length); drawChapters(); save(); page.focus(); });

// ── Checking, off the main thread when the browser allows it ─────────
let worker, job = 0, examineTimer;
try { worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => finish(data); worker.onerror = () => { worker = null; examineNow(); }; } catch { worker = null; }
let guessing = false;
function examineSoon(first) {
  if (first) { reading = true; guessing = true; draw(); }
  clearTimeout(examineTimer);
  examineTimer = setTimeout(examineNow, first ? 60 : 350);
}
function examineNow() {
  const message = { id: ++job, chapters: view.chapters, cast: guessing ? null : studio().cast, hushed: studio().hushed };
  if (worker) return worker.postMessage(message);
  const cast = message.cast || scan(message.chapters);
  finish({ id: job, cast, findings: examine(message.chapters, cast, { hushed: message.hushed }) });
}
function finish(result) {
  if (result.id !== job) return;
  reading = false;
  if (result.error) return say(result.error);
  if (guessing) { studio().cast = result.cast.map(({ name, aliases, kind, traits, gone }) => ({ name, aliases, kind, traits, ...(gone ? { gone } : {}) })); guessing = false; save(); }
  const drafted = new Set(book.history.filter(x => x.decision === 'accept' && x.edit.agent !== 'author').map(x => x.edit.chapter)), chosen = Object.values(studio().origin?.answers || {}).join(' ').match(/\p{Lu}\p{L}+/gu) || [];
  findings = [...result.findings, ...[...drafted].flatMap(n => habits(view.chapters[n - 1], n, chosen)).filter(f => !studio().hushed.includes(f.key))];
  drawChapters(); drawTabs(); mark();
  if (tab === 'check') draw();
}

// ── Side panel ──────────────────────────────────────────────────────
const TABS = { check: 'Check', editors: 'Editors', cast: 'Series', record: 'Record' };
function drawTabs() {
  const waiting = { check: findings.length, editors: studio().proposals.length };
  document.querySelector('.tabs').innerHTML = Object.entries(TABS).map(([k, name]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${name}${waiting[k] ? ` ${waiting[k]}` : ''}</button>`).join('');
}
document.querySelector('.tabs').onclick = e => { const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; draw(); $('panel').scrollTop = 0; document.querySelector(`[data-tab=${tab}]`).focus(); } };
document.querySelector('.tabs').onkeydown = e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; const keys = Object.keys(TABS); tab = keys[(keys.indexOf(tab) + step + keys.length) % keys.length]; draw(); document.querySelector(`[data-tab=${tab}]`).focus(); };
function draw() { drawTabs(); $('panel').innerHTML = { check: checkPanel, editors: editorsPanel, cast: castPanel, record: recordPanel }[tab](); }

function checkPanel() {
  if (reading) return `<div class="reading"><div><i style="display:inline-block"></i><p style="margin-top:22px">Reading ${plural(view.chapters.length, 'chapter')}</p></div></div>`;
  const cards = findings.map((f, i) => `<article class="card${focused === f.key ? ' now' : ''}"><h3>${h(f.title)}</h3>${f.evidence.map(e => `<blockquote><small>${e.chapter ? h(studio().titles[e.chapter - 1]) : 'Series facts'}</small>${h(e.quote)}</blockquote>`).join('')}<p class="ask">${h(f.ask)}</p><div class="row"><button class="solid small" data-see="${i}">Show me</button>${f.kind === 'spelling' ? `<button class="quiet small" data-fix="${i}">Change to ${h(f.match)}</button>` : ''}<button class="quiet small" data-hush="${i}">It's intended</button></div></article>`).join('');
  return `<h2>${findings.length ? `${plural(findings.length, 'thing')} to look at` : 'Nothing to fix'}</h2><p class="fine">Checked ${plural(view.chapters.length, 'chapter')} and ${plural(studio().cast?.length || 0, 'name')} on this computer.</p>${cards || '<p class="good">Your recorded facts hold together.</p>'}<div class="row" style="margin-top:18px"><button class="quiet" data-word>Save as Word${findings.length ? ' with these notes' : ''}</button></div>${findings.length ? '<p class="fine" style="margin-top:8px">Every passage gets a comment in the margin, so you can fix it where you write.</p>' : ''}<p class="fine" style="margin-top:18px">The check follows deaths, wounds, lost places, looks and spellings. In chapters with AI wording it also marks phrases readers know from machine writing. It reads patterns, so it can miss things. Correct names and facts in Series to make it sharper.</p>`;
}
function editorsPanel() {
  const s = studio(), rule = MODES[s.mode];
  const cards = s.proposals.map((p, i) => `<article class="card"><h3>${h(ROLES[p.agent]?.name || p.agent)}</h3><blockquote><small>${h(s.titles[p.chapter - 1] || `Chapter ${p.chapter}`)}</small>${p.kind === 'edit' ? `<del>${h(p.before)}</del> <ins>${h(p.after) || '(cut)'}</ins>` : h(p.before)}</blockquote>${p.note ? `<p class="ask">${h(p.note)}</p>` : ''}${p.reason && p.reason !== p.note ? `<p class="fine" style="margin-top:6px">${h(p.reason)}</p>` : ''}<div class="row">${p.kind === 'edit' ? `<button class="solid small" data-accept="${i}">Accept</button><button class="quiet small" data-decline="${i}">Decline</button>` : `<button class="solid small" data-look="${i}">Show me</button><button class="quiet small" data-done="${i}">Done</button>`}</div></article>`).join('');
  return `<h2>Call in an editor</h2><p class="fine">Copy a brief into the AI you use: Claude, ChatGPT, Gemini or a local model. Paste the answer back. Current rule: ${h(rule.label.toLowerCase())}.</p>
${cards ? `<h3 style="margin-top:20px">Waiting for you</h3>${cards}` : ''}
<div class="roles" role="group" aria-label="Choose an editor">${Object.entries(ROLES).map(([k, r]) => `<button data-role="${k}" aria-pressed="${role === k}"><b>${r.name}</b><span>${r.job}</span></button>`).join('')}</div>
<label for="ask-it">What should it look at? (optional)</label><textarea id="ask-it" placeholder="The argument in the middle feels slow to me."></textarea>
<label for="voice">Pages that sound like you (optional)</label><textarea id="voice" maxlength="60000" placeholder="Paste two or three pages you are proud of. They stay in this book.">${h(s.voice)}</textarea>
<div class="row" style="margin-top:14px"><button class="solid" data-brief>Copy brief for ${h(s.titles[at - 1])}</button></div>
<p class="fine" style="margin-top:8px">The brief contains this chapter. It leaves this computer only when you paste it somewhere.</p>
<label for="reply">Paste the AI's answer</label><textarea id="reply">${h(reply)}</textarea><div class="row" style="margin-top:10px"><button class="quiet" data-pastein>Paste from clipboard</button><button class="solid" data-reply>Check the answer</button></div>
${refused.length ? `<p class="fine" style="margin-top:14px"><b>${plural(refused.length, 'note')} refused.</b> ${h([...new Set(refused.map(r => r.reason))].join(' '))}</p>` : ''}`;
}
function castPanel() {
  const cast = studio().cast || [];
  const rows = cast.map((e, i) => `<details data-i="${i}"><summary><span class="dot ${e.kind}"></span>${h(e.name)}<small>${e.gone?.chapter ? `${e.kind === 'place' ? 'gone' : 'dead'} from ${e.gone.chapter}` : ''}</small></summary><div class="in">
<div class="pair"><label>Name<input data-f="name" maxlength="80" value="${h(e.name)}"></label><label>Kind<select data-f="kind"><option value="person"${e.kind === 'person' ? ' selected' : ''}>Person</option><option value="place"${e.kind === 'place' ? ' selected' : ''}>Place</option></select></label></div>
<label>Other names, with commas<input data-f="aliases" value="${h((e.aliases || []).join(', '))}"></label>
${e.kind === 'person' ? `<div class="pair"><label>Eyes<input data-f="eyes" value="${h(e.traits?.eyes)}" placeholder="grey"></label><label>Hair<input data-f="hair" value="${h(e.traits?.hair)}" placeholder="black"></label></div>` : ''}
<label>${e.kind === 'place' ? 'Destroyed' : 'Dies'} in chapter<input data-f="gone" type="number" min="1" max="${view.chapters.length}" value="${e.gone?.chapter || ''}"></label>
${e.kind === 'person' ? `<label class="tick"><input type="checkbox" data-f="narrator"${e.narrator ? ' checked' : ''}>Tells the story as "I"</label>` : ''}
<label>Private note for you and your editors<textarea data-f="note" maxlength="4000">${h(e.note)}</textarea></label>
<label>Line readers see<input data-f="line" maxlength="200" value="${h(e.line)}" placeholder="Who they are, in a few words"></label>
<label>Facts readers unlock, by chapter</label>${[...(e.facts || []), { chapter: '', text: '' }].map((f, k) => `<div class="fact"><input data-fact="${k}" data-part="chapter" type="number" min="1" aria-label="Chapter" value="${f.chapter}"><input data-fact="${k}" data-part="text" maxlength="4000" aria-label="Fact" value="${h(f.text)}"></div>`).join('')}
<div class="row" style="margin-top:14px"><button class="quiet small" data-hide="${i}">${e.shown === false ? 'Show to readers' : 'Hide from readers'}</button><button class="quiet small" data-remove="${i}">Remove</button></div></div></details>`).join('');
  return `<h2>People and places</h2><p class="fine">Found in your text. Correct them once and every check, brief and reader page uses the same facts.</p><div class="row" style="margin:14px 0"><button class="quiet small" data-new="person">Add a person</button><button class="quiet small" data-new="place">Add a place</button><button class="quiet small" data-again>Look for new names</button></div>${rows || '<p>No names yet. Write a little, then look again.</p>'}`;
}
const began = () => { const o = studio().origin; return o ? DECISIONS.filter(d => o.answers[d.key]).map(d => ({ ask: d.ask, answer: o.answers[d.key], from: source(o.answers[d.key], o.offered[d.key]) })) : []; };
function beganPanel() {
  const o = studio().origin; if (!o) return '';
  return `<details class="began"${o.drafted === 'author' ? ' open' : ''}><summary>Your idea and six decisions</summary><div class="in"><blockquote>${h(o.idea)}</blockquote>${began().map(b => `<h3>${b.ask}</h3><p>${h(b.answer)}</p><p class="fine">${SOURCES[b.from]}</p>`).join('')}</div></details>`;
}
function recordPanel() {
  const s = summary(book), a = amazon(s);
  const names = Object.entries(s.editors).map(([k, v]) => `<li>${h(ROLES[k]?.name || k)}: ${v.accepted} accepted, ${v.declined} declined</li>`).join('');
  return `<h2>How this book was made</h2><p class="fine">Your starting text, every edit and every choice, in one chain that shows accidental changes.</p>${beganPanel()}
<div class="nums"><div><b>${s.wordsNow.toLocaleString('en')}</b><span>words now</span></div><div><b>${s.authorEdits.toLocaleString('en')}</b><span>edits you made</span></div><div><b>${s.accepted}</b><span>AI suggestions accepted</span></div><div><b>${s.declined}</b><span>AI suggestions declined</span></div></div>${names ? `<ul class="fine">${names}</ul>` : ''}
<div class="card"><h3>${h(a.title)}</h3><p style="margin-top:8px">${h(a.text)}</p><p class="fine" style="margin-top:8px">AI covers, artwork and translations must be declared too. Rules checked ${RULES_CHECKED}. <a href="https://kdp.amazon.com/en_US/help/topic/G200672390" target="_blank" rel="noopener noreferrer">Read Amazon's rule</a></p></div>
<div class="row" style="margin-top:16px"><button class="solid" data-record>Save the record</button><button class="quiet" data-bookfile>Save the book file</button></div>
<p class="fine" style="margin-top:16px">The book file holds your text, facts and every decision. Open it here on another computer to carry on. The record starts when you open a book here. It cannot know how imported text was written, and it is not legal proof of authorship.</p>`;
}

const settle = (i, why) => { const [p] = studio().proposals.splice(i, 1); studio().settled.push(p.id); save(); draw(); mark(); if (why) say(why); return p; };
$('panel').addEventListener('click', attempt(async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, s = studio();
  if (d.see) { const f = findings[d.see], e2 = f.evidence.at(-1); focused = f.key; goTo(e2.chapter, e2.quote, e2.at); draw(); }
  if (d.hush) { s.hushed.push(findings[d.hush].key); findings.splice(d.hush, 1); save(); draw(); drawChapters(); mark(); }
  if (d.fix) {
    const f = findings[d.fix]; commit();
    const re = new RegExp(`(?<!\\p{L})${f.word}(?!\\p{L})`, 'gu');
    let n = 0;
    view.chapters.forEach((text, i) => { const next = text.replace(re, () => { n++; return f.match; }); if (next !== text) view = authorEdit(book, i + 1, next, AUTHOR, view); });
    drawPage(); save(); examineSoon(); say(`Changed ${plural(n, 'place')}.`);
  }
  if (d.role) { role = d.role; s.voice = $('voice').value; draw(); }
  if (d.pastein !== undefined) return void await pasteInto($('reply'), say);
  if (d.brief !== undefined) {
    commit(); s.voice = $('voice').value; save();
    const text = brief({ role, mode: s.mode, view, chapter: at, cast: s.cast, voice: s.voice, request: $('ask-it').value.trim() });
    if (await copy(text)) say('Brief copied. Paste it into your AI, then bring the answer back.');
    else { byHand(b.closest('.row'), text); say('Your browser blocked copying. The text is selected below, so copy it yourself.'); }
  }
  if (d.reply !== undefined) {
    commit(); reply = $('reply').value;
    const result = parseReply(reply, { mode: s.mode, view, chapter: at, role });
    refused = result.refused;
    s.proposals.push(...result.kept.map(p => ({ ...p, id: hash([p, Date.now()]).slice(0, 16) })));
    if (result.kept.length) reply = '';
    save(); draw(); mark(); $('panel').scrollTop = 0;
    say(result.kept.length ? `${plural(result.kept.length, 'note')} ready for you.` : refused.length ? 'Nothing passed your rules.' : 'Your editor had no notes.');
  }
  if (d.accept || d.decline) {
    const i = +(d.accept ?? d.decline), p = s.proposals[i]; commit();
    // The rule may have become stricter since this note arrived.
    const no = d.accept && allowed(s.mode, p);
    if (no) return say(`${no} Decline it, or change the rule at the top.`);
    const edit = rebase(view, { chapter: p.chapter, agent: p.agent, before: p.before, after: p.after, reason: p.reason, reference: p.reference });
    if (!edit) return settle(i, 'That passage has changed since. The suggestion was set aside.');
    view = decide(book, { edit, decision: d.accept ? 'accept' : 'reject', editor: AUTHOR, why: d.accept ? 'Accepted by the author' : 'Declined by the author' }, view);
    if (p.chapter !== at) at = p.chapter;
    drawPage(); settle(i); drawChapters(); examineSoon();
    if (d.accept) goTo(p.chapter, p.after);
  }
  if (d.look) { const p = s.proposals[d.look]; goTo(p.chapter, p.before); }
  if (d.done) settle(+d.done);
  if (d.new) { s.cast.unshift({ name: d.new === 'place' ? 'New place' : 'New person', kind: d.new, aliases: [], traits: {}, facts: [] }); save(); draw(); const first = $('panel').querySelector('details'); first.open = true; first.querySelector('input').select(); }
  if (d.remove) { s.cast.splice(d.remove, 1); save(); draw(); examineSoon(); }
  if (d.hide) { const c = s.cast[d.hide]; c.shown = c.shown === false; save(); draw(); $('panel').querySelector(`[data-i="${d.hide}"]`).open = true; }
  if (d.again !== undefined) { const known = new Set(s.cast.flatMap(namesOf)); const fresh = scan(view.chapters).filter(x => !known.has(x.name) && !x.aliases.some(a => known.has(a))); s.cast.push(...fresh.map(({ name, aliases, kind }) => ({ name, aliases, kind, traits: {} }))); save(); draw(); examineSoon(); say(fresh.length ? `Added ${fresh.map(f => f.name).join(', ')}.` : 'No new names found.'); }
  if (d.record !== undefined) download(`${fileName()}-record.html`, recordPage(), 'text/html');
  if (d.bookfile !== undefined) keepCopy();
  if (d.word !== undefined) saveWord();
}));
$('panel').addEventListener('input', e => { if (e.target.id === 'reply') reply = e.target.value; });
$('panel').addEventListener('change', e => {
  const box = e.target.closest('[data-i]');
  if (e.target.id === 'voice') { studio().voice = e.target.value; return save(); }
  if (!box) return;
  const c = studio().cast[box.dataset.i], { f, fact, part } = e.target.dataset, v = e.target.value.trim();
  if (f === 'narrator') { studio().cast.forEach(x => delete x.narrator); if (e.target.checked) c.narrator = true; } else if (f === 'name') { if (v) c.name = v; else e.target.value = c.name; } else if (f === 'aliases') c.aliases = v.split(',').map(x => x.trim()).filter(Boolean);
  else if (f === 'eyes' || f === 'hair') { c.traits ||= {}; if (v) c.traits[f] = v.toLowerCase(); else delete c.traits[f]; } else if (f === 'gone') { const n = Math.min(view.chapters.length, Math.max(0, Math.round(+v))); if (n) c.gone = { chapter: n }; else delete c.gone; } else if (f) c[f] = v;
  if (fact !== undefined) {
    // Read both fields together: a chapter typed before its text must not be forgotten.
    const get = name => box.querySelector(`[data-fact="${fact}"][data-part=${name}]`).value.trim(), text = get('text');
    c.facts ||= [];
    if (text) c.facts[fact] = { chapter: Math.min(view.chapters.length, Math.max(1, Math.round(+get('chapter')) || at)), text };
    else if (c.facts[fact] && part === 'text') c.facts.splice(fact, 1);
    else return;
  }
  save(); examineSoon();
  if (['name', 'kind', 'gone'].includes(f) || fact !== undefined && part === 'text') { draw(); $('panel').querySelector(`[data-i="${box.dataset.i}"]`).open = true; }
});

function recordPage() {
  const s = summary(book), a = amazon(s), rows = book.history.filter(x => x.edit.agent !== 'author');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(book.title)}: record of making</title><style>body{font:17px/1.6 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;max-width:46em;margin:auto;padding:6vw 5vw;color:#17203a}h1{font-size:42px;font-weight:400;line-height:1.1}h2{font-size:26px;font-weight:400;margin-top:2em}table{width:100%;border-collapse:collapse}td,th{text-align:left;vertical-align:top;padding:10px 12px 10px 0;border-bottom:1px solid #ccd}del{color:#a33}ins{color:#165;text-decoration:none}code{overflow-wrap:anywhere;font-size:14px}</style>
<h1>${h(book.title)}: record of making</h1><p>${s.wordsAtStart.toLocaleString('en')} words when opened, ${s.wordsNow.toLocaleString('en')} now. ${plural(s.authorEdits, 'author edit')}. ${s.accepted} AI suggestions accepted, ${s.declined} declined, about ${s.aiWords} AI words added.</p><p><b>${h(a.title)}.</b> ${h(a.text)} Rule checked ${RULES_CHECKED}.</p>
${studio().origin ? `<h2>Where it began</h2><p>${h(studio().origin.idea)}</p><table>${began().map(b => `<tr><td>${b.ask}</td><td>${h(b.answer)}</td><td>${{ own: 'Written by the author', chosen: 'Written by AI, chosen by the author', changed: 'Written by AI, changed by the author' }[b.from]}</td></tr>`).join('')}</table>` : ''}<h2>AI suggestions and decisions</h2>${rows.length ? `<table><tr><th>Editor</th><th>Change</th><th>Decision</th></tr>${rows.map(({ edit, decision, at: when }) => `<tr><td>${h(ROLES[edit.agent]?.name || edit.agent)}</td><td><del>${h(edit.before)}</del><br><ins>${h(edit.after)}</ins><br>${h(edit.reason)}</td><td>${decision === 'accept' ? 'Accepted' : 'Declined'}<br>${h(when.slice(0, 16).replace('T', ' '))}</td></tr>`).join('')}</table>` : '<p>None recorded.</p>'}
<h2>Limits</h2><p>This record begins when the book was opened in the studio. It cannot show how earlier text was written. The seal reveals accidental changes; it does not prove identity and is not legal proof of authorship.</p><p>Final seal: <code>${h(book.head)}</code></p></html>`;
}

// ── World page ──────────────────────────────────────────────────────
let readTo = 1;
$('open-world').onclick = attempt(() => { commit(); readTo = 1; $('world').hidden = false; drawWorld(); $('world').querySelector('button').focus(); });
const themeNow = () => studio().world.custom || THEMES[studio().world.theme] || THEMES.night;
function drawWorld() {
  const w = studio().world, n = view.chapters.length;
  $('world').innerHTML = `<section class="wset"><button class="quiet" data-close>Back to the book</button><h2>Your world page</h2><p class="fine">One file you can put on any website. Readers choose how far they have read, so later facts stay hidden.</p>
<label>Author name<input data-w="author" maxlength="120" value="${h(w.author)}"></label><label>Opening line for new readers<textarea data-w="hook" maxlength="600" placeholder="One or two sentences a new reader sees first">${h(w.hook)}</textarea></label>
<label for="through">Publish facts up to: <span id="through-text">${h(studio().titles[(w.through || n) - 1])}</span></label><input id="through" data-w="through" type="range" min="1" max="${n}" value="${w.through || n}"><p class="fine">Anything later is left out of the file completely.</p>
<label>Look<select data-w="theme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}"${(w.theme || 'night') === k && !w.custom ? ' selected' : ''}>${t.name}</option>`).join('')}${w.custom ? `<option value="custom" selected>${h(w.custom.name)}</option>` : ''}</select></label><label class="quiet" style="display:flex;align-items:center;cursor:pointer;width:max-content">Add a look from a kit<input type="file" id="theme-file" accept=".json" style="position:absolute;opacity:0;width:1px"></label>
<label>Background picture (optional)<input type="file" id="art" accept="image/png,image/jpeg,image/webp" style="display:block;margin-top:8px;max-width:100%"></label>${w.art ? `<label>Describe the picture<input data-w="artAlt" value="${h(w.artAlt)}"></label><button class="quiet small" data-noart style="margin-top:8px">Remove picture</button>` : ''}
<label>First lines to show (optional)<textarea data-w="opening" maxlength="6000">${h(w.opening)}</textarea></label>
<h3 style="margin-top:28px">Invite readers to stay</h3><label>Bonus story title<input data-w="bonus.title" maxlength="120" value="${h(w.bonus.title)}" placeholder="A short story set before book one"></label><label>Why they will want it<textarea data-w="bonus.text" maxlength="600">${h(w.bonus.text)}</textarea></label>
<label>Email service<select data-w="form.provider">${Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}"${w.form.provider === k ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label><label>Form address from that service<input data-w="form.url" type="url" inputmode="url" value="${h(w.form.url)}" placeholder="https://"></label>
<label>Link to the book<input data-w="book.url" type="url" value="${h(w.book.url)}" placeholder="https://"></label>
<div class="row" style="margin-top:24px"><button class="solid" data-export>Save world page</button></div><p class="fine" style="margin-top:10px">The bonus story is sent by your email service. Set that up there first, then test the form with your own address.</p></section><section class="view" id="view"></section>`;
  drawView();
}
function drawView() {
  const w = studio().world, t = themeNow(), through = w.through || view.chapters.length, box = $('view');
  readTo = Math.min(readTo, through);
  for (const [k, v] of Object.entries({ '--w-ink': t.ink, '--w-page': t.sky[1], '--w-panel': t.panel, '--person': t.person, '--place': t.place })) box.style.setProperty(k, v);
  box.style.background = `radial-gradient(90% 70% at 74% 108%,color-mix(in srgb,${t.person} 32%,transparent),transparent 70%),radial-gradient(70% 80% at 92% 10%,color-mix(in srgb,${t.place} 22%,transparent),transparent 72%),linear-gradient(168deg,${t.sky.join(',')})`;
  box.innerHTML = `<div class="t"><h1>${h(bookTitle())}</h1>${w.author ? `<p style="opacity:.75">by ${h(w.author)}</p>` : ''}<p>${h(w.hook)}</p></div><div class="m" id="m"></div><div class="d"><label for="readto">How far have you read?<output id="readwhere"></output></label><input id="readto" type="range" min="1" max="${through}" value="${readTo}"></div><div class="pop" id="pop" hidden></div>`;
  const data = worldData(view.chapters, studio().cast || [], { through });
  map?.stop();
  let open = null;
  const pop = () => { const p = $('pop'); p.hidden = open === null; if (open === null) return; const n = data.nodes[open]; p.classList.toggle('low', n.y < 0.5); p.innerHTML = `<h2>${h(n.name)}</h2><p style="opacity:.75">${h(n.line)}</p>${n.facts.filter(f => f.chapter <= readTo).map(f => `<p>${h(f.text)}</p>`).join('')}`; };
  map = starMap($('m'), data, { upTo: readTo, onPick: i => { open = i; pop(); } });
  const slide = () => { readTo = +$('readto').value; $('readwhere').textContent = readTo === through ? 'Everything so far' : `Up to chapter ${readTo}`; map.show(readTo); pop(); };
  $('readto').oninput = slide; slide();
}
$('world').addEventListener('click', attempt(e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.close !== undefined) { $('world').hidden = true; map?.stop(); $('open-world').focus(); }
  if (b.dataset.noart !== undefined) { delete studio().world.art; save(); drawWorld(); }
  if (b.dataset.export !== undefined) {
    const w = studio().world;
    if (w.form.url && !safeUrl(w.form.url)) throw Error('The form address must start with https://');
    if (w.book.url && !safeUrl(w.book.url)) throw Error('The book link must start with https://');
    download(`${fileName()}-world.html`, worldPage({ title: bookTitle(), author: w.author, chapters: view.chapters, cast: studio().cast || [], world: w, theme: themeNow() }), 'text/html');
    say('World page saved. Upload that one file to your website.');
  }
}));
$('world').addEventListener('change', attempt(async e => {
  const w = studio().world, key = e.target.dataset.w;
  if (e.target.id === 'theme-file') { const f = e.target.files[0]; if (!f) return; if (f.size > 20000) throw Error('This is not a world theme file.'); w.custom = readTheme(await f.text()); save(); return drawWorld(); }
  if (e.target.id === 'art') { const f = e.target.files[0]; if (!f) return; w.art = await shrink(f); w.artAlt ||= ''; save(); return drawWorld(); }
  if (!key) return;
  if (key === 'theme') { if (e.target.value !== 'custom') { w.theme = e.target.value; delete w.custom; } } else if (key === 'through') w.through = +e.target.value; else if (key.includes('.')) { const [a, b] = key.split('.'); w[a][b] = e.target.value.trim(); } else w[key] = e.target.value.trim();
  if (key === 'form.url' || key === 'book.url') if (e.target.value.trim() && !safeUrl(e.target.value)) say('Use a full address that starts with https://');
  save(); drawView();
}));
$('world').addEventListener('input', e => { if (e.target.id === 'through') $('through-text').textContent = studio().titles[e.target.value - 1]; });
// Re-drawing the picture also strips camera and location data from it.
async function shrink(file) {
  const image = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(image.width, image.height)), c = document.createElement('canvas');
  c.width = image.width * k; c.height = image.height * k;
  c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('make').hidden) ($('make').querySelector('[data-unread]') || $('make').querySelector('[data-shut]')).click(); if (e.key === 'Escape' && !$('world').hidden) { $('world').hidden = true; map?.stop(); $('open-world').focus(); } if ((e.ctrlKey || e.metaKey) && e.key === 's' && !$('desk').hidden) { e.preventDefault(); $('keep').click(); } });

shelf();
{ const wanted = /^#(holmes|oz|idea)$/.exec(location.hash); if (wanted?.[1] === 'idea') $('from-idea').click(); else if (wanted) openSample(wanted[1]).catch(error => say(error.message)); }

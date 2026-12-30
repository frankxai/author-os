// Drives the real studio in frames. Frames of one site share storage and messages, exactly like tabs.
const out = document.getElementById('out'), holder = document.getElementById('tabs');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(what, test, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(40)) { const v = await test(); if (v) return v; }
  throw Error(`Waited too long for: ${what}`);
}
class NotHere extends Error {}
const needsFilePicker = () => { if (!self.showOpenFilePicker) throw new NotHere('This browser cannot link a file, so the studio hides that button.'); };
const ok = (value, message) => { if (!value) throw Error(message); };

async function openTab(folder = 'studio') {
  const frame = document.createElement('iframe');
  frame.src = `/${folder}/app.html`; holder.append(frame);
  return ready({ frame });
}
async function ready(tab) {
  // Loading the page is not what is tested, and a simulator on a busy machine can take most of a minute over it.
  await until('the studio to start', () => tab.frame.contentWindow?.document.getElementById('mode')?.options.length, 60000);
  tab.win = tab.frame.contentWindow; tab.doc = tab.win.document; tab.$ = id => tab.doc.getElementById(id);
  await wait(150);
  return tab;
}
const close = tab => tab.frame.remove();
async function reload(tab) { const old = tab.doc; tab.win.location.reload(); await until('the reload', () => tab.frame.contentWindow.document !== old); return ready(tab); }
const saved = tab => until('the saved message', () => /^Saved/.test(tab.$('saved').textContent));
const settled = async tab => { await saved(tab); await wait(900); await saved(tab); };
function put(tab, element, text) {
  element.focus();
  if ('value' in element) element.value = text; else element.textContent = text;
  element.dispatchEvent(new tab.win.InputEvent('input', { bubbles: true }));
}
const write = (tab, words) => put(tab, tab.$('page'), `${tab.$('page').textContent}\n\n${words}`);
const chapter = (tab, n) => tab.doc.querySelector(`[data-go="${n}"]`).click();
async function openSample(tab) { tab.doc.querySelector('[data-sample=holmes]').click(); await until('the sample', () => !tab.$('desk').hidden); await settled(tab); }
async function openFirst(tab) {
  const button = await until('a book on the shelf', () => tab.doc.querySelector('[data-open]'));
  button.click(); await until('the book', () => !tab.$('desk').hidden && tab.$('page').textContent);
}
const connect = () => new Promise((yes, no) => { const r = indexedDB.open('arcanea-author-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' }); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function raw(run) { const base = await connect(); try { return await new Promise((yes, no) => { const tx = base.transaction('books', 'readwrite'), r = run(tx.objectStore('books')); tx.oncomplete = () => yes(r?.result); tx.onabort = () => no(tx.error); }); } finally { base.close(); } }
// What a writer finds later: open the studio again and read every book on the shelf.
async function shelf() {
  const tab = await openTab(); await wait(500);
  // The shelf is drawn when the database answers, which a busy machine can delay. One that stays wrong still fails below.
  const shown = () => tab.doc.querySelectorAll('[data-open]').length;
  await until('the shelf', async () => shown() === (await raw(s => s.getAll())).length, 10000).catch(() => {});
  const count = shown(); close(tab); await wait(100);
  const all = await raw(s => s.getAll());
  ok(all.length === count, `The shelf shows ${count} books and the device holds ${all.length}`);
  return all.map(b => ({ ...b, text: JSON.stringify(b.book || b.path) }));
}
const has = (books, words) => books.filter(b => b.text.includes(words)).length;

const tests = {
  async 'edits made in turn in two tabs end up in one book'() {
    const a = await openTab(); await openSample(a);
    const b = await openTab(); await openFirst(b); await settled(b);
    write(a, 'EDIT-ONE'); await wait(1700); await settled(a);
    chapter(b, 2); write(b, 'EDIT-TWO'); await wait(1700); await settled(b);
    close(a); close(b);
    const books = await shelf();
    ok(has(books, 'EDIT-ONE'), 'The edit from the first tab is gone'); ok(has(books, 'EDIT-TWO'), 'The edit from the second tab is gone');
    ok(books.length === 1, `One book became ${books.length}`);
  },
  async 'edits made at the same moment in two tabs both survive, and the writer is told'() {
    const a = await openTab(); await openSample(a);
    const b = await openTab(); await openFirst(b); await settled(b);
    chapter(b, 2); write(a, 'EDIT-ONE'); write(b, 'EDIT-TWO'); await wait(1700); await settled(a); await settled(b);
    ok([a, b].some(t => !t.$('note').hidden && /second copy/.test(t.$('note').textContent)), 'Neither tab said that a second copy was kept');
    close(a); close(b);
    const books = await shelf();
    ok(has(books, 'EDIT-ONE'), 'The edit from the first tab is gone'); ok(has(books, 'EDIT-TWO'), 'The edit from the second tab is gone');
    ok(books.length === 2, `Expected the book and one copy, found ${books.length}`);
  },
  async 'looking at a book in two tabs makes no copies'() {
    const a = await openTab(); await openSample(a);
    const b = await openTab(); await openFirst(b); await settled(b);
    close(a); close(b);
    ok((await shelf()).length === 1, 'Only looking made a copy');
  },
  async 'text typed just before closing survives'() {
    const a = await openTab(); await openSample(a);
    write(a, 'LAST-WORDS'); close(a); await wait(300);
    const books = await shelf();
    ok(has(books, 'LAST-WORDS'), `The last words are gone: ${JSON.stringify(books.map(b => [b.id.slice(0, 4), !!b.copy, b.text.length, b.at]))}`); ok(books.length === 1, `One book became ${books.length}`);
  },
  async 'text typed just before a reload survives'() {
    let a = await openTab(); await openSample(a);
    write(a, 'BEFORE-RELOAD'); a = await reload(a); await openFirst(a);
    ok(a.$('page').textContent.includes('BEFORE-RELOAD'), 'The words typed before the reload are gone'); close(a);
  },
  async 'a book title and chapter title typed just before closing survive'() {
    let a = await openTab(); await openSample(a);
    put(a, a.$('title'), 'NEW-TITLE'); close(a); await wait(300);
    a = await openTab(); await openFirst(a);
    ok(a.$('title').value === 'NEW-TITLE', 'The new book title is gone');
    put(a, a.$('heading'), 'NEW-HEADING'); close(a);
    ok(has(await shelf(), 'NEW-HEADING'), 'The new chapter title is gone');
  },
  async 'a very long book title and chapter title come back whole'() {
    const long = 'a title that goes on past any limit '.repeat(6);
    let a = await openTab(); await openSample(a);
    put(a, a.$('title'), `Book ${long}END`); a.$('title').dispatchEvent(new a.win.Event('change', { bubbles: true }));
    ok(a.$('title').value === `Book ${long}END`, 'Leaving the field shortened the book title');
    put(a, a.$('heading'), `Chapter ${long}END`); await settled(a); close(a); await wait(300);
    a = await openTab(); await openFirst(a);
    ok(a.$('title').value === `Book ${long}END`, 'The book title came back shorter');
    ok(a.$('heading').textContent === `Chapter ${long}END`, 'The chapter title came back shorter'); close(a);
  },
  async 'a note about a character typed just before closing survives'() {
    const a = await openTab(); await openSample(a);
    a.doc.querySelector('[data-tab=cast]').click();
    a.doc.querySelector('#panel details').open = true; put(a, a.doc.querySelector('[data-f=note]'), 'PRIVATE-NOTE'); close(a);
    ok(has(await shelf(), 'PRIVATE-NOTE'), 'The note is gone');
  },
  async 'when the device cannot save, the writer is told, held back and saved as soon as it works'() {
    const a = await openTab(); await openSample(a);
    const store = a.win.IDBObjectStore.prototype, real = store.put; store.put = () => { throw new a.win.DOMException('No room', 'QuotaExceededError'); };
    write(a, 'NO-ROOM'); await until('the warning', () => a.$('saved').textContent === 'Not saved'); await wait(5600);
    ok(!a.$('note').hidden, 'The warning went away while the text was still not saved');
    const leaving = new a.win.Event('beforeunload', { cancelable: true }); a.win.dispatchEvent(leaving);
    ok(leaving.defaultPrevented, 'The tab can be closed without a question');
    a.$('home').click(); await wait(900);
    ok(!a.$('desk').hidden, 'Going back to the shelf dropped the text');
    store.put = real; await saved(a); close(a);
    ok(has(await shelf(), 'NO-ROOM'), 'The text is gone');
  },
  async 'when nothing can be saved from the first moment, that warning stays while the writer types'() {
    const a = await openTab(), store = a.win.IDBObjectStore.prototype, real = store.put;
    store.put = () => { throw new a.win.DOMException('No room', 'QuotaExceededError'); };
    a.doc.querySelector('[data-sample=holmes]').click(); await until('the failed save', () => a.$('saved').textContent === 'Not saved');
    write(a, 'FIRST-WORDS'); await wait(1700);
    ok(!a.$('note').hidden && /could not save/.test(a.$('note').textContent), `The writer reads something else: ${a.$('note').textContent}`);
    store.put = real; await saved(a); close(a);
    ok(has(await shelf(), 'FIRST-WORDS'), 'The text is gone');
  },
  async 'an idea still open in a second tab does not replace the finished book'() {
    const a = await openTab(); a.$('from-idea').click();
    put(a, a.$('idea'), 'A clerk is asked to copy an encyclopaedia by hand'); await wait(700);
    const b = await openTab(); (await until('the idea', () => b.doc.querySelector('[data-open]'))).click();
    a.doc.querySelector('[data-go="2"]').click();
    for (const key of ['want', 'turn']) put(a, a.doc.querySelector(`[data-key=${key}] textarea`), 'He wants the wages');
    a.doc.querySelector('[data-go="3"]').click(); a.doc.querySelector('[data-write]').click();
    await until('the desk', () => !a.$('desk').hidden); write(a, 'FIRST-CHAPTER'); await wait(1700); await settled(a);
    put(b, b.$('idea'), 'A clerk is asked to copy an encyclopaedia, SECOND-THOUGHT'); await wait(900);
    close(a); close(b);
    const books = await shelf();
    ok(has(books, 'FIRST-CHAPTER'), 'The idea replaced the whole book'); ok(has(books, 'SECOND-THOUGHT'), 'The later idea is gone');
  },
  async 'writing goes on without a connection'() {
    let a = await openTab(); await openSample(a);
    await fetch('/offline'); let down = false; try { await fetch('/studio/app.js', { cache: 'no-store' }); } catch { down = true; } ok(down, 'The test connection was not cut');
    write(a, 'WHILE-OFFLINE'); await wait(1700); await settled(a); close(a);
    await until('the connection', () => fetch('/online').then(r => r.ok, () => false));
    ok(has(await shelf(), 'WHILE-OFFLINE'), 'The text written offline is gone');
  },
  async 'a linked book file gets the edits of both tabs and keeps the note an AI tool left in it'() {
    needsFilePicker();
    const a = await openTab(); await openSample(a);
    const [{ book }] = await raw(s => s.getAll()); await raw(s => s.clear()); close(a);
    // Stands in for a file on disk: the picker needs a person.
    const disk = { text: JSON.stringify(book), time: 1, write(text) { this.text = text; this.time++; } };
    const handle = { name: 'my.book.json', requestPermission: async () => 'granted', getFile: async () => { const { text, time } = disk; return { name: 'my.book.json', size: text.length, lastModified: time, text: async () => text }; }, createWritable: async () => { let next; return { write: async t => { next = t; }, close: async () => disk.write(next), abort: async () => {} }; } };
    const c = await openTab(); c.win.showOpenFilePicker = async () => [handle]; c.$('link').click();
    await until('the linked book', () => !c.$('desk').hidden); await settled(c);
    const b = await openTab(); await openFirst(b); await settled(b);
    const inFile = JSON.parse(disk.text), before = inFile.original[1].slice(0, 200);
    inFile.studio.proposals.push({ id: 'note-1', kind: 'question', chapter: 2, agent: 'reader', before, after: '', reason: 'AGENT-NOTE', note: 'AGENT-NOTE', reference: 'Chapter 2' }); disk.write(JSON.stringify(inFile));
    write(c, 'IN-LINKED-TAB'); await wait(1700); await settled(c);
    chapter(b, 2); write(b, 'IN-OTHER-TAB'); await wait(1700); await settled(b);
    await until('the file to follow', () => disk.text.includes('IN-OTHER-TAB'));
    for (const words of ['IN-LINKED-TAB', 'AGENT-NOTE']) ok(disk.text.includes(words), `${words} is not in the file`);
    close(b); close(c);
    const books = await shelf();
    ok(books.length === 1, `One book became ${books.length}`);
    for (const words of ['IN-LINKED-TAB', 'IN-OTHER-TAB', 'AGENT-NOTE']) ok(has(books, words), `${words} is not on this device`);
  },
  async 'a tab still running the earlier studio cannot take saved text away'() {
    const a = await openTab(); await openSample(a);
    const [old] = await raw(s => s.getAll()); delete old.rev;
    write(a, 'IN-NEW-STUDIO'); await wait(1700); await settled(a);
    await raw(s => s.put({ ...old, at: Date.now() })); // The earlier studio wrote the whole book back.
    a.doc.dispatchEvent(new a.win.Event('visibilitychange')); await wait(1200); await settled(a); close(a);
    ok(has(await shelf(), 'IN-NEW-STUDIO'), 'The text is gone');
  },
  async 'a slow look at the other tab does not replace a second copy made meanwhile'() {
    const a = await openTab(); await openSample(a);
    const b = await openTab(); await openFirst(b); await settled(b);
    // B reads slowly: its answer about the shared book arrives after B became a copy.
    const proto = b.win.IDBTransaction.prototype, real = Object.getOwnPropertyDescriptor(proto, 'oncomplete');
    Object.defineProperty(proto, 'oncomplete', { ...real, set(fn) { real.set.call(this, this.mode === 'readonly' ? e => b.win.setTimeout(() => fn(e), 3200) : fn); } });
    chapter(b, 2); write(a, 'EDIT-ONE'); write(b, 'EDIT-TWO'); await wait(6500); await settled(b);
    ok(b.$('page').textContent.includes('EDIT-TWO'), 'The second copy shows the text of the other tab');
    write(b, 'EDIT-THREE'); await wait(1700); await settled(b); close(a); close(b);
    const books = await shelf();
    for (const words of ['EDIT-ONE', 'EDIT-TWO', 'EDIT-THREE']) ok(has(books, words), `${words} is gone`);
  },
  async 'a slow linked file does not bring an older version back'() {
    needsFilePicker();
    const a = await openTab(); await openSample(a);
    const [{ book }] = await raw(s => s.getAll()); await raw(s => s.clear()); close(a);
    let slow = 0;
    const disk = { text: JSON.stringify(book), time: 1, write(text) { this.text = text; this.time++; } };
    const handle = { name: 'my.book.json', requestPermission: async () => 'granted', getFile: async () => { const { text, time } = disk; return { name: 'my.book.json', size: text.length, lastModified: time, text: async () => text }; }, createWritable: async () => { let next; return { write: async t => { next = t; await wait(slow); }, close: async () => disk.write(next), abort: async () => {} }; } };
    const c = await openTab(); c.win.showOpenFilePicker = async () => [handle]; c.$('link').click();
    await until('the linked book', () => !c.$('desk').hidden); await settled(c);
    const b = await openTab(); await openFirst(b); await settled(b);
    // Stops the regular look at the file, so the note is only found by the slow write.
    Object.defineProperty(c.doc, 'hidden', { value: true });
    slow = 3000; write(c, 'IN-LINKED-TAB'); await wait(2600);
    const inFile = JSON.parse(disk.text); inFile.studio.proposals.push({ id: 'note-2', kind: 'question', chapter: 2, agent: 'reader', before: inFile.original[1].slice(0, 200), after: '', reason: 'LATE-NOTE', note: 'LATE-NOTE', reference: 'Chapter 2' }); disk.write(JSON.stringify(inFile));
    chapter(b, 2); write(b, 'IN-OTHER-TAB'); await wait(1700); await settled(b);
    slow = 0; await until('the file to follow', () => ['IN-LINKED-TAB', 'IN-OTHER-TAB', 'LATE-NOTE'].every(words => disk.text.includes(words))); await wait(1500);
    close(b); close(c);
    const books = await shelf();
    for (const words of ['IN-LINKED-TAB', 'IN-OTHER-TAB', 'LATE-NOTE']) ok(has(books, words), `${words} is not on this device`);
    ok(books.length === 1, `One book became ${books.length}`);
  },
  async 'last words survive when the database gets no chance to save them, in the book or beside it'() {
    for (const [changed, removed, full] of [[false], [true], [false, true], [false, false, true], [true, false, true]]) {
      await raw(s => s.clear());
      const a = await openTab(); await openSample(a);
      const b = changed && await openTab(); if (b) { await openFirst(b); await settled(b); }
      a.win.IDBDatabase.prototype.transaction = () => { throw Error('No time left'); };
      if (b) { chapter(b, 2); write(b, 'OTHER-TAB'); await wait(1700); await settled(b); close(b); }
      if (removed) await raw(s => s.clear());
      // Room for the small note only, not for the whole book.
      if (full) { const store = a.win.Storage.prototype, set = store.setItem; store.setItem = function (k, v) { if (v.length > 50000) throw Error('No room'); set.call(this, k, v); }; }
      write(a, 'CLOSING-WORDS'); close(a);
      const books = await shelf();
      ok(has(books, 'CLOSING-WORDS') === 1, 'The last words are gone'); ok(books.length === (changed ? 2 : 1), `Found ${books.length} books`);
      if (changed) ok(has(books, 'OTHER-TAB') === 1, 'The other tab was replaced');
      ok(!Object.keys(localStorage).length, 'The closing note was not cleaned up');
      const again = await openTab(); await openFirst(again); close(again); // Opens without a broken chain.
    }
  },
  async 'typing without a pause is saved along the way, for when the tab dies without a word'() {
    const a = await openTab(); await openSample(a);
    for (let i = 0; i < 24; i++) { write(a, `FLOW-${i}.`); await wait(400); }
    const text = JSON.stringify(await raw(s => s.getAll()));
    ok(text.includes('FLOW-5.'), 'Nothing was saved in ten seconds of writing'); close(a);
  },
  async 'a full device still shows and opens the books, and says that some text waits'() {
    const a = await openTab(); await openSample(a);
    const b = await openTab(); await until('the shelf', () => b.doc.querySelector('[data-open]'));
    b.win.IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    a.win.IDBDatabase.prototype.transaction = () => { throw Error('No time left'); }; write(a, 'WAITING'); close(a);
    await openFirst(b); b.$('home').click(); await until('the start page', () => !b.$('start').hidden); await wait(500);
    ok(b.doc.querySelectorAll('[data-open]').length === 1 && !b.$('shelf').hidden, 'The shelf is empty although the book is on the device');
    ok(!b.$('note').hidden && /last visit/.test(b.$('note').textContent), 'The writer is not told that some text waits');
    close(b);
    ok(has(await shelf(), 'WAITING') === 1, 'The waiting text did not come back once there was room');
  },
  async 'a browser that clears unvisited sites after a week says so, others do not'() {
    const a = await openTab(); await openSample(a); write(a, 'FIRST-WORDS'); await wait(1700); await settled(a);
    const apple = 'GestureEvent' in self, told = !a.$('note').hidden && /for a week/.test(a.$('note').textContent); close(a);
    ok(told === apple, apple ? 'The writer is not told' : 'The writer is told something that is not true here');
    if (apple) { const c = await openTab(); await openSample(c); write(c, 'MORE'); await wait(1700); c.$('note').querySelector('button').click(); ok(c.$('note').hidden, 'The message cannot be closed'); close(c); }
    const b = await openTab(); await wait(500); const line = b.$('forgets'); ok(line.offsetHeight > 0 === apple, 'The shelf shows the wrong thing'); close(b);
  },
  async 'a book removed in one tab comes back when the other tab still writes in it'() {
    const a = await openTab(); await openSample(a);
    await raw(s => s.clear()); write(a, 'STILL-WRITING'); await wait(1700); await settled(a); close(a);
    ok(has(await shelf(), 'STILL-WRITING'), 'The text is gone');
  },
};

// Going back to an earlier studio, for when an update has to be undone.
if ((await fetch('/earlier/app.html')).ok) Object.assign(tests, {
  async 'a book survives going back to the earlier studio and forward again'() {
    const a = await openTab(); await openSample(a); write(a, 'BY-NEW'); await wait(1700); await settled(a); close(a);
    const b = await openTab('earlier'); await wait(500); await openFirst(b);
    ok(b.$('page').textContent.includes('BY-NEW'), 'The earlier studio does not show the text');
    await settled(b); write(b, 'BY-EARLIER'); await wait(1700); await settled(b); close(b);
    const books = await shelf();
    ok(books.length === 1, `One book became ${books.length}`);
    for (const words of ['BY-NEW', 'BY-EARLIER']) ok(has(books, words), `${words} is gone`);
    const c = await openTab(); await openFirst(c); write(c, 'BY-NEW-AGAIN'); await wait(1700); await settled(c); close(c);
    ok(has(await shelf(), 'BY-NEW-AGAIN') === 1, 'The new studio cannot go on with the book');
  },
  async 'a closing note waits while the earlier studio is in use'() {
    const a = await openTab(); await openSample(a);
    a.win.IDBDatabase.prototype.transaction = () => { throw Error('No time left'); }; write(a, 'IN-THE-NOTE'); close(a);
    const b = await openTab('earlier'); await wait(500); await openFirst(b); await settled(b); write(b, 'BY-EARLIER'); await wait(1700); await settled(b); close(b);
    const books = await shelf();
    for (const words of ['IN-THE-NOTE', 'BY-EARLIER']) ok(has(books, words), `${words} is gone`);
  },
});

// ?only=words picks tests by name, ?times=10 repeats them to find one that fails now and then.
const asked = new URLSearchParams(location.search), only = asked.get('only'), results = [];
for (const [name, run] of Array(+asked.get('times') || 1).fill(Object.entries(tests)).flat()) {
  if (only && !name.includes(only)) continue;
  const line = document.createElement('li'); line.textContent = name; out.append(line);
  let error = null, skipped = null;
  try { await fetch('/online'); await raw(s => s.clear()); localStorage.clear(); await run(); } catch (e) { if (e instanceof NotHere) skipped = e.message; else error = e.message; }
  holder.replaceChildren(); await wait(200);
  results.push({ name, error, skipped }); line.textContent = `${error ? 'FAIL' : skipped ? 'skip' : 'pass'}: ${name}${error || skipped ? `. ${error || skipped}` : ''}`;
}
document.title = `${results.filter(r => !r.error && !r.skipped).length} of ${results.filter(r => !r.skipped).length} pass`;
await fetch('/result', { method: 'POST', body: JSON.stringify(results) });

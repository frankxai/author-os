// Keeping books on this device, also when one book is open in several tabs.
// A tab may replace the stored book only when it knows what is stored there. If another tab changed it
// in between, nothing is replaced: this tab's version is kept beside it as a second copy.
import { current } from './book.js';

export const newId = () => globalThis.crypto?.randomUUID?.() || String(Date.now() + Math.random());
// Books saved before this check existed carry only a time.
const stamp = item => item.rev || item.at;

// What was stored last, so a closing tab only has to write down what came after it.
const mark = item => item?.book ? { events: item.book.history.length, parts: Object.fromEntries(Object.entries(item.book.studio || {}).map(([k, v]) => [k, JSON.stringify(v)])) } : null;

// What one tab knows about the version it has open. A tab that loads another version starts a new one of these.
// `edits` and `kept` tell whether everything is stored. `fork` is where a second copy would go.
export const hold = item => ({ id: item?.id || newId(), fork: newId(), notes: [], seen: new Set(item ? [stamp(item)] : []), last: mark(item), copy: !!item?.copy, edits: 0, kept: 0, noted: 0, failed: false });
export const unsaved = held => !!held && held.kept < held.edits;

// What a save holds, listed when it begins. While it waits for the database, the tab may add notes and versions it does not hold.
export function claim(held, rev) {
  held.seen.add(rev);
  return { id: held.id, fork: held.fork, copy: held.copy, notes: [...held.notes], past: [...held.seen], clash: false };
}
// Runs inside one transaction, so no other tab can come in between.
export function place(books, held, item, rev, told = claim(held, rev)) {
  const { id, fork, copy, past } = told, { seen } = held, ask = books.get(id);
  ask.onsuccess = () => {
    const there = ask.result, known = !there || past.includes(stamp(there));
    // A later version of this very tab is stored already, from its closing note. This older save has nothing to add.
    if (!known && seen.has(stamp(there))) { told.last = mark(there); return; }
    told.clash = !known;
    const { copy: _, ...rest } = item;
    told.last = mark(item);
    books.put({ ...rest, id: told.clash ? fork : id, rev, past, ...(copy || told.clash ? { copy: true } : {}) });
  };
  // This save holds everything the closing notes held. A copy made from one is dropped, unless somebody has worked in it since.
  for (const note of told.notes) { const old = books.get(note); old.onsuccess = () => { if (old.result && past.includes(stamp(old.result))) books.delete(note); }; }
  return told;
}
export function placed(held, told, rev) {
  for (const old of held.seen) { if (old === rev) break; held.seen.delete(old); }
  held.notes = held.notes.filter(note => !told.notes.includes(note)); held.last = told.last;
  if (told.clash && held.id === told.id) { held.id = told.fork; held.fork = newId(); held.copy = true; }
}
// A closing tab can neither look first nor wait for the database. It writes down what is not stored yet.
export function closingNote(held, { book, ...item }, rev) {
  const note = { id: newId(), of: held.id, base: [...held.seen], item: { ...item, rev, ...(held.copy ? { copy: true } : {}) } }, last = held.last;
  if (book && last) note.tail = { from: last.events, events: book.history.slice(last.events), head: book.head, format: book.format, studio: Object.fromEntries(Object.entries(book.studio).filter(([k, v]) => JSON.stringify(v) !== last.parts[k])) };
  else if (book) note.item.book = book;
  return note;
}
function rebuild(main, { from, events, head, format, studio }) {
  const old = main?.book;
  if (!old) return null;
  const book = { ...old, history: [...old.history.slice(0, from), ...events], head, format, studio: { ...old.studio, ...studio } };
  try { current(book); return book; } catch { return null; } // The chain shows whether the pieces belong together.
}
// Later, any tab puts such a note where it belongs. Returns the books as they then are, and the notes that are done.
export function mend(books, all, notes) {
  const list = [...all], done = [];
  for (const note of notes) {
    const { id, of, base, item, tail } = note, i = list.findIndex(b => b.id === of), main = list[i];
    const stored = main && (main.rev === item.rev || main.past?.includes(item.rev)) || list.some(b => b.id === id);
    const book = tail && !item.book && !stored ? rebuild(main, tail) : null;
    if (tail && !item.book && !stored && !book) continue; // Never throw text away: the note stays.
    done.push(id);
    if (stored) continue;
    const clash = main && !base.includes(stamp(main)), next = { ...item, ...(book ? { book } : {}), id: clash ? id : of, ...(clash ? { copy: true } : {}) };
    books.put(next);
    if (main && !clash) list[i] = next; else list.push(next);
  }
  return { list, done };
}

// ── The browser's database ──────────────────────────────────────────
let base;
const db = () => base ||= new Promise((ok, no) => {
  const open = indexedDB.open('arcanea-author-studio', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('books', { keyPath: 'id' });
  open.onsuccess = () => { open.result.onclose = open.result.onversionchange = () => { open.result.close(); base = null; }; ok(open.result); };
  open.onerror = () => { base = null; no(open.error); };
});
async function store(mode, run) {
  const open = await db();
  return new Promise((ok, no) => {
    const tx = open.transaction('books', mode), result = run(tx.objectStore('books'));
    tx.oncomplete = () => ok(result);
    tx.onerror = tx.onabort = () => no(tx.error || Error('This device refused to save.'));
  });
}
const others = globalThis.BroadcastChannel && globalThis.document ? new BroadcastChannel('arcanea-author-studio') : null;
export const onOtherTab = fn => { if (others) others.onmessage = e => fn(e.data); };

// Browsers do not promise to finish a database save while a page closes. This older storage writes at once.
const NOTE = 'arcanea-author-studio:closing:';
const drop = ids => { for (const id of ids) try { localStorage.removeItem(NOTE + id); } catch { /* It is skipped later, because the book holds it. */ } };
export function keepClosing(held, item, rev) {
  const note = closingNote(held, item, rev), write = value => localStorage.setItem(NOTE + note.id, JSON.stringify(value));
  try { write(note); } catch { return false; }
  // The small note is safe now. The whole book, if it fits, also survives when the stored one is removed or replaced.
  if (note.tail) try { write({ ...note, item: { ...note.item, book: item.book } }); } catch { /* The small note stays. */ }
  drop(held.notes); held.notes.push(note.id); held.seen.add(rev); held.noted = held.edits;
  return true;
}
function readNotes() {
  const found = [];
  try { for (const key of Object.keys(localStorage)) if (key.startsWith(NOTE)) found.push(JSON.parse(localStorage.getItem(key))); } catch { /* Storage is blocked. */ }
  return found;
}

export async function keep(held, item, rev = newId()) {
  const mine = claim(held, rev), told = await store('readwrite', books => place(books, held, item, rev, mine));
  placed(held, told, rev); drop(told.notes);
  others?.postMessage(held.id);
  return told.clash;
}
export async function shelved() {
  const notes = readNotes();
  let out;
  try {
    await store('readwrite', books => { const ask = books.getAll(); ask.onsuccess = () => { out = mend(books, ask.result, notes); }; });
  } catch { // A full device refuses the writing. The books can still be read, and the notes stay for a later visit.
    return { list: (await store('readonly', books => books.getAll())).result, waiting: notes.length > 0 };
  }
  drop(out.done);
  return { list: out.list, waiting: false };
}
export const fetchBook = async id => (await store('readonly', books => books.get(id))).result;
export const removeBook = id => store('readwrite', books => books.delete(id));

// Keeping books on this device, also when one book is open in several tabs.
// A tab may replace the stored book only when it knows what is stored there. If another tab changed it
// in between, nothing is replaced: this tab's version is kept beside it as a second copy.
export const newId = () => globalThis.crypto?.randomUUID?.() || String(Date.now() + Math.random());
// Books saved before this check existed carry only a time.
const stamp = item => item.rev || item.at;

// What one tab knows about the book it has open. `edits` and `kept` tell whether everything is stored.
export const hold = item => ({ id: item?.id || newId(), spare: newId(), seen: new Set(item ? [stamp(item)] : []), copy: !!item?.copy, edits: 0, kept: 0, left: 0, failed: false });
export const unsaved = held => !!held && held.kept < held.edits;

// The three steps below each run inside one transaction, so no other tab can come in between.
export function place(books, held, item, rev) {
  const { id, spare, copy } = held, told = { id, spare, clash: false }, ask = books.get(id);
  held.seen.add(rev);
  ask.onsuccess = () => {
    told.clash = !!ask.result && !held.seen.has(stamp(ask.result));
    const { copy: _, ...rest } = item;
    books.put({ ...rest, id: told.clash ? spare : id, rev, ...(copy || told.clash ? { copy: true } : {}) });
    if (!told.clash) books.delete(spare);
  };
  return told;
}
export function placed(held, told, rev) {
  for (const old of held.seen) { if (old === rev) break; held.seen.delete(old); }
  if (told.clash && held.id === told.id) { held.id = told.spare; held.spare = newId(); held.copy = true; }
}
// A closing tab gets no time to look first. It leaves its text in a spare record, which replaces nothing.
export function leave(books, held, item, rev) {
  books.put({ ...item, id: held.spare, of: held.id, base: [...held.seen], rev, ...(held.copy ? { copy: true } : {}) });
  held.seen.add(rev);
}
// Later, any tab puts such a record where it belongs. Returns the books as they then are.
export function mend(books, all) {
  const list = all.filter(b => !b.of);
  for (const { of, base, ...rest } of all.filter(b => b.of)) {
    const i = list.findIndex(b => b.id === of), main = list[i];
    if (main && main.rev === rest.rev) { books.delete(rest.id); continue; }
    if (!main || base.includes(stamp(main))) {
      const next = { ...rest, id: of };
      books.put(next); books.delete(rest.id);
      if (main) list[i] = next; else list.push(next);
    } else { const copy = { ...rest, copy: true }; books.put(copy); list.push(copy); }
  }
  return list;
}

// ── The browser's database ──────────────────────────────────────────
// One open connection, so a save can still start while the page is closing.
let base, live = null;
const db = () => base ||= new Promise((ok, no) => {
  const open = indexedDB.open('arcanea-author-studio', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('books', { keyPath: 'id' });
  open.onsuccess = () => { live = open.result; live.onclose = live.onversionchange = () => { open.result.close(); base = live = null; }; ok(live); };
  open.onerror = () => { base = null; no(open.error); };
});
async function store(mode, run, closing) {
  const open = live || await db(); // A closing page may not get past an `await`, so start at once when possible.
  return new Promise((ok, no) => {
    const tx = open.transaction('books', mode), result = run(tx.objectStore('books'));
    tx.oncomplete = () => ok(result);
    tx.onerror = tx.onabort = () => no(tx.error || Error('This device refused to save.'));
    if (closing) tx.commit?.(); // Do not wait for answers a closing page will never read.
  });
}
const others = globalThis.BroadcastChannel && globalThis.document ? new BroadcastChannel('arcanea-author-studio') : null;
export const onOtherTab = fn => { if (others) others.onmessage = e => fn(e.data); };

export async function keep(held, item, rev = newId()) {
  const told = await store('readwrite', books => place(books, held, item, rev));
  placed(held, told, rev);
  others?.postMessage(held.id);
  return told.clash;
}
export const keepClosing = (held, item, rev) => store('readwrite', books => leave(books, held, item, rev), true);
export async function shelved() {
  let list = [];
  await store('readwrite', books => { const ask = books.getAll(); ask.onsuccess = () => { list = mend(books, ask.result); }; });
  return list;
}
export const fetchBook = async id => (await store('readonly', books => books.get(id))).result;
export const removeBook = id => store('readwrite', books => books.delete(id));

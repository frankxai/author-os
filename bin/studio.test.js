import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addChapter, authorEdit, continues, create, current, decide, rebase } from '../studio/core/book.js';
import { examine, scan } from '../studio/core/continuity.js';
import { cleanStudio } from '../studio/core/clean.js';
import { deflateRawSync } from 'node:zlib';
import { inflate, splitChapters } from '../studio/core/import.js';
import { amazon, summary } from '../studio/core/record.js';
import { readTheme, safeUrl, worldPage } from '../studio/core/world.js';
import { parseReply } from '../studio/core/briefs.js';
import { hold, leave, mend, place, placed } from '../studio/core/keep.js';
import holmes from '../studio/samples/holmes.js';
import oz from '../studio/samples/oz.js';
import ozMap from '../studio/samples/oz-map.js';

test('the Holmes sample gives one finding: Watson\'s wound', () => {
  const found = examine(holmes.chapters, holmes.cast);
  assert.deepEqual(found.map(f => f.title), ['Watson\'s wound moves from the shoulder to the leg']);
  for (const e of found[0].evidence) assert.ok(holmes.chapters[e.chapter - 1].includes(e.quote));
});
test('every Oz fact is an exact quotation from its chapter', () => {
  const flat = s => s.replace(/\s+/g, ' ');
  for (const e of oz.cast) for (const f of e.facts) assert.ok(flat(oz.chapters[f.chapter - 1]).includes(f.text), `${e.name}: ${f.text}`);
  assert.equal(ozMap.titles.length, 24);
});
test('a speech about a dead character is not a contradiction', () => {
  const cast = [{ name: 'Mara', kind: 'person' }, { name: 'Tobin', kind: 'person' }];
  const dead = 'Tobin died in the night. They buried Tobin at dawn.';
  assert.equal(examine([dead, '“I saw him first. Tobin walked in and sat down. He was wet.”'], cast).length, 0);
  assert.equal(examine([dead, 'Tobin walked in and sat down.'], cast).length, 1);
});
test('writing, adding a chapter and AI decisions stay in one chain', () => {
  const book = create('T', ['One two three.']);
  let view = authorEdit(book, 1, 'One two four.', 'me');
  view = addChapter(book, 'New.', 'me', view);
  const edit = rebase(view, { chapter: 1, agent: 'line', before: 'four', after: 'five', reason: 'r', reference: 'c' });
  view = decide(book, { edit, decision: 'accept', editor: 'me', why: 'yes' }, view);
  assert.deepEqual(current(book).chapters, ['One two five.', 'New.']);
  assert.equal(summary(book).accepted, 1);
  assert.equal(amazon(summary(book)).level, 'check'); // no length makes AI text exempt
  book.history[0].why = 'changed';
  assert.throws(() => current(book), /chain|changed/);
});
test('a linked file is only replaced by a later state of the same book', () => {
  const book = create('T', ['One two.']), start = structuredClone(book);
  authorEdit(book, 1, 'One three.', 'me');
  assert.equal(continues(book, start), true);
  assert.equal(continues(start, book), false);
  const other = structuredClone(start); authorEdit(other, 1, 'One four.', 'someone else');
  assert.equal(continues(book, other), false);
});
test('a described change of looks sets the new look', () => {
  const cast = [{ name: 'Corvane', kind: 'person' }];
  const red = 'Corvane had red hair.', black = 'Corvane had black hair.';
  assert.equal(examine([red, 'Corvane dyed his hair black.', black], cast).length, 0);
  assert.equal(examine([red, 'Corvane sat.', black], cast).length, 1);
  assert.equal(examine([red, 'Corvane dyed his hair black.', black], [{ ...cast[0], traits: { hair: 'red' } }]).length, 0);
  assert.equal(examine(['Corvane had black hair.', 'Corvane saw that his hair had gone white.', 'Corvane had white hair.'], cast).length, 0);
});
test('a waiting note is kept whole or dropped, never cut short', () => {
  const note = { id: 'a', kind: 'edit', chapter: 1, reason: 'r', after: 'x' };
  const s = cleanStudio({ proposals: [{ ...note, before: 'y'.repeat(19000) }, { ...note, before: 'y'.repeat(24000) }] }, 1);
  assert.deepEqual(s.proposals.map(p => p.before.length), [19000]);
});
test('a hostile book file is reduced to plain values', () => {
  const evil = '"><script>';
  const s = cleanStudio({ mode: '__proto__', cast: [{ name: 'A', kind: evil, facts: [{ chapter: evil, text: 'x' }], gone: { chapter: evil } }], world: { theme: 'constructor', art: 'javascript:1', form: { provider: evil } }, proposals: [{ chapter: 99, before: 'x' }] }, 2);
  assert.equal(s.mode, 'own'); assert.equal(s.cast[0].kind, 'person'); assert.equal(s.cast[0].gone, undefined);
  assert.equal(s.world.theme, 'night'); assert.equal(s.world.art, undefined); assert.equal(s.proposals.length, 0);
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.throws(() => readTheme({ name: 'x', ink: 'red;}' }));
});
test('the world page leaves later facts out and makes no outside request', () => {
  const page = worldPage({ title: '<b>T</b>', author: 'A', chapters: ['Mara sat.', 'Mara stood.'], cast: [{ name: 'Mara', kind: 'person', facts: [{ chapter: 1, text: 'early' }, { chapter: 2, text: 'SECRET' }] }], world: { through: 1 } });
  assert.ok(page.includes('early')); assert.ok(!page.includes('SECRET')); assert.ok(!page.includes('<b>T</b>'));
  assert.ok(!/(?:src|href)="https?:/.test(page));
});
test('chapter headings split and tidy', () => {
  const parts = splitChapters('CHAPTER I\n\nTHE RED DOOR\n\nText one.\n\nCHAPTER II\n\nText two.');
  assert.deepEqual(parts.map(p => p.title), ['The Red Door', 'CHAPTER II'].map((x, i) => i ? parts[1].title : x));
  assert.equal(parts[0].text.trim(), 'Text one.');
  // A short opening above the first heading is the author's text, so it is never dropped.
  assert.deepEqual(splitChapters('She ran.\n\nChapter 2\n\nHe hid.').map(p => [p.title, p.text]), [['Opening', 'She ran.'], ['Chapter 2', 'He hid.']]);
  assert.equal(splitChapters('Only text.')[0].title, 'Chapter 1');
});
test('a Word file that unpacks far beyond its stated size is stopped', async t => {
  try { new DecompressionStream('deflate-raw'); } catch { return t.skip('This Node version cannot unpack Word files; browsers can.'); }
  assert.equal(await inflate(deflateRawSync('Dorothy lived in Kansas.')), 'Dorothy lived in Kansas.');
  await assert.rejects(inflate(deflateRawSync('a'.repeat(3e6)), 1e6), /too large/);
});
test('a death told inside a longer speech does not count, one told by the narrator does', () => {
  const names = 'Mara set the table. Mara called Tobin. Tobin sat down by the fire. Tobin laughed.\n\n', later = 'Tobin walked into the kitchen. Tobin took the bread.';
  const dead = first => examine([names + first, later], scan([names + first, later])).filter(f => f.kind === 'gone').length;
  assert.equal(dead('Mara said, “I had a strange dream. Tobin died in the night.”'), 0);
  assert.equal(dead('Tobin died in the night.'), 1);
});
test('AI answers outside the author\'s rule are refused', () => {
  const view = { revision: 'x', chapters: ['The door was open.'] };
  const reply = JSON.stringify([{ kind: 'edit', quote: 'open', after: 'shut', why: 'w' }, { kind: 'question', quote: 'open', note: 'n', why: 'w' }]);
  const r = parseReply(reply, { mode: 'own', view, chapter: 1, role: 'line' });
  assert.equal(r.kept.length, 1); assert.equal(r.refused.length, 1);
});
test('the studio page cannot send a manuscript anywhere', () => {
  const html = fs.readFileSync(new URL('../studio/app.html', import.meta.url), 'utf8');
  assert.match(html, /connect-src 'none'/); assert.match(html, /form-action 'none'/);
});

// The browser's store, reduced to what the saving rules use. bin/browser runs the same rules in a real one.
function shelfOf(...items) {
  const all = new Map(items.map(b => [b.id, b]));
  return { all, put: b => { all.set(b.id, structuredClone(b)); }, delete: id => { all.delete(id); }, get(id) { const ask = {}; queueMicrotask(() => { ask.result = structuredClone(all.get(id)); ask.onsuccess(); }); return ask; } };
}
const saveIn = async (books, tab, text, rev) => { const told = place(books, tab, { title: 'T', at: 5, book: text }, rev); await null; await null; placed(tab, told, rev); return told.clash; };
test('a tab never replaces a version it has not seen', async () => {
  const books = shelfOf({ id: 'a', at: 1, book: 'start' }), one = hold(books.all.get('a')), two = hold(books.all.get('a')), first = two.id;
  assert.equal(await saveIn(books, one, 'one', 'r1'), false);
  assert.equal(await saveIn(books, two, 'two', 'r2'), true);
  assert.deepEqual([...books.all.values()].map(b => [b.book, !!b.copy]), [['one', false], ['two', true]]);
  assert.notEqual(two.id, first);
  assert.equal(await saveIn(books, two, 'two, longer', 'r3'), false, 'The copy is saved as a book of its own from then on');
  assert.equal(await saveIn(books, one, 'one, longer', 'r4'), false);
  assert.deepEqual([...books.all.values()].map(b => b.book), ['one, longer', 'two, longer']);
});
test('a tab still running the earlier studio, which writes no version, is noticed too', async () => {
  const books = shelfOf({ id: 'a', at: 1, book: 'start' }), tab = hold(books.all.get('a'));
  await saveIn(books, tab, 'mine', 'r1');
  books.put({ id: 'a', at: 9, book: 'written by the earlier studio' });
  assert.equal(await saveIn(books, tab, 'mine, longer', 'r2'), true);
  assert.equal(books.all.size, 2);
});
test('the last words of a closed tab go into the book, or beside it when the book moved on', () => {
  const start = { id: 'a', at: 1, book: 'start' }, books = shelfOf(start), tab = hold(start);
  leave(books, tab, { title: 'T', at: 5, book: 'last words' }, 'r1');
  assert.equal(books.all.get('a').book, 'start', 'Closing replaces nothing by itself');
  assert.deepEqual(mend(books, [...books.all.values()]).map(b => [b.id, b.book]), [['a', 'last words']]);
  assert.equal(books.all.size, 1);
  leave(books, tab, { title: 'T', at: 6, book: 'more last words' }, 'r2');
  books.put({ id: 'a', at: 8, rev: 'other', book: 'another tab' });
  mend(books, [...books.all.values()]);
  assert.deepEqual([...books.all.values()].map(b => [b.book, !!b.copy, !!b.of]), [['another tab', false, false], ['more last words', true, false]]);
});

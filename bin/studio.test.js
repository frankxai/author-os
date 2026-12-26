import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addChapter, authorEdit, continues, create, current, decide, rebase } from '../studio/core/book.js';
import { examine, scan } from '../studio/core/continuity.js';
import { cleanStudio } from '../studio/core/clean.js';
import { deflateRawSync } from 'node:zlib';
import { inflate, joinLines, readFile, splitChapters } from '../studio/core/import.js';
import { amazon, summary } from '../studio/core/record.js';
import { readTheme, safeUrl, worldPage } from '../studio/core/world.js';
import { parseReply } from '../studio/core/briefs.js';
import { claim, closingNote, hold, mend, place, placed } from '../studio/core/keep.js';
import { docx } from '../studio/core/word.js';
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
test('repeated chapter titles keep their numbers, and other titles stay short', () => {
  const titles = text => splitChapters(text).map(p => p.title);
  assert.deepEqual(titles('CHAPTER I\n\nJONATHAN HARKER’S JOURNAL\n\nOne.\n\nCHAPTER II\n\nJONATHAN HARKER’S JOURNAL\n\nTwo.\n\nChapter III. The Ship\n\nThree.\n\nCHAPTER IV\n\nFour.'),
    ['Chapter I: Jonathan Harker’s Journal', 'Chapter II: Jonathan Harker’s Journal', 'Chapter III: The Ship', 'Chapter IV']);
  // Opened again from a Word file, the same names come back.
  assert.deepEqual(titles('# Chapter 1: Mara\n\nOne.\n\n# Chapter 2: Mara\n\nTwo.'), ['Chapter 1: Mara', 'Chapter 2: Mara']);
  assert.deepEqual(titles('Chapter 1: Mara\n\nOne.\n\nChapter 2: Tobin\n\nTwo.\n\nInterlude\n\nX.\n\nInterlude\n\nY.'), ['Mara', 'Tobin', 'Interlude', 'Interlude']);
  // The last entry of a table of contents names its own chapter again, which is not a repeat.
  assert.deepEqual(titles('Chapter I. The Cyclone\nChapter II. Home Again\n\nA note.\n\nChapter I\n\nThe Cyclone\n\nOne.\n\nChapter II\n\nHome Again\n\nTwo.'), ['Home Again', 'The Cyclone', 'Home Again']);
  assert.deepEqual(titles('# Chapter House Secrets\n\nOne.\n\n# Part of the Crew\n\nTwo.\n\n# Chapter Twenty-One: The Door\n\nThree.\n\nChapter Forty: The Key\n\nFour.\n\nChapter Thirty The Lock\n\nFive.'), ['Chapter House Secrets', 'Part of the Crew', 'The Door', 'The Key', 'The Lock']);
});
// Cuts a paragraph the way a plain-text book does.
const cut = (text, width = 72) => text.split(' ').reduce((lines, word) => { const last = lines.at(-1); if (last && (last + ' ' + word).length <= width) lines[lines.length - 1] += ' ' + word; else lines.push(word); return lines; }, []).join('\n');
test('a book cut at a fixed width comes in as whole paragraphs, and goes through Word unchanged', async () => {
  const prose = oz.chapters.slice(0, 3).map(c => c.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').replace(/ {2,}/g, ' ').trim()).filter(Boolean));
  const verse = 'The road goes on,\nThe road goes by,\nAnd none of us shall see it dry.';
  const file = prose.map((c, i) => `Chapter ${i + 1}\n\n${c.map(p => cut(p)).join('\n\n')}\n\n${verse}`).join('\n\n');
  const parts = await readFile('book.txt', new TextEncoder().encode(file.replace(/\n/g, '\r\n')).buffer);
  assert.equal(parts.joined, true);
  assert.deepEqual(parts.map(p => p.text), prose.map(c => `${c.join('\n\n')}\n\n${verse}`));
  const word = docx({ title: 'T', author: 'A', chapters: parts });
  assert.deepEqual((await readFile('book.docx', word.buffer)).map(p => p.text), parts.map(p => p.text));
});
test('only lines cut at a fixed width are joined', async () => {
  const line = 'She walked along the river until the lamps of the town were far behind', filler = Array(12).fill(`${line}\nand gone.`).join('\n\n'), after = text => joinLines(`${filler}\n\n${text}`).split('\n\n').slice(12).join('\n\n');
  assert.ok(!joinLines(filler).split('\n\n')[0].includes('\n'));
  const contents = `CHAPTER XXIV. Dr. Seward’s Phonograph Diary, spoken by Van Helsing\nCHAPTER XXV. Dr. Seward’s Diary`;
  // A heading right under a full line still opens a chapter. The same words inside a sentence do not.
  assert.equal(after(`${line}\nchapter two of the book she kept`), `${line} chapter two of the book she kept`);
  assert.deepEqual(splitChapters(joinLines(`${filler}\nChapter II\n\nHe hid.\n\n${line}\nCHAPTER III. THE DOOR\nShe ran.`)).map(p => p.title), ['Opening', 'Chapter II', 'The Door']);
  for (const same of [contents, `Chapter One\n${line}`, `- ${line}\n- ${line}`, `${line}\n    ${line}`, `${line}  \n${line}`, 'Ann Lee\n4 Mill Lane\nOxford']) assert.equal(after(same), same);
  assert.equal(after(`    ${line}\n    ${line}\n    and gone.\n    Yours,\n    Ann`), `    ${line} ${line} and gone.\n    Yours,\n    Ann`);
  assert.equal(after(`${line}--\nand on`), `${line}--and on`);
  assert.equal(after(`${line} —\nand on`), `${line} — and on`);
  for (const [cut, whole] of [['well-\nknown', 'well-known'], ['short-\nand long-term', 'short- and long-term'], ['ten-\nor twenty-minute', 'ten- or twenty-minute'], ['ten-\nto twenty-minute', 'ten- to twenty-minute'], ['hand-\nto-hand', 'hand-to-hand'], ['how-\nto guide', 'how-to guide'], ['that l an\ne. Men of character', 'that l an e. Men of character'], ['drive-\nthrough window', 'drive-through window']]) assert.equal(after(`${line} ${cut}`), `${line} ${whole}`);
  for (const mark of ['***', '* * *', '---', '—', '•', '#', '_____', '~']) for (const same of [`${line}\n${mark}\nShe ran.`, `${line}\n${mark}\n${line}`]) assert.equal(after(same), same);
  for (const [a, b] of [['100.', '101.'], ['12)', '13)'], ['(1)', '(2)'], ['a)', 'b)'], ['iii)', 'iv)'], ['[^1]:', '[^2]:'], ['<p>', '<p>'], ['Mara |', 'Tobin |']]) assert.equal(after(`${a} ${line}\n${b} ${line}`), `${a} ${line}\n${b} ${line}`);
  assert.equal(after(`${line}\\\nand gone.`), `${line}\\\nand gone.`);
  // Set in by four spaces, a line is part of a letter in plain text and code in Markdown.
  const deep = `${filler}\n\n    ${line}\n    ${line}\n    and gone.`, open = async name => (await readFile(name, new TextEncoder().encode(deep).buffer))[0].text.split('\n\n').at(-1);
  assert.equal(await open('book.txt'), `${line} ${line} and gone.`.replace(/^/, '    '));
  assert.equal(await open('book.md'), `    ${line}\n    ${line}\n    and gone.`);
  for (const fence of ['```', '~~~']) { const code = `${fence}\n${line}\nand gone.\n${line}\nand gone.\n${fence}`; assert.equal(after(code), code); assert.equal(after(`${line}\n${fence}js\n${line}\n${fence}`), `${line}\n${fence}js\n${line}\n${fence}`); }
  // One paragraph on each line, also when all are about as long, short dialogue, and verse are the author's own lines.
  const even = ['She closed the heavy door and waited for the last of them to leave.', '“Nobody ever told me the river could rise that far in one night,” he said.', 'Tobin counted the coins twice and put them back where they had been.'];
  for (const own of [Array.from({ length: 24 }, (_, i) => even[i % 3]).join('\n'), Array(20).fill('He ran. '.repeat(40).trim()).join('\n'), Array(20).fill('“No,” she said.\n“Then stay.”').join('\n'), Array.from({ length: 40 }, (_, i) => 'word '.repeat(6 + i % 7).trim()).join('\n')]) assert.equal(joinLines(own), own);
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
  const all = new Map(items.map(b => [b.id, structuredClone(b)]));
  return { all, put: b => { all.set(b.id, structuredClone(b)); }, delete: id => { all.delete(id); }, get(id) { const ask = {}; queueMicrotask(() => { ask.result = structuredClone(all.get(id)); ask.onsuccess(); }); return ask; } };
}
const FIRST = 'It was a bright cold day in April.', bookOf = (...more) => { const b = create('T', [FIRST]); b.studio = { titles: ['One'], cast: [] }; for (const m of more) add(b, m); return b; };
const add = (b, words) => authorEdit(b, 1, `${current(b).chapters[0]} ${words}`, 'The author');
const start = () => ({ id: 'a', at: 1, title: 'T', book: bookOf() });
const texts = books => [...books.all.values()].map(b => [current(b.book).chapters[0].replace(FIRST, '').trim(), !!b.copy]);
const saveIn = async (books, tab, book, rev) => { const told = place(books, tab, { title: 'T', at: 5, book }, rev); for (let i = 0; i < 8; i++) await null; placed(tab, told, rev); return told.clash; };
// Closing: the note is written, the database hears nothing.
const closeTab = (tab, book, rev) => { const note = JSON.parse(JSON.stringify(closingNote(tab, { title: 'T', at: 6, book }, rev))); tab.notes.push(note.id); tab.seen.add(rev); return note; };
const visit = (books, ...notes) => mend(books, [...books.all.values()].map(b => structuredClone(b)), notes);

test('a tab never replaces a version it has not seen', async () => {
  const books = shelfOf(start()), one = hold(start()), two = hold(start()), mine = bookOf('one'), other = bookOf('two');
  assert.equal(await saveIn(books, one, mine, 'r1'), false);
  assert.equal(await saveIn(books, two, other, 'r2'), true);
  assert.deepEqual(texts(books), [['one', false], ['two', true]]);
  add(other, 'longer'); add(mine, 'longer');
  assert.equal(await saveIn(books, two, other, 'r3'), false, 'The copy is a book of its own from then on');
  assert.equal(await saveIn(books, one, mine, 'r4'), false);
  assert.deepEqual(texts(books), [['one longer', false], ['two longer', true]]);
});
test('a tab still running the earlier studio, which writes no version, is noticed too', async () => {
  const books = shelfOf(start()), tab = hold(start()), mine = bookOf('mine');
  await saveIn(books, tab, mine, 'r1');
  books.put({ ...start(), at: 9 });
  assert.equal(await saveIn(books, tab, mine, 'r2'), true);
  assert.deepEqual(texts(books), [['', false], ['mine', true]]);
});
test('the last words of a closed tab go into the book, or beside it when the book moved on', async () => {
  const books = shelfOf(start()), tab = hold(start()), mine = bookOf('last words');
  mine.studio.titles = ['A new title'];
  const note = closeTab(tab, mine, 'r1');
  assert.equal(note.tail.events.length, 1); assert.deepEqual(Object.keys(note.tail.studio), ['titles'], 'Only what changed is written down');
  assert.deepEqual(visit(books, note).done, [note.id]);
  assert.deepEqual(texts(books), [['last words', false]]); assert.deepEqual(books.all.get('a').book.studio.titles, ['A new title']);
  assert.deepEqual(visit(books, note).done, [note.id], 'Two tabs may find the same note');
  assert.equal(books.all.size, 1);

  const late = hold(books.all.get('a')), text = structuredClone(books.all.get('a').book), faster = hold(books.all.get('a')), theirs = structuredClone(text);
  add(text, 'and more'); const second = closeTab(late, text, 'r2');
  add(theirs, 'other tab'); await saveIn(books, faster, theirs, 'r3');
  visit(books, second); visit(books, second);
  assert.deepEqual(texts(books), [['last words other tab', false], ['last words and more', true]]);
});
test('a closing note is skipped when a later save of that tab holds it', async () => {
  const books = shelfOf(start()), tab = hold(start()), mine = bookOf('one'), note = closeTab(tab, mine, 'r1');
  add(mine, 'two'); await saveIn(books, tab, mine, 'r2');
  assert.deepEqual(visit(books, note).done, [note.id]);
  assert.deepEqual(texts(books), [['one two', false]]);
});
test('a save that waits in line does not claim words typed after it', async () => {
  const idea = text => ({ title: 'T', at: 5, path: { idea: text } }), first = { id: 'a', ...idea('start') }, books = shelfOf(first), tab = hold(first);
  const told = place(books, tab, idea('earlier'), 'r1'); // Still waiting for its turn.
  const note = JSON.parse(JSON.stringify(closingNote(tab, idea('earlier and later'), 'r2'))); tab.seen.add('r2');
  for (let i = 0; i < 8; i++) await null;
  assert.equal(told.clash, false); assert.equal(books.all.get('a').path.idea, 'earlier');
  assert.deepEqual(visit(books, note).done, [note.id]);
  assert.deepEqual([...books.all.values()].map(b => b.path.idea), ['earlier and later']);
});
test('a save that waits for the database to open does not claim a note written meanwhile', async () => {
  const idea = text => ({ title: 'T', at: 5, path: { idea: text } }), first = { id: 'a', ...idea('start') }, books = shelfOf(first), tab = hold(first);
  const mine = claim(tab, 'r1'); // The save has begun and the database is still opening.
  const note = JSON.parse(JSON.stringify(closingNote(tab, idea('earlier and later'), 'r2'))); tab.notes.push(note.id); tab.seen.add('r2');
  const told = place(books, tab, idea('earlier'), 'r1', mine);
  for (let i = 0; i < 8; i++) await null;
  placed(tab, told, 'r1');
  assert.deepEqual(told.notes, [], 'The older save does not drop the newer note');
  visit(books, note);
  assert.deepEqual([...books.all.values()].map(b => b.path.idea), ['earlier and later']);
});
test('a save that waited does not replace later words another tab has already put back', async () => {
  const idea = text => ({ title: 'T', at: 5, path: { idea: text } }), first = { id: 'a', ...idea('start') }, books = shelfOf(first), tab = hold(first);
  const mine = claim(tab, 'r1');
  const note = JSON.parse(JSON.stringify(closingNote(tab, idea('earlier and later'), 'r2'))); tab.notes.push(note.id); tab.seen.add('r2');
  visit(books, note); // Another tab opens the shelf first.
  const told = place(books, tab, idea('earlier'), 'r1', mine);
  for (let i = 0; i < 8; i++) await null;
  placed(tab, told, 'r1');
  assert.equal(told.clash, false);
  assert.deepEqual([...books.all.values()].map(b => b.path.idea), ['earlier and later']);
  place(books, tab, idea('earlier and later still'), 'r3');
  for (let i = 0; i < 8; i++) await null;
  assert.deepEqual([...books.all.values()].map(b => b.path.idea), ['earlier and later still'], 'The tab goes on in the same book');
});
test('a closing note that does not fit the stored book changes nothing and is kept', async () => {
  const books = shelfOf(start()), tab = hold(start()), mine = bookOf('one');
  await saveIn(books, tab, mine, 'r1'); add(mine, 'two'); const note = closeTab(tab, mine, 'r2');
  books.put({ ...start(), at: 9 });
  assert.deepEqual(visit(books, note).done, []); assert.deepEqual(texts(books), [['', false]]);
});
test('last words come back when the book itself was removed in another tab', () => {
  const books = shelfOf(), mine = bookOf('last words'), note = closeTab(hold(start()), mine, 'r1');
  assert.deepEqual(visit(books, note).done, [], 'A small note without its book is kept');
  assert.deepEqual(visit(books, { ...note, item: { ...note.item, book: mine } }).done, [note.id]);
  assert.deepEqual(texts(books), [['last words', false]]);
});
test('a recovered copy that somebody worked in is never replaced or removed by the tab it came from', async () => {
  for (const gone of [false, true]) {
    const books = shelfOf(start()), tab = hold(start()), mine = bookOf('mine'), note = closeTab(tab, mine, 'r1');
    books.put({ id: 'a', at: 6, rev: 'other', title: 'T', book: bookOf('another tab') });
    const copy = visit(books, note).list.find(b => b.copy);
    books.put({ ...copy, rev: 'r9', book: bookOf('mine', 'worked on elsewhere') });
    if (gone) books.delete('a');
    add(mine, 'longer'); await saveIn(books, tab, mine, 'r2');
    assert.deepEqual(texts(books).map(t => t[0]).sort(), gone ? ['mine longer', 'mine worked on elsewhere'] : ['another tab', 'mine longer', 'mine worked on elsewhere']);
  }
});
test('saves that overlap in a tab that lost the race make one copy', async () => {
  const books = shelfOf(start()), tab = hold(start()), mine = bookOf('mine');
  books.put({ id: 'a', at: 6, rev: 'other', title: 'T', book: bookOf('another tab') });
  const first = saveIn(books, tab, mine, 'r1'); add(mine, 'longer');
  await Promise.all([first, saveIn(books, tab, mine, 'r2')]);
  assert.deepEqual(texts(books), [['another tab', false], ['mine longer', true]]);
  assert.equal(await saveIn(books, tab, mine, 'r3'), false);
});
test('a long title is kept whole, typed or imported', async () => {
  const long = 'Left Munich at 8:35 P.M., on 1st May, arriving at Vienna early next morning; should have arrived at 6:46, but train was an hour late. Buda-Pesth seems a wonderful place, from the glimpse which I got of it from the train.';
  assert.equal(splitChapters(`# ${long}\n\nThe text.\n\n# Two\n\nMore.`)[0].title, long.slice(0, -1));
  // The page itself needs a browser, so its own lines run here against stand-in fields.
  const source = fs.readFileSync(new URL('../studio/app.js', import.meta.url), 'utf8').split('\n'), line = start => source.find(l => l.startsWith(start));
  const fields = { title: { value: long }, heading: { textContent: long, addEventListener(kind, act) { this[kind] = act; } } }, s = { cover: {}, titles: ['One'] };
  const name = new Function('$', 'studio', 'book', 'document', 'save', 'at', `${line('const bookTitle')}\n${line('const fileName')}\n${line("$('title').oninput")}\n${line("$('heading').addEventListener('input'")}\nreturn fileName;`)(
    id => fields[id], () => s, { title: 'Old', studio: s }, {}, () => {}, 1);
  fields.title.oninput(); fields.heading.input();
  assert.equal(s.cover.title, long);
  assert.equal(s.titles[0], long);
  const opened = cleanStudio(s, 1); // Every book passes through here when it opens again.
  assert.equal(opened.cover.title, long);
  assert.equal(opened.titles[0], long);
  assert.ok(name().length <= 80, 'a file name must stay short enough to save');
  assert.doesNotMatch(line("  const parts = await readFile(file.name") || source.find(l => l.includes('await readFile(file.name')), /\.slice\(0, 60\);/);
});

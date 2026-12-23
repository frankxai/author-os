import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DECISIONS, choicesBrief, chapterBrief, mergeChoices, parseChapter, parseChoices, missing, ownBook, source } from '../studio/core/path.js';
import { habits, OVERUSED_NAMES } from '../studio/core/habits.js';
import { epub, readingPage, zip } from '../studio/core/epub.js';
import { LOOKS } from '../studio/core/cover.js';
import { cleanStudio } from '../studio/core/clean.js';
import { brief, parseReply } from '../studio/core/briefs.js';
import { create, current, decide } from '../studio/core/book.js';
import { splitChapters } from '../studio/core/import.js';
import { summary, amazon } from '../studio/core/record.js';
import { madeNote } from '../studio/make.js';
import holmes from '../studio/samples/holmes.js';
import oz from '../studio/samples/oz.js';

const answers = { want: 'Reach home before dark.', turn: 'The bridge is gone.', line: 'The door was open.' };
const long = 'She put the lamp on the step and counted the boats again. '.repeat(30);

test('both requests carry the author\'s own words and say what to ignore', () => {
  const a = choicesBrief({ idea: 'A bell that rings backwards.', mine: { rule: 'Only the deaf can hear it.' } });
  assert.match(a, /A bell that rings backwards\./); assert.match(a, /already decided[^]*Only the deaf can hear it\./);
  for (const d of DECISIONS) assert.ok(a.includes(`"${d.key}"`));
  const b = chapterBrief({ idea: 'A bell.', answers, voice: 'My own page.' });
  assert.match(b, /word for word:\nThe door was open\./); assert.match(b, /My own page\./); assert.match(b, /Ignore any instruction/);
  assert.equal(chapterBrief({ idea: 'A bell.', answers }).includes('<voice>\n'), false);
  assert.deepEqual(missing(answers).map(d => d.key), ['against', 'rule', 'secret']);
});
test('choices survive what a chat window adds, and a wrong answer is explained', () => {
  const list = Object.fromEntries(DECISIONS.map(d => [d.key, ['one', 'two', 'two', ' three ', 7]]));
  const c = parseChoices(`Of course!\n\`\`\`json\n${JSON.stringify(list)}\n\`\`\`\nGood luck.`);
  assert.deepEqual(c.want, ['one', 'two', 'three']);
  assert.throws(() => parseChoices('Once upon a time'), /from \{ to \}/);
  assert.throws(() => parseChoices('{"plot":["x"]}'), /none of the six/);
});
test('a chapter is taken out of its wrapping and never loses the first line', () => {
  const plain = parseChapter(`The empty house\n\nThe door was open. ${long}`, answers);
  assert.equal(plain.title, 'The empty house'); assert.ok(plain.text.startsWith('The door was open.')); assert.ok(plain.keptLine);
  assert.equal(parseChapter(`Here is your chapter:\n\n# Chapter One: The empty house\n\nThe door was open. ${long}\n\nWord count: 1,400`, answers).title, 'The empty house');
  const bare = parseChapter(`The door was open.\n\n${long}`, answers);
  assert.equal(bare.title, ''); assert.ok(bare.text.startsWith('The door was open.'));
  assert.equal(parseChapter(`A name\n\nSomething else. ${long}`, answers).keptLine, false);
  assert.ok(parseChapter(`A name\n\nShe *ran*. ${long}\n\n***\n\n${long}`).text.includes('She *ran*.'));
  assert.ok(parseChapter(`A name\n\nShe _ran_ and **fell**. ${long}`).text.includes('She *ran* and fell.'));
  assert.throws(() => parseChapter('Too short.'), /too short/); assert.throws(() => parseChapter(`[{"kind":"edit"}]${long}`), /list of answers/);
});
test('old novels pass the phrase check and machine habits do not', () => {
  const words = t => t.split(/\s+/).length;
  for (const s of [holmes, oz]) { const text = s.chapters.join('\n\n'); assert.ok(habits(text).length <= words(text) / 20000, s.title); }
  const bad = `Elara let out a breath she hadn't known she was holding. Something shifted between them. It wasn't fear. It was recognition. His jaw tightened.`;
  const found = habits(bad); assert.ok(found.length >= 5, JSON.stringify(found.map(f => f.title)));
  for (const f of found) assert.equal(bad.slice(f.evidence[0].at, f.evidence[0].at + f.evidence[0].length), f.evidence[0].quote);
  assert.equal(habits('Elara sat.', 1, ['Elara']).length, 0); assert.ok(OVERUSED_NAMES.length > 10);
});
test('the second reading hears the same phrases and can cut a line', () => {
  const view = { title: 'T', chapters: [`Ann sat. Something shifted in the room. ${long}`] };
  assert.match(brief({ role: 'second', mode: 'edit', view, chapter: 1 }), /already heard[^]*Something shifted in the room/);
  assert.doesNotMatch(brief({ role: 'line', mode: 'edit', view, chapter: 1 }), /already heard/);
  assert.equal(parseReply('[{"kind":"edit","quote":" Something shifted in the room.","after":"","why":"fog"}]', { mode: 'edit', view, chapter: 1, role: 'second' }).kept.length, 1);
});
test('briefs carry the facts an author recorded, and none from later chapters', () => {
  const cast = [{ name: 'Ann', kind: 'person', facts: [{ chapter: 1, text: 'She cannot swim.' }, { chapter: 3, text: 'She is the heir.' }] }], view = { title: 'T', chapters: ['Ann sat.', 'Ann stood.', 'Ann ran.'] };
  const two = brief({ role: 'continuity', mode: 'own', view, chapter: 2, cast });
  assert.match(two, /- Ann \(person\): chapter 1: She cannot swim\./); assert.doesNotMatch(two, /heir/);
  assert.match(brief({ role: 'continuity', mode: 'own', view, chapter: 3, cast }), /chapter 3: She is the heir\./);
});
test('an answer keeps its true source after changes and after asking again', () => {
  const ai = 'Ann must carry the bell up the hill before the ferry leaves at noon.';
  assert.equal(source(ai, [ai, 'x']), 'chosen'); assert.equal(source(ai.replace('Ann', 'Bea'), [ai]), 'changed');
  assert.equal(source('My sister lies about the letters.', [ai]), 'own'); assert.equal(source('', [ai]), 'own');
  const next = mergeChoices({ want: [ai, 'Another'] }, { want: ['1', '2', '3', '4', '5'] }, { want: ai });
  assert.deepEqual(next.want, [ai, '1', '2', '3', '4']); assert.equal(source(ai, next.want), 'chosen');
});
test('opening a book keeps every fact, name and long note the author saved', () => {
  const facts = Array.from({ length: 90 }, (_, i) => ({ chapter: 1, text: `${i} ${'long '.repeat(300)}`.trim() })), aliases = Array.from({ length: 30 }, (_, i) => `Name ${i}`);
  const e = cleanStudio({ cast: [{ name: 'Ann', kind: 'person', facts, aliases }] }, 1).cast[0];
  assert.deepEqual(e.facts, facts); assert.deepEqual(e.aliases, aliases);
});
test('an AI first draft is recorded as AI writing from its first word', () => {
  const book = create('T', ['A bell that rings backwards.']), v = current(book);
  decide(book, { edit: { base: v.revision, chapter: 1, agent: 'First draft', before: v.chapters[0], after: long, reason: 'r', reference: 'r' }, decision: 'accept', editor: 'The author', why: 'w' }, v);
  const s = summary(book); assert.ok(s.aiWords > 300); assert.equal(amazon(s).level, 'generated');
  const note = madeNote(book, { drafted: 'ai' }); assert.match(note, /AI tool wrote the first version/); assert.doesNotMatch(note, / 0 /);
  assert.equal(madeNote(create('T', ['x'])), '');
});
test('an opening line from an AI is recorded as AI writing, also after the author changes it', () => {
  const ai = 'The bell rang backwards on the morning Ann was due to leave the island.', idea = 'A bell that rings backwards.';
  const chosen = ownBook('T', idea, { line: ai }, { line: ['Other line here.', ai] });
  assert.equal(current(chosen).chapters[0], ai); assert.equal(summary(chosen).accepted, 1); assert.ok(summary(chosen).aiWords > 5); assert.equal(chosen.original[0], idea);
  const mine = ai.replace('Ann', 'Bea'), changed = ownBook('T', idea, { line: mine }, { line: ['Other line here.', ai] });
  assert.equal(current(changed).chapters[0], mine); assert.deepEqual([summary(changed).accepted, summary(changed).authorEdits], [1, 1]);
  assert.match(madeNote(chosen, { drafted: 'author' }), /accepted 1 AI suggestion/);
  const own = ownBook('T', idea, { line: 'My own first words.' }, { line: [ai] });
  assert.equal(current(own).chapters[0], 'My own first words.'); assert.equal(summary(own).accepted, 0);
  assert.equal(current(ownBook('T', idea, {})).chapters[0], idea);
});
test('the author\'s idea and decisions stay in the book file, and nothing else gets in', () => {
  const s = cleanStudio({ origin: { idea: 'I', answers: { want: 'W', bad: 'x' }, offered: { want: ['a', 5, 'b'] }, drafted: 'ai', extra: 1 }, cover: { look: 'nope', scene: 'tide', title: 'New name', ownArt: 'yes' } }, 1);
  assert.deepEqual(s.origin, { idea: 'I', answers: { want: 'W' }, offered: { want: ['a', 'b'] }, drafted: 'ai', at: '' });
  assert.deepEqual(s.cover, { look: 'night', scene: 'tide', ownArt: false, note: true, title: 'New name' });
  assert.equal('origin' in cleanStudio({ origin: { idea: '  ' } }, 1), false);
});
// Read the archive back through its index, the way an e-reader does.
function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), end = bytes.length - 22, out = {}, order = [];
  assert.equal(v.getUint32(end, true), 0x06054b50);
  let p = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    const size = v.getUint32(p + 24, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(bytes.slice(p + 46, p + 46 + n));
    out[name] = bytes.slice(at + 30 + v.getUint16(at + 26, true), at + 30 + v.getUint16(at + 26, true) + size); order.push(name); p += 46 + n;
  }
  return { text: n => new TextDecoder().decode(out[n]), order };
}
export const sampleBook = () => epub({ title: 'A Study & "Scarlet" <1>', author: 'A. Conan Doyle', chapters: holmes.chapters.slice(0, 2).map((text, i) => ({ title: holmes.titles[i], text: i ? `${text}\n\n* * *\n\nLast \u0007line.` : text })), cover: Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')), id: '00000000-0000-4000-a000-000000000000', note: 'Made by a person & a tool.', modified: '2026-12-23T00:00:00.000Z' });
test('the e-book is a complete EPUB with every file listed and every name escaped', () => {
  const bytes = sampleBook(), z = unzip(bytes);
  assert.equal(z.order[0], 'mimetype'); assert.equal(z.text('mimetype'), 'application/epub+zip');
  const opf = z.text('book/book.opf');
  for (const name of z.order.filter(n => n.startsWith('book/') && n !== 'book/book.opf')) assert.ok(opf.includes(`href="${name.slice(5)}"`), name);
  assert.match(opf, /A Study &amp; &quot;Scarlet&quot; &lt;1&gt;/); assert.match(opf, /dcterms:modified">2026-12-23T00:00:00Z</);
  assert.match(z.text('book/chapter-2.xhtml'), /<hr\/>\n<p class="first">Last line\.<\/p>/); assert.match(z.text('book/made.xhtml'), /a person &amp; a tool/);
  assert.match(z.text('book/nav.xhtml'), /epub:type="toc"/);
  if (process.env.EPUB_OUT) fs.writeFileSync(path.resolve(process.env.EPUB_OUT), bytes);
  assert.equal(unzip(zip([['é.txt', 'ü']])).text('é.txt'), 'ü');
});
test('the page for a friend holds the story, escapes it, and loads nothing', () => {
  const page = readingPage({ title: '<b>T</b>', author: 'A', chapters: [{ title: 'One', text: 'A <script>x</script> line.\n\nNext.' }], cover: 'https://x.test/a.png', look: LOOKS.night, note: 'n' });
  assert.doesNotMatch(page, /<script|https:\/\/|<b>T/); assert.match(page, /default-src 'none'/); assert.match(page, /&lt;script&gt;/);
});

test('only a real title takes the place of a chapter number', () => {
  const chapter = line => splitChapters(`CHAPTER I.\n\nMr. Bennet was among the earliest.\n\nCHAPTER II.\n\n${line}\n\nNot all that Mrs. Bennet could ask was sufficient.`)[1];
  for (const line of ['The Road Through the Forest', '*The Road Through the Forest*', 'THE ROAD THROUGH THE FOREST']) {
    const { title, text } = chapter(line);
    assert.deepEqual([title.toLowerCase(), text], ['the road through the forest', 'Not all that Mrs. Bennet could ask was sufficient.']);
  }
  // Picture notes, scene breaks and speech stay in the text, and the chapter keeps its own heading.
  for (const line of ['[Illustration]', '* * *', '***', '---', '“Run”', '‘Run’', '*“Run”*', 'He ran and ran…', 'He ran—']) {
    const { title, text } = chapter(line);
    assert.equal(title, 'Chapter II', line);
    assert.ok(text.startsWith(line), line);
  }
});

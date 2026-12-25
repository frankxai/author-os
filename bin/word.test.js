import assert from 'node:assert/strict';
import test from 'node:test';
import { emphasise, hasItalics, plain, span } from '../studio/core/emphasis.js';
import { readFile, splitChapters, titlePage, wordXmlToText } from '../studio/core/import.js';
import { docx, notes } from '../studio/core/word.js';
import { epub } from '../studio/core/epub.js';
import { cleanStudio } from '../studio/core/clean.js';
import { examine, scan } from '../studio/core/continuity.js';
import holmes from '../studio/samples/holmes.js';

// The files are stored without compression, so each part can be read back directly.
function part(bytes, name) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), read = (from, n) => new TextDecoder().decode(bytes.subarray(from, from + n));
  for (let p = 0; v.getUint32(p, true) === 0x04034b50;) {
    const size = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true);
    if (read(p + 30, n) === name) return read(p + 30 + n, size);
    p += 30 + n + size;
  }
  return null;
}
const r = (text, props = '') => `<w:r>${props && `<w:rPr>${props}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (...runs) => `<w:p>${runs.join('')}</w:p>`;

test('italics in a Word file become marks, and nothing else does', () => {
  const text = wordXmlToText([
    p(r('She read '), r('The ', '<w:i/>'), r('Times', '<w:i/><w:b/>'), r(' twice.')),
    p(r('Not '), r('this', '<w:i w:val="0"/>'), r(' one, '), r('but this', '<w:rStyle w:val="Emphasis"/>'), r('.')),
    p(r('un'), r('believ', '<w:i/>'), r('able')),
    p(r('* * *', '<w:i/>')),
    p(r('Chapter Two', '<w:i/>')),
    '<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs><w:rPr><w:i/></w:rPr></w:pPr>' + r('Plain.') + '</w:p>'
  ].join(''));
  assert.deepEqual(text.split('\n\n'), ['She read *The Times* twice.', 'Not this one, *but this*.', 'unbelievable', '* * *', 'Chapter Two', 'Plain.']);
  assert.equal(splitChapters(text)[1].title, 'Chapter Two');
});
test('marks never hide a name from the check, and a finding still points at the page', () => {
  assert.equal(plain('*Mara* said *no way*.').length, '*Mara* said *no way*.'.length);
  assert.ok(!hasItalics('* * *') && !hasItalics('***') && !hasItalics('2 * 3 * 4') && hasItalics('*a*'));
  const names = 'Mara set the table. Mara called Tobin. Tobin sat down by the fire. Tobin laughed.\n\n';
  const book = [`${names}*Tobin* died in the night.`, 'Tobin *walked* into the kitchen. Tobin took the bread.'];
  const found = examine(book, scan(book)).filter(f => f.kind === 'gone');
  assert.equal(found.length, 1);
  for (const e of found[0].evidence) assert.ok(span(book[e.chapter - 1], e.quote, e.at));
  // An italic name with a plain ending is still the same name.
  const eyes = ['*Mara*’s blue eyes met Tobin’s gaze.', '*Mara*’s brown eyes met Tobin’s gaze.'].map(s => names + s);
  const look = examine(eyes, scan(eyes)).filter(f => f.kind === 'trait');
  assert.equal(look.length, 1);
  const e = look[0].evidence[1], at = span(eyes[1], e.quote, e.at);
  assert.equal(eyes[1].slice(at.from, at.to), 'Mara*’s brown eyes met Tobin’s gaze.');
});
test('a sentence that appears twice gets its comment where the check found it', () => {
  const names = 'Mara set the table. Mara called Tobin. Tobin sat down by the fire. Tobin laughed.\n\nTobin died in the night.';
  const later = 'Mara remembered the old days. Tobin walked into the kitchen.\n\nTobin walked into the kitchen.';
  const book = [names, later], found = examine(book, scan(book)).filter(f => f.kind === 'gone'), [note] = notes(found, book, ['One', 'Two']).filter(n => n.chapter === 2);
  assert.equal(note.from, later.lastIndexOf('Tobin'));
});
test('a Word file carries italics, headings and one comment for each passage', () => {
  const chapters = holmes.chapters, titles = holmes.titles, found = examine(chapters, holmes.cast), comments = notes(found, chapters, titles);
  assert.equal(found.length, 1); assert.equal(comments.length, 2);
  assert.ok(comments[0].lines[1].startsWith('The Sign of the Four')); assert.ok(comments[1].lines[1].startsWith('A Study in Scarlet'));
  const file = docx({ title: 'Holmes & <Watson>', author: 'A. Conan Doyle', chapters: chapters.map((text, i) => ({ title: titles[i], text })), comments });
  const body = part(file, 'word/document.xml'), margin = part(file, 'word/comments.xml');
  assert.ok(body.includes('Holmes &amp; &lt;Watson&gt;'));
  assert.equal(body.split('w:val="Heading1"').length - 1, chapters.length);
  for (const mark of ['commentRangeStart', 'commentRangeEnd', 'commentReference ']) assert.equal(body.split(`<w:${mark}`).length - 1, 2, mark);
  assert.equal(margin.split('<w:comment ').length - 1, 2);
  const marked = /<w:commentRangeStart w:id="0"\/>([\s\S]*?)<w:commentRangeEnd w:id="0"\/>/.exec(body)[1];
  assert.match(marked.replace(/<[^>]+>/g, ''), /^There I was struck on the shoulder/);
  assert.equal(part(docx({ title: 'T', chapters: [{ title: 'One', text: 'Text.' }] }), 'word/comments.xml'), null);
});
test('a book that leaves as Word comes back the same', () => {
  const text = 'She said *no* and *then left*.\n\nThe road goes on,\n*the road* goes by.\n\n* * *\n\n“*Now*,” he said. 5 < 6 & 7 > 6.\n\nThe last *line*';
  const comments = [{ chapter: 1, from: text.indexOf('*no*'), to: text.indexOf('left') + 5, lines: ['Across marks.'] }, { chapter: 1, from: 0, to: 8, lines: ['At the start.'] }];
  for (const list of [[], comments]) {
    const file = docx({ title: 'T', chapters: [{ title: 'The door', text }, { title: 'After', text: 'End.' }], comments: list });
    const back = splitChapters(wordXmlToText(part(file, 'word/document.xml')));
    assert.deepEqual(back.slice(-2), [{ title: 'The door', text }, { title: 'After', text: 'End.' }]);
  }
});
test('a title page becomes the title and the author, and longer front matter stays', async () => {
  const one = docx({ title: 'The Gate', author: 'Ann Lee', chapters: [{ title: 'Start', text: 'She ran.' }] });
  const back = await readFile('x.docx', one.buffer);
  assert.deepEqual([back.book, back.author, back.length, back[0].title], ['The Gate', 'Ann Lee', 1, 'Start']);
  const page = (style, text) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${r(text)}</w:p>`, under = line => titlePage(page('Title', 'The Gate') + line + page('Heading1', 'Start') + p(r('She ran.')));
  for (const line of [p(r('Nobody came back.')), page('Subtitle', 'A novel'), p(r('For my mother'))]) {
    const kept = under(line);
    assert.deepEqual([kept.book, kept.author, kept.length], ['The Gate', undefined, 2]);
  }
  assert.deepEqual([under(p(r('by Ann Lee'))).author, under(p(r('by Ann Lee'))).length], ['Ann Lee', 1]);
});
test('the e-book shows italics and leaves out what the author unticks', () => {
  assert.equal(emphasise('a *b c* d * e'), 'a <em>b c</em> d * e');
  const file = epub({ title: 'T', chapters: [{ title: 'One', text: 'She *ran*.' }], id: '00000000-0000-4000-a000-000000000000', modified: '2026-12-23T00:00:00.000Z' });
  assert.ok(part(file, 'book/chapter-1.xhtml').includes('She <em>ran</em>.'));
  assert.deepEqual(cleanStudio({ skip: [1, '1', 9, 'x'] }, 3).skip, [1]);
  assert.equal('skip' in cleanStudio({ skip: [1, 2] }, 2), false);
});
test('comments keep their place in any mix of italics, scene breaks and stray asterisks', () => {
  let seed = 7;
  const random = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n;
  const bits = ['Mara', '*Mara*', '*Mara*’s', '*a b*', '“*No*,”', 'ran', '* * *', '2 * 3', '***', '*half', 'end.', '\n\n', '\n', 'x*y*z', '*a long run of words*'];
  for (let n = 0; n < 3000; n++) {
    const text = `Start ${Array.from({ length: 3 + random(14) }, () => bits[random(bits.length)]).join(' ')} stop.`, flat = plain(text);
    assert.equal(flat.length, text.length);
    const cut = () => { const a = random(flat.length - 2), raw = flat.slice(a, a + 1 + random(flat.length - a - 1)); return { quote: raw.trim(), at: a + raw.length - raw.trimStart().length }; };
    const places = [cut(), cut(), cut()].filter(c => c.quote && !c.quote.endsWith('...')).map(c => ({ ...c, ...span(text, c.quote, c.at) }));
    for (const p of places) assert.ok(p.from >= 0 && p.to > p.from && p.to <= text.length, JSON.stringify([text, p]));
    if (n % 10) continue;
    const doc = new TextDecoder().decode(docx({ title: 'T', chapters: [{ title: 'One', text }], comments: places.map(p => ({ chapter: 1, from: p.from, to: p.to, lines: ['x'] })) }));
    places.forEach((_, id) => {
      const spots = ['commentRangeStart', 'commentRangeEnd', 'commentReference'].map(tag => doc.split(`<w:${tag} w:id="${id}"/>`));
      assert.deepEqual(spots.map(s => s.length), [2, 2, 2]);
      assert.ok(spots[0][0].length < spots[1][0].length && spots[1][0].length < spots[2][0].length);
    });
  }
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { book, open, state } from './book.js';
import { desk } from './desk.js';
import { answer } from './mcp.js';
import { addChapter, create, current, decide, authorEdit } from '../studio/core/book.js';
import { claimId, scanClaims, sentences } from '../studio/core/claims.js';
import { chapterHtml } from '../studio/core/markdown.js';
import { amazon, summary } from '../studio/core/record.js';
import { judge } from '../plugin/hooks/guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ONE = '# One\n\nI counted 40 percent fewer night calls.[^1]\n\nThe kitchen was quiet.\n\n[^1]: Ward log, 2024, p. 12.\n';
const TWO = '# Two\n\nThe bread was still warm when they came back.\n';
function setup(t, lane, texts = [ONE, TWO]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'author-os-book-')), dir = path.join(root, 'b');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const from = texts.map((x, i) => { const p = path.join(root, `0${i + 1}.md`); fs.writeFileSync(p, x); return p; });
  const run = (...a) => JSON.parse(book([...a, '--json']));
  run('start', dir, '--title', 'Bread', '--lane', lane, '--editor', 'Ana', ...from);
  return { root, dir, run, file: n => path.join(dir, 'manuscript', `0${n}.md`) };
}

test('a lane is part of the first hash: it cannot be edited, dropped or switched', t => {
  const { dir, run } = setup(t, 'house');
  const file = path.join(dir, 'book.json'), saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.throws(() => current({ ...saved, lane: 'author' }), /outside the desk/);
  const { lane, ...without } = saved;
  assert.throws(() => current(without), /Invalid book/);
  assert.throws(() => current({ ...without, format: 1 }), /outside the desk/);
  assert.throws(() => run('start', dir, '--title', 'Bread', '--lane', 'author', '--editor', 'Ana'), /cannot be changed/);
  const record = path.join(dir, 'record.jsonl');
  fs.writeFileSync(record, fs.readFileSync(record, 'utf8').replace('"house"', '"author"'));
  assert.throws(() => state(dir), /changed by hand/);
});

test('books without a lane keep the hash they always had', () => {
  const b = create('T', ['One.']);
  assert.equal(b.format, 1); assert.equal('lane' in b, false); assert.equal('lane' in current(b), false);
});

test('no route brings AI words into an author-lane book', async t => {
  const { root, dir } = setup(t, 'author'), file = path.join(dir, 'book.json'), view = open(dir).view;
  const edit = { base: view.revision, chapter: 2, agent: 'voice', before: 'still warm', after: 'steaming', reason: 'r', reference: 'c' };
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.throws(() => decide(structuredClone(b), { edit, decision: 'accept', editor: 'Ana', why: 'ok' }), /author lane/);
  assert.throws(() => decide(structuredClone(b), { edit: { ...edit, chapter: 3, before: '', after: 'New.' }, decision: 'add', editor: 'Ana', why: 'ok' }), /author lane/);
  decide(structuredClone(b), { edit, decision: 'reject', editor: 'Ana', why: 'no' }); // Declining is always possible.
  authorEdit(structuredClone(b), 2, TWO.replace('warm', 'hot'), 'Ana');
  const p = path.join(root, 'p.json'); fs.writeFileSync(p, JSON.stringify(edit));
  assert.throws(() => desk(['accept', file, p, desk(['check', file, p]).ticket, 'Ana', 'ok']), /author lane/);
  // The studio setting inside the file cannot open the door either.
  fs.writeFileSync(file, JSON.stringify({ ...b, studio: { mode: 'draft' } }));
  const { result } = await answer(file, { id: 1, method: 'tools/call', params: { name: 'suggest', arguments: { chapter: 2, kind: 'edit', quote: 'still warm', after: 'steaming', why: 'w' } } });
  assert.equal(result.isError, true); assert.match(result.content[0].text, /may ask questions/);
});

test('sync records who wrote what, and only the editor can add to an author book', t => {
  const a = setup(t, 'author');
  fs.writeFileSync(a.file(2), TWO.replace('warm', 'hot'));
  assert.equal(state(a.dir).next.key, 'sync');
  assert.throws(() => a.run('sync', a.dir, '--by', 'drafter'), /only Ana's own writing/);
  assert.deepEqual(a.run('sync', a.dir, '--by', 'Ana').changed, [2]);
  assert.equal(amazon(summary(open(a.dir).book)).level, 'assisted');
  assert.deepEqual(a.run('sync', a.dir, '--by', 'Ana').changed, []);
  fs.rmSync(a.file(2));
  assert.throws(() => a.run('sync', a.dir, '--by', 'Ana'), /missing/);
  const h = setup(t, 'house', []);
  fs.writeFileSync(h.file(1), ONE); fs.writeFileSync(h.file(2), TWO);
  assert.deepEqual(h.run('sync', h.dir, '--by', 'drafter').changed, [1, 2]);
  assert.equal(open(h.dir).view.chapters.length, 2);
  assert.equal(amazon(summary(open(h.dir).book)).level, 'generated');
});

test('the scan finds what must be defended and leaves ordinary sentences alone', () => {
  const kinds = (s, o) => scanClaims([s], o).flatMap(c => c.kinds);
  for (const [text, kind] of [['It was almost seventy-three times better.', 'number'], ['Sales fell by $4.', 'number'], ['Orders of magnitude matter: it is an order of magnitude longer.', 'number'], ['Researchers saw no change.', 'study'], ['During flow, prefrontal control loosens.', 'study'], ['She wrote: *the lamp does not light itself*.', 'quote'], ['> Be here.\n>\n> — A. Poet, trans. B. Other', 'licence'], ['He said it. [TK: the room]', 'mark'], ['This proves it.', 'overclaim'], ['See this.[^9]', 'note'], ['## Elevation notes\n\nx', 'working'], ['<!-- TK-RECEIPT: date -->', 'mark']])
    assert.ok(kinds(text).includes(kind), `${text} -> ${kinds(text)}`);
  assert.deepEqual(kinds('The kitchen was quiet. Nobody spoke, and the light moved.'), []);
  assert.deepEqual(kinds('```\n40 percent\n```\n\nThen rain.'), []);
  assert.deepEqual(kinds('I sat down and cried.'), []);
  assert.deepEqual(kinds('I sat down and cried.', { lived: true }), ['lived']);
  assert.equal(sentences('Yue et al. ran it. Dr. Kim agreed.[^1] Then J. Smith left.').length, 3);
  const same = 'the quiet machine was humming under every floor of the house';
  assert.equal(scanClaims([`At night ${same}.`, `By day ${same}!`]).find(c => c.kinds[0] === 'repeat').also, 1);
});

test('a claim is settled by a source, reopens when the sentence changes, and private scenes wait for the author', t => {
  const { dir, run, file } = setup(t, 'house');
  const open_ = () => run('claims', dir, '--open'), number = open_().find(c => c.kinds.includes('number') && !c.kinds.includes('citation')), scene = open_().find(c => c.kinds.includes('lived'));
  assert.throws(() => run('rule', dir, number.id, 'verified', '--by', 'sources'), /needs a source/);
  run('rule', dir, number.id, 'verified', '--source', 'Ward log p. 12', '--basis', 'measured', '--interest', 'none known', '--by', 'sources');
  assert.ok(!open_().some(c => c.id === number.id));
  assert.throws(() => run('rule', dir, scene.id, 'verified', '--source', 'x', '--by', 'sources'), /private scene/);
  assert.throws(() => run('rule', dir, scene.id, 'own', '--by', 'sources'), /Only Ana/);
  run('rule', dir, scene.id, 'own', '--by', 'Ana');
  fs.writeFileSync(file(1), ONE.replace('40', '60')); run('sync', dir, '--by', 'line');
  assert.ok(open_().some(c => c.text.includes('60 percent') && c.kinds.includes('number')));
  run('flag', dir, '2', 'when they came back', '--why', 'Who are they?', '--by', 'reader');
  assert.equal(open_().filter(c => c.kinds[0] === 'flag').length, 1);
  const two = fs.readFileSync(file(2), 'utf8'), one = fs.readFileSync(file(1), 'utf8');
  fs.writeFileSync(file(2), two.replace('when they came back', 'later')); fs.writeFileSync(file(1), `${one}\n\nIt was dark when they\ncame back.\n`); run('sync', dir, '--by', 'line');
  assert.deepEqual(open_().filter(c => c.kinds[0] === 'flag').map(c => c.chapter), [1]); // moved and rewrapped, still open
  fs.writeFileSync(file(2), two); fs.writeFileSync(file(1), one); run('sync', dir, '--by', 'line');
  assert.throws(() => run('flag', dir, '2', 'not there', '--why', 'x', '--by', 'reader'), /exact words/);
});

test('a citation with a licence question needs "cleared"', t => {
  const { dir, run } = setup(t, 'house', ['# A\n\n> Be here.\n>\n> — A. Poet, trans. B. Other\n']), id = run('claims', dir)[0].id;
  run('rule', dir, id, 'verified', '--source', 'p. 3', '--by', 's');
  assert.equal(state(dir).blocking.length, 1);
  run('rule', dir, id, 'cleared', '--source', 'Public domain, 1901', '--by', 's');
  assert.equal(state(dir).blocking.length, 0);
});

test('house lane end to end: release waits for every step and is tied to one version', t => {
  const { root, dir, run, file } = setup(t, 'house');
  assert.throws(() => run('sign', dir, 'release', '--by', 'Ana'), /Not ready/);
  assert.throws(() => run('sign', dir, 'brief', '--by', 'agent'), /Only Ana/);
  run('sign', dir, 'brief', '--by', 'Ana'); run('sign', dir, 'edit', '--by', 'Ana');
  const early = run('build', dir, path.join(root, 'early.epub'));
  assert.equal(early.final, false);
  const rulings = run('claims', dir, '--open').map(c => c.kinds.includes('lived') ? { id: c.id, verdict: 'own' } : { id: c.id, verdict: 'verified', source: 'Ward log', basis: 'measured', interest: 'none known' }), list = path.join(root, 'r.json');
  fs.writeFileSync(list, JSON.stringify(rulings));
  assert.equal(run('rule', dir, list, '--by', 'Ana').open, 0);
  assert.equal(state(dir).next.key, 'credits'); assert.throws(() => run('sign', dir, 'release', '--by', 'Ana'), /credits/);
  run('made', dir, 'text', '--tool', 'A model', '--by', 'drafter'); run('made', dir, 'cover', '--tool', 'An image model', '--by', 'drafter'); run('made', dir, 'images', '--none', '--by', 'Ana');
  assert.throws(() => run('made', dir, 'translation', '--none', '--by', 'drafter'), /Only Ana/); run('made', dir, 'translation', '--none', '--by', 'Ana');
  assert.equal(state(dir).next.key, 'release');
  run('sign', dir, 'release', '--by', 'Ana');
  assert.equal(state(dir).next, null);
  const out = run('build', dir, path.join(root, 'final.epub'));
  assert.equal(out.final, true); assert.equal(out.amazon.level, 'generated');
  assert.deepEqual(out.amazon.answers, { text: 'Yes, with A model', cover: 'Yes, with An image model', images: 'No, there is none', translation: 'No, there is none' });
  fs.writeFileSync(file(2), TWO.replace('warm', 'hot')); run('sync', dir, '--by', 'line');
  assert.match(state(dir).next.todo, /changed after the release/);
});

test('author lane end to end: evidence, what only the author knows, and people who read it', t => {
  const { root, dir, run } = setup(t, 'author'), at = () => state(dir).next.key, note = path.join(root, 'talk.txt');
  fs.writeFileSync(note, 'I was there.');
  assert.equal(at(), 'find'); run('evidence', dir, note, '--kind', 'recording');
  for (const what of ['structure', 'draft']) { assert.equal(at(), what); run('sign', dir, what, '--by', 'Ana'); }
  run('only', dir, '1', 'The night I counted the calls', '--by', 'Ana');
  assert.match(state(dir).next.todo, /chapter 2/);
  run('only', dir, '2', 'Whose bread it was', '--by', 'Ana'); run('sign', dir, 'revision', '--by', 'Ana');
  assert.equal(at(), 'verify');
  for (const c of run('claims', dir, '--open')) run('rule', dir, c.id, 'verified', '--source', 'Ward log', '--basis', 'measured', '--interest', 'none known', '--by', 'sources');
  assert.equal(at(), 'judge');
  assert.throws(() => run('reader', dir, 'Claude', '--finished'), /not a reader report/);
  for (let i = 1; i <= 12; i++) run('reader', dir, `Reader ${i}`, ...(i <= 8 ? ['--finished'] : ['--stopped', '1']), ...(i <= 3 ? ['--passed-on'] : []));
  assert.equal(at(), 'credits'); assert.throws(() => run('made', dir, 'text', '--tool', 'x', '--by', 'Ana'), /ledger answers/);
  run('made', dir, 'cover', '--tool', 'An image model', '--by', 'Ana'); for (const p of ['images', 'translation']) run('made', dir, p, '--none', '--by', 'Ana');
  assert.equal(at(), 'release'); assert.equal(state(dir).declaration.answers.text, 'No'); assert.match(state(dir).declaration.answers.cover, /^Yes/);
  run('sign', dir, 'release', '--by', 'Ana');
  assert.equal(state(dir).next, null); assert.equal(state(dir).declaration.level, 'assisted');
});

test('list shows every book and survives a damaged one', t => {
  const { root, dir } = setup(t, 'house');
  fs.mkdirSync(path.join(root, 'bad')); fs.writeFileSync(path.join(root, 'bad/record.jsonl'), '{"prev":"","type":"start","lane":"house","hash":"x"}\n');
  const list = JSON.parse(book(['list', root, '--json']));
  assert.equal(list.length, 2); assert.equal(list.find(b => b.dir === dir).stage, 'Brief'); assert.match(list.find(b => b.dir !== dir).error, /by hand/);
  assert.match(book(['next', dir]), /Next: Agree the reader/);
});

test('Markdown becomes well-formed e-book text with linked notes', () => {
  const { title, html } = chapterHtml('# A *b*\n\n> "Hi" & <b>\n> — Me[^x]\n\n- one\n- two **three**\n\n---\n\nText *it* 2 * 3 * 4.[^x] <!-- TK -->\n\n[^x]: See [here](https://a.b/c?d=1&e=2).\n', 'c1');
  assert.equal(title, 'A b');
  for (const part of ['&lt;b&gt;<br/>— Me<sup>', '<li>two <strong>three</strong></li>', '<hr/>', '<em>it</em> 2 * 3 * 4.', 'href="https://a.b/c?d=1&amp;e=2"', 'role="doc-footnote" id="c1-1"']) assert.ok(html.includes(part), `${part}\n${html}`);
  assert.equal(html.match(/id="c1-1-back"/g).length, 1); assert.ok(!html.includes('TK'));
});

test('the guard keeps AI out of an author book and asks before a decision is recorded', t => {
  const a = setup(t, 'author'), h = setup(t, 'house'), at = (x, tool, input) => judge({ tool_name: tool, tool_input: input, cwd: x.root })?.permissionDecision;
  const cli = 'node bin/author.js';
  for (const x of ['manuscript/01.md', 'manuscript/new.md', 'book.json', 'record.jsonl']) { assert.equal(at(a, 'Edit', { file_path: path.join(a.dir, x) }), 'deny', x); assert.equal(at(h, 'Write', { file_path: path.join(h.dir, x) }), undefined, x); }
  assert.equal(at(a, 'Write', { file_path: path.join(a.dir, 'evidence/questions.md') }), undefined);
  fs.symlinkSync(path.join(a.dir, 'manuscript'), path.join(a.root, 'link'));
  assert.equal(at(a, 'Write', { file_path: 'link/01.md' }), 'deny');
  for (const c of ['echo hi > b/manuscript/01.md', 'echo hi >>"b/manuscript/01.md"', "sed -i 's/a/b/' b/manuscript/01.md", 'cat x | tee b/manuscript/01.md', 'cp x.md b/manuscript/', 'rm -rf b', `cd b && ls && mv ../x manuscript/01.md`.replace('manuscript', 'b/manuscript')]) assert.equal(at(a, 'Bash', { command: c }), 'deny', c);
  for (const c of ['cat b/manuscript/01.md', 'cat b/manuscript/01.md 2>/dev/null > /tmp/copy', 'wc -w b/manuscript/*.md', `${cli} book claims b --open`, `${cli} book next b`]) assert.equal(at(a, 'Bash', { command: c }), undefined, c);
  for (const c of [`${cli} book sign b draft --by Ana`, `${cli} book only b 1 "x" --by Ana`, `${cli} desk accept b/book.json p t Ana ok`, `${cli} book rule b 123 own --by Ana`, `${cli} book rule b 123 kept --note x --by Ana`, `${cli} book made b cover --by-hand --by Ana`, `${cli} book sync b --by Ana`]) assert.equal(at(a, 'Bash', { command: c }), 'ask', c);
  assert.equal(at(h, 'Bash', { command: `${cli} book sync b --by drafter` }), undefined);
  const run = spawnSync(process.execPath, [path.join(ROOT, 'plugin/hooks/guard.mjs')], { input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: a.file(1) }, cwd: a.root }), encoding: 'utf8' });
  assert.equal(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision, 'deny'); assert.equal(run.status, 0);
});

test('an e-book made from Markdown', t => {
  const { root, dir, run } = setup(t, 'house', ['# One *day*[^b]\n\n```js\nif (a < b) { // [^a]\n\n  go("*x*");\n}\n```\nRight after.\n\n> "Quoted" & true.\n>\n> — A. Person[^a]\n\n## Part\n\nText.[^a] More.[^b]\n\n1. first ***both***\n2. second **one *two***\n\n| State | Felt |\n|---|:--:|\n| **Calm** | slow \\| even |\n\nLook at ![a small `boat`](pic.png) here.\n\n![A wide river at dawn](pic.png)\nThe river\n\n#### Deep\n\nEnd.\n\n[^a]: A note.\n\n    More of it.\n\n[^b]: See [this](https://example.org/?a=1&b=2).\n', TWO]);
  const out = process.env.MD_EPUB_OUT || path.join(root, 'b.epub');
  assert.throws(() => run('build', dir, out), /not in the book's folder/);
  fs.writeFileSync(path.join(dir, 'manuscript/pic.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'));
  run('build', dir, out);
  const file = fs.readFileSync(out, 'utf8');
  for (const part of ['reading copy', '<th scope="col">State</th>', '<th scope="row"><strong>Calm</strong></th><td>slow | even</td>', '<img src="image-1.png" alt="A wide river at dawn"/><figcaption>The river</figcaption>', '<img class="inline" src="image-1.png" alt="a small boat"/> here.', '<h2>Part</h2>', '<h3>Deep</h3>', 'epub:type="landmarks"', 'schema:accessibilitySummary', 'role="doc-noteref"']) assert.ok(file.includes(part), part);
  assert.ok(!file.includes('conformsTo'), 'a conformance claim needs a person who tested the book');
  assert.throws(() => chapterHtml('![](a.png)', 'n', (src, alt) => { if (!alt) throw Error('no words for it'); }), /no words/);
});

test('fiction owes its epigraphs, notes and marks a check, and its canon a reading of this exact version', t => {
  const { root } = setup(t, 'house'), dir = path.join(root, 'novel'), file = path.join(root, 'n1.md'), run = (...a) => JSON.parse(book([...a, '--json']));
  fs.writeFileSync(file, '# One\n\n> The sea is never full.\n>\n> — Old saying\n\n"It has been wrong nine times this week," she said. I went down to the harbor after forty years. The study was cold.\n\n> **From the workbench** You see your best guess.\n\nHe waited. [TK: the name of the ship]\n');
  run('start', dir, '--fiction', '--title', 'Harbor', '--lane', 'house', '--editor', 'Ana', file);
  const kinds = () => run('claims', dir, '--open').map(c => c.kinds.join());
  assert.deepEqual(kinds(), ['quote', 'mark']);
  assert.ok(scanClaims([fs.readFileSync(file, 'utf8')], { lived: true }).length > 4, 'the same text read as nonfiction owes far more');
  run('rule', dir, run('claims', dir, '--open')[0].id, 'verified', '--source', 'A dictionary of proverbs, p. 3', '--by', 'Ana');
  const text = path.join(dir, 'manuscript', '01-n1.md'), verify = () => state(dir).steps.find(s => s.key === 'verify').done;
  fs.writeFileSync(text, fs.readFileSync(text, 'utf8').replace(' [TK: the name of the ship]', ''));
  run('sync', dir, '--by', 'Ana');
  assert.equal(state(dir).blocking.length, 0); assert.equal(verify(), false);
  run('sign', dir, 'continuity', '--by', 'Ana'); assert.equal(verify(), true);
  fs.appendFileSync(text, '\nThe ship left.\n'); run('sync', dir, '--by', 'Ana'); assert.equal(verify(), false);
  const plain = setup(t, 'house'); assert.throws(() => plain.run('sign', plain.dir, 'continuity', '--by', 'Ana'), /these sign-offs/);
});

test('readers: the lines they quote and the places they stop, counted once each and only while the words stand', t => {
  const { dir, run, file } = setup(t, 'house'), warm = 'The bread was still warm when they came back.';
  assert.match(book(['readers', dir]), /No readers yet/);
  run('reader', dir, 'Rosa', '--finished', '--passed-on'); run('reader', dir, 'Ben', '--stopped', '1');
  for (const n of ['Rosa', 'rosa', 'Ben']) run('loved', dir, n, warm);
  assert.throws(() => run('loved', dir, 'Rosa', 'words nobody wrote'), /exact words/);
  assert.throws(() => run('loved', dir, 'ana', warm), /outside readers/); assert.throws(() => run('loved', dir, 'Claude', warm), /outside readers/);
  const r = run('readers', dir);
  assert.deepEqual([r.finished, r.passedOn, r.stops, r.quiet], [1, ['Rosa'], [{ chapter: 1, names: ['Ben'] }], [1]]);
  assert.deepEqual(r.carried, [{ quote: warm, chapter: 2, by: ['Rosa', 'Ben'] }]);
  assert.match(book(['readers', dir]), /2 × ch2/);
  fs.writeFileSync(file(2), '# Two\n\nThey came back to cold bread.\n'); run('sync', dir, '--by', 'Ana');
  assert.deepEqual(run('readers', dir).carried, []);
});

test('a page that announces its insight is held back until it is rewritten or the editor keeps it', t => {
  const loud = 'At 2 AM on a Wednesday, everything shifted.', { dir, run, file } = setup(t, 'house', [`# One\n\n${loud} The bread was cold.\n`]);
  for (const s of ['This revolutionary framework changes everything.', 'Then it hit me.', loud]) assert.ok(scanClaims([s], { fiction: true })[0]?.kinds.includes('announced'), s);
  for (const s of ['At 2 a.m. the pager went off and I drove in.', 'The new oven changed everything in the kitchen.']) assert.ok(!scanClaims([s]).some(c => c.kinds.includes('announced')), s);
  run('sign', dir, 'brief', '--by', 'Ana'); run('sign', dir, 'edit', '--by', 'Ana');
  assert.equal(state(dir).next.key, 'edit'); assert.match(state(dir).next.todo, /1 line that announces its insight/);
  const id = run('claims', dir, '--open').find(c => c.kinds.includes('announced')).id;
  assert.throws(() => run('rule', dir, id, 'opinion', '--by', 'Ana'), /announces its insight/);
  assert.throws(() => run('rule', dir, id, 'kept', '--by', 'Ana'), /reason/); assert.throws(() => run('rule', dir, id, 'kept', '--note', 'x', '--by', 'line'), /Only Ana/);
  run('rule', dir, id, 'kept', '--note', 'She is mocking herself', '--by', 'Ana'); assert.ok(!state(dir).blocking.some(c => c.kinds.includes('announced')));
  fs.writeFileSync(file(1), '# One\n\nThe bread was cold.\n'); run('sync', dir, '--by', 'line'); assert.equal(state(dir).blocking.length, 0);
});

test('a source packet says what a figure rests on, and a route to a source is not one', t => {
  const { dir, run } = setup(t, 'house', ['# A\n\nForty percent of bakers quit.\n\nAbout 40 percent of bakers quit, by one estimate.\n']), [bare, hedged] = run('claims', dir).map(c => c.id);
  const rule = (id, source, ...more) => run('rule', dir, id, 'verified', '--source', source, '--by', 's', ...more), full = ['--basis', 'estimate', '--interest', 'The oven maker paid for it'];
  assert.throws(() => rule(bare, 'Report, p. 3'), /--basis/);
  assert.throws(() => rule(bare, 'Report, p. 3', ...full), /states it as fact/);
  for (const s of ['https://www.google.com/search?q=bakers', 'screenshot of the report', 'https://x.org/chart.png', 'https://chatgpt.com/share/1', 'Perplexity']) assert.throws(() => rule(hedged, s, ...full), /Name the original/, s);
  rule(hedged, 'Report, p. 3', ...full); rule(bare, 'How people use ChatGPT, NBER 34255', '--basis', 'measured', '--interest', 'The maker wrote it');
  const { sources } = run('sources', dir); assert.equal(sources.length, 2); assert.deepEqual(sources.find(s => s.source === 'Report, p. 3').interest, ['The oven maker paid for it']);
});

test('the line reader marks and asks, and never offers words', t => {
  const flat = 'She cut the bread for him. He ate the bread at once. They sat there until the dawn. Nobody spoke of the old oven. The street was still and dark.';
  const { dir, run } = setup(t, 'author', [`# One\n\n${flat}\n\nMoreover, the oven was cold.\n`]), { lines } = run('lines', dir);
  assert.deepEqual(lines.map(l => l.kind), ['rhythm', 'crutch']);
  for (const l of lines) { assert.ok(flat.includes(l.quote) || l.quote.startsWith('Moreover')); assert.match(l.ask, /\?|Read it aloud/); assert.ok(!('after' in l)); }
  assert.match(book(['lines', dir]), /The author finds the words/);
  const small = setup(t, 'house', ['# A\n\n## A room at 2 AM\n\nI made tea.\n']); assert.deepEqual(small.run('lines', small.dir).lines.map(l => l.kind), ['clock']);
  const long = 'She walked along the river until the lamps went out behind her and the town was only a sound. '.repeat(30), short = 'She ran. He fell. It rained. '.repeat(90);
  const b = setup(t, 'house', [`# A\n\n${long}`, `# B\n\n${short}`]); assert.deepEqual(b.run('lines', b.dir).drift.map(d => d.chapter), [1, 2]);
});

test('studio edits and manuscript edits never undo each other', t => {
  const { dir, run, file } = setup(t, 'author'), ledger = path.join(dir, 'book.json');
  const studio = (n, text) => { const b = JSON.parse(fs.readFileSync(ledger, 'utf8')); authorEdit(b, n, text, 'Ana'); fs.writeFileSync(ledger, JSON.stringify(b)); };
  studio(2, TWO.replace('warm', 'hot'));
  assert.match(state(dir).next.todo, /studio has newer text for chapter 2/);
  fs.writeFileSync(file(1), ONE.replace('quiet', 'loud')); // each side changed a different chapter
  const r = run('sync', dir, '--by', 'Ana'); assert.deepEqual([r.changed, r.fromStudio], [[1], [2]]);
  assert.match(fs.readFileSync(file(2), 'utf8'), /hot/); assert.match(open(dir).view.chapters[0], /loud/); assert.equal(state(dir).synced, true);
  studio(2, TWO.replace('warm', 'cold')); fs.writeFileSync(file(2), TWO.replace('warm', 'stale'));
  assert.throws(() => run('sync', dir, '--by', 'Ana'), /Both the manuscript file and the studio changed chapter 2/);
  assert.match(open(dir).view.chapters[1], /cold/); assert.match(fs.readFileSync(file(2), 'utf8'), /stale/);
  run('sync', dir, '--by', 'Ana', '--keep', 'studio'); assert.match(fs.readFileSync(file(2), 'utf8'), /cold/);
  studio(2, TWO.replace('warm', 'new')); fs.writeFileSync(file(2), TWO.replace('warm', 'mine')); run('sync', dir, '--by', 'Ana', '--keep', 'manuscript');
  assert.match(open(dir).view.chapters[1], /mine/);
  const b = JSON.parse(fs.readFileSync(ledger, 'utf8')); addChapter(b, '# Three\n\nRain.\n', 'Ana'); fs.writeFileSync(ledger, JSON.stringify(b));
  run('sync', dir, '--by', 'Ana'); assert.match(fs.readFileSync(path.join(dir, 'manuscript/03-chapter.md'), 'utf8'), /Rain/);
});

test('a missing chapter file stops a release and a final build', t => {
  const { root, dir, run, file } = setup(t, 'house', ['# A\n\nRain.\n', '# B\n\nSnow.\n']);
  for (const s of ['brief', 'edit']) run('sign', dir, s, '--by', 'Ana');
  for (const p of ['cover', 'images', 'translation']) run('made', dir, p, '--none', '--by', 'Ana');
  fs.rmSync(file(2)); assert.equal(state(dir).synced, false); assert.throws(() => run('sign', dir, 'release', '--by', 'Ana'), /not recorded/);
  fs.writeFileSync(file(2), '# B\n\nSnow.\n'); run('sign', dir, 'release', '--by', 'Ana'); fs.rmSync(file(2));
  assert.equal(run('build', dir, path.join(root, 'x.epub')).final, false);
  assert.throws(() => run('build', dir, path.join(root, 'y.epub'), '--cover', file(1)), /no cover/);
});

test('a private scene, a line under a heading and a link with underscores', t => {
  const { dir, run } = setup(t, 'house'), scene = run('claims', dir).find(c => c.kinds.includes('lived'));
  assert.throws(() => run('rule', dir, scene.id, 'cleared', '--source', 'A source', '--by', 'sources'), /private scene/);
  assert.ok(scanClaims(['# Findings\nResearchers found 40 percent fewer errors.'])[0].kinds.includes('number'));
  const { html } = chapterHtml('See [the *new* report](https://example.org/_reports_/a*b*c) and *[this](https://e.org/_x_)*.');
  assert.ok(html.includes('<a href="https://example.org/_reports_/a*b*c">the <em>new</em> report</a>'), html); assert.ok(html.includes('<em><a href="https://e.org/_x_">this</a></em>'), html);
});

test('overlapping emphasis nests, and a note keeps all its paragraphs', () => {
  const p = s => chapterHtml(s).html.replace(/^<p class="first">|<\/p>$/g, '');
  assert.equal(p('***Both***'), '<strong><em>Both</em></strong>');
  assert.equal(p('**one *two***'), '<strong>one <em>two</em></strong>');
  assert.equal(p('*a **b***'), '<em>a <strong>b</strong></em>');
  const { html } = chapterHtml('Text.[^1]\n\n[^1]: First.\n\n    Second *part*.\n\nAfter.');
  assert.match(html, /First\.<\/p><p>Second <em>part<\/em>\.<\/p><\/aside>/); assert.ok(html.indexOf('After.') < html.indexOf('First.'));
});

test('an unfinished heading blocks a release, and an ordinary heading claims nothing', () => {
  const kinds = s => scanClaims([`${s}\n\nA quiet room.\n`]).map(c => [c.kinds.join(), c.blocking]);
  assert.deepEqual(kinds('# TK'), [['mark', true]]);
  assert.deepEqual(kinds('# One\n\n## Song TK-PERMISSION'), [['licence', true]]);
  assert.deepEqual(kinds('# 40 percent lost in translation'), []);
  assert.deepEqual(kinds('# Bread[^1]\n\n[^1]: Ward log, p. 2.').map(k => k[0]), ['citation']);
});

test('a chapter added in the studio stays last, whatever the files are called', t => {
  for (const [names, want] of [[['chapter1.md', 'chapter2.md'], 'chapter3.md'], [['01.md', '02.md'], '03-chapter.md'], [['a.md', 'epilogue.md'], 'epiloguez-03-chapter.md']]) {
    const { dir, run } = setup(t, 'author'), text = path.join(dir, 'manuscript'), ledger = path.join(dir, 'book.json');
    names.forEach((n, i) => fs.renameSync(path.join(text, `0${i + 1}.md`), path.join(text, n)));
    const b = JSON.parse(fs.readFileSync(ledger, 'utf8')); addChapter(b, '# Three\n\nRain.\n', 'Ana'); addChapter(b, '# Four\n\nSun.\n', 'Ana'); fs.writeFileSync(ledger, JSON.stringify(b));
    run('sync', dir, '--by', 'Ana');
    assert.match(fs.readFileSync(path.join(text, want), 'utf8'), /Three/);
    assert.equal(state(dir).synced, true, names.join());
    assert.deepEqual(open(dir).view.chapters.map(c => c.split('\n')[0]), ['# One', '# Two', '# Three', '# Four']);
  }
});

test('the book commands, the desk and connected editors wait for one lock', async t => {
  const { dir, run } = setup(t, 'house'), file = path.join(dir, 'book.json'), lock = `${fs.realpathSync(file)}.lock`;
  fs.writeFileSync(lock, 'busy');
  assert.throws(() => run('sync', dir, '--by', 'Ana'), /Another command/);
  const save = answer(file, { id: 1, method: 'tools/call', params: { name: 'suggest', arguments: { chapter: 2, kind: 'question', quote: 'still warm', why: 'How long?' } } });
  setTimeout(() => fs.rmSync(lock), 100);
  assert.equal((await save).result.isError, undefined);
  assert.equal(fs.existsSync(lock), false);
});

test('a mode nobody knows falls back to the strictest rule', async t => {
  const { dir } = setup(t, 'house'), file = path.join(dir, 'book.json'), b = JSON.parse(fs.readFileSync(file, 'utf8'));
  b.studio = { mode: 'unknown' }; fs.writeFileSync(file, JSON.stringify(b));
  const { result } = await answer(file, { id: 1, method: 'tools/call', params: { name: 'get_book', arguments: {} } });
  assert.equal(result.isError, undefined);
});

test('fenced examples are printed as code, and the words around them are still checked', () => {
  const kinds = s => scanClaims([s]).map(c => c.kinds.join());
  assert.deepEqual(kinds('```\n40 percent of studies\n\nTODO\n```\nResearchers found 40 percent fewer errors.'), ['number,study']);
  assert.deepEqual(kinds('A line.\n~~~\nx\n~~~\nSales rose 40 percent.'), ['number']);
  assert.deepEqual(kinds('```\nSales rose 40 percent.'), ['number'], 'a fence that never closes hides nothing');
  const { html } = chapterHtml('Before.\n```js\na < b\n\n# not a heading\n```\nAfter.');
  assert.ok(html.includes('<pre><code>a &lt; b\n\n# not a heading</code></pre>'), html); assert.match(html, />Before\.<[\s\S]*>After\.</);
});

test('a note on the chapter title is printed and linked', () => {
  const { title, heading, html } = chapterHtml('# *Bread*[^1]\n\nBody.\n\n[^1]: Credit for the title.');
  assert.equal(title, 'Bread'); assert.match(heading, /^<em>Bread<\/em><sup><a [^>]*id="n-1-back"/); assert.match(html, /Credit for the title/);
});

test('clearing a licence never clears an unfinished mark beside it', () => {
  for (const s of ['> TODO replace this translation', 'TODO TK-PERMISSION ask them.', '<!-- TODO check the translation -->']) {
    const all = scanClaims([s]).flatMap(c => c.kinds); assert.ok(all.includes('mark') && all.includes('licence'), s);
  }
  assert.ok(!scanClaims(['> A line. TK-PERMISSION']).some(c => c.kinds.includes('mark')));
});

test('code and escaped characters print as they are, and blocks need no empty line between them', () => {
  const p = s => chapterHtml(s).html.replace(/^<p class="first">|<\/p>$/g, '');
  assert.equal(p('Use `**bold**` and `[a](https://b.c)`.'), 'Use <code>**bold**</code> and <code>[a](https://b.c)</code>.');
  assert.equal(p('**Use `a*b`** and ``x ` y``'), '<strong>Use <code>a*b</code></strong> and <code>x ` y</code>');
  assert.equal(p('A \\*star\\* & \\_one\\_ C:\\dir'), 'A *star* &amp; _one_ C:\\dir');
  assert.equal(p('See `[^1]`.\n\n[^1]: x'), 'See <code>[^1]</code>.');
  assert.deepEqual(scanClaims(['# On `TK`\n\nWrite `[^x]` for a note and `TODO` or `TK-PERMISSION` for a gap.']), []);
  assert.deepEqual(scanClaims(['Write `TODO` here. TODO finish.']).map(c => c.kinds.join()), ['mark']);
  const c = chapterHtml('# Chapter\n## Section\nText.\n### Deep\n> Said.\n\nThree things:\n- one\n- two\n***\nEnd.');
  assert.equal(c.title, 'Chapter');
  assert.equal(c.html.replace(/ class="first"/g, '').replace(/\n/g, ''), '<h2>Section</h2><p>Text.</p><h3>Deep</h3><blockquote><p>Said.</p></blockquote><p>Three things:</p><ul><li>one</li><li>two</li></ul><hr/><p>End.</p>');
});

test('how the cover was made can be recorded before the first chapter', t => {
  const { root, run } = setup(t, 'house'), dir = path.join(root, 'empty');
  run('start', dir, '--title', 'New', '--lane', 'house', '--editor', 'Ana');
  assert.deepEqual(run('made', dir, 'cover', '--none', '--by', 'Ana'), { cover: 'None' });
});

test('a build prints the text it checked, even when the studio saves in between', t => {
  const { root, dir, run } = setup(t, 'house'), out = path.join(root, 's.epub'), ledger = path.join(dir, 'book.json');
  const read = fs.readFileSync; let reads = 0;
  t.mock.method(fs, 'readFileSync', (f, ...a) => { if (f === ledger) reads++; return read(f, ...a); });
  run('build', dir, out);
  assert.equal(reads, 1);
});

test('a ruling must satisfy every place the words stand, code may show working headings, and no picture is lost in silence', t => {
  const { run, dir } = setup(t, 'house', ['# One\n\nResearchers found 40 percent fewer errors.\n\n> Researchers found 40 percent fewer errors.\n', TWO]);
  const { id } = run('claims', dir).find(c => c.kinds.includes('number'));
  assert.throws(() => run('rule', dir, id, 'verified', '--source', 'Smith 2020, p. 4', '--by', 'Ana'), /--basis/);
  assert.deepEqual(scanClaims(['```\n# Production notes\n```\n']), []);
  assert.equal(scanClaims(['# Production notes\n'])[0].kinds[0], 'working');
  assert.throws(() => chapterHtml('See ![a map](my map.png) here.', 'n', () => 'x.png'), /cannot be read/);
  assert.match(chapterHtml('Write `![a](b.png)`.', 'n', () => { throw Error('not a picture'); }).html, /<code>!\[a\]\(b\.png\)<\/code>/);
});

test('lists keep their numbers, escaped notes are text, and an epigraph is found wherever its author stands', () => {
  assert.equal(chapterHtml('4. Turn.\n5. Open.\n\n6. Go.').html.replace(/\n/g, ''), '<ol start="4"><li>Turn.</li><li>Open.</li></ol><ol start="6"><li>Go.</li></ol>');
  assert.ok(chapterHtml('1. One.').html.startsWith('<ol><li>'));
  assert.deepEqual(scanClaims(['Write \\[^1] literally.']), []);
  const story = s => scanClaims([s], { fiction: true }).filter(c => c.blocking).length;
  for (const s of ['> A borrowed line. — Some Author', '> A borrowed line\n> — Some Author', '> A borrowed line. —J. R. Writer, *Book*']) assert.equal(story(s), 1, s);
  assert.equal(story('> I waited for you — all night, and then I left.'), 0);
});

test('substeps stay inside their step, and inline code may show a comment', () => {
  const html = s => chapterHtml(s).html.replace(/\n/g, '');
  assert.equal(html('1. Turn.\n   - Left.\n   - Right.\n2. Open.'), '<ol><li>Turn.<ul><li>Left.</li><li>Right.</li></ul></li><li>Open.</li></ol>');
  assert.equal(html('- One\n\t3. Three\n\t\t- Deep\n- Two\n  goes on'), '<ul><li>One<ol start="3"><li>Three<ul><li>Deep</li></ul></li></ol></li><li>Two goes on</li></ul>');
  assert.equal(html('1. Turn.\n\n   Slowly.\n\n   - Left.\n\n2. Open.'), '<ol><li>Turn.<p class="first">Slowly.</p><ul><li>Left.</li></ul></li></ol><ol start="2"><li>Open.</li></ol>');
  assert.equal(html('- a\n1. b'), '<ul><li>a</li></ul><ol><li>b</li></ol>');
  assert.equal(html('Use `<!-- TODO -->` here.<!-- `gone` -->'), '<p class="first">Use <code>&lt;!-- TODO --&gt;</code> here.</p>');
  assert.deepEqual(scanClaims(['Use `<!-- TODO -->` here.']), []);
  assert.deepEqual(scanClaims(['Text.<!-- TODO -->'])[0].kinds, ['mark']);
});

test('quoted lyrics need permission inside a paragraph too', () => {
  const kinds = (s, o) => scanClaims([s], o).flatMap(c => c.kinds);
  const song = 'He knew the lyrics by heart. “The river takes the road away tonight,” it began.';
  assert.deepEqual(kinds(song), ['licence', 'quote']);
  assert.deepEqual(kinds(song, { fiction: true }), ['licence']);
  assert.deepEqual(kinds('“I never read the lyrics to that song,” she said.', { fiction: true }), []);
});

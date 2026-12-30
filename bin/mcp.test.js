import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { create, current } from '../studio/core/book.js';
import { answer } from './mcp.js';

const VERSION = 'io.modelcontextprotocol/protocolVersion';
function setup(t, mode = 'own') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-')), file = path.join(dir, 'book.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const book = create('Test', ['Mara had grey eyes. Mara sat. Mara stood. The door was open.', 'Mara turned, and her brown eyes were wet.']);
  book.studio = { mode };
  fs.writeFileSync(file, JSON.stringify(book));
  const call = async (name, args, meta) => (await answer(file, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args, ...(meta ? { _meta: meta } : {}) } })).result;
  return { file, call, read: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}
const note = { chapter: 1, kind: 'question', quote: 'The door was open.', why: 'Who opened it?' };
const edit = { chapter: 1, kind: 'edit', quote: 'The door was open.', after: 'The door stood open.', why: 'Stronger verb' };

test('no tool can accept a suggestion or change the manuscript', async t => {
  const { file, call, read } = setup(t, 'draft');
  const before = current(read()).chapters;
  const { result } = await answer(file, { id: 1, method: 'tools/list' });
  assert.deepEqual(result.tools.map(x => x.name), ['get_book', 'read_chapter', 'series_facts', 'check_continuity', 'check_claims', 'suggest']);
  assert.equal((await call('suggest', edit)).isError, undefined);
  assert.deepEqual(current(read()).chapters, before);
  assert.equal(read().studio.proposals.length, 1);
  assert.equal(read().history.length, 0);
});
test('the author\'s rule is enforced on the server', async t => {
  const own = setup(t);
  assert.match((await own.call('suggest', edit)).content[0].text, /write every word/);
  assert.equal((await own.call('suggest', note)).isError, undefined);
  const small = setup(t, 'edit');
  assert.match((await small.call('suggest', { ...edit, after: 'word '.repeat(60) })).content[0].text, /at most 40/);
  const swapped = Array.from({ length: 45 }, (_, i) => `other${i}`).join(' ');
  const long = setup(t, 'edit'), book = create('T', [Array.from({ length: 45 }, (_, i) => `word${i}`).join(' ')]);
  book.studio = { mode: 'edit' };
  fs.writeFileSync(long.file, JSON.stringify(book));
  assert.match((await long.call('suggest', { chapter: 1, kind: 'edit', quote: book.original[0], after: swapped, why: 'same length, all new' })).content[0].text, /at most 40/);
});
test('bad quotes, chapters and repeats are refused with a reason', async t => {
  const { call } = setup(t);
  assert.match((await call('suggest', { ...note, quote: 'Mara' })).content[0].text, /more than once/);
  assert.match((await call('suggest', { ...note, quote: 'missing' })).content[0].text, /not in this chapter/);
  assert.match((await call('suggest', { ...note, chapter: 9 })).content[0].text, /from 1 to 2/);
  await call('suggest', note);
  assert.match((await call('suggest', note)).content[0].text, /already waiting/);
});
test('two agents writing at once lose nothing', async t => {
  const { call, read } = setup(t);
  await Promise.all(['Mara sat.', 'Mara stood.', 'The door was open.'].map(quote => call('suggest', { ...note, quote })));
  assert.equal(read().studio.proposals.length, 3);
});
test('continuity findings carry both quotes', async t => {
  const { call } = setup(t);
  const [found] = JSON.parse((await call('check_continuity', {})).content[0].text);
  assert.match(found.finding, /grey to brown/);
  assert.equal(found.evidence.length, 2);
});
test('answers the current protocol, older clients and unknown versions', async t => {
  const { file, call } = setup(t);
  const modern = { [VERSION]: '2026-07-28' };
  assert.equal((await call('get_book', {}, modern)).resultType, 'complete');
  const found = (await answer(file, { id: 1, method: 'server/discover', params: { _meta: modern } })).result;
  assert.ok(found.supportedVersions.includes('2026-07-28'));
  assert.equal((await answer(file, { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).result.protocolVersion, '2025-06-18');
  assert.ok((await answer(file, { id: 1, method: 'ping', params: { _meta: { [VERSION]: '1999-01-01' } } })).error.data.supported.length);
  assert.equal(await answer(file, { method: 'notifications/initialized' }), null);
  assert.equal((await answer(file, { id: 1, method: 'tools/call', params: { name: 'accept' } })).error.code, -32602);
});
test('works as a real process and survives broken input', async t => {
  const { file } = setup(t);
  const child = spawn(process.execPath, ['bin/author.js', 'mcp', file], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.end('nonsense\n[]\n' + JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'read_chapter', arguments: { chapter: 2 } } }) + '\n');
  let out = '';
  for await (const part of child.stdout) out += part;
  const lines = out.trim().split('\n').map(JSON.parse);
  assert.deepEqual(lines.slice(0, 2).map(x => x.error.code), [-32700, -32600]);
  assert.match(lines[2].result.content[0].text, /brown eyes/);
});

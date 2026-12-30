// author-os book <action> DIR : one folder per book, one lane, one next step.
// DIR/book.json      the desk ledger: every word and who wrote it
// DIR/record.jsonl   the production record: checks, readers, evidence and sign-offs, chained by hash
// DIR/manuscript/    the chapters as Markdown, the working copy
// DIR/evidence/      dated drafts, recordings and AI conversations
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { LANES, addChapter, authorEdit, changedSpan, check, countWords, create, current, decide, hash, string } from '../studio/core/book.js';
import { KINDS, claimId, scanClaims } from '../studio/core/claims.js';
import { chapterHtml } from '../studio/core/markdown.js';
import { epub } from '../studio/core/epub.js';
import { amazon, summary } from '../studio/core/record.js';

export const VERDICTS = { verified: 'Checked against a source', own: "The author's own experience, confirmed by the author", opinion: 'A view or image, not a fact', cleared: 'Licensed, or free to use', wrong: 'Must be rewritten or cut', open: 'Not settled' };
export const EVIDENCE = ['draft', 'recording', 'conversation', 'notes', 'source'];
export const READERS = { wanted: 12, finished: 8, passedOn: 3 };
export const SIGNS = { author: ['structure', 'draft', 'revision', 'release'], house: ['brief', 'edit', 'release'] };

const USAGE = `author-os book <action> DIR [options]
  start DIR --title T --lane author|house --editor NAME [--fiction] [chapter.md ...]
  next DIR                      where the book is, what blocks it, the one next step
  list DIR                      every book under a folder
  sync DIR --by NAME            record changes made in manuscript/ (in the author lane, only the editor)
  claims DIR [--open] [--chapter N]
  rule DIR ID VERDICT --by NAME [--source S] [--note T]    verdict: ${Object.keys(VERDICTS).join(', ')}
  rule DIR verdicts.json --by NAME
  flag DIR N "exact words" --why T --by NAME               a claim the scan missed
  evidence DIR FILE --kind ${EVIDENCE.join('|')} [--note T]
  only DIR N "the one thing only the author could know" --by NAME
  reader DIR NAME --finished | --stopped N  [--passed-on] [--note T]
  loved DIR NAME "exact words"  a line a reader quoted back to you
  readers DIR                   where readers stop, what they carry away, who passes it on
  sign DIR ${[...new Set(Object.values(SIGNS).flat())].join('|')}|continuity --by NAME [--note T]
  build DIR OUT.epub [--cover F] [--author NAME]
Add --json for data.`;

const now = () => new Date().toISOString();
const files = dir => ({ dir, book: path.join(dir, 'book.json'), record: path.join(dir, 'record.jsonl'), text: path.join(dir, 'manuscript'), evidence: path.join(dir, 'evidence') });
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function readRecord(file) {
  const events = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
  let prev = '';
  for (const [i, { hash: seal, ...event }] of events.entries()) {
    check(event.prev === prev && hash(event) === seal, `record.jsonl was changed by hand at line ${i + 1}. Restore a known copy.`);
    prev = seal;
  }
  check(events[0]?.type === 'start' && Object.hasOwn(LANES, events[0].lane), 'record.jsonl does not begin with a lane');
  return events;
}
function append(file, events, event) {
  const body = { prev: events.at(-1)?.hash || '', at: now(), ...event }, full = { ...body, hash: hash(body) };
  fs.appendFileSync(file, JSON.stringify(full) + '\n', { mode: 0o600 });
  events.push(full);
  return full;
}
function locked(f, run) {
  const lock = path.join(f.dir, '.lock');
  try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch (e) { throw e.code === 'EEXIST' ? Error(`Another command is using this book. If none is, remove ${lock}`) : e; }
  try { return run(); } finally { fs.rmSync(lock, { force: true }); }
}
function saveBook(file, book) {
  const temp = `${file}.${randomUUID()}`;
  try { fs.writeFileSync(temp, JSON.stringify(book, null, 2) + '\n', { mode: 0o600, flag: 'wx' }); fs.renameSync(temp, file); } finally { fs.rmSync(temp, { force: true }); }
}
const chapterFiles = f => fs.existsSync(f.text) ? fs.readdirSync(f.text).filter(n => n.endsWith('.md')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : [];

export function open(dir) {
  const f = files(path.resolve(dir));
  check(fs.existsSync(f.record), `${dir} is not a book folder. Start one with: author-os book start`);
  const events = readRecord(f.record), { lane, title, editor, form = 'nonfiction' } = events[0];
  const book = fs.existsSync(f.book) ? JSON.parse(fs.readFileSync(f.book, 'utf8')) : null, view = book && current(book);
  check(!view || view.lane === lane, `The ledger and the record disagree on the lane.`);
  return { f, events, lane, title, editor, form, book, view };
}

// The state is worked out from the text and the record each time. Nothing here is a status somebody typed.
export function state(dir) {
  const { f, events, lane, title, editor, form, book, view } = open(dir), chapters = view?.chapters || [];
  const verdicts = new Map(events.filter(e => e.type === 'claim').map(e => [e.id, e]));
  // What a reviewer found by reading, beyond what patterns can see. It stands for as long as the words do.
  const flagged = events.filter(e => e.type === 'flag' && chapters[e.chapter - 1]?.includes(e.quote)).map(e => ({ id: claimId(`flag ${e.quote}`), chapter: e.chapter, kinds: ['flag'], text: e.quote, why: e.why, by: e.by, sourced: false, blocking: true }));
  const claims = [...scanClaims(chapters, { lived: lane === 'house', fiction: form === 'fiction' }), ...flagged].map(c => {
    const v = verdicts.get(c.id), verdict = v?.verdict || 'open';
    // A licence question is settled only by "cleared", and an unfinished mark only by finishing the sentence.
    const settled = !['open', 'wrong'].includes(verdict) && !c.kinds.some(k => ['mark', 'note', 'working'].includes(k)) && (!c.kinds.includes('licence') || verdict === 'cleared');
    return { ...c, verdict, settled, ...(v?.source ? { source: v.source } : {}), ...(v?.note ? { ruling: v.note } : {}) };
  });
  const blocking = claims.filter(c => c.blocking && !c.settled);
  const names = chapterFiles(f), unsynced = names.filter((n, i) => fs.readFileSync(path.join(f.text, n), 'utf8') !== chapters[i]);
  const people = new Map(events.filter(e => e.type === 'reader').map(e => [e.name.toLowerCase(), e])), readers = [...people.values()];
  const only = new Map(events.filter(e => e.type === 'only').map(e => [e.chapter, e.text]));
  const signed = Object.fromEntries(events.filter(e => e.type === 'sign').map(e => [e.what, e]));
  const evidence = events.filter(e => e.type === 'evidence'), finished = readers.filter(r => r.finished).length, passedOn = readers.filter(r => r.passedOn).length;
  const missing = chapters.map((_, i) => i + 1).filter(n => !only.has(n));
  const marks = blocking.filter(c => c.kinds.some(k => ['mark', 'working', 'note'].includes(k)));
  const step = (key, name, done, todo) => ({ key, name, done: !!done, todo });
  // A novel has no sources to check, so its canon is what gets checked, and again after every change.
  const canon = form !== 'fiction' || (signed.continuity && signed.continuity.revision === view?.revision);
  const checks = step('verify', 'Verify', chapters.length && !blocking.length && canon, blocking.length ? `Settle ${count(blocking.length, 'claim')}: author-os book claims ${dir} --open` : `Check time, place, knowledge and objects across this exact version, then: author-os book sign ${dir} continuity`);
  const release = step('release', 'Release', signed.release && signed.release.revision === view?.revision, signed.release ? 'The text changed after the release was approved. Approve this version again.' : `${editor} reads the finished file and approves this exact version: author-os book sign ${dir} release`);
  const steps = lane === 'author' ? [
    step('find', 'Find', evidence.some(e => ['recording', 'notes', 'conversation'].includes(e.kind)), `${editor} tells the book aloud and AI only asks questions. File the recording: author-os book evidence ${dir} FILE --kind recording`),
    step('structure', 'Structure', signed.structure, `AI attacks the outline and names the missing objection. ${editor} decides: author-os book sign ${dir} structure`),
    step('draft', 'Draft', chapters.length && signed.draft, chapters.length ? `${editor} keeps writing in manuscript/, then: author-os book sign ${dir} draft` : `${editor} writes the first chapter in manuscript/, then: author-os book sync ${dir}`),
    step('revise', 'Revise', chapters.length && !missing.length && !marks.length && signed.revision, marks.length ? `Finish ${count(marks.length, 'unfinished passage')}.` : missing.length ? `Say what only ${editor} could know in chapter ${missing[0]}: author-os book only ${dir} ${missing[0]} "..."` : `AI marks where attention drops, without offering words. ${editor} rewrites, then: author-os book sign ${dir} revision`),
    checks,
    step('judge', 'Judge', readers.length >= READERS.wanted && finished >= READERS.finished && passedOn >= READERS.passedOn, `Outside readers: ${readers.length} of ${READERS.wanted} reported, ${finished} of ${READERS.finished} finished, ${passedOn} of ${READERS.passedOn} passed it on.`),
    release
  ] : [
    step('brief', 'Brief', signed.brief, `Agree the reader, the promise and the evidence: author-os book sign ${dir} brief`),
    step('draft', 'Draft', chapters.length, `Draft into manuscript/, then: author-os book sync ${dir}`),
    step('edit', 'Edit', chapters.length && !marks.length && signed.edit, marks.length ? `Finish ${count(marks.length, 'unfinished passage')}: author-os book claims ${dir} --open` : `Finish structure, repetition and line edits, then: author-os book sign ${dir} edit`),
    checks, release
  ];
  const next = unsynced.length || names.length < chapters.length ? { key: 'sync', name: 'Sync', todo: names.length < chapters.length ? 'A chapter file is missing from manuscript/. Restore it.' : `${count(unsynced.length, 'chapter file')} changed since the last record: author-os book sync ${dir}` } : steps.find(s => !s.done);
  return { title, lane, form, editor, revision: view?.revision || null, chapters: chapters.length, words: chapters.reduce((n, t) => n + countWords(t), 0), steps, next: next || null, claims, blocking, unsynced, readers, evidence, signed, declaration: book && amazon(summary(book)) };
}
const person = (name, editor) => name.toLowerCase() !== editor.toLowerCase() && !/\b(?:claude|gpt|chatgpt|gemini|codex|grok|llama|agent|ai)\b/i.test(name);

// What the book did to people. Lines count once per reader and only while they are still in the text.
export function reception(dir) {
  const { events, title, view } = open(dir), chapters = view?.chapters || [], { readers } = state(dir), lines = new Map(), stops = {};
  for (const e of events.filter(e => e.type === 'loved')) {
    const at = chapters.findIndex(t => t.includes(e.quote)) + 1;
    if (!at) continue;
    const line = lines.get(e.quote) || { quote: e.quote, chapter: at, by: [] };
    if (!line.by.some(n => n.toLowerCase() === e.name.toLowerCase())) line.by.push(e.name);
    lines.set(e.quote, line);
  }
  for (const r of readers) if (r.stopped) (stops[r.stopped] ||= []).push(r.name);
  const carried = [...lines.values()].sort((a, b) => b.by.length - a.by.length || a.chapter - b.chapter), touched = new Set(carried.map(l => l.chapter));
  return {
    title, readers: readers.length, finished: readers.filter(r => r.finished).length, passedOn: readers.filter(r => r.passedOn).map(r => r.name),
    stops: Object.entries(stops).map(([chapter, names]) => ({ chapter: +chapter, names })).sort((a, b) => b.names.length - a.names.length || a.chapter - b.chapter),
    carried, quiet: carried.length ? chapters.map((_, i) => i + 1).filter(n => !touched.has(n)) : []
  };
}

const ACTIONS = {
  start(dir, args, o) {
    check(string(o.title) && Object.hasOwn(LANES, o.lane) && string(o.editor), 'Give --title, --lane author or --lane house, and --editor with the name of the person who decides.');
    const f = files(path.resolve(dir));
    check(!fs.existsSync(f.record) && !fs.existsSync(f.book), 'This folder already holds a book. A lane cannot be changed; start a new folder.');
    // A house text cannot become an author book by moving folders: say so while the choice is still open.
    const texts = args.map(p => fs.readFileSync(p, 'utf8'));
    check(texts.every(string), 'A chapter file is empty');
    for (const d of [f.dir, f.text, f.evidence]) fs.mkdirSync(d, { recursive: true });
    check(!chapterFiles(f).length, 'manuscript/ is not empty');
    args.forEach((p, i) => fs.writeFileSync(path.join(f.text, /^\d|chapter/i.test(path.basename(p)) ? path.basename(p) : `${String(i + 1).padStart(2, '0')}-${path.basename(p)}`), texts[i]));
    const order = chapterFiles(f).map(n => fs.readFileSync(path.join(f.text, n), 'utf8'));
    check(order.length === texts.length, 'Two chapter files share a name');
    append(f.record, [], { type: 'start', title: o.title, lane: o.lane, form: o.fiction ? 'fiction' : 'nonfiction', editor: o.editor, brought: order.map(hash) });
    if (order.length) saveBook(f.book, create(o.title, order, o.lane));
    return { ...LANES[o.lane], title: o.title, chapters: order.length, ...(o.lane === 'author' && order.length ? { note: `${o.editor} states that these chapters are ${o.editor}'s own sentences. If AI wrote any of them, start this book in the house lane.` } : {}) };
  },
  next: dir => state(dir),
  list(root) {
    const found = [], walk = (d, depth) => { if (fs.existsSync(path.join(d, 'record.jsonl'))) return found.push(d); if (depth) for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && !/^\.|node_modules/.test(e.name)) walk(path.join(d, e.name), depth - 1); };
    walk(path.resolve(root), 4);
    return found.map(d => { try { const s = state(d); return { dir: d, title: s.title, lane: s.lane, chapters: s.chapters, words: s.words, stage: s.next?.name || 'Ready', open: s.blocking.length, todo: s.next?.todo || 'Upload it.' }; } catch (e) { return { dir: d, error: e.message }; } });
  },
  sync: (dir, _, o) => locked(files(path.resolve(dir)), () => {
    const { f, events, lane, title, editor, book: old, view: before } = open(dir);
    check(string(o.by), 'Say who wrote the changes with --by NAME');
    check(lane !== 'author' || o.by === editor, `In the author lane only ${editor}'s own writing can be recorded.`);
    const texts = chapterFiles(f).map(n => fs.readFileSync(path.join(f.text, n), 'utf8'));
    check(texts.length && texts.every(string), 'No chapters in manuscript/, or one is empty');
    check(!before || texts.length >= before.chapters.length, 'A chapter file is missing from manuscript/. Restore it.');
    const person = o.by === editor && lane === 'author', book = old || create(title, [texts[0]], lane), changed = [];
    let view = current(book);
    texts.forEach((text, i) => {
      if (view.chapters[i] === text) return;
      changed.push(i + 1);
      if (i >= view.chapters.length) view = person ? addChapter(book, text, o.by, view) : decide(book, { edit: { base: view.revision, chapter: i + 1, agent: o.by, before: '', after: text, reason: 'New chapter', reference: 'End of the book' }, decision: 'add', editor: o.by, why: 'New chapter' }, view);
      else if (person) view = authorEdit(book, i + 1, text, o.by, view);
      else view = decide(book, { edit: { base: view.revision, chapter: i + 1, agent: o.by, ...changedSpan(view.chapters[i], text), reason: 'Revised in the manuscript', reference: `Chapter ${i + 1}` }, decision: 'accept', editor: o.by, why: 'Recorded from the manuscript' }, view);
    });
    if (old && !changed.length) return { changed: [], revision: view.revision };
    if (!old) changed.unshift(1);
    saveBook(f.book, book);
    append(f.record, events, { type: 'sync', by: o.by, revision: view.revision, chapters: changed });
    return { changed, revision: view.revision };
  }),
  claims(dir, _, o) {
    const list = state(dir).claims;
    return list.filter(c => (!o.open || (c.blocking && !c.settled)) && (!o.chapter || c.chapter === +o.chapter));
  },
  rule: (dir, [id, verdict], o) => locked(files(path.resolve(dir)), () => {
    check(string(o.by), 'Say who checked it with --by NAME');
    const s = state(dir), { f, events } = open(dir), known = new Map(s.claims.map(c => [c.id, c]));
    const rulings = /\.json$/.test(id || '') ? JSON.parse(fs.readFileSync(id, 'utf8')) : [{ id, verdict, source: o.source, note: o.note }];
    check(Array.isArray(rulings) && rulings.length, 'Give a list of rulings');
    for (const r of rulings) {
      const c = known.get(r.id);
      check(c, `No claim ${r.id} in the current text. It may have been rewritten.`);
      check(Object.hasOwn(VERDICTS, r.verdict), `Use one of: ${Object.keys(VERDICTS).join(', ')}`);
      check(!['verified', 'cleared'].includes(r.verdict) || string(r.source), `${r.id}: "${r.verdict}" needs a source somebody else can open.`);
      check(r.verdict !== 'own' || o.by === s.editor, `Only ${s.editor} can confirm their own experience.`);
      check(!(c.kinds.includes('lived') && ['verified', 'opinion'].includes(r.verdict)), `${r.id} is a private scene. Only ${s.editor} can settle it, with "own".`);
    }
    for (const r of rulings) append(f.record, events, { type: 'claim', by: o.by, id: r.id, verdict: r.verdict, text: known.get(r.id).text.slice(0, 300), ...(r.source ? { source: r.source } : {}), ...(r.note ? { note: r.note } : {}) });
    return { ruled: rulings.length, open: state(dir).blocking.length };
  }),
  flag: (dir, [n, quote], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, view } = open(dir);
    check(view?.chapters[+n - 1]?.includes(quote || '\0'), 'Copy the exact words from that chapter.');
    check(string(o.why) && string(o.by), 'Say what must be checked with --why, and who found it with --by');
    append(f.record, events, { type: 'flag', by: o.by, chapter: +n, quote, why: o.why });
    return { id: claimId(`flag ${quote}`), chapter: +n };
  }),
  evidence: (dir, [file], o) => locked(files(path.resolve(dir)), () => {
    check(string(file) && EVIDENCE.includes(o.kind), `Give a file and --kind ${EVIDENCE.join('|')}`);
    const { f, events } = open(dir), bytes = fs.readFileSync(file), name = `${now().slice(0, 10)}-${o.kind}-${path.basename(file)}`, to = path.join(f.evidence, name);
    fs.writeFileSync(to, bytes, { flag: 'wx', mode: 0o600 });
    append(f.record, events, { type: 'evidence', kind: o.kind, file: name, sha256: createHash('sha256').update(bytes).digest('hex'), ...(o.note ? { note: o.note } : {}) });
    return { filed: to };
  }),
  only: (dir, [n, text], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, view, editor } = open(dir);
    check(view && +n >= 1 && +n <= view.chapters.length && string(text) && o.by === editor, `Give a chapter number and the thing itself, with --by "${editor}"`);
    append(f.record, events, { type: 'only', by: o.by, chapter: +n, text });
    return { chapter: +n, text };
  }),
  reader: (dir, [name], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, view, editor } = open(dir);
    check(view, 'There is no text to read yet');
    check(string(name) && (o.finished ? !o.stopped : +o.stopped >= 1 && +o.stopped <= view.chapters.length), 'Give a name and either --finished or --stopped CHAPTER');
    check(person(name, editor), 'Outside readers are people other than the author. An AI reading is not a reader report.');
    append(f.record, events, { type: 'reader', name, finished: !!o.finished, ...(o.stopped ? { stopped: +o.stopped } : {}), passedOn: !!o['passed-on'], revision: view.revision, ...(o.note ? { note: o.note } : {}) });
    return { name, finished: !!o.finished };
  }),
  loved: (dir, [name, quote], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, view, editor } = open(dir), chapter = view ? view.chapters.findIndex(t => string(quote) && t.includes(quote)) + 1 : 0;
    check(string(name), 'Say which reader quoted it');
    check(person(name, editor), 'Only outside readers count here, not the author and not an AI reading.');
    check(chapter, 'Copy the exact words from the text, so the line can be found again.');
    append(f.record, events, { type: 'loved', name, chapter, quote });
    return { name, chapter, quote };
  }),
  readers: dir => reception(dir),
  sign: (dir, [what], o) => locked(files(path.resolve(dir)), () => {
    const s = state(dir), { f, events } = open(dir);
    const allowed = [...SIGNS[s.lane], ...(s.form === 'fiction' ? ['continuity'] : [])];
    check(allowed.includes(what), `This book has these sign-offs: ${allowed.join(', ')}`);
    check(o.by === s.editor, `Only ${s.editor} signs this book.`);
    if (what === 'release') {
      const left = s.steps.filter(x => x.key !== 'release' && !x.done);
      check(!s.unsynced.length, 'manuscript/ has changes that are not recorded. Sync first.');
      check(!left.length, `Not ready to release. First: ${left.map(x => `${x.name.toLowerCase()} (${x.todo})`).join('; ')}`);
    }
    append(f.record, events, { type: 'sign', what, by: o.by, revision: s.revision, ...(o.note ? { note: o.note } : {}), ...(what === 'release' ? { declaration: s.declaration.level } : {}) });
    return { signed: what, revision: s.revision };
  }),
  build(dir, [out], o) {
    check(/\.epub$/.test(out || ''), 'Name the file to write, ending in .epub');
    const s = state(dir), { view } = open(dir);
    check(view, 'There is no text yet');
    const final = s.steps.every(x => x.done) && !s.unsynced.length, hex = view.revision;
    const chapters = view.chapters.map((t, i) => { const c = chapterHtml(t, `c${i + 1}n`); return { title: c.title || `Chapter ${i + 1}`, html: c.html }; });
    fs.writeFileSync(out, epub({ title: final ? s.title : `${s.title} (reading copy)`, author: o.author || s.editor, chapters, ...(o.cover ? { cover: new Uint8Array(fs.readFileSync(o.cover)) } : {}), id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`, note: final ? '' : `Reading copy of ${hex.slice(0, 12)}. Not approved for release: ${s.blocking.length} open.` }), { flag: 'wx' });
    return { out, final, revision: hex, ...(final ? { amazon: s.declaration } : { missing: s.steps.filter(x => !x.done).map(x => x.name) }) };
  }
};

export function book(argv) {
  const [action, ...rest] = argv, o = {}, args = [], flags = ['json', 'open', 'fiction', 'finished', 'passed-on'];
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) { args.push(rest[i]); continue; }
    const key = rest[i].slice(2);
    if (flags.includes(key)) o[key] = true; else { check(rest[i + 1] !== undefined && !rest[i + 1].startsWith('--'), `--${key} needs a value`); o[key] = rest[++i]; }
  }
  check(Object.hasOwn(ACTIONS, action || '') && args[0], USAGE);
  const result = ACTIONS[action](args[0], args.slice(1), o);
  return o.json ? JSON.stringify(result, null, 2) : print(action, result);
}

const clip = (t, n) => t.length > n ? `${t.slice(0, n - 1)}…` : t;
function print(action, r) {
  if (action === 'next') return [
    `${r.title} · ${LANES[r.lane].label}${r.form === 'fiction' ? ' · Fiction' : ''} · ${count(r.chapters, 'chapter')}, ${r.words.toLocaleString('en')} words`,
    r.steps.map(s => `${s.done ? '✓' : s === r.next ? '▸' : '○'} ${s.name}`).join('  '), '',
    r.next ? `Next: ${r.next.todo}` : `Approved. ${r.declaration.title}.`,
    ...(r.blocking.length ? ['', `Open: ${Object.entries(r.blocking.flatMap(c => c.kinds).reduce((t, k) => ({ ...t, [k]: (t[k] || 0) + 1 }), {})).map(([k, n]) => `${KINDS[k].toLowerCase()} ${n}`).join(', ')}`, `No source beside it: ${r.blocking.filter(c => !c.sourced).length}`] : [])
  ].join('\n');
  if (action === 'readers') return !r.readers && !r.carried.length ? 'No readers yet. Give the reading copy to one person who does not owe you kindness.' : [
    `${r.title} · ${count(r.readers, 'reader')} · ${r.finished} finished · ${r.passedOn.length} passed it on`,
    ...(r.stops.length ? ['', 'Where they put it down', ...r.stops.map(s => `  Chapter ${s.chapter}: ${s.names.join(', ')}`)] : []),
    ...(r.carried.length ? ['', 'Lines they carried away', ...r.carried.map(l => `  ${l.by.length} × ch${l.chapter}  ${clip(l.quote.replace(/\s+/g, ' '), 160)}`)] : []),
    ...(r.quiet.length ? ['', `Nobody has quoted chapter ${r.quiet.join(', ')} yet.`] : []),
    ...(r.passedOn.length ? ['', `Write to them first, by name: ${r.passedOn.join(', ')}.`] : [])
  ].join('\n');
  if (action === 'list') return r.map(b => b.error ? `${b.dir}\n  ${b.error}` : `${b.title} · ${b.lane} · ${b.stage} · ${b.words.toLocaleString('en')} words · ${b.open} open\n  ${b.todo}`).join('\n') || 'No books here.';
  if (action === 'claims') return r.map(c => `${c.id}  ch${c.chapter}  ${c.kinds.map(k => KINDS[k]).join(' + ')}${c.sourced ? '' : ' · no source'}${c.verdict === 'open' ? '' : ` · ${c.verdict}`}\n  ${clip(c.text, 220)}${c.why ? `\n  Check: ${c.why}` : ''}`).join('\n') + `\n\n${count(r.length, 'item')}`;
  return JSON.stringify(r, null, 2);
}

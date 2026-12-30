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
import { drift, readLines } from '../studio/core/lines.js';
import { PARTS, amazon, answers, summary } from '../studio/core/record.js';

export const VERDICTS = { verified: 'Checked against a source', own: "The author's own experience, confirmed by the author", opinion: 'A view or image, not a fact', cleared: 'Licensed, or free to use', kept: 'An announced insight the editor chose to keep', wrong: 'Must be rewritten or cut', open: 'Not settled' };
export const BASES = { measured: 'Somebody measured it and says how', estimate: 'A projection, a poll or an industry figure' };
export const EVIDENCE = ['draft', 'recording', 'conversation', 'notes', 'source'];
export const READERS = { wanted: 12, finished: 8, passedOn: 3 };
export const SIGNS = { author: ['structure', 'draft', 'revision', 'release'], house: ['brief', 'edit', 'release'] };

const USAGE = `author-os book <action> DIR [options]
  start DIR --title T --lane author|house --editor NAME [--fiction] [chapter.md ...]
  next DIR                      where the book is, what blocks it, the one next step
  list DIR                      every book under a folder
  sync DIR --by NAME            record changes made in manuscript/ (in the author lane, only the editor) and bring in
                                changes saved in the studio; --keep manuscript|studio when both changed a chapter
  claims DIR [--open] [--chapter N]
  rule DIR ID VERDICT --by NAME [--source S] [--note T]    verdict: ${Object.keys(VERDICTS).join(', ')}
       a number or a study also needs --basis ${Object.keys(BASES).join('|')} and --interest "who profits, or none known"
  rule DIR verdicts.json --by NAME
  sources DIR                   every source, what rests on it, how good it is and who profits
  flag DIR N "exact words" --why T --by NAME               a claim the scan missed
  lines DIR [--chapter N] [--voice FILE]                   marks and questions on the prose, never words
  evidence DIR FILE --kind ${EVIDENCE.join('|')} [--note T]
  only DIR N "the one thing only the author could know" --by NAME
  reader DIR NAME --finished | --stopped N  [--passed-on] [--note T]
  loved DIR NAME "exact words"  a line a reader quoted back to you
  readers DIR                   where readers stop, what they carry away, who passes it on
  sign DIR ${[...new Set(Object.values(SIGNS).flat())].join('|')}|continuity --by NAME [--note T]
  made DIR ${PARTS.join('|')} --by-hand | --tool NAME | --none  --by NAME [--note T]
  build DIR OUT.epub [--cover F] [--author NAME] [--lang en]
Add --json for data.`;

const now = () => new Date().toISOString();
const files = dir => ({ dir, book: path.join(dir, 'book.json'), record: path.join(dir, 'record.jsonl'), text: path.join(dir, 'manuscript'), evidence: path.join(dir, 'evidence') });
// A source is something another person can open. These are routes to a source, or a picture of one.
const NOT_A_SOURCE = /(?:google|bing|duckduckgo|yahoo|ecosia)\.[a-z.]+\/(?:search|\?q)|duckduckgo\.com\/\?|\b(?:chatgpt\.com|chat\.openai\.com|claude\.ai|perplexity\.ai|grok\.com|gemini\.google\.com|copilot\.microsoft\.com)\b|\bscreen ?shots?\b|\.(?:png|jpe?g|gif|webp|heic)(?:[?#]|$)|^\s*(?:chatgpt|claude|gemini|perplexity|copilot|grok|google|the internet|wikipedia)\s*$/i;
// An estimate may stand in a book when the sentence says it is one.
const HEDGE = /\b(?:estimat\w+|project(?:s|ed|ion|ions)|forecast\w*|predict\w*|expect\w*|approximate\w*|about|around|roughly|nearly|almost|perhaps|maybe|likely|may|might|could|suggest\w*|according to|by .{1,60} (?:count|account|accounting|reckoning)|report(?:s|ed)|survey\w*|poll\w*)\b/i;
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
// The same lock the desk and the connected editors take, so none of them can overwrite another's change.
function locked(f, run) {
  const lock = `${fs.existsSync(f.book) ? fs.realpathSync(f.book) : f.book}.lock`;
  try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch (e) { throw e.code === 'EEXIST' ? Error(`Another command is using this book. If none is, remove ${lock}`) : e; }
  try { return run(); } finally { fs.rmSync(lock, { force: true }); }
}
function saveBook(file, book) {
  const temp = `${file}.${randomUUID()}`;
  try { fs.writeFileSync(temp, JSON.stringify(book, null, 2) + '\n', { mode: 0o600, flag: 'wx' }); fs.renameSync(temp, file); } finally { fs.rmSync(temp, { force: true }); }
}
const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const chapterFiles = f => fs.existsSync(f.text) ? fs.readdirSync(f.text).filter(n => n.endsWith('.md')).sort(byName) : [];
// A chapter added in the studio needs a file that sorts after the last one, whatever the author calls the files.
function nextFile(names, n) {
  const last = names.at(-1), plain = `${String(n).padStart(2, '0')}-chapter.md`;
  const bumped = last?.replace(/^(\D*)(\d+).*$/, (_, word, digits) => `${word}${String(+digits + 1).padStart(digits.length, '0')}.md`);
  return !last ? plain : [plain, bumped].find(name => byName(last, name) < 0) || `${last.slice(0, -3)}z-${plain}`;
}

export function open(dir) {
  const f = files(path.resolve(dir));
  check(fs.existsSync(f.record), `${dir} is not a book folder. Start one with: author-os book start`);
  const events = readRecord(f.record), { lane, title, editor, form = 'nonfiction' } = events[0];
  const book = fs.existsSync(f.book) ? JSON.parse(fs.readFileSync(f.book, 'utf8')) : null, view = book && current(book);
  check(!view || view.lane === lane, `The ledger and the record disagree on the lane.`);
  return { f, events, lane, title, editor, form, book, view };
}

// Text can change in manuscript/ or in the studio, which writes the ledger. Comparing both with what they last
// agreed on says which side is newer, so neither silently undoes the other.
function compare({ f, events, book, view }) {
  const last = events.findLast(e => e.type === 'sync' && e.files) || null, latest = events.findLast(e => e.type === 'sync'), ledger = (view?.chapters || []).map(hash);
  // Records from before `files` was kept: if the ledger has not moved since that sync, it is what both agreed on.
  const base = latest && latest !== last ? (latest.revision === view?.revision ? ledger : null) : (last?.files || (book ? events[0].brought : []));
  const names = chapterFiles(f), texts = names.map(n => fs.readFileSync(path.join(f.text, n), 'utf8')), disk = texts.map(hash), out = { names, texts, manuscript: [], studio: [], both: [], missing: names.length < (base || ledger).length };
  if (!out.missing) for (let i = 0; i < Math.max(disk.length, ledger.length); i++) {
    if (disk[i] === ledger[i]) continue;
    out[base && ledger[i] === base[i] ? 'manuscript' : base && disk[i] === base[i] ? 'studio' : 'both'].push(i + 1);
  }
  out.synced = !out.missing && !out.manuscript.length && !out.studio.length && !out.both.length;
  return out;
}

// The state is worked out from the text and the record each time. Nothing here is a status somebody typed.
export function state(dir, opened = open(dir)) {
  const { f, events, lane, title, editor, form, book, view } = opened, chapters = view?.chapters || [];
  const verdicts = new Map(events.filter(e => e.type === 'claim').map(e => [e.id, e]));
  // What a reviewer found by reading, beyond what patterns can see. It stands for as long as the words do, in whichever chapter they now are.
  const flat = s => s.replace(/\s+/g, ' ').trim(), pages = chapters.map(flat), where = e => pages[e.chapter - 1]?.includes(flat(e.quote)) ? e.chapter : pages.findIndex(p => p.includes(flat(e.quote))) + 1;
  const flagged = events.filter(e => e.type === 'flag' && where(e)).map(e => ({ id: claimId(`flag ${e.quote}`), chapter: where(e), kinds: ['flag'], text: e.quote, why: e.why, by: e.by, sourced: false, blocking: true }));
  const claims = [...scanClaims(chapters, { lived: lane === 'house', fiction: form === 'fiction' }), ...flagged].map(c => {
    const v = verdicts.get(c.id), verdict = v?.verdict || 'open';
    // A licence question is settled only by "cleared", and an unfinished mark only by finishing the sentence.
    const settled = !['open', 'wrong'].includes(verdict) && !c.kinds.some(k => ['mark', 'note', 'working'].includes(k)) && (!c.kinds.includes('licence') || verdict === 'cleared') && (!c.kinds.includes('announced') || verdict === 'kept') && (!c.kinds.includes('lived') || verdict === 'own');
    return { ...c, verdict, settled, ...Object.fromEntries(['source', 'basis', 'interest'].filter(k => v?.[k]).map(k => [k, v[k]])), ...(v?.note ? { ruling: v.note } : {}) };
  });
  const blocking = claims.filter(c => c.blocking && !c.settled);
  const files_ = compare({ f, events, book, view });
  const people = new Map(events.filter(e => e.type === 'reader').map(e => [e.name.toLowerCase(), e])), readers = [...people.values()];
  const only = new Map(events.filter(e => e.type === 'only').map(e => [e.chapter, e.text]));
  const signed = Object.fromEntries(events.filter(e => e.type === 'sign').map(e => [e.what, e]));
  const evidence = events.filter(e => e.type === 'evidence'), finished = readers.filter(r => r.finished).length, passedOn = readers.filter(r => r.passedOn).length;
  const missing = chapters.map((_, i) => i + 1).filter(n => !only.has(n));
  const made = Object.fromEntries(events.filter(e => e.type === 'made').map(e => [e.part, e])), unsaid = PARTS.slice(1).filter(p => !made[p]);
  const loud = blocking.filter(c => c.kinds.includes('announced')).length;
  const marks = blocking.filter(c => c.kinds.some(k => ['mark', 'working', 'note'].includes(k)));
  const step = (key, name, done, todo) => ({ key, name, done: !!done, todo });
  // A novel has no sources to check, so its canon is what gets checked, and again after every change.
  const canon = form !== 'fiction' || (signed.continuity && signed.continuity.revision === view?.revision);
  const checks = step('verify', 'Verify', chapters.length && !blocking.length && canon, blocking.length ? `Settle ${count(blocking.length, 'claim')}: author-os book claims ${dir} --open` : `Check time, place, knowledge and objects across this exact version, then: author-os book sign ${dir} continuity`);
  const credits = step('credits', 'Credits', !unsaid.length, `Say how the ${unsaid.join(', ')} ${unsaid.length === 1 ? 'was' : 'were'} made: author-os book made ${dir} ${unsaid[0]} --by-hand, --tool NAME or --none`);
  const rework = `${marks.length ? `Finish ${count(marks.length, 'unfinished passage')}` : ''}${marks.length && loud ? ' and earn' : loud ? 'Earn' : ''}${loud ? ` or cut ${count(loud, 'line that announces its insight', 'lines that announce their insight')}` : ''}: author-os book claims ${dir} --open`;
  const release = step('release', 'Release', signed.release && signed.release.revision === view?.revision, signed.release ? 'The text changed after the release was approved. Approve this version again.' : `${editor} reads the finished file and approves this exact version: author-os book sign ${dir} release`);
  const steps = lane === 'author' ? [
    step('find', 'Find', evidence.some(e => ['recording', 'notes', 'conversation'].includes(e.kind)), `${editor} tells the book aloud and AI only asks questions. File the recording: author-os book evidence ${dir} FILE --kind recording`),
    step('structure', 'Structure', signed.structure, `AI attacks the outline and names the missing objection. ${editor} decides: author-os book sign ${dir} structure`),
    step('draft', 'Draft', chapters.length && signed.draft, chapters.length ? `${editor} keeps writing in manuscript/, then: author-os book sign ${dir} draft` : `${editor} writes the first chapter in manuscript/, then: author-os book sync ${dir}`),
    step('revise', 'Revise', chapters.length && !missing.length && !marks.length && !loud && signed.revision, marks.length || loud ? rework : missing.length ? `Say what only ${editor} could know in chapter ${missing[0]}: author-os book only ${dir} ${missing[0]} "..."` : `AI marks where attention drops, without offering words. ${editor} rewrites, then: author-os book sign ${dir} revision`),
    checks,
    step('judge', 'Judge', readers.length >= READERS.wanted && finished >= READERS.finished && passedOn >= READERS.passedOn, `Outside readers: ${readers.length} of ${READERS.wanted} reported, ${finished} of ${READERS.finished} finished, ${passedOn} of ${READERS.passedOn} passed it on.`),
    credits, release
  ] : [
    step('brief', 'Brief', signed.brief, `Agree the reader, the promise and the evidence: author-os book sign ${dir} brief`),
    step('draft', 'Draft', chapters.length, `Draft into manuscript/, then: author-os book sync ${dir}`),
    step('edit', 'Edit', chapters.length && !marks.length && !loud && signed.edit, marks.length || loud ? rework : `Finish structure, repetition and line edits, then: author-os book sign ${dir} edit`),
    checks, credits, release
  ];
  const list = n => `chapter ${n.join(', ')}`;
  const next = !files_.synced ? { key: 'sync', name: 'Sync', todo: files_.missing ? 'A chapter file is missing from manuscript/. Restore it.' : files_.both.length ? `Both the manuscript file and the studio changed ${list(files_.both)}. Compare them, then: author-os book sync ${dir} --keep manuscript or --keep studio` : files_.manuscript.length ? `${count(files_.manuscript.length, 'chapter file')} changed since the last record: author-os book sync ${dir}` : `The studio has newer text for ${list(files_.studio)}. Bring it into manuscript/: author-os book sync ${dir}` } : steps.find(s => !s.done);
  return { title, lane, form, editor, revision: view?.revision || null, chapters: chapters.length, words: chapters.reduce((n, t) => n + countWords(t), 0), steps, next: next || null, claims, blocking, synced: files_.synced, readers, evidence, signed, made, declaration: book && { ...amazon(summary(book)), answers: answers(summary(book), made) } };
}
const person = (name, editor) => name.toLowerCase() !== editor.toLowerCase() && !/\b(?:claude|gpt|chatgpt|gemini|codex|grok|llama|agent|ai)\b/i.test(name);

// What the book did to people. Lines count once per reader and only while they are still in the text.
export function reception(dir) {
  const opened = open(dir), { events, title, view } = opened, chapters = view?.chapters || [], { readers } = state(dir, opened), lines = new Map(), stops = {};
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
    const opened = open(dir), { f, events, lane, title, editor, book: old, view: before } = opened, found = compare(opened);
    check(string(o.by), 'Say who wrote the changes with --by NAME');
    check(lane !== 'author' || o.by === editor, `In the author lane only ${editor}'s own writing can be recorded.`);
    const { names, texts } = found;
    check(texts.length && texts.every(string), 'No chapters in manuscript/, or one is empty');
    check(!found.missing, 'A chapter file is missing from manuscript/. Restore it.');
    check(!o.keep || ['manuscript', 'studio'].includes(o.keep), 'Use --keep manuscript or --keep studio');
    check(!found.both.length || o.keep, `Both the manuscript file and the studio changed chapter ${found.both.join(', ')}. Compare them, then choose with --keep manuscript or --keep studio.`);
    const pulled = [...found.studio, ...(o.keep === 'studio' ? found.both : [])].filter(n => before.chapters[n - 1] !== undefined).sort((a, b) => a - b);
    check(o.keep !== 'studio' || found.both.every(n => before.chapters[n - 1] !== undefined), 'The studio does not have that chapter.');
    for (const n of pulled) texts[n - 1] = before.chapters[n - 1];
    const person = o.by === editor && lane === 'author', book = old || create(title, [texts[0]], lane), changed = [];
    let view = current(book);
    texts.forEach((text, i) => {
      if (view.chapters[i] === text) return;
      changed.push(i + 1);
      if (i >= view.chapters.length) view = person ? addChapter(book, text, o.by, view) : decide(book, { edit: { base: view.revision, chapter: i + 1, agent: o.by, before: '', after: text, reason: 'New chapter', reference: 'End of the book' }, decision: 'add', editor: o.by, why: 'New chapter' }, view);
      else if (person) view = authorEdit(book, i + 1, text, o.by, view);
      else view = decide(book, { edit: { base: view.revision, chapter: i + 1, agent: o.by, ...changedSpan(view.chapters[i], text), reason: 'Revised in the manuscript', reference: `Chapter ${i + 1}` }, decision: 'accept', editor: o.by, why: 'Recorded from the manuscript' }, view);
    });
    if (old && !changed.length && !pulled.length) return { changed: [], revision: view.revision };
    if (!old) changed.unshift(1);
    if (changed.length) saveBook(f.book, book);
    for (const n of pulled) fs.writeFileSync(path.join(f.text, names[n - 1] ||= nextFile(names, n)), texts[n - 1]);
    append(f.record, events, { type: 'sync', by: o.by, revision: view.revision, chapters: changed, files: texts.map(hash), ...(pulled.length ? { fromStudio: pulled } : {}) });
    return { changed, ...(pulled.length ? { fromStudio: pulled } : {}), revision: view.revision };
  }),
  claims(dir, _, o) {
    const list = state(dir).claims;
    return list.filter(c => (!o.open || (c.blocking && !c.settled)) && (!o.chapter || c.chapter === +o.chapter));
  },
  rule: (dir, [id, verdict], o) => locked(files(path.resolve(dir)), () => {
    check(string(o.by), 'Say who checked it with --by NAME');
    const opened = open(dir), s = state(dir, opened), { f, events } = opened, known = new Map();
    // The same words can stand in the text and in a quotation. One ruling answers for both, so it must satisfy both.
    for (const c of s.claims) known.set(c.id, { ...c, kinds: [...new Set([...(known.get(c.id)?.kinds || []), ...c.kinds])] });
    const rulings = /\.json$/.test(id || '') ? JSON.parse(fs.readFileSync(id, 'utf8')) : [{ id, verdict, source: o.source, note: o.note, basis: o.basis, interest: o.interest }];
    check(Array.isArray(rulings) && rulings.length, 'Give a list of rulings');
    for (const r of rulings) {
      const c = known.get(r.id);
      check(c, `No claim ${r.id} in the current text. It may have been rewritten.`);
      check(Object.hasOwn(VERDICTS, r.verdict), `Use one of: ${Object.keys(VERDICTS).join(', ')}`);
      check(!['verified', 'cleared'].includes(r.verdict) || string(r.source), `${r.id}: "${r.verdict}" needs a source somebody else can open.`);
      check(!string(r.source) || !NOT_A_SOURCE.test(r.source), `${r.id}: "${r.source}" is a way to find a source, or a picture of one. Name the original.`);
      if (r.verdict === 'verified' && c.kinds.some(k => ['number', 'study'].includes(k))) {
        check(Object.hasOwn(BASES, r.basis || '') && string(r.interest), `${r.id}: say what it rests on with --basis measured or --basis estimate, and who profits from it with --interest (or "none known").`);
        check(r.basis !== 'estimate' || HEDGE.test(c.text), `${r.id} is an estimate, but the sentence states it as fact. Say so in the sentence, then rule again.`);
      }
      check(c.kinds.includes('announced') ? ['kept', 'wrong', 'open'].includes(r.verdict) : r.verdict !== 'kept', c.kinds.includes('announced') ? `${r.id} announces its insight. Rewrite it, cut it, or ${s.editor} keeps it with "kept" and a reason.` : `${r.id}: "kept" is only for a line that announces its insight.`);
      check(r.verdict !== 'kept' || (o.by === s.editor && string(r.note)), `Only ${s.editor} can keep that line, with the reason in --note.`);
      check(r.verdict !== 'own' || o.by === s.editor, `Only ${s.editor} can confirm their own experience.`);
      check(!(c.kinds.includes('lived') && !['own', 'wrong', 'open'].includes(r.verdict)), `${r.id} is a private scene. Only ${s.editor} can settle it, with "own".`);
    }
    for (const r of rulings) append(f.record, events, { type: 'claim', by: o.by, id: r.id, verdict: r.verdict, text: known.get(r.id).text.slice(0, 300), ...Object.fromEntries(['source', 'note', 'basis', 'interest'].filter(k => string(r[k])).map(k => [k, r[k]])) });
    return { ruled: rulings.length, open: state(dir).blocking.length };
  }),
  flag: (dir, [n, quote], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, view } = open(dir);
    check(view?.chapters[+n - 1]?.includes(quote || '\0'), 'Copy the exact words from that chapter.');
    check(string(o.why) && string(o.by), 'Say what must be checked with --why, and who found it with --by');
    append(f.record, events, { type: 'flag', by: o.by, chapter: +n, quote, why: o.why });
    return { id: claimId(`flag ${quote}`), chapter: +n };
  }),
  sources(dir) {
    const s = state(dir), all = new Map();
    for (const c of s.claims.filter(c => c.source)) {
      const row = all.get(c.source) || { source: c.source, chapters: [], claims: 0, basis: [], interest: [], unsaid: 0 }, put = (k, v) => { if (v && !row[k].includes(v)) row[k].push(v); };
      row.claims++; put('chapters', c.chapter); put('basis', c.basis); put('interest', c.interest);
      if (c.verdict === 'verified' && !c.basis && c.kinds.some(k => ['number', 'study'].includes(k))) row.unsaid++;
      all.set(c.source, row);
    }
    return { title: s.title, sources: [...all.values()].sort((a, b) => b.claims - a.claims), unsaid: [...all.values()].reduce((n, r) => n + r.unsaid, 0) };
  },
  lines(dir, _, o) {
    const { lane, view } = open(dir), chapters = view?.chapters || [];
    check(chapters.length && (!o.chapter || chapters[+o.chapter - 1]), 'There is no such chapter yet');
    const mine = x => !o.chapter || x.chapter === +o.chapter;
    return { lane, lines: chapters.flatMap((t, i) => readLines(t, i + 1)).filter(mine), drift: drift(chapters, o.voice ? fs.readFileSync(o.voice, 'utf8') : '').filter(mine) };
  },
  made: (dir, [part], o) => locked(files(path.resolve(dir)), () => {
    const { f, events, lane, editor } = open(dir), how = [o['by-hand'] && 'hand', o.tool && 'tool', o.none && 'none'].filter(Boolean);
    check(PARTS.includes(part) && how.length === 1 && string(o.by), `Name one of ${PARTS.join(', ')}, then --by-hand, --tool NAME or --none, and who says so with --by`);
    check(part !== 'text' || (lane === 'house' && o.tool), lane === 'house' ? 'The ledger already says the text is not by hand. Name the tool with --tool.' : 'In the author lane the ledger answers for the text.');
    check(how[0] === 'tool' || o.by === editor, `Only ${editor} can say that no AI tool made it.`);
    append(f.record, events, { type: 'made', part, how: how[0], by: o.by, ...(o.tool ? { tool: o.tool } : {}), ...(o.note ? { note: o.note } : {}) });
    return state(dir).declaration?.answers || { [part]: o.none ? 'None' : o.tool || 'By hand' }; // no text yet, so nothing to declare about it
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
    const opened = open(dir), s = state(dir, opened), { f, events } = opened;
    const allowed = [...SIGNS[s.lane], ...(s.form === 'fiction' ? ['continuity'] : [])];
    check(allowed.includes(what), `This book has these sign-offs: ${allowed.join(', ')}`);
    check(o.by === s.editor, `Only ${s.editor} signs this book.`);
    if (what === 'release') {
      const left = s.steps.filter(x => x.key !== 'release' && !x.done);
      check(s.synced, 'manuscript/ has changes that are not recorded. Sync first.');
      check(!left.length, `Not ready to release. First: ${left.map(x => `${x.name.toLowerCase()} (${x.todo})`).join('; ')}`);
    }
    append(f.record, events, { type: 'sign', what, by: o.by, revision: s.revision, ...(o.note ? { note: o.note } : {}), ...(what === 'release' ? { declaration: s.declaration.level, answers: s.declaration.answers } : {}) });
    return { signed: what, revision: s.revision };
  }),
  build(dir, [out], o) {
    check(/\.epub$/.test(out || ''), 'Name the file to write, ending in .epub');
    // One reading of the book: what was approved and what is printed must be the same text.
    const opened = open(dir), s = state(dir, opened), { view } = opened;
    check(view, 'There is no text yet');
    const final = s.steps.every(x => x.done) && s.synced, hex = view.revision;
    const pictures = new Map(), root = fs.realpathSync(path.dirname(files(path.resolve(dir)).text));
    const picture = (src, alt) => {
      check(string(alt), `Say what ${src} shows, for readers who cannot see it: ![what it shows](${src}). For an ornament write ![decorative](${src}).`);
      const file = path.resolve(root, 'manuscript', decodeURIComponent(src));
      check(fs.existsSync(file) && fs.realpathSync(file).startsWith(root + path.sep), `The picture ${src} is not in the book's folder.`);
      const bytes = new Uint8Array(fs.readFileSync(file)), type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : '';
      check(type, `The picture ${src} must be a JPEG or PNG.`);
      if (!pictures.has(file)) pictures.set(file, { name: `image-${pictures.size + 1}.${type === 'jpeg' ? 'jpg' : 'png'}`, type, bytes });
      return pictures.get(file).name;
    };
    const chapters = view.chapters.map((t, i) => { const c = chapterHtml(t, `c${i + 1}n`, picture); return { title: c.title || `Chapter ${i + 1}`, heading: c.heading, html: c.html }; });
    check(!o.cover || s.made.cover?.how !== 'none', 'The record says this book has no cover, but you are adding one. Record it: author-os book made DIR cover');
    check(!pictures.size || s.made.images?.how !== 'none', 'The record says this book has no images, but it has. Record them: author-os book made DIR images');
    fs.writeFileSync(out, epub({ title: final ? s.title : `${s.title} (reading copy)`, author: o.author || s.editor, chapters, pictures: [...pictures.values()], lang: o.lang || 'en', ...(o.cover ? { cover: new Uint8Array(fs.readFileSync(o.cover)) } : {}), id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`, note: final ? '' : `Reading copy of ${hex.slice(0, 12)}. Not approved for release: ${s.blocking.length} open.` }), { flag: 'wx' });
    return { out, final, revision: hex, ...(final ? { amazon: s.declaration } : { missing: s.steps.filter(x => !x.done).map(x => x.name) }) };
  }
};

export function book(argv) {
  const [action, ...rest] = argv, o = {}, args = [], flags = ['json', 'open', 'fiction', 'finished', 'passed-on', 'by-hand', 'none'];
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
    r.next ? `Next: ${r.next.todo}` : `Approved. For Amazon, AI-made: ${Object.entries(r.declaration.answers).map(([k, v]) => `${k}: ${v}`).join('; ')}.`,
    ...(r.blocking.length ? ['', `Open: ${Object.entries(r.blocking.flatMap(c => c.kinds).reduce((t, k) => ({ ...t, [k]: (t[k] || 0) + 1 }), {})).map(([k, n]) => `${KINDS[k].toLowerCase()} ${n}`).join(', ')}`, `No source beside it: ${r.blocking.filter(c => !c.sourced).length}`] : [])
  ].join('\n');
  if (action === 'readers') return !r.readers && !r.carried.length ? 'No readers yet. Give the reading copy to one person who does not owe you kindness.' : [
    `${r.title} · ${count(r.readers, 'reader')} · ${r.finished} finished · ${r.passedOn.length} passed it on`,
    ...(r.stops.length ? ['', 'Where they put it down', ...r.stops.map(s => `  Chapter ${s.chapter}: ${s.names.join(', ')}`)] : []),
    ...(r.carried.length ? ['', 'Lines they carried away', ...r.carried.map(l => `  ${l.by.length} × ch${l.chapter}  ${clip(l.quote.replace(/\s+/g, ' '), 160)}`)] : []),
    ...(r.quiet.length ? ['', `Nobody has quoted chapter ${r.quiet.join(', ')} yet.`] : []),
    ...(r.passedOn.length ? ['', `Write to them first, by name: ${r.passedOn.join(', ')}.`] : [])
  ].join('\n');
  if (action === 'lines') return [
    ...r.lines.map(l => `ch${l.chapter}  ${l.title}\n  ${clip(l.quote, 200)}\n  ${l.ask}`),
    ...r.drift.map(d => `ch${d.chapter}  Sounds different here: ${d.signs.join(', ')}. ${d.own.sentence} words a sentence against ${d.base.sentence}.\n  Is that this chapter, or a different hand?`),
    `\n${count(r.lines.length + r.drift.length, 'place')} to look at. Every one may be right as it is.${r.lane === 'author' ? ' The author finds the words.' : ''}`
  ].join('\n');
  if (action === 'sources') return [
    ...r.sources.map(s => `${s.source}\n  ${count(s.claims, 'claim')} in chapter ${s.chapters.join(', ')}${s.basis.length ? ` · ${s.basis.join(' and ')}` : ''}${s.interest.length ? ` · who profits: ${s.interest.join('; ')}` : ''}`),
    `\n${count(r.sources.length, 'source')}.${r.unsaid ? ` ${count(r.unsaid, 'figure or finding', 'figures or findings')} ruled earlier without saying measured or estimate.` : ''}`
  ].join('\n');
  if (action === 'made') return Object.entries(r).map(([k, v]) => `AI-made ${k}: ${v}`).join('\n') + '\nAmazon asks this when you publish, and again each time you republish.';
  if (action === 'list') return r.map(b => b.error ? `${b.dir}\n  ${b.error}` : `${b.title} · ${b.lane} · ${b.stage} · ${b.words.toLocaleString('en')} words · ${b.open} open\n  ${b.todo}`).join('\n') || 'No books here.';
  if (action === 'claims') return r.map(c => `${c.id}  ch${c.chapter}  ${c.kinds.map(k => KINDS[k]).join(' + ')}${c.sourced ? '' : ' · no source'}${c.verdict === 'open' ? '' : ` · ${c.verdict}`}\n  ${clip(c.text, 220)}${c.why ? `\n  Check: ${c.why}` : ''}`).join('\n') + `\n\n${count(r.length, 'item')}`;
  return JSON.stringify(r, null, 2);
}

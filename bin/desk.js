import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { proof } from './proof.js';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const string = value => typeof value === 'string' && value.trim().length > 0;
function check(condition, message) {
  if (!condition) throw Error(message);
}
function save(file, value) {
  fs.writeFileSync(file, value, { flag: 'wx', mode: 0o600 });
}
function stored(value) {
  return JSON.stringify(value, null, 2) + '\n';
}
function replace(text, edit) {
  const pos = text.indexOf(edit.before);
  check(pos !== -1 && text.indexOf(edit.before, pos + 1) === -1,
    'Quote must match exactly once. Include more context.');
  const result = text.slice(0, pos) + edit.after + text.slice(pos + edit.before.length);
  check(string(result) && result !== text, 'Empty or unchanged chapter');
  return result;
}

// Replay decisions from the original text. Rejected edits remain visible in history.
export function current(book) {
  check(book.format === 1 && string(book.title) && Array.isArray(book.original) &&
    book.original.length && book.original.every(string) && Array.isArray(book.history), 'Invalid book');
  const chapters = [...book.original];
  let revision = hash([book.title, chapters]);
  for (const event of book.history) {
    const { edit, decision } = event;
    check(edit.base === revision && ['accept', 'reject'].includes(decision), 'Broken revision chain');
    const proposed = inspect(chapters, edit);
    if (decision === 'accept') chapters[edit.chapter - 1] = proposed;
    revision = hash([revision, event]);
  }
  check(book.head === revision, 'Book changed outside the desk. Restore a known copy.');
  return { title: book.title, revision, chapters };
}
function inspect(chapters, edit) {
  check(Number.isInteger(edit.chapter) && edit.chapter >= 1 && edit.chapter <= chapters.length,
    'Use a chapter number starting at 1');
  check([edit.agent, edit.before, edit.reason, edit.reference].every(string) &&
    typeof edit.after === 'string', 'Need agent, before, after, reason and reference');
  return replace(chapters[edit.chapter - 1], edit);
}
function review(book, edit) {
  const view = current(book);
  check(edit.base === view.revision, 'Stale proposal. Read the current chapter and submit a fresh proposal.');
  inspect(view.chapters, edit);
  return { edit, ticket: hash(edit) };
}

export function desk([action, file, ...args]) {
  check(string(file), 'desk init|show|check|accept|reject|export|proof BOOK ...');
  if (action === 'init') {
    const [title, ...paths] = args;
    const original = paths.map(p => fs.readFileSync(p, 'utf8'));
    const book = { format: 1, title, original, history: [], head: hash([title, original]) };
    current(book);
    save(file, stored(book));
    return { title, revision: book.head, chapters: original.length };
  }
  if (action === 'show') return current(read(file));
  if (action === 'check') return review(read(file), read(args[0]));
  if (action === 'export' || action === 'proof') {
    const view = current(read(file));
    const [out, option] = args;
    const body = action === 'proof' ? proof(view, option) : view.chapters[Number(option) - 1];
    check(string(body), 'Choose a chapter number');
    save(out, body);
    return { out, revision: view.revision };
  }
  check(['accept', 'reject'].includes(action), 'Unknown desk action');
  const [proposal, ticket, editor, why] = args;
  check(args.length === 4 && string(editor) && string(why), 'Supply proposal, ticket, editor and decision reason');
  const target = fs.realpathSync(file);
  const lock = target + '.lock';
  const temp = target + '.' + randomUUID();
  save(lock, String(process.pid));
  try {
    const book = read(target);
    const { edit, ticket: expected } = review(book, read(proposal));
    check(ticket === expected, 'Proposal changed. Check it again.');
    const event = { edit, decision: action, editor, why, at: new Date().toISOString() };
    book.history.push(event);
    book.head = hash([book.head, event]);
    current(book);
    save(temp, stored(book));
    fs.renameSync(temp, target);
    return { decision: action, revision: book.head };
  } finally {
    fs.rmSync(lock);
    fs.rmSync(temp, { force: true });
  }
}

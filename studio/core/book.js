// The book file: original chapters plus every decision, chained by hash.
// Shared by the browser studio, the desk command and the MCP server.
import { sha256 } from './sha256.js';

export const hash = value => sha256(JSON.stringify(value));
export const string = value => typeof value === 'string' && value.trim().length > 0;
export function check(condition, message) {
  if (!condition) throw Error(message);
}
export const countWords = text => (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;

// How much AI may do. The studio and the MCP server both enforce this.
export const MODES = {
  own: { label: 'I write every word', short: 'Questions only', replaces: false, drafts: false },
  edit: { label: 'Suggest edits', short: 'Small changes, with my approval', replaces: true, drafts: false },
  draft: { label: 'Draft with me', short: 'Whole passages, with my approval', replaces: true, drafts: true }
};
export const MAX_EDIT_GROWTH = 40; // new words one AI suggestion may bring in "Suggest edits" before it counts as drafting
// Words in the new text that were not in the old one. Swapping a paragraph for another of the same length still counts.
export function added(before, after) {
  const pool = new Map();
  for (const w of before.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || []) pool.set(w, (pool.get(w) || 0) + 1);
  let n = 0;
  for (const w of after.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || []) {
    const left = pool.get(w) || 0;
    if (left) pool.set(w, left - 1); else n++;
  }
  return n;
}

// Who may write this book. A lane is chosen before drafting and is part of the first hash, so it can never be switched.
export const LANES = {
  author: { label: 'Author lane', rule: 'The author writes every sentence. AI asks, checks and marks; it never supplies wording.' },
  house: { label: 'House lane', rule: 'AI may draft and edit. Every claim is checked, the AI text is declared and the author approves each release.' }
};
const LANE_REFUSAL = 'This book is in the author lane. Only the author\'s own words can enter it.';
const root = book => hash(book.lane === undefined ? [book.title, book.original] : [book.title, book.original, book.lane]);
export const ruleOf = book => book.lane === 'author' ? 'own' : Object.hasOwn(MODES, book.studio?.mode ?? '') ? book.studio.mode : undefined;

export function create(title, original, lane) {
  const book = { format: lane ? 3 : 1, title, ...(lane ? { lane } : {}), original: [...original], history: [] };
  book.head = root(book);
  current(book);
  return book;
}
function replace(text, edit) {
  const pos = text.indexOf(edit.before);
  check(pos !== -1 && text.indexOf(edit.before, pos + 1) === -1,
    'Quote must match exactly once. Include more context.');
  const result = text.slice(0, pos) + edit.after + text.slice(pos + edit.before.length);
  check(string(result) && result !== text, 'Empty or unchanged chapter');
  return result;
}
export function inspect(chapters, edit) {
  check(Number.isInteger(edit.chapter) && edit.chapter >= 1 && edit.chapter <= chapters.length,
    'Use a chapter number starting at 1');
  check([edit.agent, edit.before, edit.reason, edit.reference].every(string) &&
    typeof edit.after === 'string', 'Need agent, before, after, reason and reference');
  return replace(chapters[edit.chapter - 1], edit);
}
function step(view, event) {
  const { edit, decision } = event;
  check(edit && edit.base === view.revision && ['accept', 'reject', 'add'].includes(decision), 'Broken revision chain');
  check(view.lane !== 'author' || decision === 'reject' || edit.agent === 'author', LANE_REFUSAL);
  const chapters = [...view.chapters];
  if (decision === 'add') {
    check(edit.chapter === chapters.length + 1 && string(edit.after), 'A new chapter goes at the end');
    chapters.push(edit.after);
  } else {
    const proposed = inspect(chapters, edit);
    if (decision === 'accept') chapters[edit.chapter - 1] = proposed;
  }
  return { ...view, chapters, revision: hash([view.revision, event]) };
}
// Replay decisions from the original text. Rejected edits remain visible in history.
export function current(book) {
  check(book && [1, 2, 3].includes(book.format) && (book.format === 3) === (book.lane !== undefined) &&
    (book.lane === undefined || Object.hasOwn(LANES, book.lane)) && string(book.title) && Array.isArray(book.original) &&
    book.original.length && book.original.every(string) && Array.isArray(book.history), 'Invalid book');
  let view = { title: book.title, ...(book.lane ? { lane: book.lane } : {}), revision: root(book), chapters: [...book.original] };
  for (const event of book.history) view = step(view, event);
  check(book.head === view.revision, 'Book changed outside the desk. Restore a known copy.');
  return view;
}
export function review(book, edit) {
  const view = current(book);
  check(edit.base === view.revision, 'Stale proposal. Read the current chapter and submit a fresh proposal.');
  inspect(view.chapters, edit);
  return { edit, ticket: hash(edit) };
}
// Append one decision. Pass the known view to skip a full replay while typing.
export function decide(book, { edit, decision, editor, why, at }, view = current(book)) {
  check(string(editor) && string(why), 'Say who decided and why');
  const event = { edit, decision, editor, why, at: at || new Date().toISOString() };
  const next = step(view, event);
  book.history.push(event);
  book.head = next.revision;
  if (decision === 'add' && !book.lane) book.format = 2;
  return next;
}

// Turn typing into the same kind of record: the smallest changed span, widened until it is unique.
export function changedSpan(before, after) {
  if (before === after) return null;
  let start = 0;
  const limit = Math.min(before.length, after.length);
  while (start < limit && before[start] === after[start]) start++;
  let end = 0;
  while (end < limit - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  let from = start, to = before.length - end, room = 12;
  const unique = () => {
    const quote = before.slice(from, to);
    if (!quote.trim()) return false;
    const at = before.indexOf(quote);
    return at === from && before.indexOf(quote, at + 1) === -1;
  };
  while (!unique() && (from > 0 || to < before.length)) {
    from = Math.max(0, from - room);
    to = Math.min(before.length, to + room);
    room *= 2;
  }
  // Never cut a surrogate pair in half.
  if (/[\uDC00-\uDFFF]/.test(before[from] || '') && from > 0) from--;
  if (/[\uDC00-\uDFFF]/.test(before[to] || '')) to++;
  return { before: before.slice(from, to), after: after.slice(from, after.length - (before.length - to)) };
}
export function authorEdit(book, chapter, text, editor, view = current(book)) {
  const span = changedSpan(view.chapters[chapter - 1], text);
  if (!span) return view;
  const edit = { base: view.revision, chapter, agent: 'author', ...span, reason: 'Written by the author', reference: `Chapter ${chapter}` };
  return decide(book, { edit, decision: 'accept', editor, why: 'Author edit' }, view);
}
export function addChapter(book, text, editor, view = current(book)) {
  const edit = { base: view.revision, chapter: view.chapters.length + 1, agent: 'author', before: '', after: text, reason: 'New chapter', reference: 'End of the book' };
  return decide(book, { edit, decision: 'add', editor, why: 'New chapter' }, view);
}

// A pending proposal survives edits elsewhere: it is rebased only if its quote still matches exactly once.
export function rebase(view, proposal) {
  const edit = { ...proposal, base: view.revision };
  try { inspect(view.chapters, edit); return edit; } catch { return null; }
}
// True when `older` is an earlier state of the same book, so saving `newer` over it loses no decision.
export function continues(newer, older) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return newer.title === older.title && newer.lane === older.lane && same(newer.original, older.original) && Array.isArray(older.history) &&
    older.history.length <= newer.history.length && older.history.every((event, i) => same(event, newer.history[i]));
}
export const MAX_PASSAGE = 20000; // characters in one quote or replacement
export function allowed(mode, proposal) {
  if (proposal.before.length > MAX_PASSAGE || proposal.after.length > MAX_PASSAGE) return `One note may cover at most ${MAX_PASSAGE.toLocaleString('en')} characters.`;
  const rule = MODES[mode] || MODES.own;
  if (proposal.kind === 'question') return null;
  if (!rule.replaces) return 'This book is set to "I write every word". AI may ask questions, not write.';
  if (!rule.drafts && added(proposal.before, proposal.after) > MAX_EDIT_GROWTH)
    return `This book is set to "Suggest edits". A suggestion may bring in at most ${MAX_EDIT_GROWTH} new words.`;
  return null;
}

// How the book was made, counted from the decision history.
import { current, countWords } from './book.js';

export const RULES_CHECKED = '23 December 2026';
function added(before, after) {
  const pool = new Map();
  for (const w of before.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || []) pool.set(w, (pool.get(w) || 0) + 1);
  let n = 0;
  for (const w of after.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || []) {
    const left = pool.get(w) || 0;
    if (left) pool.set(w, left - 1); else n++;
  }
  return n;
}
export function summary(book) {
  const view = current(book);
  const out = { title: book.title, revision: view.revision, chapters: view.chapters.length, wordsAtStart: countWords(book.original.join('\n')), wordsNow: countWords(view.chapters.join('\n')), authorEdits: 0, accepted: 0, declined: 0, aiWords: 0, longest: 0, editors: {}, first: book.history[0]?.at || null, last: book.history.at(-1)?.at || null };
  for (const { edit, decision } of book.history) {
    if (edit.agent === 'author') { out.authorEdits++; continue; }
    const row = out.editors[edit.agent] ||= { accepted: 0, declined: 0 };
    if (decision === 'reject') { out.declined++; row.declined++; continue; }
    const n = added(edit.before, edit.after);
    out.accepted++; row.accepted++; out.aiWords += n; out.longest = Math.max(out.longest, n);
  }
  return out;
}
// Plain guidance from Amazon's published definitions. The author still answers for the whole book.
export function amazon(s) {
  if (!s.accepted) return { level: 'assisted', title: 'Nothing recorded here needs an AI declaration', text: 'No AI wording was accepted in this studio. Amazon calls brainstorming, checking and error-finding "AI-assisted" and does not ask you to declare it.' };
  if (s.longest <= 40) return { level: 'assisted', title: 'Your recorded edits look AI-assisted', text: `You accepted ${s.accepted} AI ${s.accepted === 1 ? 'suggestion' : 'suggestions'}, about ${s.aiWords} new words. Amazon calls text you wrote and then refined with AI "AI-assisted". It does not ask you to declare it.` };
  return { level: 'generated', title: 'Declare AI-generated text to Amazon', text: `At least one accepted passage added about ${s.longest} AI words. Amazon counts text created by an AI tool as "AI-generated", even after heavy editing, and asks you to declare it.` };
}

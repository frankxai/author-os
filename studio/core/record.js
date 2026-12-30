// How the book was made, counted from the decision history.
import { added, current, countWords } from './book.js';

export const RULES_CHECKED = '30 December 2026';
export function summary(book) {
  const view = current(book);
  const out = { title: book.title, ...(book.lane ? { lane: book.lane } : {}), revision: view.revision, chapters: view.chapters.length, wordsAtStart: countWords(book.original.join('\n')), wordsNow: countWords(view.chapters.join('\n')), authorEdits: 0, accepted: 0, declined: 0, aiWords: 0, longest: 0, editors: {}, first: book.history[0]?.at || null, last: book.history.at(-1)?.at || null };
  for (const { edit, decision } of book.history) {
    if (edit.agent === 'author') { out.authorEdits++; continue; }
    const row = out.editors[edit.agent] ||= { accepted: 0, declined: 0 };
    if (decision === 'reject') { out.declined++; row.declined++; continue; }
    const n = added(edit.before, edit.after);
    out.accepted++; row.accepted++; out.aiWords += n; out.longest = Math.max(out.longest, n);
  }
  return out;
}
// Everything Amazon asks about, one answer each. Text comes from the ledger, the rest from what the editor recorded.
// Amazon asks again whenever a book is edited and republished, so the answers stay with the book.
export const PARTS = ['text', 'cover', 'images', 'translation'];
export function answers(s, made = {}) {
  const level = amazon(s).level, tool = made.text?.tool, out = { text: level === 'generated' ? `Yes${tool ? `, with ${tool}` : ''}` : level === 'check' ? 'Check the accepted suggestions first' : 'No' };
  for (const part of PARTS.slice(1)) { const m = made[part]; out[part] = !m ? 'Not recorded' : m.how === 'tool' ? `Yes, with ${m.tool}` : m.how === 'none' ? 'No, there is none' : 'No'; }
  return out;
}
// Plain guidance from Amazon's published definitions. The author still answers for the whole book.
export function amazon(s) {
  if (s.lane === 'house') return { level: 'generated', title: 'Declare AI-generated text to Amazon', text: 'This book is in the house lane, where AI writes part of the text. Amazon counts that as "AI-generated", even after heavy editing, and asks you to declare it.' };
  if (!s.accepted) return { level: 'assisted', title: 'Nothing recorded here needs an AI declaration', text: 'No AI wording was accepted in this studio. Amazon calls brainstorming, checking and error-finding "AI-assisted" and does not ask you to declare it.' };
  // Amazon sets no minimum length, and a word count cannot tell a polished sentence from a new one.
  if (s.longest <= 40) return { level: 'check', title: 'Check your accepted suggestions before you answer Amazon', text: `You accepted ${s.accepted} AI ${s.accepted === 1 ? 'suggestion' : 'suggestions'}, about ${s.aiWords} new words. If AI only refined sentences you wrote, Amazon calls that "AI-assisted" and does not ask you to declare it. If AI created any of the text, declare it as "AI-generated", however short it is.` };
  return { level: 'generated', title: 'Declare AI-generated text to Amazon', text: `At least one accepted passage added about ${s.longest} AI words. Amazon counts text created by an AI tool as "AI-generated", even after heavy editing, and asks you to declare it.` };
}

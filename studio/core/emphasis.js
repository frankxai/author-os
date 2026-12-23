// *word* marks italics in the studio, the way Markdown does. A row of asterisks is a scene break.
const MARK = /(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu;

// The text for the checks. Both marks become spaces in front, so "*Mara*'s eyes" still reads "Mara's eyes"
// and everything outside the italics keeps its position.
export const plain = text => text.replace(MARK, '  $1');
export const hasItalics = text => text.search(MARK) !== -1;
export function italics(text) {
  return [...text.matchAll(MARK)].map(m => ({ from: m.index + 1, to: m.index + m[0].length - 1 }));
}
// Works on text that is already escaped for HTML, because escaping never adds an asterisk.
export const emphasise = html => html.replace(MARK, '<em>$1</em>');
// Where a quotation stands in the author's text. The check knows the exact place, which matters when a
// sentence appears twice; a quotation without a place is searched for.
export function span(text, quote, at) {
  const part = quote.replace(/\.\.\.$/, ''), flat = plain(text);
  // The check quotes text without marks, so its words are taken as they stand. Only a pasted quotation has marks.
  const want = flat.includes(part) ? part : plain(part);
  const start = Number.isInteger(at) && flat.startsWith(want, at) ? at : flat.indexOf(want);
  if (start === -1 || !want) return null;
  const marks = italics(text), back = p => marks.some(m => p > m.from && p <= m.to) ? p - 1 : p;
  return { from: back(start), to: back(start + want.length - 1) + 1 };
}

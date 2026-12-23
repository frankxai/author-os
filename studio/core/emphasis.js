// *word* marks italics in the studio, the way Markdown does. A row of asterisks is a scene break.
const MARK = /(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu;

// The same text for the checks: spaces take the place of the marks, so every position stays the same.
export const plain = text => text.replace(MARK, ' $1 ');
export const hasItalics = text => text.search(MARK) !== -1;
export function italics(text) {
  return [...text.matchAll(MARK)].map(m => ({ from: m.index + 1, to: m.index + m[0].length - 1 }));
}
// Works on text that is already escaped for HTML, because escaping never adds an asterisk.
export const emphasise = html => html.replace(MARK, '<em>$1</em>');
// Where a quotation stands, whether or not it was copied with its marks.
export function locate(text, quote) {
  const part = quote.replace(/\.\.\.$/, ''), exact = text.indexOf(part);
  return exact !== -1 ? exact : plain(text).indexOf(plain(part));
}

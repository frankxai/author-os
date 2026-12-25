// Turn an author's file into chapters. Everything happens on this computer.
const COUNT = '(?:[ivxlcdm]+|\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ]\\w+)?)';
const HEADING = new RegExp(`^\\s*(?:#{1,3}\\s+\\S.*|(?:chapter|part|book)\\s+${COUNT}\\b.{0,80}|prologue|epilogue|interlude)\\s*$`, 'i');

// A plain-text book is often cut at a fixed width, so one paragraph fills many lines. Here every line is a
// paragraph, so those lines are joined again. A line is joined only when the next word had no room on it,
// which leaves verse, lists, addresses and headings as they are.
export function joinLines(raw, markdown = false) {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n'), sizes = lines.map(l => l.trimEnd().length).filter(Boolean).sort((a, b) => a - b);
  const width = sizes[Math.floor((sizes.length - 1) * .98)] || 0;
  if (width < 55 || width > 100) return raw;
  // Signs that stand on a line of their own, a scene break above all, and the items of a list, notes, tags and tables.
  // When in doubt a line stays apart: that keeps a line break, and joining would lose one.
  const apart = /^\s*(?:[^\p{L}\p{N}]+$|[#>|]|[-*+•]\s|\(?(?:\d{1,3}[.)]|(?:[a-z]|[ivx]+)\))\s|\[[^\]]+\]:|<|[^|]*\s\|\s)/u, indent = l => /^\s*/.exec(l)[0].length;
  // A letter is often set in as a whole. In any other place an indented line opens a new paragraph.
  const setIn = lines.map(() => false);
  for (let from = 0, i = 0; i <= lines.length; i++) if (!lines[i]?.trim()) {
    if (i > from && lines.slice(from, i).every(l => indent(l) === indent(lines[from]))) setIn.fill(true, from, i);
    from = i + 1;
  }
  // "Chapter II" right under a full line is still a heading, but "chapter two" there is part of the sentence.
  const opens = l => HEADING.test(l) && !/^\s*\p{Ll}/u.test(l);
  // Lines between ``` marks, or set in by four spaces in a Markdown file, are code, and code is never prose.
  let fence = '';
  const code = lines.map(l => { const mark = /^\s*(```|~~~)/.exec(l)?.[1]; if (!mark || fence && mark !== fence) return !!fence || markdown && /^(?: {4}|\t)/.test(l); fence = fence ? '' : mark; return true; });
  const pair = i => !code[i] && !code[i + 1] && lines[i].trim() && lines[i + 1]?.trim() && !apart.test(lines[i + 1]) && (!indent(lines[i + 1]) || setIn[i]) && !opens(lines[i + 1]);
  // In real books prose ends up to 6 characters short of the margin, and verse at least 8.
  const full = i => lines[i].trimEnd().length + 1 + /\S+/.exec(lines[i + 1])[0].length >= width - 6;
  // Whole paragraphs of about the same length also look full, but a fixed width cuts in the middle of a sentence:
  // 9 of 10 times in real books, and never between paragraphs.
  const inside = i => !/[.!?…。？！؟][*_"”’»')\]]*$/u.test(lines[i].trimEnd()) && !/^[\s*_"“‘«'(\[]*\p{Lu}/u.test(lines[i + 1]);
  const pairs = lines.map((_, i) => i).filter(pair), wrapped = pairs.filter(full);
  if (pairs.length < 10 || wrapped.length < pairs.length * .8 || wrapped.filter(inside).length < wrapped.length / 2) return raw;
  let out = '', joined = false;
  lines.forEach((whole, i) => {
    const line = joined ? whole.trimStart() : whole;
    const heading = !joined && opens(whole);
    if (!pair(i) || !full(i) || heading || /(?: {2}|\\)$/.test(line)) { joined = false; out += line + (i < lines.length - 1 ? '\n' : ''); return; }
    // A dash or hyphen at the cut belongs to both words, unless the author put a space beside it.
    // In "short- and long-term" or "ten- to twenty-minute" the hyphen waits for a later word, so there the space stays.
    const tight = /(?:\S--|\S—|[\p{L}\p{N}]-)$/u.test(line.trimEnd()) || /^\s*(?:--|—)\S/.test(lines[i + 1]);
    const waits = /[\p{L}\p{N}]-$/u.test(line.trimEnd()) && /^\s*(?:(?:and|or|nor)(?=[\s,]|$)|to\s+[\p{L}\p{N}]+-)/iu.test(lines[i + 1]);
    out += line.trimEnd() + (tight && !waits ? '' : ' ');
    joined = true;
  });
  return out;
}

export function splitChapters(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const parts = [{ title: '', body: [] }];
  for (const line of lines) {
    if (HEADING.test(line)) parts.push({ title: line.replace(/^\s*#+\s*/, '').trim(), body: [] });
    else parts[parts.length - 1].body.push(line);
  }
  // "Chapter IV" on one line and "The Road Through the Forest" on the next are one heading.
  // A picture note, a scene break or a spoken line is not a title, so it stays in the text.
  for (const p of parts) {
    if (!/^(?:chapter|part|book)\s+\S+\.?$/i.test(p.title)) continue;
    const k = p.body.findIndex(line => line.trim());
    const line = p.body[k]?.trim();
    if (k !== -1 && k < 3 && line.length < 70 && /^[*_“"‘']*[\p{L}\p{N}]/u.test(line) && !/[.!?,;:"”’'…—–\]][*_]*$/.test(line) && !p.body[k + 1]?.trim()) { p.number = p.title; p.title = line; p.body.splice(k, 1); }
  }
  const chapters = parts.map(p => ({ title: p.title.replace(/\*/g, ''), number: p.number || NUMBER.exec(p.title)?.[1], text: p.body.join('\n').replace(/\n{3,}/g, '\n\n').trim() })).filter(p => p.text);
  // A table of contents repeats headings with nothing below them; those are already dropped.
  // Text above the first heading may be a title page or the story itself. Only the author can tell, so it stays.
  // Chapters named after a speaker or a diary repeat their titles. Then the number is what tells them apart.
  // The last line of a table of contents has the same number as its chapter, so it does not count as a repeat.
  const named = [...new Set(chapters.filter(c => c.number).map(c => `${label(c.number)}\n${tidy(c.title)}`.toLowerCase()))].map(x => x.split('\n')[1]), repeated = new Set(named).size < named.length;
  const title = c => repeated && c.number ? `${label(c.number)}: ${tidy(c.title)}` : tidy(c.title);
  return chapters.map((c, i) => ({ title: title(c) || (chapters.length > 1 ? 'Opening' : 'Chapter 1'), text: c.text, ...(!c.title && chapters.length > 1 && { early: true }) }));
}

// The number in "Chapter IV. The Door", which is there only when a title follows it.
// Only a hyphen joins two number words here, or "Chapter Twenty The Door" would lose its "The".
const NUMBER = new RegExp(`^((?:chapter|part)\\s+${COUNT.replace('- ', '-')})\\s*[.:\\-–—]*\\s+(?=\\S)`, 'iu');
const label = number => tidy(number.replace(/[\s.:\-–—]+$/, ''));
// "CHAPTER IV. WHAT JOHN RANCE HAD TO TELL." becomes "What John Rance Had to Tell".
function tidy(title) {
  let t = title.replace(NUMBER, '').replace(/\.$/, '').trim();
  if (t.length > 3 && t === t.toUpperCase()) t = t.toLowerCase().replace(/(?<![\p{L}'’])\p{L}/gu, c => c.toUpperCase()).replace(/\b(A|An|And|At|By|For|From|In|Of|On|Or|The|To|With|His|Has|Had)\b/g, (w, _, at) => at ? w.toLowerCase() : w).replace(/\bM\.d\b/g, 'M.D').replace(/^(Chapter|Part|Book) ([ivxlcdm]+)\b/i, (_, word, n) => `${word} ${n.toUpperCase()}`);
  return t.slice(0, 120);
}

// The size written in the file can lie, so count what really comes out.
export async function inflate(data, limit = 80e6) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), decoder = new TextDecoder();
  let text = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) { reader.cancel().catch(() => {}); throw Error('This Word file is too large to open here.'); }
    text += decoder.decode(value, { stream: true });
  }
}
async function unzipEntry(buffer, wanted) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < floor) throw Error('This is not a readable Word file. Save it as .docx or .txt and try again.');
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), unpacked = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    if (name === wanted) {
      if (unpacked > 80e6) throw Error('This Word file is too large to open here.');
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = new Uint8Array(buffer, start, packed);
      if (method === 0) return new TextDecoder().decode(data);
      return inflate(data);
    }
    at += 46 + nameLength + extra + comment;
  }
  throw Error('No text found in this Word file.');
}
const decode = s => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// Italics become *marks*. A mark inside a word or around another asterisk would not read back, so that text stays as it is.
function slanted(text, before = '', after = '') {
  if (text.includes('*')) return text;
  return text.split('\n').map((line, i, all) => {
    const [, a, core, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
    if (!core || !a && !i && /[\p{L}\p{N}*]$/u.test(before) || !b && i === all.length - 1 && /^[\p{L}\p{N}*]/u.test(after)) return line;
    return `${a}*${core}*${b}`;
  }).join('\n');
}
// Markdown and plain text also write italics as _word_.
const underscores = text => text.replace(/(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*[^\s_])_(?![\p{L}\p{N}_])/gu, '*$1*');

export function wordXmlToText(xml) {
  const out = [];
  xml = xml.replace(/<w:(pPrChange|rPrChange)\b[\s\S]*?<\/w:\1>/g, '');
  for (const p of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
    // The studio marks a line that follows the one above without a blank line between them.
    const gap = !out.length ? '' : /<w:pStyle w:val="NextLine"/.test(p) ? '\n' : '\n\n';
    const heading = /<w:pStyle w:val="(?:Heading[1-3]|Title|berschrift[1-3])"/i.test(p);
    const clean = p.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/g, '').replace(/<w:del [\s\S]*?<\/w:del>/g, '').replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '');
    const parts = [];
    let slant = false;
    for (const m of clean.matchAll(/<w:r(?=[ >])|<w:i(?: w:val="(\w+)")?\/>|<w:rStyle w:val="(Emphasis)"\/>|<w:t(?: [^>]*)?(?<!\/)>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)) {
      if (m[0] === '<w:r') slant = false;
      else if (m[2]) slant = true;
      else if (m[0].startsWith('<w:i')) slant = !/^(?:0|false|off)$/.test(m[1] || '');
      else {
        const text = m[4] ? (m[4] === 'tab' ? '\t' : '\n') : decode(m[3]), last = parts.at(-1);
        if (last && last.slant === slant) last.text += text; else parts.push({ slant, text });
      }
    }
    const text = parts.map(x => x.text).join('');
    if (heading && text.trim()) out.push(`${gap}# ${text.trim()}`);
    else out.push(gap + (HEADING.test(text) ? text : parts.map((x, i) => x.slant ? slanted(x.text, parts[i - 1]?.text, parts[i + 1]?.text) : x.text).join('')));
  }
  return out.join('');
}
// A title page names the book, and its author when a line says so: "by Ann Lee", or the Author style the
// studio itself writes. Anything else under the title may be a dedication or the first line, so it stays.
export function titlePage(xml) {
  const [first = '', second = ''] = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).filter(p => /<w:t[ >]/.test(p)), chapters = splitChapters(wordXmlToText(xml));
  if (!/<w:pStyle w:val="(?:Title|Titel)"/.test(first)) return chapters;
  const title = wordXmlToText(first).replace(/^#\s*/, '').trim().slice(0, 120), top = chapters[0], under = top?.text || '';
  const named = /<w:pStyle w:val="Author"/.test(second) || /^\*?by\s+\p{Lu}/iu.test(under);
  if (named && chapters.length > 1 && top.title === tidy(title) && !under.includes('\n') && under.split(/\s+/).length <= 8) { chapters.shift(); chapters.author = under.replace(/\*/g, '').replace(/^by\s+/i, ''); }
  chapters.book = title;
  return chapters;
}
export async function readFile(name, buffer) {
  if (/\.docx$/i.test(name)) return titlePage(await unzipEntry(buffer, 'word/document.xml'));
  if (/\.(txt|md|markdown|text)$/i.test(name)) {
    const raw = new TextDecoder().decode(buffer), text = joinLines(raw, /\.(?:md|markdown)$/i.test(name)), chapters = splitChapters(underscores(text));
    chapters.joined = text !== raw;
    return chapters;
  }
  throw Error('Open a .docx, .txt or .md file.');
}

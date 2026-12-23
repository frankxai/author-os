// Turn an author's file into chapters. Everything happens on this computer.
const HEADING = /^\s*(?:#{1,3}\s+\S.*|(?:chapter|part|book)\s+(?:[ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ]\w+)?)\b.{0,80}|prologue|epilogue|interlude)\s*$/i;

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
    if (k !== -1 && k < 3 && line.length < 70 && /^[*_“"‘']*[\p{L}\p{N}]/u.test(line) && !/[.!?,;:"”’'…—–\]][*_]*$/.test(line) && !p.body[k + 1]?.trim()) { p.title = line; p.body.splice(k, 1); }
  }
  const chapters = parts.map(p => ({ title: p.title.replace(/\*/g, ''), text: p.body.join('\n').replace(/\n{3,}/g, '\n\n').trim() })).filter(p => p.text);
  // A table of contents repeats headings with nothing below them; those are already dropped.
  // Text above the first heading may be a title page or the story itself. Only the author can tell, so it stays.
  return chapters.map((c, i) => ({ title: tidy(c.title) || (chapters.length > 1 ? 'Opening' : 'Chapter 1'), text: c.text, ...(!c.title && chapters.length > 1 && { early: true }) }));
}

// "CHAPTER IV. WHAT JOHN RANCE HAD TO TELL." becomes "What John Rance Had to Tell".
function tidy(title) {
  let t = title.replace(/^(?:chapter|part)\s+(?:[ivxlcdm]+|\d+|\p{L}+)\s*[.:\-–—]*\s+(?=\S)/iu, '').replace(/\.$/, '').trim();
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
    if (heading && text.trim()) out.push(`# ${text.trim()}`);
    else out.push(HEADING.test(text) ? text : parts.map((x, i) => x.slant ? slanted(x.text, parts[i - 1]?.text, parts[i + 1]?.text) : x.text).join(''));
  }
  return out.join('\n\n');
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
  if (/\.(txt|md|markdown|text)$/i.test(name)) return splitChapters(underscores(new TextDecoder().decode(buffer)));
  throw Error('Open a .docx, .txt or .md file.');
}

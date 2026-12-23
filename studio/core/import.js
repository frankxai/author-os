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
  for (const p of parts) {
    if (!/^(?:chapter|part|book)\s+\S+\.?$/i.test(p.title)) continue;
    const k = p.body.findIndex(line => line.trim());
    const line = p.body[k]?.trim();
    if (k !== -1 && k < 3 && line.length < 70 && !/[.!?,;:"”]$/.test(line) && !p.body[k + 1]?.trim()) { p.title = line; p.body.splice(k, 1); }
  }
  const chapters = parts.map(p => ({ title: p.title, text: p.body.join('\n').replace(/\n{3,}/g, '\n\n').trim() })).filter(p => p.text);
  // A table of contents repeats headings with nothing below them; those are already dropped.
  // Text above the first heading may be a title page or the story itself. Only the author can tell, so it stays.
  return chapters.map((c, i) => ({ title: tidy(c.title) || (chapters.length > 1 ? 'Opening' : 'Chapter 1'), text: c.text, ...(!c.title && chapters.length > 1 && { early: true }) }));
}

// "CHAPTER IV. WHAT JOHN RANCE HAD TO TELL." becomes "What John Rance Had to Tell".
function tidy(title) {
  let t = title.replace(/^(?:chapter|part)\s+(?:[ivxlcdm]+|\d+|\p{L}+)\s*[.:\-–—]*\s+(?=\S)/iu, '').replace(/\.$/, '').trim();
  if (t.length > 3 && t === t.toUpperCase()) t = t.toLowerCase().replace(/(?<![\p{L}'’])\p{L}/gu, c => c.toUpperCase()).replace(/\b(A|An|And|At|By|For|From|In|Of|On|Or|The|To|With|His|Has|Had)\b/g, (w, _, at) => at ? w.toLowerCase() : w).replace(/\bM\.d\b/g, 'M.D');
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

export function wordXmlToText(xml) {
  const out = [];
  for (const p of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
    const heading = /<w:pStyle w:val="(?:Heading[1-3]|Title|berschrift[1-3])"/i.test(p);
    const clean = p.replace(/<w:del [\s\S]*?<\/w:del>/g, '').replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '');
    const text = decode([...clean.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)].map(m => m[2] ? (m[2] === 'tab' ? '\t' : '\n') : m[1]).join(''));
    out.push(heading && text.trim() ? `# ${text.trim()}` : text);
  }
  return out.join('\n\n');
}
export async function readFile(name, buffer) {
  if (/\.docx$/i.test(name)) return splitChapters(wordXmlToText(await unzipEntry(buffer, 'word/document.xml')));
  if (/\.(txt|md|markdown|text)$/i.test(name)) return splitChapters(new TextDecoder().decode(buffer));
  throw Error('Open a .docx, .txt or .md file.');
}

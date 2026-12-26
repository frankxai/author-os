// The manuscript as a Word file, in standard manuscript format, with each finding as a comment.
import { zip } from './epub.js';
import { italics, plain, span } from './emphasis.js';

const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const run = (text, italic) => text ? `<w:r>${italic ? '<w:rPr><w:i/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>` : '';
const styled = (style, text) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${run(text)}</w:p>`;

// One comment for every passage a finding points at, each naming the other passage.
export function notes(findings, chapters, titles) {
  const out = [];
  const tidy = s => plain(s).replace(/\s+/g, ' ').trim();
  const name = e => e.chapter ? titles[e.chapter - 1] || `Chapter ${e.chapter}` : 'Your series facts';
  for (const f of findings) f.evidence.forEach((e, i) => {
    const text = e.chapter && chapters[e.chapter - 1], place = text && span(text, e.quote, e.at);
    if (!place) return;
    const rest = f.evidence.filter((_, k) => k !== i).map(o => `${name(o)}: "${tidy(o.quote)}"`);
    out.push({ chapter: e.chapter, ...place, lines: [`${f.title}. ${f.ask}`, ...rest] });
  });
  return out;
}

function paragraph(text, from, to, before, marks, comments, next) {
  const inside = p => p > from && p < to, cuts = new Set([from, to]), stars = new Set();
  const slants = marks.filter(m => m.from > from && m.to < to);
  for (const m of slants) { stars.add(m.from - 1); stars.add(m.to); for (const p of [m.from - 1, m.from, m.to, m.to + 1]) if (inside(p)) cuts.add(p); }
  const starts = [], ends = [];
  for (const c of comments) {
    if (c.from >= before && c.from < to) { const p = Math.max(c.from, from); starts.push([p, c.id]); cuts.add(p); }
    if (c.to > before && c.to <= to) { const p = Math.max(c.to, from); ends.push([p, c.id]); cuts.add(p); }
  }
  const at = [...cuts].sort((a, b) => a - b);
  let out = '';
  at.forEach((p, i) => {
    for (const [q, id] of ends) if (q === p) out += `<w:commentRangeEnd w:id="${id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${id}"/></w:r>`;
    for (const [q, id] of starts) if (q === p) out += `<w:commentRangeStart w:id="${id}"/>`;
    const next = at[i + 1];
    if (next !== undefined && !(stars.has(p) && next === p + 1)) out += run(text.slice(p, next), slants.some(m => p >= m.from && p < m.to));
  });
  const pause = /^[*#\s·•–—-]{1,9}$/.test(text.slice(from, to));
  const style = pause ? 'Pause' : next ? 'NextLine' : '';
  return `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${out}</w:p>`;
}
function chapterBody(text, comments) {
  const marks = italics(text);
  let before = 0, out = '';
  for (const line of text.matchAll(/[^\n]+/g)) {
    const from = line.index + line[0].length - line[0].trimStart().length, to = line.index + line[0].trimEnd().length;
    if (from >= to) continue;
    // Every line is a paragraph in Word. The style looks the same and only remembers that no blank line stood above,
    // so verse and addresses come back as they were.
    out += paragraph(text, from, to, before, marks, comments, before && !/\n\s*\n/.test(text.slice(before, from)));
    before = to;
  }
  return out;
}

const STYLES = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:line="480" w:lineRule="auto"/><w:ind w:firstLine="720"/></w:pPr></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="4800" w:after="240" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Author"><w:name w:val="Author"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:spacing w:before="1440" w:after="480" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Pause"><w:name w:val="Scene break"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="NextLine"><w:name w:val="Next line"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="CommentText"><w:name w:val="annotation text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style></w:styles>`;

export function docx({ title, author = '', chapters, comments = [] }) {
  const list = comments.map((c, id) => ({ ...c, id }));
  const document = `${HEAD}<w:document ${NS}><w:body>${styled('Title', title)}${author ? styled('Author', author) : ''}${chapters.map((c, i) => styled('Heading1', c.title || `Chapter ${i + 1}`) + chapterBody(c.text, list.filter(n => n.chapter === (c.number || i + 1)))).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${type}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${type}styles+xml"/><Override PartName="/word/settings.xml" ContentType="${type}settings+xml"/>${list.length ? `<Override PartName="/word/comments.xml" ContentType="${type}comments+xml"/>` : ''}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}styles" Target="styles.xml"/><Relationship Id="rId3" Type="${rel}settings" Target="settings.xml"/>${list.length ? `<Relationship Id="rId2" Type="${rel}comments" Target="comments.xml"/>` : ''}</Relationships>`],
    ['word/document.xml', document],
    ['word/styles.xml', STYLES],
    // Without this, Word opens the file as one from 2007.
    ['word/settings.xml', `${HEAD}<w:settings ${NS}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
    ...(list.length ? [['word/comments.xml', `${HEAD}<w:comments ${NS}>${list.map(c => `<w:comment w:id="${c.id}" w:author="Arcanea Author Studio" w:initials="AS">${c.lines.map(l => styled('CommentText', l)).join('')}</w:comment>`).join('')}</w:comments>`]] : [])
  ]);
}

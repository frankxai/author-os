// A finished e-book (EPUB 3) and a one-file reading page, made on the author's device.
import { emphasise } from './emphasis.js';
import { escapeHtml as h } from './world.js';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = bytes => { let c = -1; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
// EPUB readers accept uncompressed entries, so a small writer is enough. The date is fixed to keep files comparable.
export function zip(files) {
  const enc = new TextEncoder(), parts = [], index = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), body = typeof data === 'string' ? enc.encode(data) : data, sum = crc32(body);
    const head = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra)); v.setUint32(0, sig, true); return v; };
    const a = head(0x04034b50, 30), b = head(0x02014b50, 46);
    a.setUint16(4, 20, true); a.setUint16(6, 0x800, true); a.setUint16(12, 0x5c21, true); a.setUint32(14, sum, true); a.setUint32(18, body.length, true); a.setUint32(22, body.length, true); a.setUint16(26, n.length, true);
    b.setUint16(4, 20, true); b.setUint16(6, 20, true); b.setUint16(8, 0x800, true); b.setUint16(14, 0x5c21, true); b.setUint32(16, sum, true); b.setUint32(20, body.length, true); b.setUint32(24, body.length, true); b.setUint16(28, n.length, true); b.setUint32(42, at, true);
    parts.push(new Uint8Array(a.buffer), n, body); index.push(new Uint8Array(b.buffer), n); at += 30 + n.length + body.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  const all = [...parts, ...index, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

const clean = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const paragraphs = text => clean(text).replace(/\r/g, '').split(/\n\s*\n|\n/).map(p => p.trim()).filter(Boolean);
const body = text => { let first = true; return paragraphs(text).map(p => { if (/^[*#\s·•–—-]{1,9}$/.test(p)) { first = true; return '<hr/>'; } const c = first ? ' class="first"' : ''; first = false; return `<p${c}>${emphasise(h(p))}</p>`; }).join('\n'); };
const CSS = `body{font-family:serif;line-height:1.5;margin:5%}p{margin:0;text-indent:1.4em}p.first{text-indent:0}h1{font-size:1.5em;font-weight:normal;text-align:center;line-height:1.2;margin:18% 0 12%}hr{border:0;margin:1.6em auto;width:30%;border-top:1px solid}.by,.note p{text-align:center;text-indent:0}.note{margin-top:20%;font-size:.95em}blockquote{margin:1.2em 1.5em}blockquote p{text-indent:0}h2,h3,h4,h5,h6{font-size:1.1em;font-weight:normal;font-style:italic;line-height:1.3;margin:1.8em 0 .7em}sup{font-size:.7em;line-height:0}.notes{margin-top:3em;font-size:.85em}.notes aside{margin:0 0 .6em}figure{margin:1.6em 0;text-align:center}figure img,img.inline{max-width:100%;height:auto}img.inline{vertical-align:middle}figcaption{font-size:.85em;margin-top:.5em}table{border-collapse:collapse;margin:1.4em 0;font-size:.85em;width:100%}th,td{border-bottom:1px solid;padding:.45em .5em;text-align:left;vertical-align:top;font-weight:normal}thead th{font-weight:bold}.cover{margin:0;text-align:center}.cover img{max-width:100%;height:auto}`;

export function epub({ title, author = '', chapters, cover, pictures = [], id, lang = 'en', note = '', modified = new Date().toISOString() }) {
  const t = h(clean(title)), by = h(clean(author)), uid = `urn:uuid:${h(id)}`, stamp = modified.slice(0, 19) + 'Z';
  const page = (name, inner, type = '') => `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${h(lang)}" xml:lang="${h(lang)}"><head><title>${name}</title><link rel="stylesheet" type="text/css" href="book.css"/></head><body${type ? ` epub:type="${type}"` : ''}>${inner}</body></html>`;
  const items = chapters.map((c, i) => ({ file: `chapter-${i + 1}.xhtml`, id: `c${i + 1}`, name: h(clean(c.title || `Chapter ${i + 1}`)), text: c.text, html: c.html, heading: c.heading }));
  const jpeg = cover && cover[0] === 0xff, art = cover ? `cover.${jpeg ? 'jpg' : 'png'}` : '';
  // What the file really offers. It claims no conformance level: that takes a person who tested this exact book.
  const visual = art || pictures.length, features = ['tableOfContents', 'structuralNavigation', 'readingOrder', 'displayTransformability', ...(visual ? ['alternativeText'] : [])];
  const summary = `The text can be read aloud, enlarged and restyled, and moves by chapter and heading in reading order.${pictures.length ? ' Pictures that carry meaning are described.' : ''}`;
  const access = [['accessMode', 'textual'], ...(visual ? [['accessMode', 'visual']] : []), ['accessModeSufficient', 'textual'], ...features.map(f => ['accessibilityFeature', f]), ['accessibilityHazard', 'none'], ['accessibilitySummary', summary]].map(([k, v]) => `<meta property="schema:${k}">${v}</meta>`).join('');
  const files = [['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['book/book.opf', `<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${h(lang)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uid}</dc:identifier><dc:title>${t}</dc:title><dc:language>${h(lang)}</dc:language>${by ? `<dc:creator>${by}</dc:creator>` : ''}<meta property="dcterms:modified">${stamp}</meta>${access}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>${art ? `<item id="art" href="${art}" media-type="image/${jpeg ? 'jpeg' : 'png'}" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>` : ''}${pictures.map((p, i) => `<item id="i${i + 1}" href="${p.name}" media-type="image/${p.type}"/>`).join('')}<item id="front" href="title.xhtml" media-type="application/xhtml+xml"/>${items.map(c => `<item id="${c.id}" href="${c.file}" media-type="application/xhtml+xml"/>`).join('')}${note ? '<item id="made" href="made.xhtml" media-type="application/xhtml+xml"/>' : ''}</manifest><spine>${art ? '<itemref idref="cover"/>' : ''}<itemref idref="front"/><itemref idref="nav"/>${items.map(c => `<itemref idref="${c.id}"/>`).join('')}${note ? '<itemref idref="made"/>' : ''}</spine></package>`],
    ['book/nav.xhtml', page('Contents', `<nav epub:type="toc" role="doc-toc" id="toc" aria-labelledby="contents"><h1 id="contents">Contents</h1><ol>${items.map(c => `<li><a href="${c.file}">${c.name}</a></li>`).join('')}</ol></nav><nav epub:type="landmarks" aria-label="Landmarks" hidden=""><ol>${art ? '<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>' : ''}<li><a epub:type="toc" href="nav.xhtml">Contents</a></li><li><a epub:type="bodymatter" href="${items[0]?.file || 'title.xhtml'}">Start of the book</a></li></ol></nav>`)],
    ['book/book.css', CSS],
    ['book/title.xhtml', page(t, `<h1>${t}</h1>${by ? `<p class="by">${by}</p>` : ''}`, 'frontmatter')],
    ...items.map(c => [`book/${c.file}`, page(c.name, `<section epub:type="chapter" role="doc-chapter" aria-labelledby="${c.id}"><h1 id="${c.id}">${c.heading || c.name}</h1>\n${c.html ?? body(c.text)}</section>`, 'bodymatter')])];
  if (art) files.push([`book/${art}`, cover], ['book/cover.xhtml', page('Cover', `<div class="cover"><img src="${art}" alt="Cover of ${t}${by ? ` by ${by}` : ''}"/></div>`, 'cover')]);
  for (const p of pictures) files.push([`book/${p.name}`, p.bytes]);
  if (note) files.push(['book/made.xhtml', page('How this was made', `<div class="note"><p>${h(clean(note))}</p></div>`, 'backmatter')]);
  return zip(files);
}

// One file a friend can open on a phone: cover, text, and nothing that loads from anywhere.
export function readingPage({ title, author = '', chapters, cover = '', look, note = '', lang = 'en' }) {
  const t = h(clean(title)), by = h(clean(author)), art = /^data:image\/(?:png|jpeg);base64,[a-z0-9+/=]+$/i.test(cover) ? cover : '';
  return `<!doctype html>
<html lang="${h(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'"><meta name="referrer" content="no-referrer"><title>${t}${by ? `, by ${by}` : ''}</title><meta name="theme-color" content="${look.sky[0]}">
<style>:root{color-scheme:light dark;--page:light-dark(#fbf7ef,#0e1017);--ink:light-dark(#1b1a20,#ece5da);--soft:light-dark(#645d52,#aaa9b5)}*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:clamp(19px,1.3vw + 14px,23px)/1.62 "Iowan Old Style","Palatino Linotype",Palatino,"Noto Serif",Georgia,serif;overflow-wrap:break-word}
header{min-height:100svh;display:grid;place-items:center;padding:6vmin;background:linear-gradient(168deg,${look.sky.join(',')})}header img{display:block;width:auto;height:auto;max-width:min(100%,560px);max-height:88svh;border-radius:6px;box-shadow:0 40px 90px -30px #000c,0 0 0 1px #ffffff1c}header h1{color:${look.ink}}
main{max-width:34em;margin:auto;padding:clamp(56px,12vw,120px) 22px}h1,h2{font-weight:400;line-height:1.12;letter-spacing:-.015em;text-wrap:balance}h2{font-size:1.9em;margin:0 0 1.5em}section+section{margin-top:6em}p{margin:0;text-indent:1.4em;hanging-punctuation:first}p.first{text-indent:0}section>p.first:first-of-type::first-line{font-variant-caps:normal}hr{border:0;height:1.2em;margin:1em 0}hr::after{content:"";display:block;width:64px;margin:auto;border-top:1px solid var(--soft)}footer{max-width:34em;margin:auto;padding:0 22px 90px;color:var(--soft);font-size:.82em}footer p{text-indent:0;margin-top:.8em}.gone{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media print{header{min-height:0;break-after:page;background:none}section{break-before:page}body{font-size:12pt}}</style></head><body>
<header>${art ? `<h1 class="gone">${t}</h1><img src="${art}" alt="Cover of ${t}${by ? ` by ${by}` : ''}">` : `<h1>${t}</h1>`}</header>
<main>${chapters.map((c, i) => `<section><h2>${h(clean(c.title || `Chapter ${i + 1}`))}</h2>\n${body(c.text)}</section>`).join('\n')}</main>
<footer><p>${t}${by ? `, by ${by}` : ''}.</p>${note ? `<p>${h(clean(note))}</p>` : ''}</footer></body></html>`;
}

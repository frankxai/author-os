// The Markdown a manuscript really uses, as clean XHTML for an e-book: headings, quotes, lists, breaks, links and footnotes.
import { escapeHtml as h } from './world.js';

const links = s => s.replace(/\[([^\]^][^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
const strong = s => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/g, '<strong>$1</strong>').replace(/(?<![\w*])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?![\w*])/g, '<em>$1</em>').replace(/(?<![\w_])_(?=[^\s_])([^_]+?)(?<=\S)_(?![\w_])/g, '<em>$1</em>');

export function chapterHtml(markdown, prefix = 'n') {
  const notes = new Map(), order = [], ids = new Map();
  let title = '';
  const slug = name => { if (!ids.has(name)) ids.set(name, `${prefix}-${ids.size + 1}`); return ids.get(name); };
  const inline = (s, linkNotes = true) => strong(links(h(s.trim().replace(/[ \t]*\n[ \t]*(?=[—–])/g, '\u2028').replace(/[ \t]*\n[ \t]*/g, ' ')))).replace(/\u2028/g, '<br/>').replace(/\[\^([^\]]+)\]/g, (all, name) => {
    if (!linkNotes || !notes.has(name)) return all;
    const again = order.includes(name); if (!again) order.push(name);
    return `<sup><a epub:type="noteref" href="#${slug(name)}"${again ? '' : ` id="${slug(name)}-back"`}>${order.indexOf(name) + 1}</a></sup>`;
  });
  let text = markdown.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
  text = text.replace(/^\[\^([^\]]+)\]:[ \t]*(.*(?:\n[ \t]{2,}\S.*)*)/gm, (_, name, body) => { notes.set(name, body); return ''; });
  const out = [];
  let first = true;
  const render = (source, into) => {
    for (const raw of source.split(/\n\s*\n/)) {
      let block = raw.replace(/^\n+|\s+$/g, '');
      if (!block.trim()) continue;
      const head = block.match(/^(#{1,6})\s+(.+)/);
      if (head) {
        if (!title && head[1].length === 1) title = head[2].replace(/[*_`]/g, '').trim();
        else into.push(`<h${Math.max(3, Math.min(6, head[1].length + 1))}>${inline(head[2])}</h${Math.max(3, Math.min(6, head[1].length + 1))}>`);
        first = true; block = block.slice(head[0].length).trim();
        if (!block) continue;
      }
      if (/^\s*(?:[-*_·•]\s*){3,}$/.test(block)) { into.push('<hr/>'); first = true; continue; }
      if (/^\s*>/.test(block)) { const inner = []; render(block.replace(/^\s*>[ \t]?/gm, ''), inner); into.push(`<blockquote>${inner.join('')}</blockquote>`); first = true; continue; }
      const item = /^\s*(?:[-*+]|\d+[.)])\s+/;
      if (item.test(block)) {
        const tag = /^\s*\d/.test(block) ? 'ol' : 'ul', items = [];
        for (const line of block.split('\n')) if (item.test(line)) items.push(line.replace(item, '')); else items[items.length - 1] += `\n${line}`;
        into.push(`<${tag}>${items.map(i => `<li>${inline(i)}</li>`).join('')}</${tag}>`); first = true; continue;
      }
      into.push(`<p${first ? ' class="first"' : ''}>${inline(block)}</p>`); first = false;
    }
  };
  render(text, out);
  if (order.length) out.push(`<section class="notes" epub:type="footnotes"><h3>Notes</h3>${order.map((name, i) => `<aside epub:type="footnote" id="${slug(name)}"><p class="first"><a href="#${slug(name)}-back">${i + 1}.</a> ${inline(notes.get(name), false)}</p></aside>`).join('')}</section>`);
  return { title, html: out.join('\n') };
}

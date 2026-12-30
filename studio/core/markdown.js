// The Markdown a manuscript really uses, as clean XHTML for an e-book: headings, quotes, lists, breaks, links, tables, pictures and footnotes.
import { escapeHtml as h } from './world.js';

// A fenced example. One that is never closed is not a fence: its text is prose, and is read and checked as prose.
export const FENCE = /^ {0,3}(`{3,}|~{3,})[^\n`]*\n((?:.*\n)*?) {0,3}\1[`~]*[ \t]*$/gm;

// Working comments are never printed. One shown inside inline code is an example, so it stays.
const COMMENT = /(?<![`\\])(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?[^`]\1(?!`)|<!--([\s\S]*?)-->/g;
export const comments = text => [...text.matchAll(COMMENT)].filter(m => !m[1]).map(m => m[2]);
export const uncomment = text => text.replace(COMMENT, (all, code) => code ? all : '');

// Marks can overlap (***both***, **one *two***), but an e-book refuses crossed tags, so each is closed in order.
const nest = html => {
  const open = [];
  const out = html.replace(/<(\/?)(strong|em|a|code)\b[^>]*>/g, (tag, close, name) => {
    if (!close) { open.push([name, tag]); return tag; }
    const at = open.map(o => o[0]).lastIndexOf(name);
    if (at < 0) return '';
    const above = open.splice(at).slice(1);
    open.push(...above);
    return above.map(o => `</${o[0]}>`).reverse().join('') + tag + above.map(o => o[1]).join('');
  }) + open.map(o => `</${o[0]}>`).reverse().join('');
  return out.replace(/<(strong|em|a)\b[^>]*><\/\1>/g, '');
};
// Addresses are set aside while emphasis is read, because _ and * are ordinary characters in a link.
const links = (s, format) => {
  const to = [], held = s.replace(/\[([^\]^][^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_, words, url) => `\ue000${to.push(url) - 1}\ue001${words}\ue002`);
  return nest(format(held).replace(/\ue000(\d+)\ue001/g, (_, i) => `<a href="${to[i]}">`).replace(/\ue002/g, '</a>'));
};
const strong = s => s.replace(/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/g, '<strong>$1</strong>').replace(/(?<![\w*])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?![\w*])/g, '<em>$1</em>').replace(/(?<![\w_])_(?=[^\s_])([^_]+?)(?<=\S)_(?![\w_])/g, '<em>$1</em>');

// Splits a table row on its bars, keeping an escaped bar as text.
const cells = row => row.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const isTable = lines => lines.length > 1 && lines[0].includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[1]) && cells(lines[0]).length === cells(lines[1]).length;

// `picture(src, alt)` places an image and returns its file name; without it, images stay as text.
export function chapterHtml(markdown, prefix = 'n', picture = null) {
  const notes = new Map(), order = [], ids = new Map(), codes = [], literal = [];
  let title = '', heading = '', level = 1;
  const slug = name => { if (!ids.has(name)) ids.set(name, `${prefix}-${ids.size + 1}`); return ids.get(name); };
  const keep = html => `\ue004${literal.push(html) - 1}\ue005`;
  // Code and escaped characters mean themselves, so they are set aside before anything is read as a mark.
  const set = s => s.replace(/(?<![`\\])(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (_, mark, code) => keep(`<code>${h(code.replace(/\s*\n\s*/g, ' ').replace(/^ (.*\S.*) $/, '$1'))}</code>`)).replace(/\\([!-/:-@[-`{-~])/g, (_, c) => keep(h(c)));
  // A picture inside a sentence. One that cannot be read stops the build, so no artwork goes missing in silence.
  const shown = s => {
    if (!picture) return s;
    const out = s.replace(/!\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g, (_, words, src) => {
      const alt = words.replace(/\ue004(\d+)\ue005/g, (_, i) => literal[i].replace(/<[^>]+>/g, '')).trim(), plain = alt.toLowerCase() === 'decorative';
      return keep(`<img class="inline" src="${picture(src, alt)}" alt="${plain ? '' : h(alt)}"${plain ? ' role="presentation"' : ''}/>`);
    });
    if (/!\[[^\]]*\]\(/.test(out)) throw Error(`This picture cannot be read: ${out.match(/!\[[^\]]*\]\([^\n]{0,80}/)[0]}. Write ![what it shows](file.png), with no spaces in the file name.`);
    return out;
  };
  const inline = (s, linkNotes = true) => links(h(shown(set(s.trim())).replace(/[ \t]*\n[ \t]*(?=[—–])/g, '\u2028').replace(/[ \t]*\n[ \t]*/g, ' ')), strong).replace(/\u2028/g, '<br/>').replace(/\[\^([^\]]+)\]/g, (all, name) => {
    if (!linkNotes || !notes.has(name)) return all;
    const again = order.includes(name); if (!again) order.push(name);
    return `<sup><a epub:type="noteref" role="doc-noteref" href="#${slug(name)}"${again ? '' : ` id="${slug(name)}-back"`}>${order.indexOf(name) + 1}</a></sup>`;
  }).replace(/\ue004(\d+)\ue005/g, (_, i) => literal[i]);
  let text = uncomment(markdown.replace(/\r/g, '').replace(/[\ue000-\ue005]/g, '').replace(FENCE, (_, mark, code) => `\n\n\ue003${codes.push(code) - 1}\n\n`)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
  text = text.replace(/^\[\^([^\]]+)\]:[ \t]*(.*(?:\n(?:[ \t]*\n)*[ \t]{2,}\S.*)*)/gm, (_, name, body) => { notes.set(name, body); return ''; });
  const out = [];
  let first = true;
  // Headings and breaks end the paragraph above them, and so do a quote and a list, with or without an empty line.
  const apart = source => source.replace(/^[ \t]*(#{1,6}[ \t]+\S.*)$/gm, '\n\n$1\n\n').replace(/^[ \t]*((?:[*_·•][ \t]*){3,})$/gm, '\n\n$1\n\n').split(/\n\s*\n/).flatMap(block => {
    const lines = block.replace(/^\n+/, '').split('\n');
    if (/^\s*(?:>|[-*+]\s|\d+[.)]\s|\|)/.test(lines[0])) return [block];
    const at = lines.findIndex((l, i) => i && /^\s*(?:>|[-*+]\s|1[.)]\s)/.test(l));
    return at < 0 ? [block] : [lines.slice(0, at).join('\n'), lines.slice(at).join('\n')];
  }).reduce((all, block) => {
    // An indented block under a list still belongs to its last item.
    if (all.length && item.test(all.at(-1)) && /^(?: {2,}|\t)\s*\S/.test(block)) all[all.length - 1] += `\n\n${block}`; else all.push(block);
    return all;
  }, []);
  const item = /^\s*(?:[-*+]|\d+[.)])\s+/, deep = line => line.match(/^ */)[0].length;
  // Steps and their substeps: a deeper marker opens a list inside the item above it, and each level keeps its own kind and numbers.
  const list = block => {
    const lines = block.split('\n').map(l => l.replace(/^[ \t]+/, s => s.replace(/\t/g, '    '))), base = deep(lines[0]), lists = [];
    for (const line of lines) {
      if (item.test(line) && deep(line) < base + 2) {
        const from = line.match(/^\s*(\d+)/)?.[1], tag = from ? 'ol' : 'ul';
        if (lists.at(-1)?.tag !== tag) lists.push({ tag, from, items: [] });
        lists.at(-1).items.push([line.replace(item, '')]);
      } else lists.at(-1).items.at(-1).push(line);
    }
    return lists.map(({ tag, from, items }) => `<${tag}${from && +from !== 1 ? ` start="${+from}"` : ''}>${items.map(all => {
      const at = all.findIndex((l, i) => i && (!l.trim() || item.test(l))), rest = at < 0 ? [] : all.slice(at), inner = [], edge = Math.min(...rest.filter(l => l.trim()).map(deep));
      const words = inline((at < 0 ? all : all.slice(0, at)).join('\n'));
      if (rest.some(l => l.trim())) render(rest.map(l => l.slice(edge)).join('\n'), inner);
      return `<li>${words}${inner.join('')}</li>`;
    }).join('')}</${tag}>`).join('');
  };
  const render = (source, into) => {
    for (const raw of apart(source)) {
      const block = raw.replace(/^\n+|\s+$/g, '');
      if (!block.trim()) continue;
      if (block[0] === '\ue003') { into.push(`<pre><code>${h(codes[+block.slice(1)].replace(/\n$/, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''))}</code></pre>`); first = true; continue; }
      const head = block.match(/^(#{1,6})\s+(.+)/);
      if (head) {
        if (!title && head[1].length === 1) { heading = inline(head[2]); title = head[2].replace(/\\([!-/:-@[-`{-~])/g, '$1').replace(/\[\^[^\]]+\]/g, '').replace(/\[([^\]]+)\]\(https?:[^\s)]+\)/g, '$1').replace(/[*_`]/g, '').trim(); }
        else { level = Math.max(2, Math.min(6, head[1].length, level + 1)); into.push(`<h${level}>${inline(head[2])}</h${level}>`); } // never skips a level, so a screen reader can walk the outline
        first = true; continue;
      }
      if (/^\s*(?:[-*_·•]\s*){3,}$/.test(block)) { into.push('<hr/>'); first = true; continue; }
      if (/^\s*>/.test(block)) { const inner = []; render(block.replace(/^\s*>[ \t]?/gm, ''), inner); into.push(`<blockquote>${inner.join('')}</blockquote>`); first = true; continue; }
      const image = picture && block.match(/^!\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)(?:\s*\n([\s\S]+))?$/);
      if (image) {
        const [, alt, src, caption] = image, name = picture(src, alt), plain = alt.trim().toLowerCase() === 'decorative';
        into.push(`<figure><img src="${name}" alt="${plain ? '' : h(alt.trim())}"${plain ? ' role="presentation"' : ''}/>${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`); first = true; continue;
      }
      const rows = block.split('\n');
      if (isTable(rows)) {
        const [top, , ...rest] = rows, names = cells(top);
        into.push(`<table><thead><tr>${names.map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${rest.map(r => { const c = cells(r); return `<tr>${names.map((_, i) => i ? `<td>${inline(c[i] || '')}</td>` : `<th scope="row">${inline(c[0])}</th>`).join('')}</tr>`; }).join('')}</tbody></table>`); first = true; continue;
      }
      if (item.test(block)) { into.push(list(block)); first = true; continue; }
      into.push(`<p${first ? ' class="first"' : ''}>${inline(block)}</p>`); first = false;
    }
  };
  render(text, out);
  if (order.length) out.push(`<section class="notes" epub:type="footnotes"><h2>Notes</h2>${order.map((name, i) => `<aside epub:type="footnote" role="doc-footnote" id="${slug(name)}"><p class="first"><a role="doc-backlink" href="#${slug(name)}-back" aria-label="Back to note ${i + 1} in the text">${i + 1}.</a> ${notes.get(name).split(/\n[ \t]*\n/).map(p => inline(p, false)).join('</p><p>')}</p></aside>`).join('')}</section>`);
  return { title, heading, html: out.join('\n') };
}

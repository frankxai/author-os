const styles = {
  folio: ['#f8f4eb','#24251f','#94442d','Georgia,serif'],
  field: ['#f4f7f5','#162b30','#166454','system-ui,sans-serif'],
  dusk: ['#1d2027','#f2eade','#ecc792','Georgia,serif']
};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function proof({title, chapters, revision}, style = 'folio') {
  if (!Object.hasOwn(styles, style)) throw Error('Choose folio, field or dusk');
  const [paper, ink, accent, face] = styles[style];
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>
body{background:${paper};color:${ink};font:clamp(18px,2.1vw,22px)/1.65 ${face};margin:0 auto;padding:7vw;max-width:60ch;overflow-wrap:anywhere}
header,section{border-top:1px solid;padding:1rem 0 3rem}
small,a,h2,footer{font:500 1rem/1.6 system-ui;color:${accent}}
h1{font-size:clamp(2.6rem,8vw,6rem);font-weight:400;line-height:1.04;letter-spacing:-.04em;margin:.55em 0}
a{display:inline-block;margin-right:1em;padding:.6em 0}
p{white-space:pre-wrap;orphans:3;widows:3}
section p:first-of-type:first-letter{font-size:1.65em;color:${accent}}
@media print{body,small,h2,footer,section p:first-of-type:first-letter{color:black;background:white}body{font-size:12pt;padding:0}nav{display:none}section{break-before:page}}
</style>
<header><small>AuthorOS　/　Reading proof</small><h1>${escape(title)}</h1>
<nav>${chapters.map((_,i)=>`<a href="#c${i+1}">Chapter ${i+1}</a>`).join('')}</nav></header>
<main>${chapters.map((s,i)=>`<section id="c${i+1}"><h2>Chapter ${i+1}</h2>${s.split(/(?:\r?\n){2,}/).map(p=>`<p>${escape(p)}</p>`).join('')}</section>`).join('')}</main>
<footer>Private proof · ${revision.slice(0,12)}</footer>`;
}

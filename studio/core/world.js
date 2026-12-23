// Builds the reader-facing world page: one HTML file, no tracking, no outside requests.
// Facts after the chapter the author chose are left out of the file, not just hidden.
import { appearances } from './continuity.js';
import { arrange, starMap } from './starmap.js';

export const THEMES = {
  night: { name: 'Night', ink: '#f4ede3', soft: '#b3b5c4', page: '#0b0d14', panel: '#151929', line: '#2c3150', person: '#e6cf9f', place: '#57d1c9', sky: ['#07080e', '#121833', '#3a2c63'], light: false },
  dawn: { name: 'Dawn', ink: '#241a2e', soft: '#66586f', page: '#fbf3ea', panel: '#ffffff', line: '#dccbc4', person: '#a8431f', place: '#1f6d74', sky: ['#c8d5e6', '#f3d9cf', '#fbeedd'], light: true }
};
const HEX = /^#[0-9a-f]{6}$/i;
// Kit themes arrive as data. Only colours and a name are read, so a theme file cannot carry code.
export function readTheme(raw) {
  const t = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const keys = ['ink', 'soft', 'page', 'panel', 'line', 'person', 'place'];
  if (!t || typeof t.name !== 'string' || !keys.every(k => HEX.test(t[k])) || !Array.isArray(t.sky) || t.sky.length !== 3 || !t.sky.every(c => HEX.test(c))) throw Error('This is not a world theme file.');
  return { name: t.name.slice(0, 40), ...Object.fromEntries(keys.map(k => [k, t[k]])), sky: [...t.sky], light: !!t.light };
}
export const PROVIDERS = { kit: { name: 'Kit', field: 'email_address' }, mailerlite: { name: 'MailerLite', field: 'fields[email]' }, buttondown: { name: 'Buttondown', field: 'email' }, other: { name: 'Another service', field: 'email' } };

export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function safeUrl(url) {
  try { const u = new URL(String(url).trim()); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
}

export function worldData(chapters, cast, { through = chapters.length } = {}) {
  const shown = cast.filter(e => e.shown !== false);
  const seen = appearances(chapters.slice(0, through), shown);
  shown.forEach((e, i) => {
    if (seen.nodes[i].first) return;
    const first = Math.min(...(e.facts || []).map(f => f.chapter).filter(Boolean), Infinity);
    if (first <= through) { seen.nodes[i].first = first; seen.nodes[i].count = 1; }
  });
  const map = arrange(seen);
  const byName = new Map(shown.map(e => [e.name, e]));
  map.nodes = map.nodes.map(n => {
    const e = byName.get(n.name);
    return { ...n, line: e.line || '', facts: (e.facts || []).filter(f => f.text?.trim() && f.chapter <= through).sort((a, b) => a.chapter - b.chapter).map(f => ({ chapter: Math.max(f.chapter, n.first), text: f.text.trim() })) };
  });
  return map;
}

export function worldPage({ title, author, chapters, cast, world = {}, theme }) {
  const through = Math.min(world.through || chapters.length, chapters.length);
  const data = worldData(chapters, cast, { through });
  const t = theme || THEMES[world.theme] || THEMES.night;
  const h = escapeHtml;
  const formUrl = safeUrl(world.form?.url), bookUrl = safeUrl(world.book?.url);
  const field = (PROVIDERS[world.form?.provider] || PROVIDERS.other).field;
  const art = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(world.art || '') ? world.art : '';
  const people = data.nodes.filter(n => n.kind === 'person'), places = data.nodes.filter(n => n.kind === 'place');
  const entry = n => `<li data-first="${n.first}"><h3>${h(n.name)}</h3><p class="line">${h(n.line)}</p>${n.facts.map(f => `<p data-first="${f.chapter}">${h(f.text)}</p>`).join('')}</li>`;
  const json = JSON.stringify({ nodes: data.nodes, links: data.links }).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
  const sample = world.opening?.trim();
  return `<!doctype html>
<html lang="${h(world.lang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:;form-action https:;base-uri 'none'">
<meta name="referrer" content="no-referrer"><title>${h(title)}: explore the world</title><meta name="description" content="${h(world.hook)}"><meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(world.hook)}"><meta name="theme-color" content="${t.page}">
<style>
:root{color-scheme:${t.light ? 'light' : 'dark'};--ink:${t.ink};--soft:${t.soft};--page:${t.page};--panel:${t.panel};--line:${t.line};--person:${t.person};--place:${t.place};--book:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;--ui:system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--page);color:var(--ink);font:18px/1.6 var(--book);overflow-wrap:anywhere}
.sky{position:relative;min-height:100svh;display:grid;grid-template:'head map' 1fr 'dock map' auto/minmax(0,.86fr) minmax(0,1.3fr);background:radial-gradient(90% 70% at 74% 108%,color-mix(in srgb,var(--person) ${t.light ? 26 : 34}%,transparent),transparent 70%),radial-gradient(70% 80% at 92% 10%,color-mix(in srgb,var(--place) 22%,transparent),transparent 72%),linear-gradient(168deg,${t.sky.join(',')});overflow:hidden}
.art{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.34;mask-image:linear-gradient(#000 20%,transparent)}
.head,.dock{position:relative;z-index:2;padding:clamp(28px,5vw,76px) 0 clamp(20px,4vw,56px) clamp(18px,5vw,76px)}.head{grid-area:head;align-self:center;padding-bottom:0}.dock{grid-area:dock}
h1{font-size:clamp(46px,7.4vw,118px);font-weight:400;line-height:.98;letter-spacing:-.03em;margin:0;text-wrap:balance}.by{margin:12px 0 0;color:var(--soft);font-size:18px}.hook{max-width:34em;font-size:clamp(18px,1.9vw,23px);line-height:1.45;margin:18px 0 0}
.map{grid-area:map;position:relative;z-index:1;min-height:min(62svh,560px)}.map svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.dust circle{fill:var(--ink)}.lines line{stroke:var(--ink);stroke-width:var(--w,1);stroke-dasharray:1;stroke-dashoffset:1;opacity:0;transition:stroke-dashoffset 1.1s ease,opacity .5s}.lines line.lit{stroke-dashoffset:0;opacity:.34}.lines line.dim{opacity:.06}
.star{opacity:0;pointer-events:none;transition:opacity .8s;outline:none}.star.lit{opacity:1;pointer-events:auto;cursor:pointer}.star.lit.dim{opacity:.32}.star .touch{fill:transparent}.star .core{fill:var(--person)}.star .halo{opacity:.72;transition:opacity .4s}.star.place .core{fill:var(--place)}.star .ring{fill:none;stroke:var(--place);stroke-width:1.6}.star:hover .halo,.star.picked .halo,.star:focus-visible .halo{opacity:1.25}.star:focus-visible .touch{stroke:var(--ink);stroke-width:2}
.star text{fill:var(--ink);font:500 15px var(--ui);paint-order:stroke;stroke:${t.light ? t.page : t.sky[1]};stroke-width:4px;stroke-linejoin:round}
.card{position:absolute;z-index:3;right:clamp(14px,4vw,56px);top:clamp(14px,4vw,48px);width:min(360px,calc(100% - 28px));background:color-mix(in srgb,var(--panel) 82%,transparent);backdrop-filter:blur(22px) saturate(1.5);border:1px solid color-mix(in srgb,var(--ink) 18%,transparent);border-radius:22px;padding:22px 24px;box-shadow:0 30px 70px -30px #000a}.card.low{top:auto;bottom:clamp(14px,4vw,48px)}.card[hidden]{display:none}.card h2{margin:0;font-weight:400;font-size:30px;line-height:1.1}.card p{margin:10px 0 0;font-size:17px;line-height:1.5}.card .line{color:var(--soft)}.card button{position:absolute;right:10px;top:10px;width:44px;height:44px;border:0;background:none;color:inherit;font:24px var(--ui);cursor:pointer}
.dock label{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:space-between;font:600 17px var(--ui)}.dock output{color:var(--soft);font-weight:500}input[type=range]{width:100%;height:44px;margin:0;accent-color:var(--person);cursor:pointer}
main{max-width:1160px;margin:auto;padding:clamp(56px,8vw,120px) clamp(18px,5vw,56px)}main h2{font-size:clamp(32px,4.4vw,56px);font-weight:400;line-height:1.05;letter-spacing:-.02em;margin:0 0 24px;text-wrap:balance}
ul{list-style:none;margin:0 0 clamp(56px,7vw,96px);padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:34px 48px}li{border-top:1px solid var(--line);padding-top:16px}li h3{font-size:25px;font-weight:400;margin:0;line-height:1.2}li p{margin:8px 0 0}.line{color:var(--soft)}[data-first].later{display:none}
.open{max-width:62ch;margin:0 0 clamp(56px,7vw,96px);white-space:pre-line}.open p:first-letter{font-size:3.1em;float:left;line-height:.82;padding:.07em .1em 0 0;color:var(--person)}
.join{background:var(--panel);border-top:1px solid var(--line)}.join>div{max-width:1160px;margin:auto;padding:clamp(48px,7vw,96px) clamp(18px,5vw,56px)}.join p{max-width:46ch;font-size:20px}.join h2{font-size:clamp(32px,4.8vw,62px);font-weight:400;line-height:1.04;letter-spacing:-.02em;margin:0;text-wrap:balance}form{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px;max-width:620px}form label{flex-basis:100%;font:600 16px var(--ui)}form input{flex:1 1 240px;min-height:54px;padding:0 18px;border:1px solid var(--soft);border-radius:14px;background:var(--page);color:var(--ink);font:17px var(--ui)}button.go,a.go{min-height:54px;padding:0 26px;border:0;border-radius:14px;background:var(--person);color:${t.light ? '#fff' : t.page};font:650 17px/54px var(--ui);cursor:pointer;text-decoration:none;display:inline-block}a.go{margin-top:26px}
:focus-visible{outline:3px solid var(--place);outline-offset:3px}footer{padding:26px clamp(18px,5vw,56px);color:var(--soft);font:15px/1.5 var(--ui)}
@media(max-width:820px){.sky{grid-template:'head' auto 'map' 1fr 'dock' auto/minmax(0,1fr)}.head,.dock{padding-right:clamp(18px,5vw,76px)}.dock{padding-top:0}}@media(max-width:640px){.card,.card.low{top:auto;right:14px;left:14px;width:auto;bottom:112px;max-height:46svh;overflow:auto}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}@media print{.map,.dock{display:none}.sky{min-height:0}}
</style></head><body>
<header class="sky">${art ? `<img class="art" src="${art}" alt="${h(world.artAlt)}">` : ''}<div class="head"><h1>${h(title)}</h1>${author ? `<p class="by">by ${h(author)}</p>` : ''}${world.hook ? `<p class="hook">${h(world.hook)}</p>` : ''}</div>
<div class="map" id="map"></div><section class="card" id="card" aria-live="polite" hidden></section>
<div class="dock"><label for="read">How far have you read?<output id="where" for="read"></output></label><input id="read" type="range" min="1" max="${through}" value="1" step="1"></div></header>
<main>${people.length ? `<h2>People you have met</h2><ul>${people.map(entry).join('')}</ul>` : ''}${places.length ? `<h2>Places you have been</h2><ul>${places.map(entry).join('')}</ul>` : ''}${sample ? `<h2>How it begins</h2><div class="open"><p>${h(sample)}</p></div>` : ''}</main>
${formUrl || bookUrl ? `<section class="join"><div><h2>${h(world.bonus?.title ? `Read ${world.bonus.title}` : formUrl ? `Know when the next part arrives` : `Read ${title}`)}</h2>${world.bonus?.text ? `<p>${h(world.bonus.text)}</p>` : ''}${formUrl ? `<form action="${h(formUrl)}" method="post"><label for="mail">Your email address</label><input id="mail" name="${h(field)}" type="email" autocomplete="email" required><button class="go">${world.bonus?.title ? 'Send me the story' : 'Join the readers'}</button></form><p style="font:15px/1.5 var(--ui);color:var(--soft)">${h(author || 'The author')} will email you about this series. You can leave at any time.</p>` : ''}${bookUrl ? `<a class="go" href="${h(bookUrl)}">${h(world.book.label || 'Get the book')}</a>` : ''}</div></section>` : ''}
<footer>${h(title)}${author ? `, by ${h(author)}` : ''}. World page made with Arcanea Author Studio.</footer>
<script>{const data=${json};const starMap=${starMap.toString().replace(/<\/script/gi, '<\\/script')};
const $=i=>document.getElementById(i),card=$('card'),read=$('read');let at=1,open=null;
const fill=()=>{card.hidden=open===null;card.textContent='';if(open===null)return;const n=data.nodes[open];card.classList.toggle('low',n.y<.5);const add=(t,x,c)=>{const e=document.createElement(t);e.textContent=x;if(c)e.className=c;card.append(e);return e};add('h2',n.name);if(n.line)add('p',n.line,'line');n.facts.filter(f=>f.chapter<=at).forEach(f=>add('p',f.text));const b=add('button','×');b.setAttribute('aria-label','Close');b.onclick=()=>{open=null;map.pick(null);fill()}};
const map=starMap($('map'),data,{upTo:1,onPick:i=>{open=i;fill()}});
const go=()=>{at=+read.value;map.show(at);$('where').textContent=at===${through}?'Everything so far':'Up to chapter '+at;document.querySelectorAll('[data-first]').forEach(e=>e.classList.toggle('later',+e.dataset.first>at));fill();try{localStorage.setItem(key,at)}catch{}};
const key='read:'+document.title;try{read.value=localStorage.getItem(key)||1}catch{}read.oninput=go;go();addEventListener('keydown',e=>{if(e.key==='Escape'&&open!==null){open=null;map.pick(null);fill()}})}</script>
</body></html>`;
}

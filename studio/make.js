// The last step: a cover, an e-book, and something to send to a friend.
import { LOOKS, SCENES, drawCover } from './core/cover.js';
import { epub, readingPage } from './core/epub.js';
import { summary } from './core/record.js';
import { countWords } from './core/book.js';
import { escapeHtml as h } from './core/world.js';
import { follow, steps } from './idea.js';

// Said only when the record holds AI wording. It names what the record shows and nothing more.
export function madeNote(book, origin) {
  const s = summary(book);
  if (!s.accepted) return '';
  const n = s.accepted + s.declined - 1, after = [s.authorEdits && `made ${s.authorEdits} ${s.authorEdits === 1 ? 'edit' : 'edits'}`, n && `decided on ${n} AI ${n === 1 ? 'suggestion' : 'suggestions'}`].filter(Boolean);
  if (origin?.drafted === 'ai') return `The author brought the idea and chose what happens in this story. An AI tool wrote the first version of the opening chapter from those choices.${after.length ? ` After that the author ${after.join(' and ')}.` : ''}`;
  return `The author accepted ${s.accepted} AI ${s.accepted === 1 ? 'suggestion' : 'suggestions'} while editing this book, about ${s.aiWords} new words.`;
}
const loadPicture = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error('That picture could not be read.')); i.src = url; });
const toBlob = canvas => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(Error('The cover could not be saved.')), 'image/jpeg', .9));

export function makeScreen(box, { say, attempt, get, save, shrink, download, fileName, keep, close }) {
  const cover = () => get().studio.cover;
  async function paint(canvas, width) {
    const { studio, title } = get(), c = cover();
    // Canvas text falls back silently when a font is still loading, so wait for it.
    try { await document.fonts.load('100px "Instrument Serif"', title); } catch { /* The system serif is used. */ }
    const art = c.ownArt && studio.world.art ? await loadPicture(studio.world.art) : null;
    return drawCover(canvas, { title, author: studio.world.author, look: c.look, scene: c.scene, art, width });
  }
  let turn = 0;
  const preview = async () => { const mine = ++turn, off = await paint(document.createElement('canvas'), 800), on = box.querySelector('canvas'); if (mine !== turn || !on) return; on.width = off.width; on.height = off.height; on.getContext('2d').drawImage(off, 0, 0); const g = get(); on.setAttribute('aria-label', `Cover: ${g.title}${g.studio.world.author ? ` by ${g.studio.world.author}` : ''}`); };
  function open() { box.hidden = false; draw(); follow(box); scrollTo(0, 0); box.scrollTop = 0; box.querySelector('h1').focus({ preventScroll: true }); }
  function draw() {
    const { studio, title, view, book } = get(), c = cover(), note = madeNote(book, studio.origin), n = view.chapters.length;
    box.innerHTML = `<header class="path-bar"><button class="icon" data-shut aria-label="Back to the book">‹</button>${studio.origin ? steps(5) : ''}</header>
<main><figure><canvas width="800" height="1280" role="img"></canvas></figure><section><h1 tabindex="-1">Make it a book</h1><p class="sub">${n === 1 ? 'One chapter' : `${n} chapters`}, ${countWords(view.chapters.join('\n')).toLocaleString('en')} words. Opens in Apple Books and Google Play Books, and you can send it to a Kindle.</p>
<label>Title<input data-m="title" maxlength="120" value="${h(title)}"></label><label>Your name, or pen name<input data-m="author" maxlength="120" value="${h(studio.world.author)}" autocomplete="name"></label>
<fieldset><legend>Colours</legend><div class="looks">${Object.entries(LOOKS).map(([k, l]) => `<button data-look="${k}" aria-pressed="${c.look === k}"><i style="background:linear-gradient(160deg,${l.sky.join(',')})"></i>${l.name}</button>`).join('')}</div></fieldset>
<fieldset><legend>Picture</legend><div class="row">${Object.entries(SCENES).map(([k, name]) => `<button class="quiet" data-scene="${k}" aria-pressed="${c.scene === k && !c.ownArt}">${name}</button>`).join('')}<label class="quiet file" aria-label="Use your own picture"${c.ownArt ? ' data-on' : ''}>Your own<input type="file" id="cover-art" accept="image/png,image/jpeg,image/webp"></label></div></fieldset>
<div class="row big"><button class="solid" data-epub>Save the e-book</button><button class="quiet" data-read>Read it</button>${navigator.share ? '<button class="quiet" data-send>Send to a friend</button>' : ''}<button class="quiet" data-page>Save as one web page</button></div>
${note ? `<label class="tick"><input type="checkbox" data-note${c.note ? ' checked' : ''}><span>Say on the last page how it was made<small>${h(note)}</small></span></label>` : ''}
<p class="fine">Keep your working copy too. It holds your text, your decisions and the record. <button class="link" data-copy>Save the book file</button></p></section></main>`;
    preview().catch(error => say(error.message));
  }
  const parts = () => {
    const { studio, title, view, book } = get(), c = cover();
    return { title, author: studio.world.author, chapters: view.chapters.map((text, i) => ({ title: studio.titles[i], text })), look: LOOKS[c.look], note: c.note ? madeNote(book, studio.origin) : '' };
  };
  const bookFile = async p => { const hex = get().book.head, blob = await toBlob(await paint(document.createElement('canvas'), 1600)); return epub({ ...p, cover: new Uint8Array(await blob.arrayBuffer()), id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}` }); };
  const pageFile = async p => {
    // A smaller cover keeps the page light enough for a message.
    const small = await toBlob(await paint(document.createElement('canvas'), 900)), url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(small); });
    return readingPage({ ...p, cover: url });
  };
  box.addEventListener('click', attempt(async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, c = cover();
    if (d.shut !== undefined) { box.hidden = true; return close(); }
    if (d.look || d.scene) { if (d.look) c.look = d.look; else { c.scene = d.scene; c.ownArt = false; } save(); draw(); return box.querySelector(d.look ? `[data-look=${d.look}]` : `[data-scene=${d.scene}]`).focus(); }
    if (d.copy !== undefined) return keep();
    if (d.unread !== undefined) { box.querySelector('.reader').remove(); return box.querySelector('[data-read]').focus(); }
    if (d.epub === undefined && d.page === undefined && d.send === undefined && d.read === undefined) return;
    b.disabled = true;
    try {
      const p = parts();
      if (d.epub !== undefined) { download(`${fileName()}.epub`, await bookFile(p), 'application/epub+zip'); return say('E-book saved. Open it on your phone or e-reader.'); }
      if (d.read !== undefined) {
        // The page a friend would get, in a frame that may not run anything.
        const reader = document.createElement('section'), frame = document.createElement('iframe');
        reader.className = 'reader'; reader.innerHTML = '<button class="solid" data-unread>Close the book</button>';
        frame.title = p.title; frame.setAttribute('sandbox', ''); frame.srcdoc = await pageFile(p); reader.prepend(frame); box.append(reader);
        return reader.querySelector('button').focus();
      }
      if (d.page !== undefined) { download(`${fileName()}.html`, await pageFile(p), 'text/html'); return say('Page saved. It opens in any browser.'); }
      const file = new File([await bookFile(p)], `${fileName()}.epub`, { type: 'application/epub+zip' }), page = new File([await pageFile(p)], `${fileName()}.html`, { type: 'text/html' });
      const files = [[file], [page]].find(list => navigator.canShare?.({ files: list }));
      if (!files) { download(page.name, await page.text(), 'text/html'); return say('This browser cannot send files. The page was saved instead, so you can attach it to a message.'); }
      try { await navigator.share({ files, title: p.title }); } catch (error) { if (error.name !== 'AbortError') throw error; }
    } finally { b.disabled = false; }
  }));
  box.addEventListener('input', e => { const g = get(), k = e.target.dataset.m; if (k === 'title') g.studio.cover.title = e.target.value.trim(); else if (k === 'author') g.studio.world.author = e.target.value.trim(); else return; save(); preview(); });
  box.addEventListener('change', attempt(async e => {
    if (e.target.dataset.note !== undefined) { cover().note = e.target.checked; return save(); }
    if (e.target.id !== 'cover-art' || !e.target.files[0]) return;
    get().studio.world.art = await shrink(e.target.files[0]); cover().ownArt = true; save(); draw();
  }));
  return { open };
}

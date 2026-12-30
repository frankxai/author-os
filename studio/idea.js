// The way in for an author with only an idea: idea, six decisions, first chapter.
import { DECISIONS, MAX_ANSWER, MAX_IDEA, choicesBrief, mergeChoices, parseChoices, chapterBrief, ownBook, parseChapter } from './core/path.js';
import { create, current, decide, countWords } from './core/book.js';
import { cleanOrigin } from './core/clean.js';
import { escapeHtml as h } from './core/world.js';
import { hold, keep as store, keepClosing, newId, unsaved } from './core/keep.js';

export const STEPS = ['Idea', 'Six decisions', 'First chapter', 'Your edit', 'E-book'];
export const steps = now => `<ol class="steps">${STEPS.map((s, i) => `<li${i + 1 === now ? ' aria-current="step"' : ''} class="${i + 1 < now ? 'done' : ''}">${s}</li>`).join('')}</ol>`;
// On a phone the list of steps is wider than the screen.
export const follow = box => { const now = box.querySelector('.steps [aria-current]'); if (now) now.parentElement.scrollLeft = now.offsetLeft - now.parentElement.offsetLeft - 40; };
const AI = [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app']];
const canSend = () => !!navigator.share && matchMedia('(pointer:coarse)').matches;
// One request to an outside AI: copy it, open the AI, bring the answer back.
export function askAi({ copyLabel, replyLabel, checkLabel, value = '' }) {
  return `<ol class="ask-ai"><li><b>Copy the request</b><div class="row"><button class="solid" data-ai-copy>${copyLabel}</button>${canSend() ? '<button class="quiet" data-ai-send>Send to an app</button>' : ''}</div></li>
<li><b>Paste it into the AI you already use</b><div class="row">${AI.map(([n, u]) => `<a class="quiet" href="${u}" target="_blank" rel="noopener noreferrer">Open ${n}</a>`).join('')}</div></li>
<li><label for="ai-reply"><b>${replyLabel}</b></label><textarea id="ai-reply" rows="3" placeholder="Paste the whole answer here">${h(value)}</textarea><div class="row"><button class="quiet" data-ai-paste>Paste from clipboard</button><button class="solid" data-ai-check>${checkLabel}</button></div></li></ol>`;
}
// When a browser refuses to copy, the author can still take the text by hand.
export function byHand(after, text) {
  let area = after.parentElement.querySelector('.by-hand');
  if (!area) { area = document.createElement('textarea'); area.className = 'by-hand'; area.readOnly = true; area.rows = 5; area.setAttribute('aria-label', 'Request to copy by hand'); after.after(area); }
  area.value = text; area.focus(); area.select();
}
export async function pasteInto(area, say) {
  try { const text = await navigator.clipboard.readText(); if (!text.trim()) throw 0; area.value = text; area.dispatchEvent(new Event('input', { bubbles: true })); return true; }
  catch { area.focus(); say('Your browser did not share the clipboard. Hold or right-click in the box and choose Paste.'); return false; }
}

export function ideaScreen(box, { say, copy, attempt, begin, home, copyKept }) {
  let p, timer;
  const save = () => { p.held.edits++; clearTimeout(timer); timer = setTimeout(keep, 400); };
  const stored = () => ({ title: p.title.trim() || p.idea.trim().slice(0, 60), words: countWords(p.idea), at: Date.now(), path: (({ held: _, ...rest }) => rest)(p) });
  // Resolves to false when the idea could not be kept.
  const keep = async rev => {
    clearTimeout(timer); timer = null; if (!p?.idea.trim()) return true;
    const { held } = p, edits = held.edits;
    try { if (await store(held, stored(), rev)) say(copyKept, true); held.kept = Math.max(held.kept, edits); held.failed = false; return true; }
    catch { held.failed = true; say('This device could not save your idea. Keep a copy of it somewhere safe.', true); return false; }
  };
  const pending = () => !box.hidden && p?.idea.trim() && unsaved(p.held);
  const flush = () => { if (!pending() || p.held.noted === p.held.edits) return; const rev = newId(); keepClosing(p.held, stored(), rev); keep(rev); };
  addEventListener('beforeunload', e => { flush(); if (pending() && (p.held.failed || p.held.noted !== p.held.edits)) { e.preventDefault(); e.returnValue = true; } });
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  function open(saved) {
    const o = cleanOrigin(saved?.path) || {};
    p = { held: hold(saved), idea: o.idea || '', title: String(saved?.path?.title || '').slice(0, 120), voice: String(saved?.path?.voice || '').slice(0, 60000), answers: o.answers || {}, offered: o.offered || {}, step: [1, 2, 3].includes(saved?.path?.step) ? saved.path.step : 1 };
    box.hidden = false; draw();
  }
  function go(step) { p.step = step; save(); draw(); scrollTo(0, 0); box.querySelector('h1').focus({ preventScroll: true }); }
  const top = n => `<header class="path-bar"><button class="icon" data-back aria-label="${n === 1 ? 'Back to your books' : 'Back one step'}">‹</button>${steps(n)}</header>`;
  const decided = () => DECISIONS.filter(d => p.answers[d.key]?.trim()).length;
  const progress = () => { const n = decided(), t = box.querySelector('#decided'); if (t) t.textContent = n === 6 ? 'All six decided' : `${n} of 6 decided`; };

  function draw() {
    box.dataset.step = p.step;
    box.innerHTML = top(p.step) + (p.step === 1 ? `<main class="one"><h1 tabindex="-1">What is the story in your head?</h1><p class="sub">One sentence is enough. Write it the way you would tell a friend.</p>
<label class="gone" for="idea">Your idea</label><textarea id="idea" class="big" maxlength="${MAX_IDEA}" rows="4">${h(p.idea)}</textarea>
<label for="p-title">Working title, if you have one</label><input id="p-title" maxlength="120" value="${h(p.title)}">
<div class="row"><button class="solid" data-go="2">Go to the six decisions</button></div><p class="fine">Your idea is saved on this device. This page is blocked from sending data anywhere.</p></main>`
      : p.step === 2 ? `<main><h1 tabindex="-1">Six decisions make this chapter yours</h1><p class="sub">Answer from the gut first. When one won't come, ask for three choices, then pick one, change it or mix them.</p>
<details class="helper"${Object.keys(p.offered).length ? '' : ' open'}><summary>Get choices made for this idea</summary>${askAi({ copyLabel: 'Copy the request', replyLabel: 'Paste the answer', checkLabel: 'Show me the choices' })}</details>
<div class="decisions">${DECISIONS.map((d, i) => `<fieldset data-key="${d.key}"><legend>${d.ask}</legend><p class="fine">${d.hint}</p>${(p.offered[d.key] || []).map((o, k) => `<button class="choice" data-pick="${k}" aria-pressed="${p.answers[d.key] === o}">${h(o)}</button>`).join('')}<label for="a${i}">${p.offered[d.key]?.length ? 'Your answer, in your words' : 'Your answer'}</label><textarea id="a${i}" maxlength="${MAX_ANSWER}" rows="2">${h(p.answers[d.key] || '')}</textarea></fieldset>`).join('')}</div>
<div class="foot"><span id="decided" role="status"></span><button class="solid" data-go="3">Go to the first chapter</button></div></main>`
      : `<main class="one"><h1 tabindex="-1">Get to a first chapter</h1><p class="sub">Your decisions decide what happens. Choose who writes the first version.</p>
<section class="way"><h2>Your AI drafts it, you edit it</h2><label for="voice">Two or three pages that sound like you, if you have them</label><textarea id="voice" rows="3" placeholder="The draft will follow how you write.">${h(p.voice)}</textarea>${askAi({ copyLabel: 'Copy the chapter request', replyLabel: 'Paste the chapter', checkLabel: 'Open my chapter' })}<p class="fine">The studio records this version as written by AI. If you publish it on Amazon, you have to declare that.</p></section>
<section class="way"><h2>You write it</h2><p>Your idea and decisions stay beside the page. AI may ask questions, and cannot write.</p><div class="row"><button class="quiet" data-write>Open an empty chapter</button></div></section></main>`);
    if (p.step === 2) progress();
    follow(box);
  }
  const origin = drafted => ({ idea: p.idea.trim(), answers: p.answers, offered: p.offered, drafted, at: new Date().toISOString() });
  function finish(book, studio) { clearTimeout(timer); timer = null; book.studio = studio; close(); begin(book, { mine: p.held }); }
  // The workspace has fields with the same names, so nothing may stay behind here.
  function close() { box.hidden = true; box.textContent = ''; }
  const request = () => p.step === 2 ? choicesBrief({ idea: p.idea, title: p.title, mine: p.answers }) : chapterBrief(p);

  box.addEventListener('input', e => {
    const t = e.target, key = t.closest('[data-key]')?.dataset.key;
    if (t.id === 'idea') p.idea = t.value; else if (t.id === 'p-title') p.title = t.value; else if (t.id === 'voice') p.voice = t.value.slice(0, 60000);
    else if (key) { p.answers[key] = t.value; t.closest('fieldset').querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', p.offered[key][b.dataset.pick] === t.value)); progress(); } else return;
    save();
  });
  box.addEventListener('click', attempt(async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.back !== undefined) { if (p.step > 1) return go(p.step - 1); if (!await keep() && !b.dataset.sure) { b.dataset.sure = 1; return say('Your idea is not saved. Copy it somewhere safe, or press back again to leave without it.', true); } close(); return home(); }
    if (d.go === '2') { if (countWords(p.idea) < 3) { box.querySelector('#idea').focus(); throw Error('Write a few words about your story first.'); } return go(2); }
    if (d.go === '3') { const need = DECISIONS.filter(x => ['want', 'turn'].includes(x.key) && !p.answers[x.key]?.trim()); if (need.length) { box.querySelector(`[data-key=${need[0].key}] textarea`).focus(); throw Error(`One more answer first: ${need[0].ask}`); } return go(3); }
    if (d.pick) {
      const set = b.closest('fieldset'), key = set.dataset.key, choice = p.offered[key][d.pick], area = set.querySelector('textarea'), was = p.answers[key]?.trim();
      if (was && !p.offered[key].includes(was) && !b.dataset.sure) { b.dataset.sure = 1; return say('This replaces what you wrote. Press again to use it.'); }
      area.value = choice; area.dispatchEvent(new Event('input', { bubbles: true })); return;
    }
    if (d.aiCopy !== undefined) { const text = request(); if (await copy(text)) return say('Copied. Paste it into your AI, then bring the answer back here.'); byHand(b.closest('.row'), text); return say('Your browser blocked copying. The text is selected below, so copy it yourself.'); }
    if (d.aiSend !== undefined) { const text = request(); await copy(text); try { await navigator.share({ text }); } catch { /* The author closed the share sheet. */ } return; }
    if (d.aiPaste !== undefined) return void await pasteInto(box.querySelector('#ai-reply'), say);
    if (d.aiCheck !== undefined) {
      const reply = box.querySelector('#ai-reply').value;
      if (!reply.trim()) throw Error('Paste the answer from your AI first.');
      if (p.step === 2) { p.offered = mergeChoices(p.offered, parseChoices(reply), p.answers); save(); draw(); box.querySelector('.decisions').scrollIntoView({ block: 'start' }); return say('Pick what you like and change the rest.'); }
      const c = parseChapter(reply, p.answers), idea = p.idea.trim(), book = create(p.title.trim() || c.title || 'Untitled book', [idea]), view = current(book);
      // The sealed record starts with the author's idea, so the draft counts as AI writing from the first word.
      decide(book, { edit: { base: view.revision, chapter: 1, agent: 'First draft', before: idea, after: c.text, reason: 'Drafted by AI from the author\'s idea and decisions', reference: 'Six decisions' }, decision: 'accept', editor: 'The author', why: 'Asked for by the author' }, view);
      finish(book, { titles: [c.title || 'Chapter one'], mode: 'edit', voice: p.voice, origin: origin('ai') });
      return say(c.keptLine ? 'Your first chapter is here. Read it once before you change anything.' : 'Your first chapter is here. Your AI changed the first line you chose, so look at that first.');
    }
    if (d.write !== undefined) { const book = ownBook(p.title.trim() || 'Untitled book', p.idea.trim(), p.answers, p.offered); finish(book, { titles: ['Chapter one'], mode: 'own', voice: p.voice, origin: origin('author') }); }
  }));
  return { open };
}

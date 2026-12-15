import { create, propose, check, apply, undo, addClaim, retireClaim, restore } from '../bin/canon.js';
import { demo } from './demo.js';

{
const $ = selector => document.querySelector(selector);
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const no = n => String(n).padStart(2, '0');
const scopes = ['fact','belief','reader','secret','rule','exception','mystery'];
const author = 'Local author';
const icons = {
  Read: 'M3 4H10L12 6L14 4H21V19H14L12 21L10 19H3Z M12 6V21',
  Review: 'M4 3H20V17H11L5 21V17H4Z M8 8H16M8 12H13',
  Canon: 'M4 4H9V20H4Z M10 4H14V20H10Z M15 5L19 4L22 19L18 20Z',
  People: 'M6 4A4 4 0 1 1 5.99 4 M1 21Q6 10 12 21 M16 4A4 4 0 1 1 15.99 4 M13 16Q19 13 23 21',
  Timeline: 'M2 12H8M16 12H22M12 8L16 12L12 16L8 12Z M3 9V15 M21 9V15',
  History: 'M4 11A8 8 0 1 1 6 18 M1 8L4 12L8 8 M12 7V12L16 14'
};
let { state, patches, relationships, events } = demo();
let section = 'Review', ix = 0, chapter = 0, scope = '', person = '', decisions = [];
let dirty = false, sample = true, timer, commit, chapters, candidates, initialFields;
const panel = $('#inspector'), paper = $('#paper'), modal = $('#modal');
const mobile = matchMedia('(max-width:850px)');

function notify(msg) {
  clearTimeout(timer);
  $('#toast').textContent = msg;
  timer = setTimeout(() => $('#toast').textContent = '', 5500);
}
function split() {
  const text = state.text.replace(/\r\n/g,'\n').replace(/^# [^\n]+\n/,'');
  chapters = text.split(/^## +/m).filter(s=>s.trim()).map((part,i) => {
    const heading = text.includes('## ') && (i || text.trimStart().startsWith('## '));
    const [first,...rest] = part.split('\n');
    return { title:heading ? first.replace(/^(?:[IVX]+|\d+)\.\s+/,'') : state.title,
      body:(heading ? rest.join('\n') : part).trim() };
  });
  if (!chapters.length) chapters.push({title:state.title,body:state.text});
  chapter = Math.min(chapter,chapters.length-1);
}
function locate(str) {
  const i = chapters.findIndex(c => c.body.includes(str));
  if (i !== -1) chapter = i;
}
function render() {
  const active = document.activeElement;
  const action = active?.dataset.do;
  const index = active?.dataset.i;
  const id = active?.id;
  split();
  document.title = state.title + ' · AuthorOS';
  $('#book').textContent = state.title;
  $('#localStatus').textContent = dirty?'Export to save':sample?'Sample · this tab':'Local · this tab';
  const counts = {Review:patches.length,Canon:state.claims.length,History:state.history.length};
  $('#rail').innerHTML = `<div class="kicker">Manuscript</div>${chapters.map((c,i) =>
    `<button class="chapter" data-do="chapter" data-i="${i}" aria-current="${chapter===i}"><span class="number">${no(i+1)}</span>${esc(c.title)}</button>`).join('')}
    <div class="kicker">Notebook</div>${Object.entries(icons).map(([name,path]) =>
    `<button data-do="tab" data-i="${name}" aria-current="${section===name}" class="tab ${name==='Read'?'mobile':''}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="${path}"/></svg>${name}${counts[name]!=null?`<span class="count">${counts[name]}</span>`:''}</button>`).join('')}
    <footer><div>${sample?'Sample manuscript':'Local manuscript'}</div>${dirty?'Export to save changes':'In this tab only'}<br>Revision ${esc(state.revision.slice(0,8))}</footer>`;
  $('main').classList.toggle('reading',section==='Read');
  if (mobile.matches) $('#rail [aria-current=true].tab')?.scrollIntoView({block:'nearest',inline:'nearest'});
  const c = chapters[chapter];
  const old = section==='Review' && patches[ix]?.old;
  const paragraph = p => old && p.includes(old) ? esc(p).replace(esc(old),()=>`<mark>${esc(old)}</mark>`) : esc(p);
  paper.innerHTML = `<div class="toolbar">
    <span class="desktop muted">${c.body.split(/\s+/).filter(Boolean).length.toLocaleString()} words · ${chapter+1} of ${chapters.length} chapters</span>
    <select class="mobile" id="chapters" aria-label="Select chapter">${chapters.map((d,i)=>`<option value="${i}" ${i===chapter?'selected':''}>${i+1}. ${esc(d.title)}</option>`).join('')}</select>
    <button class="outline" data-do="write">Edit text</button></div>
    <article><div class="kicker">Chapter ${no(chapter+1)}</div><h1>${esc(c.title)}</h1>${c.body.split(/\n\s*\n/).map(p=>`<p>${paragraph(p)}</p>`).join('')}</article>`;
  panel.innerHTML = `<div class="row top"><h2>${section==='People'?'Relationships':section==='Read'?'Review':section}</h2>
    ${(section==='Review'||section==='Read') && patches.length ? `<div class="steps" aria-live="polite"><button data-do="prev" aria-label="Previous proposal">‹</button>${ix+1} / ${patches.length}<button data-do="next" aria-label="Next proposal">›</button></div>`:''}</div>` +
    ({Canon:canon,People:people,Timeline:timeline,History:historyView}[section] || review)();
  panel.scrollTop = paper.scrollTop = 0;
  if (active && !active.isConnected) {
    const peer = id ? document.getElementById(id) : action && [...document.querySelectorAll('button[data-do]')]
      .find(el => el.dataset.do===action && el.dataset.i===index && el.offsetWidth);
    const focus = peer || (section==='Review' && panel.querySelector('[data-do=next],[data-do=propose]')) || $('#rail .tab[aria-current=true]');
    focus?.focus({preventScroll:true});
  }
}
function review() {
  const p = patches[ix];
  const extra = '<div class="item"><button class="outline wide" data-do="propose">+ New proposal</button></div>';
  if (!p) return '<p class="hint">No open proposals. Select a passage in the manuscript or paste an exact excerpt to suggest a change.</p>' + extra;
  const {status,reason} = check(state,[p]);
  const clash = status==='READY' && patches.some(q=>q!==p && check(state,[q]).status==='READY' && check(state,[p,q]).status==='CONFLICT');
  const claim = state.claims.find(c=>c.id===p.claim);
  return `<div class="item">
    <div class="kicker rust">${esc(p.editor)}</div><p class="note">${esc(p.reason)}</p>
    <div class="excerpt before"><div class="kicker">Original</div><blockquote>${esc(p.old)}</blockquote></div>
    <div class="excerpt"><div class="kicker">Proposed</div><blockquote>${esc(p.new)}</blockquote></div>
    ${claim?`<p class="muted">${esc(claim.scope)} · ${esc(claim.holder)} ${esc(claim.key)} = ${esc(claim.value)}<br>Declared value · ${esc(p.value)}</p>`:''}
    <div class="status ${status==='READY'?'ready':''}">${status==='READY'?'Awaiting your approval':esc(status.replaceAll('_',' '))}</div>
    <p class="muted">${status==='READY'? (clash?'Another edit overlaps this passage. ':'') + 'Approving changes the revision. Other proposals will need review.' : esc(reason || 'Check this proposal against the current text.')}</p>
    <div class="pair"><button data-do="reject" class="outline">Reject</button>
    ${status==='READY'?'<button data-do="approve" class="primary">Approve edit</button>':'<button data-do="revise" class="primary">Revise proposal</button>'}</div>
    <button data-do="locate" >Find passage</button></div>` + extra;
}
function canon() {
  candidates = [];
  for (const [i,c] of chapters.entries()) {
    for (const s of c.body.split(/(?<=[.!?])\s+|\n+/)) {
      if (s.length<12 || s.length>350 || !state.text.includes(s) || state.claims.some(x=>x.quote===s)) continue;
      if (/\b(is|are|was|were|believed|knew|never|always|must|cannot|had)\b/i.test(s)) candidates.push({quote:s,chapter:i+1});
      if (candidates.length===12) break;
    }
    if (candidates.length===12) break;
  }
  return `<select id="scope" aria-label="Filter by authority"><option value="">All scopes</option>${scopes.map(s=>`<option ${scope===s?'selected':''}>${s}</option>`).join('')}</select>
    <button class="outline wide" data-do="claim">+ Record a claim</button>
    <details class="hint" ${state.claims.length?'':'open'}><summary>Review candidate passages (${candidates.length})</summary>
    <p class="hint">First 12 English keyword matches. Decide what each passage establishes before adding it. Every decision changes the revision.</p>
    ${candidates.map((c,i)=>`<div class="item"><p>${esc(c.quote)}</p><button data-do="candidate" data-i="${i}">Review passage</button></div>`).join('')}</details>
    ${state.claims.map((c,i)=>scope && scope!==c.scope?'':`<div class="item"><div class="kicker rust">${esc(c.scope)} · Ch. ${c.chapter}</div>
    <h3>${esc(c.key)} · ${esc(c.value)}</h3><p class="muted">${esc(c.holder)}</p>
    <blockquote>${esc(c.quote)}</blockquote>${!state.text.includes(c.quote)?'<p class="status">Evidence missing</p>':''}
    <div class="row"><button data-do="source" data-i="${i}">Source</button><button class="end" data-do="retire" data-i="${i}">Retire</button></div></div>`).join('')}`;
}
function people() {
  const names = [...new Set(relationships.flatMap(r=>[r.from,r.to]))];
  return `<select id="person" aria-label="Filter relationships"><option value="">All characters</option>${names.map(n=>`<option ${person===n?'selected':''}>${esc(n)}</option>`).join('')}</select>
  <button data-do="link" class="outline wide">+ Add relationship</button><p class="hint">Working notes, separate from approved canon.</p>${relationships.map((r,i)=>person && person!==r.from && person!==r.to?'':`<div class="item"><h3>${esc(r.from)} → ${esc(r.to)}</h3><p>${esc(r.label)}</p><button data-do="unlink" data-i="${i}">Remove</button></div>`).join('')}`;
}
function timeline() {
  const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const day = e => weekdays.includes(e.day) ? weekdays.indexOf(e.day)+1 : Number(e.day);
  const label = e => e.weekday || (weekdays.includes(e.day) ? e.day : 'Day '+e.day);
  return `<button data-do="event" class="outline wide">+ Add event</button><p class="hint">Working notes in story order. Select a chapter to read its source.</p>${events.map((e,i)=>({e,i})).sort((a,b)=>day(a.e)-day(b.e)).map(({e,i})=>`<div class="item"><div class="kicker rust">${esc(label(e))}</div><h3>${esc(e.title)}</h3><p class="muted">${esc(e.detail)}</p><div class="row"><button data-do="chapter" data-i="${e.chapter-1}">Chapter ${esc(e.chapter)}</button><button class="end" data-do="unevent" data-i="${i}">Remove</button></div></div>`).join('')}`;
}
function historyView() {
  return `<p class="hint">Current revision · ${esc(state.revision.slice(0,10))}</p>
  ${state.history.length?'<button class="outline wide" data-do="undo">Undo last revision</button>':''}
  <p class="hint">Undo adds a revision. It leaves the proposal queue and working notes unchanged.</p>
  ${[...state.history].reverse().map(e=>`<div class="item"><div class="kicker">${esc(e.action)}</div><h3>${esc(e.author)}</h3>${(e.patches||[]).map(p=>`<p class="muted">${esc(p.editor)} · ${esc(p.reason)}</p>`).join('')}<small>From ${esc(e.before.revision.slice(0,10))}</small></div>`).join('')}
  ${decisions.map(d=>`<div class="item"><div class="kicker">${esc(d.outcome)}</div><p class="hint">${esc(d.patch.editor)} · ${esc(d.patch.reason)}</p></div>`).join('')}`;
}

function editDialog(title, body, submit, handler, wide=false) {
  commit = handler;
  modal.classList.toggle('writing',wide);
  $('#form').innerHTML = `<div class="top row"><h2 id="modalHeading">${title}</h2><button type="button" aria-label="Close dialog" data-do="close">✕</button></div>${body}
    <p id="error" class="rust hint" role="alert"></p>${submit?`<button class="primary" type="submit">${submit}</button>`:''}`;
  initialFields = JSON.stringify([...new FormData($('#form'))]);
  modal.showModal();
}
function dismiss() {
  if (commit && initialFields!==JSON.stringify([...new FormData($('#form'))]) &&
      !confirm('Discard the changes in this dialog?')) return;
  modal.close();
}
modal.oncancel = e => { e.preventDefault(); dismiss(); };
const input = (label,name,s='',type='text',required=true)=>`<label>${label}<input type="${type}" name="${name}" value="${esc(s)}" ${required?'required':''}></label>`;
const area = (label,name,s='')=>`<label>${label}<textarea id="${name}" rows="3" name="${name}" required>${esc(s)}</textarea></label>`;
$('#form').onsubmit = e => {
  e.preventDefault();
  try {
    commit(Object.fromEntries(new FormData(e.target)));
    modal.close();
    dirty = true;
    render();
  } catch(err) { $('#error').textContent = err.message; }
};
function validChapter(n) {
  if (!Number.isInteger(+n) || +n < 1 || +n > chapters.length) throw Error('Choose a chapter in this manuscript.');
  return +n;
}
function proposal(p) {
  const selected = getSelection().toString();
  editDialog(p?'Revise proposal':'New proposal',
    area('Exact passage', 'old',p?.old || (state.text.includes(selected)?selected:''))+
    area('Replacement', 'new',p?.new)+input('Editor or specialist','editor',p?.editor || author)+
    area('Editorial reason','reason',p?.reason)+
    `<label>Claim to check<select name="claim"><option value="">No declared change</option>${state.claims.map(c=>`<option value="${esc(c.id)}" ${p?.claim===c.id?'selected':''}>${esc(c.key)} · ${esc(c.scope)} ${esc(c.holder)}</option>`).join('')}</select></label>`+
    input('Declared value for this claim','value',p?.value,'text',false),
    'Queue for review',d=>{
      if (!d.claim) { delete d.claim; delete d.value; }
      else {
        const c = state.claims.find(c=>c.id===d.claim);
        const index = chapters.findIndex(ch=>ch.body.includes(d.old));
        if (index < 0) throw Error('Choose an excerpt within one chapter.');
        Object.assign(d,{scope:c.scope,holder:c.holder,chapter:index+1});
      }
      const q = propose(state,d);
      const result = check(state,[q]);
      if (['INVALID','CONFLICT'].includes(result.status)) throw Error(result.reason || 'Check passage and replacement.');
      if (p) decisions.push({outcome:'Superseded',patch:patches.splice(ix,1)[0]});
      patches.unshift(q); ix=0; section='Review'; locate(q.old);
    });
}
function claim(c={}) {
  editDialog('Review evidence', area('Exact quote','quote',c.quote)+input('Chapter','chapter',c.chapter || chapter+1,'number')+
    input('Key, e.g. bell.location','key')+input('What the quote establishes','value')+
    `<label>Scope<select name="scope">${scopes.map(s=>`<option>${s}</option>`).join('')}</select></label>`+
    input('Holder, required for belief','holder','','text',false)+
    `<label>Parent rule for an exception<select name="rule"><option value="">None</option>${state.claims.filter(c=>c.scope==='rule').map(c=>`<option value="${esc(c.id)}">${esc(c.key)} · ${esc(c.value)}</option>`).join('')}</select></label>`+
    '<p class="hint">For a secret, the quote can locate an author stipulation without proving it. Recording evidence changes the revision. Pending proposals will need review.</p>',
    'Approve claim',d=>{
      d.chapter = validChapter(d.chapter);
      if (!d.rule) delete d.rule;
      if (d.scope==='exception' && !d.rule) throw Error('Choose the rule this passage qualifies.');
      if (!chapters[d.chapter-1].body.includes(d.quote)) throw Error('Use an exact passage from this chapter.');
      state = addClaim(state,{...d,id:'c-'+state.revision.slice(0,12)},author);
      scope='';
    });
}
function download(project) {
  const content = project ? JSON.stringify({state,patches,relationships,events,decisions},null,2) : state.text;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content],{type:project?'application/json':'text/markdown;charset=utf-8'}));
  link.download = state.title.replace(/[^a-z0-9._ -]+/gi,'_').slice(0,90)+'-'+state.revision.slice(0,8)+(project?'.private.json':'.md');
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  if (project) dirty = false;
  modal.close(); render();
}
function load(project,isSample=false) {
  const accepted = restore(project.state);
  const fields = {relationships:['from','to','label'], events:['chapter','day','title','detail'],patches:['base','editor','reason','old','new'],decisions:['patch','outcome']};
  for (const [k,keys] of Object.entries(fields)) {
    const rows = project[k] ?? [];
    if (!Array.isArray(rows) || rows.some(r=>keys.some(key=>r?.[key]==null))) throw Error('Invalid project field: '+k);
  }
  const validText = s => typeof s === 'string';
  if ((project.patches || []).some(p=>![p.base,p.editor,p.reason,p.old,p.new].every(validText)) ||
      (project.events || []).some(e=>!Number.isInteger(e.chapter) || !validText(e.title) || !validText(e.detail) || !(Number.isInteger(e.day) || validText(e.day))) ||
      (project.relationships || []).some(r=>![r.from,r.to,r.label].every(validText)) ||
      (project.decisions || []).some(d=>!validText(d.outcome) || !validText(d.patch.editor) || !validText(d.patch.reason)))
    throw Error('Invalid notebook or proposal.');
  state=accepted;
  ({ patches=[], relationships=[], events=[], decisions=[] } = project);
  ix=chapter=0;
  scope=person='';
  section = patches.length?'Review':'Canon';
  sample=isSample;
  dirty=false;
  render();
}
$('#file').onchange = async e=>{
  const file = e.target.files[0];
  e.target.value='';
  if (!file) return;
  try {
    const text = await file.text();
    if (!text.trim()) throw Error('Choose a non-empty manuscript.');
    if (/\.json$/i.test(file.name)) {
      const project=JSON.parse(text);
      load(project.state ? project : {state:project});
    } else {
      const title = text.match(/^# +(.+)$/m)?.[1] || file.name.replace(/\.[^.]+$/,'');
      load({state:create(title,text.replace(/\r\n?/g,'\n'))});
    }
    modal.close();
  } catch(err) { $('#error').textContent = err.message; }
};
document.addEventListener('change',e=>{
  if (e.target.id==='scope') scope=e.target.value;
  else if (e.target.id==='person') person=e.target.value;
  else if (e.target.id==='chapters') chapter=+e.target.value;
  else return;
  render();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if (!b) return;
  e.preventDefault();
  const act=b.dataset.do, i=+b.dataset.i, p=patches[ix];
  try {
    switch (act) {
      case 'tab': section=b.dataset.i; if (section==='Review' && p) locate(p.old); break;
      case 'chapter': chapter=validChapter(i+1)-1; if (mobile.matches) section='Read'; break;
      case 'next': case 'prev':
        ix=(ix+(act==='next'?1:-1)+patches.length)%patches.length;
        section='Review'; locate(patches[ix].old); break;
      case 'locate': case 'source': {
        const quote=act==='source'?state.claims[i].quote:p.old;
        if (!state.text.includes(quote)) throw Error('This passage is no longer present.');
        if (act==='source') {
          const index=state.claims[i].chapter-1;
          if (!chapters[index]?.body.includes(quote)) throw Error('Evidence moved. Review the recorded chapter.');
          chapter=index;
        } else locate(quote);
        if (mobile.matches) section='Read';
        render();
        const el=[...paper.querySelectorAll('p')].find(t=>t.textContent.includes(quote));
        el?.scrollIntoView({block:'center'});
        el?.animate?.([{background:'#f6e2ca'},{background:'transparent'}],1800);
        return;
      }
      case 'approve': case 'reject':
        if (act==='approve') state=apply(state,[p],author);
        else decisions.push({outcome:'Rejected',patch:p});
        patches.splice(ix,1); ix=0; dirty=true;
        notify(act==='approve'?'Edit approved. Undo in History.':'Proposal rejected. Manuscript unchanged.');
        break;
      case 'undo': state=undo(state,author); dirty=true; notify('Previous version restored.'); break;
      case 'propose': case 'revise': return proposal(act==='revise'?p:null);
      case 'write': return editDialog('Edit manuscript',
        '<p class="hint">Edit the entire Markdown file. Use ## for chapters. Saving makes pending proposals stale. Retire affected canon evidence before replacing it.</p>'+
        area('Manuscript','draft',state.text),'Approve changes',d=>{
          const patch=propose(state,{old:state.text,new:d.draft,editor:author,reason:'Direct manuscript revision'});
          const result=check(state,[patch]);
          if (result.status!=='READY') throw Error(result.reason || result.status);
          state=apply(state,[patch],author);
        },true);
      case 'candidate': case 'claim': return claim(act==='candidate'?candidates[i]:{});
      case 'retire': return editDialog('Retire claim',input('Reason for retiring this evidence','reason'),
        'Retire claim',d=>state=retireClaim(state,state.claims[i].id,author,d.reason));
      case 'link': return editDialog('Add relationship',input('From','from')+input('To','to')+
        input('Relationship','label'),'Add note',d=>{relationships.push(d);person='';});
      case 'event': return editDialog('Add event',input('Story day','day',1,'number')+
        input('Chapter','chapter',chapter+1,'number')+input('Event','title')+area('Detail','detail'),
        'Add note',d=>events.push({...d,chapter:validChapter(d.chapter),day:+d.day}));
      case 'unlink': case 'unevent':
        if (!confirm('Remove this working note?')) return;
        (act==='unlink'?relationships:events).splice(i,1); person=''; dirty=true; break;
      case 'open': return editDialog('Import manuscript',
        `<p class="hint">Open UTF-8 Markdown, plain text or a private AuthorOS JSON project. Text imports use line feeds and ## chapter headings. No upload.</p>
         <p class="hint rust">${dirty?'Export your changes first. ':''}Import replaces this tab’s manuscript.</p>
         <div class="pair"><button data-do="browse" class="primary">Choose file</button><button data-do="sample" class="outline">Load sample</button></div>`);
      case 'browse': return $('#file').click();
      case 'sample': load(demo(),true); modal.close(); return;
      case 'export': return editDialog('Export',
        `<p class="hint">${esc(state.title)} · revision ${esc(state.revision.slice(0,8))}</p>
         <button class="outline wide" data-do="markdown">Manuscript · Markdown</button>
         <p class="hint">Current text only. Pending proposals and notebook entries stay out.</p>
         <button class="primary wide" data-do="project">Save private project · JSON</button>
         <p class="hint">Includes secrets, prior drafts, notes and proposals. Store privately. Reopen through Import.</p>`);
      case 'project': case 'markdown': return download(act==='project');
      case 'close': return dismiss();
    }
    render();
    if (!mobile.matches && section==='Review' && ['tab','next','prev'].includes(act))
      paper.querySelector('mark')?.scrollIntoView({block:'center'});
  } catch(err) { (modal.open?$('#error'):$('#toast')).textContent=err.message; }
});
window.addEventListener('beforeunload',event=>{
  if (dirty || modal.open && commit) {event.preventDefault();event.returnValue=true;}
});
if (mobile.matches) section='Read';
render();
}

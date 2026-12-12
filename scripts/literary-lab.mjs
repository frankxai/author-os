/** AuthorOS literary lab v1. Local analysis only. See docs/LITERARY-LAB.md. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomInt, randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const panels = {
  reader: {
    canonFidelity: 'Does the account respect the brief, including what each person merely believes?',
    narrativeCoherence: 'Can you follow what causes the next action, even across a jump in time?',
    voicePreservation: 'How well does the language keep the agreed vantage point, rhythm and vocabulary?',
    emotionalDepth: 'Which gesture, omission or line lets you feel more than one thing?',
    characterAgency: 'Can you trace a consequence to a choice this character makes?',
    originality: 'What feels peculiar to this story, beyond a familiar situation?',
    factualAccuracy: 'Can you verify the checkable details against the supplied reference? Skip when no reference applies.'
  },
  editor: {
    editorialUsefulness: 'Which problem from the brief does the revision resolve, and what work would you still need to do?',
    restraint: 'Does the change leave purposeful oddities intact? Score 1 for needless rewriting and 5 for exact restraint.'
  },
  author: {
    authorSatisfaction: 'How willing would you be to stand behind this passage in the finished book? What would you keep or undo?'
  }
};
const tasks = {
  chronology: 'Trace and correct one event order error, citing both passages.',
  knowledge: 'Distinguish a reported belief from a fact without disclosing a later reveal.',
  voice: 'Revise one explanatory sentence while preserving the viewpoint and working vocabulary.',
  conflict: 'Resolve overlapping line edits against the current source, preserving the author decision.',
  proof: 'Rebuild one changed chapter, verify order and compare the proof to the accepted source.'
};
const arms = ['original','single','assisted'];
const permutations = ['012','021','102','120','201','210'];
const read = file => fs.readFileSync(file,'utf8');
const readJSON = file => JSON.parse(read(file));
const write = (file,data) => fs.writeFileSync(file,typeof data === 'string' ? data : JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const digest = value => createHash('sha256').update(value).digest('hex');
const present = value => typeof value === 'string' && value.trim().length > 0;
const requireThat = (ok,msg) => {if (!ok) throw new Error(msg);};
const sameKeys = (obj,keys) => obj && !Array.isArray(obj) && typeof obj === 'object' &&
  Object.keys(obj).length === keys.length && keys.every(k=>Object.hasOwn(obj,k));
function shuffle(list) {
  const copy = [...list];
  for(let i=copy.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

// Embedded in a standalone form. Manuscripts are placed only in text nodes.
function ballot({id,role,brief,source,variants,questions}) {
  const form=document.querySelector('form');
  function add(tag,content,parent=form) {
    const node=document.createElement(tag);
    node.textContent=content;
    parent.append(node);
    return node;
  }
  add('small','AuthorOS   /   '+role+'   /   Private reading');
  add('h1',role==='editor'?'What did the edit earn?':'Read for the difference');
  add('p','Read in order. Cite a few exact words from each passage and give your reason. Skip a judgment when the evidence runs out. Keep names and contact details out of your answers.');
  add('h2','The brief');
  add('article',brief);
  if(source) {
    add('h2','Original for comparison');
    add('article',source);
  }
  const fields=[];
  for(const [index,text] of variants.entries()) {
    add('h2','Reading '+(index+1));
    add('article',text);
    const group={};
    fields.push(group);
    for(const [key,prompt] of Object.entries(questions)) {
      const field=add('fieldset','');
      add('legend',prompt,field);
      const score=add('select','',add('label','Judgment ',field));
      score.required=true;
      ['Choose','1 · undermines','2 · weakens','3 · mixed','4 · serves','5 · exceptional','Skip · insufficient evidence']
        .forEach((label,i)=>score.add(new Option(label,i===0?'':String(i))));
      const quote=add('input','',add('label','Exact words from reading '+(index+1),field));
      const reason=add('textarea','',add('label','Reason or explanation for skipping',field));
      reason.required=true;
      group[key]=()=>{
        const value=score.value==='6'?null:Number(score.value);
        quote.setCustomValidity(value!==null && (!quote.value.trim() || !text.includes(quote.value))?'Use an exact excerpt from this reading.':'');
        reason.setCustomValidity(reason.value.trim()?'':'Give a reason.');
        return {value,quote:quote.value,reason:reason.value};
      };
      field.oninput=()=>{quote.setCustomValidity('');reason.setCustomValidity('');};
    }
  }
  const certify=add('input','');
  certify.type='checkbox';
  certify.id='human';
  certify.required=true;
  add('label','I made these judgments myself and did not consult the answer key.').htmlFor='human';
  add('p','Answers stay in this tab until you save them. Closing it can lose unfinished work.');
  add('button','Save my review');
  form.onsubmit=event=>{
    event.preventDefault();
    const ratings=fields.map(group=>Object.fromEntries(Object.entries(group).map(([k,get])=>[k,get()])));
    if(!form.reportValidity()) return;
    const blob=new Blob([JSON.stringify({id,ratings,human:true},null,2)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=id+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
}
function html(packet) {
  const data=JSON.stringify(packet).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Private reading · AuthorOS</title>
<style>
body{background:#f8f5ed;color:#132e2a;margin:clamp(18px,5vw,72px) auto;padding:0 20px;max-width:660px;font:18px/1.6 Georgia,serif}
small,button,input,label,select,textarea{font:15px/1.5 system-ui,sans-serif}
small{color:#943b23}h1{font-size:clamp(34px,6vw,52px);font-weight:400;line-height:1.08}
article{white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:36px}
fieldset{min-width:0;border:none;border-top:1px solid #9fa9a2;padding:12px 0;margin:27px 0}
legend{max-width:100%;padding:0 12px 0 0}label{display:block;margin:10px 0}
select,input,textarea{display:block;width:100%;border:1px solid #818b80;padding:9px;box-sizing:border-box;background:#fffefa;color:inherit}
textarea{min-height:88px}#human{width:20px;height:20px;float:left;margin-right:12px}
button{color:white;background:#132e2a;padding:14px 22px;border:none;cursor:pointer}
</style><form></form><script>(${ballot.toString()})(${data})</script></html>`;
}

export function prepare(dir,...files) {
  requireThat(files.length===4,'Supply original, single, assisted and review brief files');
  const texts=files.map(read);
  requireThat(texts.every(present),'Empty input');
  const brief=texts.pop();
  fs.mkdirSync(dir,{mode:0o700});
  for(const folder of ['forms','returns','private']) fs.mkdirSync(path.join(dir,folder),{mode:0o700});
  const save=(file,data)=>write(path.join(dir,'private',file),data);
  const hashes={};
  for(const [i,arm] of arms.entries()) {
    save(arm+'.txt',texts[i]);
    hashes[arm]=digest(texts[i]);
  }
  save('brief.txt',brief);
  const seats=[];
  function assign(role,order) {
    const id=randomUUID();
    const page=html({id,role,brief,source:role==='editor'?texts[0]:null,
      variants:[...order].map(i=>texts[i]),questions:panels[role]});
    write(path.join(dir,'forms',role+'-'+id+'.html'),page);
    seats.push({id,role,order,hash:digest(page)});
  }
  for(const order of shuffle(permutations)) assign('reader',order);
  for(const order of shuffle(['12','21'])) assign('editor',order);
  assign('author',shuffle(permutations)[0]);
  save('key.json',{version:1,hashes,briefHash:digest(brief),seats});
  const empty=()=>({activeSeconds:null,usd:null,tokens:null,failedAttempts:null,evidence:''});
  save('effort.json',Object.fromEntries(Object.keys(tasks).map(task=>[task,{manual:empty(),single:empty(),assisted:empty()}])));
  return {forms:seats.length,distinctTexts:new Set(texts).size,review:'PENDING'};
}

function median(values) {
  if(!values.length) return null;
  const sorted=[...values].sort((a,b)=>a-b);
  return (sorted[Math.floor((values.length-1)/2)]+sorted[Math.floor(values.length/2)])/2;
}
function effortReport(log) {
  requireThat(sameKeys(log,Object.keys(tasks)),'Invalid task set');
  return Object.fromEntries(['manual','single','assisted'].map(arm=>{
    const rows=Object.values(log).map(group=>group[arm]);
    for(const row of rows) {
      requireThat(sameKeys(row,['activeSeconds','usd','tokens','failedAttempts','evidence']),'Missing effort fields');
      for(const field of ['activeSeconds','usd','tokens','failedAttempts']) {
        const n=row[field];
        if(n===null) continue;
        requireThat(Number.isFinite(n) && n>=0 && (!['tokens','failedAttempts'].includes(field)||Number.isSafeInteger(n)) &&
          present(row.evidence),'Invalid effort or missing receipt');
      }
    }
    const total=key=>rows.some(r=>r[key]===null)?null:rows.reduce((s,r)=>s+r[key],0);
    const timed=rows.filter(r=>r.activeSeconds!==null);
    return [arm,{timedTasks:timed.length,medianActiveSeconds:timed.length===5?median(rows.map(r=>r.activeSeconds)):null,
      usd:total('usd'),tokens:total('tokens'),failedAttempts:total('failedAttempts')}];
  }));
}

export function report(dir) {
  const file=(...parts)=>path.join(dir,...parts);
  const key=readJSON(file('private','key.json'));
  requireThat(key.version===1 && key.seats.length===9 && new Set(key.seats.map(s=>s.id)).size===9,'Invalid key');
  const orders=role=>key.seats.filter(s=>s.role===role).map(s=>s.order).sort().join();
  requireThat(orders('reader')===permutations.join() && orders('editor')==='12,21' &&
    permutations.includes(orders('author')),'Invalid order allocation');
  const texts=arms.map(arm=>read(file('private',arm+'.txt')));
  requireThat(texts.every((t,i)=>digest(t)===key.hashes[arms[i]]) &&
    digest(read(file('private','brief.txt')))===key.briefHash,'Input drift');
  const received=fs.readdirSync(file('returns')).filter(f=>f.endsWith('.json'));
  requireThat(received.every(name=>key.seats.some(s=>s.id+'.json'===name)),'Unexpected or duplicate return');
  const effort=effortReport(readJSON(file('private','effort.json')));
  const panelsOut={};
  for(const {id,role,order,hash} of key.seats) {
    requireThat(digest(read(file('forms',role+'-'+id+'.html')))===hash,'Changed review form');
    if(!received.includes(id+'.json')) continue;
    const data=readJSON(file('returns',id+'.json'));
    requireThat(data.id===id && data.human===true && Array.isArray(data.ratings) && data.ratings.length===order.length,'Invalid ballot');
    const panel=panelsOut[role]??={};
    for(const [index,entry] of data.ratings.entries()) {
      const arm=order[index];
      const ratings=panel[arms[arm]]??={};
      requireThat(sameKeys(entry,Object.keys(panels[role])),'Unexpected dimensions');
      for(const [metric,answer] of Object.entries(entry)) {
        const {value,quote,reason}=answer;
        requireThat(present(reason) && (value===null || (Number.isInteger(value) && value>=1 && value<=5 &&
          present(quote) && texts[arm].includes(quote))),'Missing evidence or invalid score');
        const counts=ratings[metric]??={scores:[],skips:0};
        if(value===null) counts.skips++;
        else counts.scores.push(value);
      }
    }
  }
  const complete=received.length===key.seats.length;
  if(complete) for(const panel of Object.values(panelsOut)) for(const arm of Object.values(panel)) {
    for(const counts of Object.values(arm)) {
      counts.scores.sort((a,b)=>a-b);
      counts.median=median(counts.scores);
    }
  }
  return {review:complete?'FOR_HUMAN_INTERPRETATION':'PENDING',returned:received.length,expected:9,
    distinctTexts:new Set(texts).size,effort,humanRatings:complete?panelsOut:null};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [command,dir,...args]=process.argv.slice(2);
  try {
    requireThat(dir && (command==='prepare'||(command==='report' && !args.length)),
      'Use prepare DIR ORIGINAL SINGLE ASSISTED BRIEF or report DIR');
    console.log(JSON.stringify(command==='prepare'?prepare(dir,...args):report(dir),null,2));
  } catch(error) {
    console.error(error.message);
    process.exitCode=1;
  }
}

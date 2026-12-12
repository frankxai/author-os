import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create, validate, propose, check, apply, addClaim, retireClaim,
  evidenceGaps, readerView, undo } from './canon.js';

const author = 'K.';
const draft = create('Night ferry','The gate was sealed. Nell rang. No answer.');
const gate = {id:'gate',key:'gate.state',value:'sealed',scope:'fact',chapter:1,quote:'The gate was sealed.'};
const head = addClaim(draft,gate,author);
const input = {old:'Nell rang.',new:'Nell rang twice.',editor:'Line',reason:'Establish a pattern.'};
const a = propose(head,input);
const b = propose(head,{...input,old:'rang.',new:'waited.'});
const c = propose(head,{...input,old:'No answer.',new:'Silence.'});
const patch = extra => propose(head,{...input,claim:'gate',value:'sealed',...extra});

test('UTF-8 revision agrees with Node SHA-256 across padding boundaries',()=>{
  for (const n of [0,1,7,8,55,56,63,64,65,123,128,10000]) {
    const title = 'Něll 🔔', text = 'x'.repeat(n);
    const bytes = JSON.stringify({claims:[],history:[],schema:1,text,title});
    assert.equal(create(title,text).revision,createHash('sha256').update(bytes).digest('hex'));
  }
});
test('overlap fails regardless of order, even after an author is supplied',()=>{
  for (const pair of [[a,b],[b,a]]) {
    assert.equal(check(head,pair).status,'CONFLICT');
    assert.throws(()=>apply(head,pair,author),/CONFLICT/);
  }
  assert.equal(head.text,draft.text);
});
test('adjacent spans, replacement offsets and caller order preserve exact text',()=>{
  const edited = apply(head,[a,c],author);
  assert.equal(edited.text,'The gate was sealed. Nell rang twice. Silence.');
  assert.equal(apply(head,[c,a],author).text,edited.text);
  const x = propose(head,{...input,old:'Nell ',new:'Mara '});
  assert.equal(apply(head,[x,b],author).text,'The gate was sealed. Mara waited. No answer.');
});
test('anchor must be unique, even where occurrences overlap',()=>{
  assert.equal(check(head,[patch({old:'Gone'})]).status,'CONFLICT');
  const h = create('Echo','aaa');
  assert.equal(check(h,[propose(h,{...input,old:'aa'})]).status,'CONFLICT');
});
test('approval, change and provenance are mandatory',()=>{
  assert.throws(()=>apply(head,[a],'  '),/approval/);
  assert.throws(()=>addClaim(draft,gate,''),/approval/);
  for (const fields of [{old:''},{new:input.old},{editor:''},{reason:''},{new:null}])
    assert.equal(check(head,[patch(fields)]).status,'INVALID');
  assert.equal(check(head,[]).status,'INVALID');
});
test('canon edits invalidate outstanding work even when manuscript text is unchanged',()=>{
  const stale = propose(draft,input);
  assert.equal(check(head,[propose(head,stale)]).status,'STALE');
  assert.equal(check(head,[patch({claim:'ghost'})]).status,'UNKNOWN_CLAIM');
  assert.equal(check(head,[patch({value:'open'})]).status,'CANON_REVIEW');
  assert.equal(check(head,[patch({scope:'belief'})]).status,'CANON_REVIEW');
  assert.equal(check(head,[patch({})]).status,'READY');
});
test('preserve cited text or retire evidence in a separate approved revision',()=>{
  const remove = patch({old:gate.quote,new:'It was sealed.'});
  assert.deepEqual(check(head,[remove]).gaps,['gate']);
  assert.throws(()=>apply(head,[remove],author),/CANON_REVIEW/);
  const retired = retireClaim(head,'gate',author,'Replace the wording and re-anchor.');
  assert.equal(check(retired,[remove]).status,'STALE');
  assert.deepEqual(evidenceGaps(retired),[]);
  assert.equal(validate(structuredClone(retired)),true);
});
test('reader view excludes secrets, narrators, later chapters, private annotations and history',()=>{
  let h = head;
  for (const [id,holder,value] of [['i','Ilya','open'],['n','Nell','sealed']])
    h = addClaim(h,{...gate,scope:'belief',id,holder,value},author);
  h = addClaim(h,{...gate,scope:'secret',id:'s',key:'keeper',value:'Holt'},author);
  h = addClaim(h,{...gate,scope:'reader',id:'r',chapter:2,note:'Holt'},author);
  assert.deepEqual(readerView(h,1),[]);
  assert.deepEqual(readerView(h,2),[{key:'gate.state',value:'sealed',chapter:2}]);
  assert.throws(()=>addClaim(h,{...gate,id:'n2',scope:'belief',holder:'Nell',value:'open'},author));
  assert.throws(()=>addClaim(h,{...gate,id:'s2',scope:'secret',value:'open'},author));
  assert.throws(()=>addClaim(h,{...gate,id:'b',scope:'belief'},author));
});
test('causes respect story time despite flashbacks and cannot be orphaned',()=>{
  const earlier = addClaim(head,{...gate,id:'e',key:'flood',chapter:4,tick:-4},author);
  const later = addClaim(earlier,{...gate,id:'l',key:'flight',chapter:2,tick:-2,after:['e']},author);
  assert.throws(()=>retireClaim(later,'e',author,'Drop cause'),/dependent/);
  for (const after of [['l'],['unknown']])
    assert.throws(()=>addClaim(later,{...gate,id:'x',key:'ferry',tick:-3,after},author),/cause/);
});
test('evolving facts, evidence references, rules and scoped exceptions',()=>{
  const opened = addClaim(head,{...gate,id:'open',chapter:2,value:'open',quote:'No answer.'},author);
  const old = propose(opened,{...input,chapter:2,claim:'gate',value:'sealed'});
  assert.equal(check(opened,[old]).status,'CANON_REVIEW');
  const rule = addClaim(opened,{...gate,id:'r',scope:'rule'},author);
  const ex = {...gate,scope:'exception',id:'x',value:'open',holder:'keeper',rule:'r'};
  assert.throws(()=>addClaim(opened,ex,author),/rule/);
  assert.equal(validate(addClaim(rule,ex,author)),true);
  assert.throws(()=>addClaim(head,{...gate,id:'new',quote:'imagined'},author),/missing/);
});
test('undo appends a fresh revision and never revives older work',()=>{
  const edited = apply(head,[a],author);
  const restored = undo(edited,author);
  assert.equal(restored.text,head.text);
  assert.equal(restored.history.length,3);
  assert.equal(check(restored,[a]).status,'STALE');
  assert.throws(()=>undo(draft,author));
  assert.equal(validate(JSON.parse(JSON.stringify(restored))),true);
});
test('import verifies all events, attribution, snapshots and head',()=>{
  const edited = apply(head,[a],author);
  assert.throws(()=>{ edited.history[1].patches[0].reason = ''; });
  for (const change of [
    h=>{h.history[0].author='different';}, h=>{h.history[1].before.text='wrong';},
    h=>{h.history[1].patches[0].editor='other';}, h=>{h.text+='?';},
    h=>{h.claims[0].value='open';}, h=>{h.history.shift();}, h=>{h.schema=2;}
  ]) {
    const copy = structuredClone(edited);
    change(copy);
    assert.throws(()=>validate(copy));
  }
});
test('declared-value checking cannot infer a lie in otherwise unanchored prose',()=>{
  assert.equal(check(head,[patch({new:'The gate had always been open.'})]).status,'READY');
});
test('MCP stdio initialization, tool discovery, checks, redaction and no write tool',t=>{
  const dir = mkdtempSync(join(tmpdir(),'authoros-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file = join(dir,'private.json');
  writeFileSync(file,JSON.stringify(head));
  const call = (name,args) => ['tools/call',{name,arguments:args}];
  const lines = [
    ['initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}],
    ['notifications/initialized'],['tools/list'],call('authoros_reader',{chapter:2}),
    call('authoros_check',{patches:[a,b]}),call('apply',{patches:[a]}),
    call('authoros_check',{patches:[patch({old:gate.quote})]}),
  ].map(([method,params],i)=>JSON.stringify({jsonrpc:'2.0',method,params,id:i===1?undefined:i}));
  const child = spawnSync(process.execPath,[fileURLToPath(new URL('./canon-mcp.js',import.meta.url)),file],
    {encoding:'utf8',input:lines.join('\n')+'\n'});
  assert.equal(child.status,0,child.stderr);
  const out = child.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(out[0].result.protocolVersion,'2025-11-25');
  assert.equal(out[1].result.tools.length,2);
  assert.deepEqual(JSON.parse(out[2].result.content[0].text),{revision:head.revision,claims:[]});
  assert.equal(JSON.parse(out[3].result.content[0].text).status,'CONFLICT');
  assert.equal(out[4].error.code,-32602);
  assert.equal(JSON.parse(out[5].result.content[0].text).status,'CANON_REVIEW');
  assert.doesNotMatch(child.stdout,/Nell|gate|sealed/);
  assert.equal(readFileSync(file,'utf8'),JSON.stringify(head));
});
test('a gate can open mid-chapter but a flashback cannot change the same instant',()=>{
  const changed = addClaim(head,{...gate,id:'flip',tick:2,value:'open'},author);
  const at = tick => propose(changed,{...input,chapter:1,tick,claim:'gate',value:'sealed'});
  assert.equal(check(changed,[at(1)]).status,'READY');
  assert.equal(check(changed,[at(2)]).status,'CANON_REVIEW');
  assert.throws(()=>addClaim(changed,{...gate,id:'later',chapter:4,tick:2},author),/Contradictory/);
  const reader = addClaim(head,{...gate,id:'public',scope:'reader',tick:9,chapter:3},author);
  const p = propose(reader,{...input,chapter:2,tick:12,claim:'public',value:'sealed'});
  assert.equal(check(reader,[p]).status,'CANON_REVIEW');
});

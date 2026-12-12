import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {prepare,report} from './literary-lab.mjs';

// Fabricated return data exercises aggregation only. Never report these as reader judgments.
function study(t) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'authoros-lab-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const root=path.join(temp,'private-study');
  const files=['She folded it.','She folded the page.','She folded it twice.','Keep the gesture. </script><img src=x>']
    .map((text,i)=>{const file=path.join(temp,i+'.md');fs.writeFileSync(file,text);return file;});
  const file=(...names)=>path.join(root,...names);
  const read=(...names)=>fs.readFileSync(file(...names),'utf8');
  const parse=(...names)=>JSON.parse(read(...names));
  const result=prepare(root,...files);
  const {seats}=parse('private','key.json');
  function submit({role,id},edit=()=>{}) {
    const page=read('forms',role+'-'+id+'.html');
    const data=JSON.parse(page.split('})(').at(-1).split(')</script>')[0]);
    const ratings=data.variants.map(text=>Object.fromEntries(Object.keys(data.questions).map(q=>
      [q,{value:q==='factualAccuracy'?null:text==='She folded it.'?1:3,reason:'synthetic test',quote:text}])));
    const ballot={id,human:true,ratings};
    edit(ballot);
    fs.writeFileSync(file('returns',id+'.json'),JSON.stringify(ballot));
  }
  return {root,files,result,file,read,parse,seats,submit};
}
test('all six reader orders, no identity labels, embedded text stays inert',t=>{
  const s=study(t);
  assert.equal(s.result.forms,9);
  assert.equal(new Set(s.seats.filter(x=>x.role==='reader').map(x=>x.order)).size,6);
  for(const name of fs.readdirSync(s.file('forms'))) {
    const page=s.read('forms',name);
    assert.doesNotMatch(page,/single|assisted|<img|0\.md/);
    assert.equal(page.split('</script>').length,2);
  }
  assert.throws(()=>prepare(s.root,...s.files),/EEXIST/);
});
test('partial returns stay blind, missing effort stays unknown, panels remain separate',t=>{
  const s=study(t);
  assert.equal(report(s.root).effort.manual.usd,null);
  for(const seat of s.seats) {
    assert.equal(report(s.root).humanRatings,null);
    s.submit(seat);
  }
  const scores=report(s.root).humanRatings;
  assert.equal(scores.reader.original.canonFidelity.median,1);
  assert.equal(scores.reader.original.factualAccuracy.skips,6);
  assert.equal(scores.reader.original.factualAccuracy.median,null);
  assert.equal(scores.author.assisted.authorSatisfaction.scores.length,1);
  assert.equal(scores.editor.single.restraint.scores.length,2);
  assert.equal(scores.editor.original,undefined);
});
test('refuse wrong evidence, out-of-range ratings, false attestation or duplicate submissions',t=>{
  const s=study(t);
  for(const edit of [b=>b.ratings[0].canonFidelity.quote='He stayed.',b=>b.ratings[0].canonFidelity.value=6,b=>b.human=false]) {
    s.submit(s.seats[0],edit);
    assert.throws(()=>report(s.root),/evidence|ballot/);
  }
  fs.writeFileSync(s.file('returns','repeat.json'),'{}');
  assert.throws(()=>report(s.root),/duplicate/);
});
test('check both manuscript and ballot provenance',t=>{
  const s=study(t);
  fs.appendFileSync(s.file('forms',fs.readdirSync(s.file('forms'))[0]),'!');
  assert.throws(()=>report(s.root),/Changed/);
  fs.appendFileSync(s.file('private','original.txt'),'!');
  assert.throws(()=>report(s.root),/drift/);
});
test('median needs five tasks with receipts',t=>{
  const s=study(t);
  const log=s.parse('private','effort.json');
  const save=()=>fs.writeFileSync(s.file('private','effort.json'),JSON.stringify(log));
  for(const [i,row] of Object.values(log).entries()) {
    row.manual.activeSeconds=[4,5,7,1,11][i];
    row.manual.usd=0;
    save();
    assert.throws(()=>report(s.root),/receipt/);
    row.manual.evidence='fixture';
    save();
    assert.equal(report(s.root).effort.manual.medianActiveSeconds,i<4?null:5);
  }
  assert.equal(report(s.root).effort.manual.usd,0);
  assert.equal(report(s.root).effort.manual.tokens,null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { desk } from './desk.js';

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'author-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const book = path.join(dir,'book.json'), edit = book+'.edit';
  const run = (action,...args)=>desk([action,book,...args]);
  const {revision:base} = run('init','<script>', 'templates/press/1.txt','templates/press/2.txt');
  const write = data=>fs.writeFileSync(edit,JSON.stringify({
    base, chapter:2, agent:'copy', before:'pokcet', after:'pocket', reason:'typo', reference:'2 ¶2', ...data
  }));
  write();
  const ticket = ()=>run('check',edit).ticket;
  const decide = (id,action='accept')=>run(action,edit,id,'reader','reviewed');
  return {book,run,write,ticket,decide};
}
test('overlap fails, rechecked spelling leaves accepted sentence intact',t=>{
  const {run,write,ticket,decide,book}=setup(t);
  const old = ticket();
  write({before:'At eleven',after:'At midnight'});
  decide(ticket());
  write();
  assert.throws(()=>decide(old),/Stale/);
  write({base:run('show').revision});
  decide(ticket());
  run('export',book+'.txt','2');
  const result=fs.readFileSync(book+'.txt','utf8');
  assert.match(result,/At midnight/);
  assert.match(result,/pocket/);
  assert.equal(JSON.parse(fs.readFileSync(book)).history.length,2);
});
test('review binds the proposal and rejects ambiguous quotes',t=>{
  const {write,ticket,decide}=setup(t);
  const first=ticket();
  write({after:'sleeve'});
  assert.throws(()=>decide(first),/changed/);
  for(const before of ['the','absent','']) {
    write({before});
    assert.throws(ticket);
  }
});
test('rejection preserves text and invalidates outstanding tickets',t=>{
  const {ticket,run,decide}=setup(t);
  const before=run('show'), id=ticket();
  decide(id,'reject');
  assert.deepEqual(run('show').chapters,before.chapters);
  assert.throws(()=>decide(id),/Stale/);
});
test('writer lock and out-of-band changes stop decisions',t=>{
  const {book,ticket,decide}=setup(t);
  const id=ticket();
  fs.writeFileSync(book+'.lock','busy');
  assert.throws(()=>decide(id),/EEXIST/);
  fs.unlinkSync(book+'.lock');
  fs.appendFileSync(book,' ');
  const data=JSON.parse(fs.readFileSync(book));
  data.original[0]='external';
  fs.writeFileSync(book,JSON.stringify(data));
  assert.throws(()=>decide(id),/changed/);
});
test('proof escapes markup and refuses overwrite',t=>{
  const {book,run}=setup(t);
  for(const style of ['folio','field','dusk']) {
    run('proof',book+style,style);
    assert.match(fs.readFileSync(book+style,'utf8'),/&lt;script&gt;/);
    assert.throws(()=>run('proof',book+style,style),/EEXIST/);
  }
});

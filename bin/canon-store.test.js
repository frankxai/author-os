import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create, propose, apply } from './canon.js';

const cli = fileURLToPath(new URL('./canon-store.py',import.meta.url));
const draft = create('A crossing', 'Mara waited. Water rose.');
const a = propose(draft,{old:'Mara waited.',new:'Mara counted waves.',editor:'Line',reason:'Give her an action.'});
const b = propose(draft,{old:'Water rose.',new:'Water covered the steps.',editor:'Scene',reason:'Show the height.'});
function store(t) {
  const root = mkdtempSync(join(tmpdir(),'authoros store '));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const database = join(root,'book.sqlite');
  return (action,input,...flags)=>new Promise((resolve,reject)=>{
    const child = spawn('python3',[cli,action,database,...flags]);
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data',s=>out+=s);
    child.stderr.setEncoding('utf8').on('data',s=>err+=s);
    child.on('error',reject);
    child.on('close',code=>{
      if (code !== 0) return reject(new Error(err));
      try { resolve(JSON.parse(out)); } catch (e) { reject(e); }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

test('two processes approve different proposals from one head, exactly one commits',async t=>{
  const run = store(t);
  await run('init',{state:draft,patches:[a,b],events:[{day:'Thursday'}]});
  const reviews = await Promise.all([a,b].map(p=>run('review',[p])));
  const attempts = await Promise.allSettled(reviews.map(r=>
    run('approve',r.patches,'--author','M.','--reviewed',r.digest)));
  const winner = attempts.findIndex(r=>r.status==='fulfilled');
  assert.ok(winner>=0);
  assert.equal(attempts[1-winner].status,'rejected');
  assert.match(attempts[1-winner].reason.message,/STALE/);
  const stored = await run('head');
  assert.deepEqual(stored,apply(draft,reviews[winner].patches,'M.'));
  assert.equal(attempts[winner].value.revision,stored.revision);
  assert.equal(stored.history.length,1);
});

test('rejects invalid snapshots, duplicate initialization, changed or unapproved batches',async t=>{
  const run = store(t);
  await assert.rejects(run('init',{...draft,text:'Altered'}),/Snapshot/);
  await run('init',draft);
  await assert.rejects(run('init',draft),/File exists/);
  const reviewed = await run('review',[a]);
  assert.deepEqual(reviewed.patches,[a]);
  await assert.rejects(run('approve',[b],'--author','M.','--reviewed',reviewed.digest),/digest differs/);
  await assert.rejects(run('approve',[a],'--author',' ','--reviewed',reviewed.digest),/approval/);
  assert.deepEqual(await run('head'),draft);
});

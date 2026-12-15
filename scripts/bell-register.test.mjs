import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {demo} from '../studio/demo.js';
import {apply,check,propose,readerView,undo,validate} from '../bin/canon.js';
import {compileBook} from '../bin/publication-program.js';
import {proof} from './studio-proof.mjs';

const {state,patches:[line,structure,contradiction,belief]} = demo();
const author = 'Fixture author';
const root = fileURLToPath(new URL('../templates/bell-register/',import.meta.url));
const read = file => readFileSync(file,'utf8');
test('Nell can be wrong without breaking the book', () => {
  assert.equal(check(state,[belief]).status,'READY');
  assert.equal(check(state,[contradiction]).status,'CANON_REVIEW');
  assert.equal(check(state,[line,structure]).status,'CONFLICT');
  assert.equal(check(state,[line,belief]).status,'READY');
  assert.deepEqual(readerView(state,1),[{key:'bell.sound',value:'Nell reports hearing it',chapter:1}]);
  assert.equal(readerView(state,3).length,2);
});
test('signed-off fixture changes one sentence and invalidates earlier work', () => {
  assert.equal(state.text,read(join(root,'before.md')));
  assert.throws(()=>apply(state,[line],''));
  const next=apply(state,[line],author);
  assert.equal(next.text,read(join(root,'after.md')));
  assert.equal(check(next,[belief]).status,'STALE');
  const restored=undo(next,author);
  assert.equal(restored.text,state.text);
  assert.equal(check(restored,[line]).status,'STALE');
  assert.ok(validate(JSON.parse(JSON.stringify(restored))));
});
test('negative control: a dishonest semantic declaration still needs a reader', () => {
  const falsehood=propose(state,{...line,new:'Tom had been dead for years.',claim:'hidden',value:'Alive'});
  assert.equal(check(state,[falsehood]).status,'READY');
});
test('only chapter 1 changes, private material stays out of HTML, stale source stops compiler', t => {
  const dir=mkdtempSync(join(tmpdir(),'bell-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const meta={author:'AuthorOS • synthetic example',origin:'ai',language:'en',modifiedAt:'2026-12-12T00:00:00Z'};
  const a=proof(state,join(dir,'a'),meta);
  const out=join(dir,'b');
  const b=proof(apply(state,[line],author),out,meta);
  assert.notEqual(a.edition,b.edition);
  assert.notEqual(a.epub_sha256,b.epub_sha256);
  assert.notEqual(a.chapters[0],b.chapters[0]);
  assert.deepEqual(a.chapters.slice(1),b.chapters.slice(1));
  assert.doesNotMatch(read(join(out,'reading.html')),/tom\.fate|Line editor|Fixture author/);
  const program=JSON.parse(read(join(out,'program.json')));
  const compile=(pub=false)=>compileBook(program,'proof',out,{selectedIds:['ch-1'],publicExport:pub});
  assert.throws(()=>compile(true),/lacks exact review/);
  writeFileSync(join(out,'ch-1.md'),'Edited by hand.');
  assert.throws(()=>compile(),/source changed/);
  assert.throws(()=>proof(state,out,meta),/EEXIST/);
});

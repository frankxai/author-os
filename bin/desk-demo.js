import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { desk } from './desk.js';

const dir = fs.mkdtempSync(path.resolve('press-demo-'));
const local = name => path.join(dir,name);
const fixture = file => fileURLToPath(new URL('../templates/press/'+file,import.meta.url));
const run = (action,...args)=>desk([action,local('book.json'),...args]);
const {revision:base}=run('init','The spaces between words',fixture('1.txt'),fixture('2.txt'));
function propose(name,edit) {
  const file=local(name+'.json');
  fs.writeFileSync(file,JSON.stringify({base,chapter:2,...edit},null,2));
  return file;
}
const time=propose('time',{agent:'continuity',reference:'1 ¶2 · door locked until midnight',
  before:'At eleven she went inside and started the press.',
  after:'At twelve she heard the key turn. She waited for the foreman to leave before she started the press.',
  reason:'Entry before midnight needs another way in.'});
const spelling={agent:'copy',reference:'2 ¶2',before:'pokcet',after:'pocket',reason:'Transposition'};
const copy=propose('copy',spelling);
const ticket=file=>run('check',file).ticket;
const old=ticket(copy);
const decide=(file,id,why)=>run('accept',file,id,'Demo editor',why);
console.log('First draft\n'+run('show').chapters[1]);
decide(time,ticket(time),'Keep the locked door. Let the sound cue her entrance.');
try {
  decide(copy,old,'Correct the typo');
  throw Error('Expected stale edit to fail');
} catch(error) {
  if (!error.message.startsWith('Stale')) throw error;
  console.log(error.message);
}
const fresh=propose('rechecked',{...spelling,base:run('show').revision});
decide(fresh,ticket(fresh),'Checked the same typo in the new paragraph.');
console.log('\nAfter review\n'+run('show').chapters[1]);
for (const style of ['folio','field','dusk']) run('proof',local(style+'.html'),style);
console.log('Open the proofs and book.json in',dir);

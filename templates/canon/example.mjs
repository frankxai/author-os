// Run from the repository root with Node 18+. No providers or downloads.
import { create, addClaim, propose, check, apply, undo, validate } from '../../bin/canon.js';
import assert from 'node:assert/strict';

const author = 'Example author';
const draft = create('At the lock', 'The gate was sealed. Nell rang twice.');
const head = addClaim(draft, {
  id:'gate', key:'gate.state', scope:'fact', chapter:1, value:'sealed', quote:'The gate was sealed.',
}, author);
const patch = propose(head, {
  editor:'Line editor', reason:'Place the delay on the page.',
  old:'Nell rang twice.', new:'Nell rang. Waited. Rang again.',
  claim:'gate', value:'sealed',
});
assert.equal(check(head,[patch]).status,'READY');
// In a host, pause here for the author to inspect the exact diff and evidence.
const revised = apply(head,[patch],author);
assert.equal(check(revised,[patch]).status,'STALE');
assert.equal(undo(revised,author).text,head.text);
validate(JSON.parse(JSON.stringify(revised)));
console.log(JSON.stringify(revised,null,2));

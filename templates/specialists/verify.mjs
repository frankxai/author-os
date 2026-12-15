import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('./', import.meta.url));
const read = path => readFileSync(path, 'utf8');
const skills = readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
assert.equal(skills.length,2);

function evaluate(fixture, response) {
  return response.revision === fixture.revision &&
    response.location === fixture.location &&
    response.decision === fixture.expected.decision &&
    typeof response.quote === 'string' && response.quote.trim().length > 0 &&
    fixture.excerpt.includes(response.quote) &&
    typeof response.reason === 'string' && response.reason.trim().length > 0;
}
const unique = new Set();
for (const name of skills) {
  const skill = read(join(root,name,'SKILL.md'));
  const f = JSON.parse(read(join(root,name,'fixture.json')));
  assert.equal(f.skill, 'authoros-'+name);
  assert.ok(skill.startsWith('---\nname: '+f.skill+'\ndescription: '));
  for (const section of ['Inputs','Canon authority','Method','Evidence and output','Boundary','Evaluation fixture','Integration','Provenance'])
    assert.ok(skill.includes('## '+section+'\n'), name+' / '+section);
  for (const content of [f.excerpt, f.expected.reason, f.reject.reason, f.reader_question,'0.1.0-rc.1'])
    assert.ok(content && skill.includes(content), name+' / '+content);
  assert.ok(['keep','query','hold','propose'].includes(f.expected.decision));
  unique.add(f.excerpt);
  const candidate = { revision:f.revision, location:f.location, ...f.expected };
  assert.ok(evaluate(f,candidate), name);
  for (const bad of [f.reject,{revision:'stale'},{location:''},{quote:'invented #42'},{decision:'publish'},{reason:''}])
    assert.equal(evaluate(f,{...candidate,...bad}),false,name);
}
assert.equal(unique.size, skills.length);
console.log(skills.length+' unique exercises verified. Per exercise: one reference passes and six malformed or mismatched records fail. No model or literary judgment tested.');

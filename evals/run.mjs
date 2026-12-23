// node evals/run.mjs [dev|holdout|all]
import { cases } from './cases.mjs';
import { scan, examine } from '../studio/core/continuity.js';

const set = process.argv[2] || 'all';
const chosen = cases.filter(c => set === 'all' || c.set === set);
let hit = 0, miss = 0, extra = 0;
for (const c of chosen) {
  const cast = scan(c.chapters);
  const got = examine(c.chapters, cast);
  const left = [...got];
  const missed = c.expect.filter(([kind, name, chapter]) => {
    const at = left.findIndex(f => f.kind === kind && f.chapter === chapter && (f.entity.includes(name) || name.includes(f.entity)));
    if (at === -1) return true;
    left.splice(at, 1);
    hit++;
    return false;
  });
  miss += missed.length;
  extra += left.length;
  if (missed.length || left.length) console.log(`${c.id}: missed ${JSON.stringify(missed)} extra ${JSON.stringify(left.map(f => f.title))} cast ${cast.map(e => e.name + ':' + e.kind[1]).join(', ')}`);
}
console.log(`${set}: ${chosen.length} stories, ${hit} of ${hit + miss} planted mistakes found, ${extra} false alarms`);
process.exitCode = miss || extra ? 1 : 0;

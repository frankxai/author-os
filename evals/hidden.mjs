// node evals/hidden.mjs FILE... : hide one mistake at a time in a finished novel and see if it is found.
// Deaths use the novel's own later prose, so this measures reading real sentences, not our templates.
import fs from 'node:fs';
import { scan, examine, appearances } from '../studio/core/continuity.js';
import { splitChapters } from '../studio/core/import.js';

const DEATHS = [n => `By morning ${n} was dead.`, n => `${n} died before the bells rang.`, n => `They buried ${n} under the thorn tree.`];
const LOOKS = [[n => `${n} had grey eyes.`, n => `${n} looked up, and the green eyes gave nothing away.`], [n => `${n}'s eyes were brown.`, n => `Rain ran down the glass. ${n} turned, blue eyes bright with cold.`], [n => `Everyone knew ${n} by that red hair.`, n => `${n} pushed back the black hair and laughed.`]];
const totals = {};
for (const file of process.argv.slice(2)) {
  let text = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split(/\*\*\* START OF.*?\*\*\*/s).pop().split(/\*\*\* END OF/)[0];
  text = text.replace(/_/g, '').replace(/([^\n])\n(?=[^\n])/g, '$1 ');
  const chapters = splitChapters(text).map(c => c.text);
  const cast = scan(chapters);
  const base = new Set(examine(chapters, cast).map(f => f.key));
  const where = appearances(chapters, cast).nodes;
  const people = cast.filter(e => e.kind === 'person' && where.find(n => n.name === e.name).chapters.length >= 5 && e.name.length > 3).slice(0, 6);
  const tally = { gone: [0, 0], trait: [0, 0], spelling: [0, 0] };
  const missed = [];
  people.forEach((person, i) => {
    const seen = where.find(n => n.name === person.name).chapters;
    const early = seen[1], late = seen[seen.length - 2];
    const attempt = (kind, change) => {
      const copy = [...chapters];
      change(copy);
      const found = examine(copy, scan(copy)).filter(f => !base.has(f.key) && f.kind === kind && (f.entity === person.name || person.aliases.includes(f.entity)));
      tally[kind][1]++;
      if (found.length) tally[kind][0]++; else missed.push(`${kind} ${person.name}`);
    };
    attempt('gone', c => { c[early - 1] += `\n\n${DEATHS[i % 3](person.name)}`; });
    attempt('trait', c => { const [a, b] = LOOKS[i % 3]; c[early - 1] += `\n\n${a(person.name)}`; c[late - 1] += `\n\n${b(person.name)}`; });
    if (person.name.length >= 5) attempt('spelling', c => { const at = c[late - 1].lastIndexOf(person.name); const w = person.name; const k = w.length - 2; const wrong = w.slice(0, k) + (w[k] === 'e' ? 'a' : 'e') + w.slice(k + 1); c[late - 1] = c[late - 1].slice(0, at) + wrong + c[late - 1].slice(at + w.length); });
  });
  console.log(`${file.split(/[\\/]/).pop()}: ${people.map(p => p.name).join(', ')}`);
  for (const [k, [a, b]] of Object.entries(tally)) { (totals[k] ||= [0, 0])[0] += a; totals[k][1] += b; console.log(`  ${k}: ${a} of ${b}`); }
  if (missed.length) console.log('  missed:', missed.join('; '));
}
console.log('total', JSON.stringify(totals));

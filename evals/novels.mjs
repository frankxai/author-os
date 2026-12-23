// node evals/novels.mjs FILE... : false-alarm check on finished, published novels.
// Splits a Project Gutenberg text at chapter headings and prints every finding for a human to judge.
import fs from 'node:fs';
import { scan, examine } from '../studio/core/continuity.js';
import { splitChapters } from '../studio/core/import.js';
import { countWords } from '../studio/core/book.js';

for (const file of process.argv.slice(2)) {
  let text = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  text = text.split(/\*\*\* START OF.*?\*\*\*/s).pop().split(/\*\*\* END OF/)[0];
  text = text.replace(/_/g, '').replace(/([^\n])\n(?=[^\n])/g, '$1 ');
  const chapters = splitChapters(text).map(c => c.text);
  const t0 = performance.now();
  const cast = scan(chapters);
  const found = examine(chapters, cast);
  console.log(`\n## ${file.split(/[\\/]/).pop()}: ${chapters.length} chapters, ${countWords(text)} words, ${found.length} findings, ${Math.round(performance.now() - t0)} ms`);
  console.log('cast:', cast.slice(0, 22).map(e => `${e.name}${e.kind === 'place' ? '*' : ''}`).join(', '));
  for (const f of found) console.log(`- [${f.kind}/${f.strength}] ${f.title}\n    ${f.evidence.map(e => `ch${e.chapter}: ${e.quote.slice(0, 170)}`).join('\n    ')}`);
}

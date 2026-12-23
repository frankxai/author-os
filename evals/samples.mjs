// The built-in samples must stay true: exact quotations, and the famous mistake found.
import holmes from '../studio/samples/holmes.js';
import oz from '../studio/samples/oz.js';
import { examine } from '../studio/core/continuity.js';
let bad = 0;
const flat = s => s.replace(/\s+/g, ' ');
for (const e of oz.cast) for (const f of e.facts) if (!flat(oz.chapters[f.chapter - 1]).includes(f.text)) { bad++; const at = oz.chapters.findIndex(c => flat(c).includes(f.text)); console.log(`Not an exact quote in chapter ${f.chapter}${at >= 0 ? ` (it is in ${at + 1})` : ''}: ${e.name}: ${f.text}`); }
const found = examine(holmes.chapters, holmes.cast);
for (const f of found) console.log(`${f.strength} ${f.kind}: ${f.title}\n   ${f.evidence.map(e => `${holmes.titles[e.chapter - 1]}: ${e.quote.slice(0, 200)}`).join('\n   ')}`);
if (!found.some(f => f.kind === 'wound' && /shoulder to the leg/.test(f.title))) { bad++; console.log('Watson\'s wound was not found.'); }
console.log(`samples: ${bad} problems, ${found.length} findings in Holmes; Oz findings: ${examine(oz.chapters, oz.cast).map(f => f.title).join('; ') || 'none'}`);
process.exitCode = bad ? 1 : 0;

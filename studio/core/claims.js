// Finds what a book must be able to defend: numbers, studies, quotations, citations, private
// scenes, unfinished marks and text that needs a licence. It reads patterns. It never says a claim is true.
import { sha256 } from './sha256.js';
import { announces } from './habits.js';
import { FENCE, comments, uncomment } from './markdown.js';

const NUM = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion)(?:-\\w+)?';
const UNIT = '(?:%|percent|per cent|x\\b|×|times\\b|million|billion|trillion|thousand|hours?|minutes?|seconds?|milliseconds?|ms\\b|days?|weeks?|months?|years?|decades?|centuries|watts?|kw|mw|tokens?|neurons?|people|subjects?|participants?|users|dollars|euros|to one\\b|degrees?|points?|studies|countries)';
const NUMBER = new RegExp(`\\d[\\d,.]*\\s?-?${UNIT}|[$€£]\\s?\\d|\\b(?:1[5-9]|20)\\d\\d\\b|\\b${NUM}(?:\\s+${NUM})*[\\s-]+${UNIT}|\\b(?:tens|hundreds|thousands|millions|billions) of\\b|\\b(?:a|one|two)[ -](?:third|half|quarter|fifth)s?\\b|\\bhalf of\\b|\\borders? of magnitude\\b|\\b\\w+-?fold\\b`, 'i');
const STUDY = /\b(?:stud(?:y|ies)|research(?:ers?)?|experiments?|trials?|meta-analys[ie]s|laborator(?:y|ies)|labs?|scientists?|neuroscientists?|psychologists?|economists?|participants?|subjects|controls|survey(?:ed|s)?|data shows?|evidence shows?|according to|et al|published|peer-reviewed|replicat\w+)\b/i;
// Statements about how bodies and brains work are research claims even when no study is named.
const SCIENCE = /\b(?:cort(?:ex|ices|ical)|neur(?:al|ons?|oplasticity)|dopamine|serotonin|cortisol|oxytocin|hippocamp\w+|amygdala|prefrontal|gamma|theta|(?:alpha|beta) (?:waves?|activity)|default[- ]mode|nervous system|vagus|genes?|hormones?|immune|metabolism)\b/i;
const SAID = /\b(?:said|says|wrote|writes|taught|asked|declared|put it|observed|called it)\b[^.!?]{0,30}?[:,]?\s*(?:\*(?=[^*]+\s[^*]+\s[^*]+\s[^*]+\*)|["“])/;
const OVER = /\b(?:proves?|proven|guarantee[sd]?|scientifically|undeniabl[ey]|without exception|the only way|everyone knows|studies show|research shows|science (?:says|shows|has shown)|always works|never fails)\b/i;
const MARK = /\bTK\b|\bTK-[A-Z]+|\bTODO\b|\bFIXME\b|\[citation needed\]|\[(?:insert|add|fill in|placeholder|source)\b[^\]]*\]|lorem ipsum/;
const LICENCE = /\bTK-PERMISSION\b|\btrans(?:\.|lated by|lation)|\blyrics?\b/i;
const PAST = '(?:was|were|had|went|sat|stood|wrote|built|told|saw|said|made|took|felt|found|knew|thought|kept|left|began|came|gave|lost|met|ran|read|slept|spent|woke|heard|\\w{2,}ed)';
const LIVED = new RegExp(`\\bI(?:'d)? (?:\\w+ly |once |never |still |also |first )?${PAST}\\b|\\bmy (?:wife|husband|mother|father|brother|sister|son|daughter|partner|team|client|boss|friend|teacher)\\b`);
const WORKING = /^#{1,6}\s+(?:elevation|editor(?:'s|ial)?|production|working|drafting|author)\s+(?:notes?|log|flags?)\b/im;

export const KINDS = {
  mark: 'Unfinished', licence: 'Permission', number: 'Number', study: 'Research', quote: 'Quotation', citation: 'Citation', lived: 'Private scene', note: 'Broken footnote', flag: 'Marked by a reviewer', overclaim: 'Overclaim', repeat: 'Repeated wording', announced: 'Announced insight', working: 'Working notes left in'
};
// Only these stop a release. The rest are lines to look at.
export const BLOCKING = ['mark', 'licence', 'number', 'study', 'quote', 'citation', 'lived', 'note', 'working', 'flag', 'announced'];

// Permission has its own answer. Any other mark means the words are not finished, and clearing a licence does not finish them.
// Inline code and escaped characters show a mark instead of making one.
const bare = s => s.replace(/(`+)[^`]+\1/g, '').replace(/\\[!-/:-@[-`{-~]/g, '');
// Who said it: on a line of its own, or after a dash at the end of the quotation.
const BYLINE = /(?:^|\n)\s*[—–-]\s*\S|\s[—–]\s*[*_]*\p{Lu}[^!?\n]{1,80}$/u;
const unfinished = s => MARK.test(bare(s).replace(/\bTK-PERMISSION\b/g, ''));
const flat = s => s.replace(/\s+/g, ' ').trim();
// The id comes from the words, so rewriting a sentence reopens it and moving it does not.
export const claimId = text => sha256(flat(text).toLowerCase()).slice(0, 10);

const SHORT = /(?:\b(?:Dr|Mr|Mrs|Ms|Prof|St|vs|al|no|nos|vol|vols|pp?|ed|eds|trans|ch|fig|cf|c|ca|approx|Jr|Sr|Inc|Univ|rev|i\.e|e\.g|U\.S|U\.K)|\b[A-Z])\.$/;
export function sentences(paragraph) {
  const parts = flat(paragraph).split(/(?<=[.!?…]["'”’)*_]*(?:\[\^[^\]]+\])*)\s+(?=["'“‘(*_[]*[\p{Lu}\d])/u), out = [];
  for (const part of parts) {
    if (out.length && SHORT.test(out.at(-1))) out[out.length - 1] += ` ${part}`; else out.push(part);
  }
  return out.filter(Boolean);
}
const quoted = s => [...s.matchAll(/“([^”]+)”|"([^"]+)"/g)].some(m => (m[1] ?? m[2]).trim().split(/\s+/).length >= 5);

export function blocks(text) {
  const out = [];
  for (const raw of text.replace(/\r/g, '').replace(FENCE, '\n\n').split(/\n\s*\n/)) {
    let rest = [];
    const flush = () => { if (rest.length) out.push({ type: /^\s*>/.test(rest[0]) ? 'quote' : /^\s*#{1,6}\s/.test(rest[0]) ? 'heading' : 'text', text: rest.join('\n').replace(/^\s*>\s?/gm, '') }); rest = []; };
    for (const line of raw.split('\n')) {
      const note = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
      if (/^\s*#{1,6}\s/.test(line)) { flush(); rest = [line]; flush(); }
      else if (note) { flush(); out.push({ type: 'note', name: note[1], text: note[2] }); }
      else if (out.at(-1)?.type === 'note' && !rest.length && /^\s{2,}\S/.test(line)) out.at(-1).text += ` ${line.trim()}`;
      else if (/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) { flush(); rest = [line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')]; }
      else rest.push(line);
    }
    flush();
  }
  return out;
}

function inChapter(text, chapter, { lived }) {
  const found = [], add = (kinds, words, extra = {}) => { if (kinds.length) found.push({ id: claimId(words), chapter, kinds, text: flat(words), ...extra }); };
  text = text.replace(/\r/g, '').replace(FENCE, '\n\n'); // printed code is an example, not a statement
  if (WORKING.test(text)) add(['working'], text.match(WORKING)[0]);
  // Marks hide in comments, so they are read before comments are dropped.
  for (const c of comments(text)) if (MARK.test(c)) add([unfinished(c) && 'mark', LICENCE.test(c) && 'licence'].filter(Boolean), c);
  const parts = blocks(uncomment(text)), refs = new Set(), notes = new Map();
  for (const [i, b] of parts.entries()) {
    if (b.type === 'note') {
      if (notes.has(b.name)) add(['note'], `[^${b.name}] is defined twice`);
      notes.set(b.name, b.text);
    } else for (const m of bare(b.text).matchAll(/\[\^([^\]]+)\]/g)) refs.add(m[1]);
    // A heading is printed too, so it can be unfinished, but its numbers and names are not claims.
    if (b.type === 'heading') { add([unfinished(b.text) && 'mark', /TK-PERMISSION/.test(bare(b.text)) && 'licence'].filter(Boolean), b.text); continue; }
    if (b.type === 'quote') {
      // A blockquote and the attribution under it are one thing to defend.
      const next = parts[i + 1]?.type === 'text' && /^\s*[—–-]/.test(parts[i + 1].text) ? `\n${parts[i + 1].text}` : '', all = b.text + next;
      add([...(unfinished(all) ? ['mark'] : []), 'quote', ...(LICENCE.test(bare(all)) ? ['licence'] : [])], all, { sourced: /\[\^/.test(all) || /[—–]\s*\S/.test(all), ...(BYLINE.test(all.trimEnd()) ? { epigraph: true } : {}) });
      continue;
    }
    if (b.type === 'note') { add([...(unfinished(b.text) ? ['mark'] : []), 'citation', ...(LICENCE.test(bare(b.text)) ? ['licence'] : [])], b.text, { note: b.name, sourced: true }); continue; }
    if (lived && LIVED.test(b.text)) add(['lived'], b.text, { id: claimId(`scene ${b.text}`) }) /* its own id: a source for the figure in it must not settle the memory */;
    // Lyrics and translations quoted in a sentence need the same permission. The word counts around the quotation, not in it.
    const borrowed = LICENCE.test(bare(b.text).replace(/“[^”]*”|"[^"]*"/g, ' '));
    for (const s of sentences(b.text)) {
      const quote = quoted(s) || SAID.test(s), kinds = [unfinished(s) && 'mark', (/TK-PERMISSION/.test(bare(s)) || (quote && borrowed)) && 'licence', NUMBER.test(s) && 'number', (STUDY.test(s) || SCIENCE.test(s)) && 'study', quote && 'quote', OVER.test(s) && 'overclaim'].filter(Boolean);
      if (announces(s)) add(['announced'], s, { id: claimId(`announced ${s}`) }) /* its own id: checking a figure does not earn the line */;
      add(kinds, s, { sourced: /\[\^|\]\(https?:/.test(s) || /\[\^/.test(b.text) });
    }
  }
  for (const r of refs) if (!notes.has(r)) add(['note'], `[^${r}] is used but never defined`);
  for (const n of notes.keys()) if (!refs.has(n)) add(['note'], `[^${n}] is defined but never used`);
  return found;
}

// The same eight words in two chapters. Quotations and notes may repeat; the author's own sentences should not.
export function repeats(chapters, size = 8) {
  const seen = new Map(), out = [];
  chapters.forEach((text, c) => {
    const words = blocks(uncomment(text)).filter(b => b.type === 'text').map(b => b.text).join(' \u0000 ').replace(/\[\^[^\]]+\]/g, '').split(/\s+/).filter(Boolean), key = words.map(w => w.toLowerCase().replace(/[^\p{L}\p{N}\u0000]/gu, ''));
    for (let i = 0; i + size <= key.length; i++) {
      const k = key.slice(i, i + size).join(' ');
      if (k.includes('\u0000')) continue;
      const first = seen.get(k);
      if (first === undefined) seen.set(k, c);
      else if (first !== c) {
        let n = size;
        while (i + n < key.length && seen.get(key.slice(i + n - size + 1, i + n + 1).join(' ')) === first) n++;
        const words_ = words.slice(i, i + n).join(' ');
        out.push({ id: claimId(`repeat ${words_}`), chapter: c + 1, also: first + 1, kinds: ['repeat'], text: words_ });
        i += n - 1;
      }
    }
  });
  return out;
}

// A novel answers to its own canon, not to sources: dialogue, ages and invented studies are the story.
// What it still owes the world is real epigraphs, notes, permissions and a finished text.
const REAL = ['mark', 'licence', 'citation', 'note', 'working', 'announced'];
const inFiction = c => { const kinds = c.kinds.filter(k => REAL.includes(k) || (k === 'quote' && c.epigraph)); return kinds.length ? [{ ...c, kinds }] : []; };

export function scanClaims(chapters, { lived = false, fiction = false } = {}) {
  const found = chapters.flatMap((t, i) => inChapter(t, i + 1, { lived: lived && !fiction }));
  const list = [...(fiction ? found.flatMap(inFiction) : found), ...repeats(chapters)], unique = new Map();
  for (const item of list) { const key = `${item.chapter}:${item.id}:${item.kinds.join()}`; if (!unique.has(key)) unique.set(key, item); }
  return [...unique.values()].map(item => ({ sourced: false, ...item, blocking: item.kinds.some(k => BLOCKING.includes(k)) }));
}

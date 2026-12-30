// A line reader that marks and asks. It quotes the passage and never offers a word of its own,
// so it can read a book whose author writes every sentence.
import { habits } from './habits.js';
import { blocks, sentences } from './claims.js';

const CRUTCH = /(?:^|(?<=[.!?]["”’)]*\s))(?:Moreover|Furthermore|Additionally|In addition|Importantly|Notably|Ultimately|In essence|In conclusion|In summary|To put it simply|Simply put|That said|With that in mind|At its core|At the end of the day|In today['’]s|In a world where|It(?:['’]s| is) (?:important|worth|crucial|essential) (?:to )?(?:note|noting|remember|remembering|mention|mentioning))\b[^.!?\n]*/g;
// The small-hours turning point, which one sentence rarely gives away. A line to look at, not a fault.
const CLOCK = /\b(?:[1-4]|one|two|three|four)(?::\d\d)? ?(?:a\.m\.|am\b|in the morning\b)/i;
const length = s => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
const text = markdown => blocks(markdown.replace(/<!--[\s\S]*?-->/g, '')).filter(b => b.type === 'text' && !/^\s*\|/.test(b.text)).map(b => b.text.replace(/\[\^[^\]]+\]/g, ''));
const clip = s => s.replace(/\s+/g, ' ').trim();
const mean = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);

// How a text moves: typical sentence, how much sentences differ, and how often it contracts.
export function measure(markdown) {
  const parts = text(markdown), all = parts.flatMap(sentences).map(length).filter(Boolean), m = mean(all), words = all.reduce((a, b) => a + b, 0);
  return { words, sentence: Math.round(m * 10) / 10, spread: Math.round(Math.sqrt(mean(all.map(n => (n - m) ** 2))) * 10) / 10, contractions: Math.round(1000 * (parts.join(' ').match(/\p{L}['’](?:t|re|ve|ll|d|m)\b/giu) || []).length / (words || 1)) };
}

export function readLines(markdown, chapter = 1) {
  const parts = text(markdown), out = [], add = (kind, title, ask, quote) => out.push({ chapter, kind, title, ask, quote: clip(quote) });
  for (const p of parts) {
    for (const f of habits(p, chapter)) if (!f.key.includes(':name:') && !f.key.includes(':similes:')) add(f.key.split(':')[2], f.title, f.ask, f.evidence[0].quote);
    for (const m of p.matchAll(CRUTCH)) add('crutch', 'An opening that props up the sentence', 'Does the thought follow without it?', m[0]);
    const list = sentences(p), size = list.map(length);
    for (let i = 0; i < size.length;) {
      let j = i, low = size[i], high = size[i];
      while (j + 1 < size.length && Math.max(high, size[j + 1]) - Math.min(low, size[j + 1]) <= 3) { j++; low = Math.min(low, size[j]); high = Math.max(high, size[j]); }
      if (j - i >= 4 && high > 4) { add('rhythm', `${j - i + 1} sentences in a row of ${low} to ${high} words`, 'Is the beat deliberate? Read it aloud.', list.slice(i, j + 1).join(' ')); i = j + 1; } else i++;
    }
    list.forEach((s, i) => { if (size[i] > 70) add('long', `A sentence of ${size[i]} words`, 'Where would a listener need to breathe?', s); });
  }
  const hour = blocks(markdown).filter(b => b.type !== 'note' && CLOCK.test(b.text));
  if (hour.length) add('clock', 'A turn in the small hours', 'Does the hour do any work, or is it borrowed drama?', sentences(hour[0].text).find(s => CLOCK.test(s)) || hour[0].text);
  const first = parts.map(p => (p.match(/^[^\p{L}"“]*([\p{L}'’]+)/u) || [])[1]?.toLowerCase());
  for (let i = 0; i < first.length;) {
    let j = i; while (first[i] && first[j + 1] === first[i]) j++;
    if (j - i >= 3 && !['the', 'a'].includes(first[i])) add('openings', `${j - i + 1} paragraphs in a row begin with "${first[i]}"`, 'Is that a pattern or a habit?', parts.slice(i, j + 1).map(p => p.split(/\s+/).slice(0, 5).join(' ') + '…').join(' / '));
    i = j + 1;
  }
  return out;
}

// Which chapters move differently from the voice they are measured against. A difference is not a fault.
export function drift(chapters, anchor) {
  return chapters.map((c, i) => {
    const own = measure(c), base = measure(anchor || chapters.filter((_, k) => k !== i).join('\n\n'));
    if (own.words < 400 || base.words < 400) return null;
    const signs = [own.sentence / base.sentence > 1.4 && 'longer sentences', own.sentence / base.sentence < 0.7 && 'shorter sentences', own.spread / base.spread < 0.6 && 'a flatter rhythm', Math.abs(own.contractions - base.contractions) > 12 && (own.contractions > base.contractions ? 'more contractions' : 'fewer contractions')].filter(Boolean);
    return signs.length ? { chapter: i + 1, signs, own, base } : null;
  }).filter(Boolean);
}

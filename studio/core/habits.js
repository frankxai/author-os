// Phrases and shapes that readers have learned to hear as machine writing.
// A match is a line to look at, never a verdict: every one of these can be right in the right place.
export const OVERUSED_NAMES = ['Elara', 'Elias', 'Kael', 'Lyra', 'Thorne', 'Marcus', 'Aria', 'Seraphina', 'Voss', 'Mira', 'Rowan', 'Finn', 'Isolde', 'Caspian', 'Blackwood', 'Ravenna', 'Zephyr', 'Orin', 'Maren', 'Wren'];
const body = '(?:breath|heart|jaw|throat|stomach|chest|pulse|spine|fists?|knuckles)';
const RULES = [
  ['stock', 'A stock reaction', 'What would only this person do here?', [
    `\\b(?:breath|sigh) (?:he|she|they|I) (?:hadn['’]t|had not|didn['’]t|did not) (?:know|known|realised?|realized?|realise|realize)\\b[^.!?]*`,
    `\\b(?:his|her|my|their) ${body} (?:pounded|hammered|raced|skipped|tightened|clenched|constricted|dropped|quickened|went white|whitened)\\b`,
    `\\b(?:sent|send) (?:a )?(?:shivers?|chills?) (?:down|up|through)\\b`, `\\bvoice (?:was )?barely (?:above )?a whisper\\b`, `\\b(?:his|her|my|their) eyes (?:widened|narrowed|glinted|gleamed|flashed)\\b`, `\\blet out a (?:long |slow |shaky )?breath\\b`, `\\bcouldn['’]t help but\\b` ]],
  ['fog', 'A vague signal that something matters', 'Name the thing, or cut the line.', [
    `\\bsomething (?:shifted|flickered|loosened|settled|stirred|unspoken|like (?:grief|hope|relief|fear|regret))\\b[^.!?]*`, `\\b(?:the )?(?:silence|moment|words|question) (?:stretched|hung|lingered)\\b[^.!?]*`, `\\bthe air (?:was thick|thickened|grew heavy|crackled|hummed|changed)\\b[^.!?]*`, `\\bthe weight of (?:it|that|the (?:words|moment|silence|world|years|question|truth))\\b`, `\\b(?:a|as a) testament to\\b` ]],
  ['contrast', 'A "not this but that" sentence', 'Would the second half be stronger alone?', [
    `\\b(?:was|were|is|are)(?:n['’]t| not) [^.!?,;\\n]{2,60}[.;] (?:It|She|He|They|This|That) (?:was|were|is|are) [^.!?\\n]{2,80}`, `\\bnot (?:because|out of|from) [^.!?;\\n]{3,60}[,;] but (?:because|out of|from)\\b[^.!?\\n]*`, `(?<=[.!?]["”]? )Not (?!(?:that|only|all|one|a word|yet|now|even|much|many|far|long|quite|so)\\b)[^.!?\\n]{2,40}\\. (?:Not [^.!?\\n]{2,40}\\. )?(?:But )?[A-Z][^.!?\\n]{2,60}\\.` ]],
  ['moral', 'A line that explains the one before it', 'Does the reader already have this?', [
    `(?<=[.!?]["”]? )(?:That|This|It|And that|And it) was (?:the (?:thing|trouble|problem|point|worst|cruelty|kindness)|what|how|enough)\\b[^.!?\\n]{0,70}\\.(?=\\n|$)` ]]
].map(([kind, title, ask, list]) => ({ kind, title, ask, re: new RegExp(list.join('|'), kind === 'stock' || kind === 'fog' ? 'giu' : 'gu') })); // The other two rules depend on capitals.

export function habits(text, chapter = 1, known = []) {
  const found = [];
  for (const { kind, title, ask, re } of RULES) for (const m of text.matchAll(re)) found.push({ kind, title, ask, quote: m[0].trim(), at: m.index });
  const mine = new Set(known.map(n => n.toLowerCase()));
  for (const name of OVERUSED_NAMES) {
    if (mine.has(name.toLowerCase())) continue;
    const m = new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, 'u').exec(text);
    if (m) found.push({ kind: 'name', title: `AI tools reach for the name ${name} very often`, ask: 'Is this the name you want?', quote: name, at: m.index });
  }
  const near = [...text.matchAll(/\b(?:like (?:a|an|the|some|something|someone)|as if|as though)\b/giu)], words = (text.match(/[\p{L}\p{N}]+/gu) || []).length;
  // Seven novels from before 1925 use one comparison in 317 to 1,266 words.
  if (near.length > 5 && near.length / words > 1 / 130) found.push({ kind: 'similes', title: `${near.length} comparisons in ${words.toLocaleString('en')} words`, ask: 'Which three earn their place?', quote: near[0][0], at: near[0].index });
  return found.sort((a, b) => a.at - b.at).map(f => ({ key: `habit:${chapter}:${f.kind}:${f.quote.slice(0, 40)}`, kind: 'habit', strength: 'check', title: f.title, ask: f.ask, chapter, evidence: [{ chapter, quote: f.quote, at: f.at, length: f.quote.length }] }));
}

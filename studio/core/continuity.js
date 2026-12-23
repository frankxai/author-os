// Reads a manuscript for people, places and facts, then looks for later passages that break them.
// It is pattern matching on the author's own text: fast, private and explainable. It is not a reader.
// Every finding quotes both passages so the author can judge it.
import { hash } from './book.js';
import { plain } from './emphasis.js';

const L = '\\p{L}';
const wordSet = text => new Set(text.trim().split(/\s+/));
const COLOURS = { grey: 'grey', gray: 'grey', silver: 'silver', blue: 'blue', green: 'green', brown: 'brown', hazel: 'hazel', black: 'black', dark: 'dark', amber: 'amber', gold: 'gold', golden: 'gold', violet: 'violet', purple: 'violet', red: 'red', auburn: 'red', ginger: 'red', copper: 'red', blond: 'fair', blonde: 'fair', fair: 'fair', yellow: 'fair', white: 'white' };
const NEAR = [['black', 'dark'], ['brown', 'dark'], ['hazel', 'brown'], ['hazel', 'green'], ['grey', 'silver'], ['white', 'silver'], ['grey', 'white'], ['gold', 'fair'], ['gold', 'amber'], ['brown', 'amber']];
const colour = Object.keys(COLOURS).join('|');
const FEATURE = 'eyes|hair|beard';
const NOT_NAMES = wordSet(`I I'm I'll I've I'd A An The This That These Those There Here He She It They We You His Her Its Their Our My Your And But Or Nor For So Yet If When While Then Now Not No Yes Oh Ah Well What Who Why How Where Which Whom Whose Is Are Was Were Be Do Does Did Has Have Had Can Could Will Would Shall Should May Might Must Let Come Go Look See Good All Some Any Each Every One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen Twenty Thirty Forty Fifty Hundred First Last Next Once Only Even Still Just Also Too Very More Most Much Many Such At In On To From By With Without Of Off Up Down Out Over Under Into Upon After Before Behind Between Because Though Although Until Unless Since As Like Than
Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Spring Summer Autumn Winter Christmas God Gods Heaven Hell English French German Latin Chapter Book Part Prologue Epilogue
Mr Mrs Ms Miss Dr Sir Lord Lady King Queen Prince Princess Duke Duchess Count Captain General Father Mother Brother Sister Uncle Aunt Master Mistress Saint Old Young Great North South East West Moon Sun Earth Sea`);
const TITLES = 'Mr|Mrs|Ms|Miss|Dr|Sir|Lord|Lady|King|Queen|Prince|Princess|Duke|Duchess|Captain|General|Father|Mother|Brother|Sister|Uncle|Aunt|Master|Mistress|Saint|Old|Young';
const PLACE_WORDS = 'Bridge|Tower|Gate|Keep|Hall|House|Inn|River|Forest|Wood|Woods|Mountain|Hill|Castle|City|Harbour|Harbor|Temple|Abbey|Isle|Island|Valley|Lake|Sea|Road|Street|Market|Fort|Fortress|Palace|Mill|Library|Academy|Cathedral|Wall|Port|Moor|Marsh|Desert|Kingdom|Empire|Village|Manor';
const SPEECH = 'said|asked|replied|answered|whispered|shouted|called|cried|muttered|murmured|told|laughed|snapped|added|agreed|began|continued|hissed|growled|sighed';
const ACTION = `${SPEECH}|walked|ran|stood|sat|turned|looked|smiled|nodded|drew|took|held|opened|closed|climbed|crossed|entered|left|came|went|pulled|pushed|reached|raised|lifted|grabbed|threw|rode|led|followed|stepped|leaned|knelt|rose|waited|watched|listened|waved|shook|kissed|struck|fought|carried|handed|gave|poured|drank|ate|slept|woke|wept|grinned|frowned|shrugged|waded|swam|pointed|spat|knocked|met|joined|arrived|returned|appeared|moved|jumped|tapped`;
const DEAD = 'dead|killed|slain|murdered|hanged|drowned|beheaded|executed|buried';
const PLACE_END = 'burned|burnt|fell|collapsed|sank|crumbled';
const PLACE_ENDED = 'destroyed|razed|ruined|ash|ashes|rubble|demolished|drowned';
// Words that make a mention a memory, a dream or a guess instead of an appearance.
const MEMORY = /\b(remember\w*|memor\w+|recall\w*|grave|tomb|ghosts?|spirit|dream\w*|nightmare|(?:the|his|her|my|their|our) late|dead|died|death|funeral|buried|mourn\w*|used to|(?<!at )once|years? (?:ago|before)|statue|portrait|vision|imagin\w+|pretend\w*|as if|as though|would have|might have|could have|if only|legend|song of|story of|stories|namesake)\b/i;
const UNSURE = /\b(not|never|n't|if|unless|might|may|could|would|almost|nearly|half|thought|feared|believed|hoped|wished?|dream\w*|pretend\w*|as if|as though|until|before|perhaps|maybe|supposed|rumou?r\w*|swore|threat\w*|want\w*|wanted|will|shall|should|presumed)\b|n['’]t\b/i;
const CHANGE = new RegExp(`\\b(?:dy(?:e|ed|eing)|bleach\\w*|wig|mask|disguis\\w+|glamou?r|painted|chang(?:e|ed|ing) colou?r)\\b|\\b(?:${FEATURE})\\s+(?:had\\s+|have\\s+|has\\s+|was\\s+|were\\s+)?(?:(?:turn(?:ed|ing)?|went|gone|becam\\w+|chang\\w+|now)\\s+(?:to\\s+|into\\s+)?(?:\\p{L}+\\s+)?(?:${colour})\\b|flash\\w*|glow\\w*|blaz\\w+|burn(?:ed|ing|t)|flicker\\w*)`, 'iu');

const esc = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = (names, flags = 'gu') => new RegExp(`(?<![${L}\\p{N}])(?:${[...names].sort((a, b) => b.length - a.length).map(esc).join('|')})(?![${L}\\p{N}])`, flags);
export const namesOf = entity => [entity.name, ...(entity.aliases || [])].filter(Boolean);

const INITIAL = new RegExp(`(?:^|\\s)(?:${TITLES}|St|[A-Z])\\.$`), TAG = new RegExp(`^(?:${SPEECH}|he|she|they)\\b`);
export function sentences(text) {
  const out = [];
  const re = /[^.!?\n]+(?:[.!?]+["”’')\]]*|(?=\n)|$)/g;
  let match, paragraph = 0, last = 0;
  while ((match = re.exec(text))) {
    if (/\n\s*\n|\n/.test(text.slice(last, match.index))) paragraph++;
    last = match.index + match[0].length;
    // Keep initials and titles with their sentence.
    const previous = out[out.length - 1];
    if (previous && previous.paragraph === paragraph && INITIAL.test(previous.text)) {
      previous.text = text.slice(previous.at, last);
      continue;
    }
    const lead = match[0].length - match[0].trimStart().length;
    if (match[0].trim()) out.push({ text: match[0].slice(lead), at: match.index + lead, paragraph });
  }
  // `He said, "Stop." Then...` splits inside the quote; rejoin a trailing speech tag.
  for (let i = out.length - 1; i > 0; i--) {
    const a = out[i - 1], b = out[i];
    if (a.paragraph === b.paragraph && /[!?.,]["”’']$/.test(a.text) && TAG.test(b.text)) {
      a.text = text.slice(a.at, b.at + b.text.length);
      out.splice(i, 1);
    }
  }
  // Blank out dialogue. A speech can run over many sentences and paragraphs, and a character who
  // describes a dead friend's last evening is not a mistake.
  let open = false, at = -1;
  for (const s of out) {
    if (s.paragraph !== at) { open = false; at = s.paragraph; }
    s.bare = s.text.replace(/[“”"]|[^“”"]+/g, part => {
      if (part === '“') open = true; else if (part === '”') open = false; else if (part === '"') open = !open; else return open ? ' '.repeat(part.length) : part;
      return ' ';
    });
  }
  return out;
}

const cache = new Map();
function parsed(text) {
  if (!cache.has(text)) {
    if (cache.size > 400) cache.clear();
    cache.set(text, sentences(plain(text)));
  }
  return cache.get(text);
}

// Suggest the cast and places. The author confirms or removes them.
export function scan(chapters, { limit = 60 } = {}) {
  const seen = new Map();
  const lower = new Map();
  const token = `\\p{Lu}[${L}]*(?:['’](?!s\\b)\\p{L}+)?(?:-\\p{Lu}[${L}]+)?`;
  const run = new RegExp(`(?:the\\s+)?${token}(?:\\s+(?:of\\s+(?:the\\s+)?)?${token})*`, 'gu');
  const acts = new RegExp(`^\\s+(?:${ACTION}|had|was)\\b`), says = new RegExp(`\\b(?:${SPEECH})\\s+$`), titled = new RegExp(`\\b(?:${TITLES})\\.?\\s+$`), placeEnd = new RegExp(`(?:^|\\s)(?:${PLACE_WORDS})$`), placeWord = new RegExp(`^(?:${PLACE_WORDS})$`);
  chapters.forEach((text, i) => {
    for (const w of text.matchAll(/(?<!\p{L})\p{Ll}[\p{L}]+/gu)) lower.set(w[0], (lower.get(w[0]) || 0) + 1);
    for (const s of parsed(text)) {
      for (const match of s.text.matchAll(run)) {
        const before = s.text.slice(0, match.index);
        const opens = !/[\p{L}\p{N}]/u.test(before) || /[“"‘]\s*$/.test(before);
        let words = match[0].replace(/^the\s+/, '').split(/\s+/);
        let start = opens && !/^the\s/.test(match[0]);
        if (/['’](?:t|ll|ve|re|d|m)$/.test(words[words.length - 1])) continue;
        while (words.length && NOT_NAMES.has(words[0].replace(/['’].*$/, '')) && !(words.length > 1 && placeWord.test(words[words.length - 1]) && !/^(The|A|An|At|In|On|To|From|By|And|But|When|Then|It|He|She|They|We|You|I)$/.test(words[0]))) { words.shift(); start = false; }
        while (words.length && /^(of|the)$/.test(words[0])) words.shift();
        while (words.length && /^(of|the)$/.test(words[words.length - 1])) words.pop();
        while (words.length > 1 && NOT_NAMES.has(words[words.length - 1]) && !placeWord.test(words[words.length - 1])) words.pop();
        if (!words.length || words.length > 4) continue;
        const name = words.join(' ');
        if (name.length < 3 || /^[A-Z]+$/.test(name) && name.length > 3) continue;
        const item = seen.get(name) || { name, count: 0, middle: 0, chapters: new Set(), person: 0, place: 0 };
        item.count++;
        if (!start) item.middle++;
        item.chapters.add(i + 1);
        const after = s.text.slice(match.index + match[0].length, match.index + match[0].length + 24);
        const lead = before.slice(-24);
        if (acts.test(after) || says.test(lead) || titled.test(lead)) item.person++;
        if (/^['’]s\s+(?:eyes|hand|hands|voice|face|brother|sister|father|mother|son|daughter|hair)\b/.test(after)) item.person += 2;
        if (/\b(?:in|at|near|through|across|beyond|towards?|outside|reached|entered|crossed)\s+(?:the\s+)?$/.test(lead)) item.place++;
        if (/\b(?:to|from|of|into)\s+(?:the\s+)?$/.test(lead)) item.place += 0.4;
        if (placeEnd.test(name)) item.place += 3;
        if (/^the\s/.test(match[0])) item.place += 0.3;
        seen.set(name, item);
      }
    }
  });
  // "Edran Vale" and "Edran" are one person; keep the short form as the name when it is used alone.
  const all = [...seen.values()];
  const single = new Map(all.filter(x => !x.name.includes(' ')).map(x => [x.name, x]));
  const merged = new Set();
  const isPlace = new RegExp(`(?:^|\\s)(?:${PLACE_WORDS})$`);
  const shared = new Map();
  for (const x of all) { const parts = x.name.split(' '); if (parts.length > 1) shared.set(parts[0], (shared.get(parts[0]) || new Set()).add(parts[parts.length - 1])); else x.alone = x.count; }
  for (const x of all.filter(x => x.name.includes(' ') && !isPlace.test(x.name) && !/ of /.test(x.name)).sort((a, b) => b.count - a.count)) {
    const parts = x.name.split(' ');
    const first = single.get(parts[0]), family = single.get(parts[parts.length - 1]);
    // Four different Johns are not one person: fall back to the family name when a first name is shared or rarely stands alone.
    const base = first && family && (first.alone < 3 || shared.get(parts[0]).size > 1) ? family : first || family;
    if (!base || base.place > base.person * 2 + 1) continue;
    base.aliases = [...(base.aliases || []), x.name];
    base.count += x.count; base.middle += x.middle; base.person += x.person; base.place += x.place;
    x.chapters.forEach(c => base.chapters.add(c));
    merged.add(x.name);
  }
  const list = all.filter(x => {
    if (merged.has(x.name) || x.count < 2) return false;
    const common = x.name.includes(' ') ? 0 : lower.get(x.name.toLowerCase()) || 0;
    return (x.middle >= 1 || !common) && common * 2 < x.count;
  }).sort((a, b) => b.count - a.count).slice(0, limit);
  return list.map(x => ({
    name: x.name, aliases: x.aliases || [], kind: x.place >= 2 && x.place > x.person * 1.3 ? 'place' : 'person', count: x.count,
    chapters: [...x.chapters].sort((a, b) => a - b), traits: {}, gone: null
  }));
}

function near(a, b) {
  return a === b || NEAR.some(([x, y]) => x === a && y === b || x === b && y === a);
}
function readers(entities) {
  return entities.filter(e => namesOf(e).length).map(e => ({ entity: e, names: namesOf(e), re: nameRe(namesOf(e)) }));
}
const mentions = (list, text) => list.filter(({ names, re }) => { re.lastIndex = 0; return names.some(n => text.includes(n)) && re.test(text); });

// Colour of eyes, hair or beard, tied to one person only when the sentence makes that clear.
export function traits(chapters, entities) {
  const people = readers(entities.filter(e => e.kind === 'person'));
  const found = [];
  const direct = new RegExp(`\\b(${colour})(?:[,-]?\\s*(?:\\p{Ll}+\\s+)?)(${FEATURE})\\b`, 'giu');
  const reverse = new RegExp(`\\b(${FEATURE})\\s+(?:was|were|is|are)\\s+(?:(?:as|a|the|very|so|dark|pale|deep|bright|light)\\s+){0,2}(${colour})\\b`, 'giu');
  // "Corvane dyed his hair black" and "her hair had gone grey" set a new look for later chapters.
  const becomes = new RegExp(`\\b(?:dyed|bleached|coloured|colored|painted)\\s+(?:his|her|their|the|my|\\p{Lu}\\p{L}+['’]s)\\s+(${FEATURE})\\s+(?:\\p{Ll}+\\s+){0,2}?(${colour})\\b|\\b(${FEATURE})\\s+(?:had\\s+|has\\s+)?(?:turned|went|gone|became|grown|faded)\\s+(?:to\\s+)?(?:\\p{Ll}+\\s+){0,2}?(${colour})\\b`, 'giu');
  chapters.forEach((text, i) => {
    const list = parsed(text);
    list.forEach((s, n) => {
      if (!/eyes|hair|beard/i.test(s.text)) return;
      const hits = [...[...s.text.matchAll(direct)].map(m => ({ colour: m[1], feature: m[2], index: m.index, size: m[0].length })),
        ...[...s.text.matchAll(reverse)].map(m => ({ colour: m[2], feature: m[1], index: m.index, size: m[0].length })),
        ...[...s.text.matchAll(becomes)].map(m => ({ colour: m[2] || m[4], feature: m[1] || m[3], index: m.index, size: m[0].length, changed: true }))];
      for (const hit of hits) {
        if (/\btheir\s+(?:\p{L}+\s+)?$/iu.test(s.text.slice(0, hit.index))) continue;
        const head = s.text.slice(0, hit.index);
        const here = mentions(people, s.text);
        let owner = null;
        if (here.length === 1) owner = here[0];
        else if (!here.length && /\b(?:he|she|his|her)\b/i.test(s.text)) {
          const leads = /^["“]?\s*(?:he|she|his|her)\b/i.test(s.text);
          // Follow "she" back to the last person named, within this paragraph or the one before it.
          for (let k = n - 1; k >= 0 && (leads ? s.paragraph - list[k].paragraph <= 1 : k === n - 1 && s.paragraph === list[k].paragraph); k--) {
            const named = mentions(people, list[k].text);
            if (!named.length) continue;
            if (named.length === 1) owner = named[0];
            break;
          }
        } else if (here.length > 1) {
          // Two people in one sentence: accept only "Name had/with ... grey eyes" or "Name's grey eyes".
          const tight = here.filter(({ entity }) => new RegExp(`(?:${namesOf(entity).map(esc).join('|')})(?:['’]s|,? (?:had|has|with|whose))\\s+(?:\\p{L}+\\s+){0,3}$`, 'u').test(head));
          if (tight.length === 1) owner = tight[0];
        }
        if (!owner) continue;
        // "the man with grey eyes looked at Iseult" describes somebody else.
        if (/\b(?:man|woman|boy|girl|stranger|guard|soldier|horse|dog|cat|wolf|crowd|child|creature)\b[^,;]*$/i.test(head) && !/\b(his|her)\s*(?:\p{L}+\s+){0,2}$/iu.test(head)) continue;
        found.push({ entity: owner.entity, feature: hit.feature.toLowerCase(), colour: COLOURS[hit.colour.toLowerCase()], word: hit.colour.toLowerCase(), chapter: i + 1,
          changed: !!hit.changed || CHANGE.test(s.text), quote: s.text.trim(), at: s.at, length: s.text.length });
      }
    });
  });
  return found;
}

// Where somebody was hurt. A first-person story keeps its teller even when the name never appears.
const PART = 'shoulder|arm|elbow|wrist|hand|leg|thigh|knee|ankle|foot|chest|side|back|head|neck|cheek|eye|ear';
const HURT = 'struck|shot|hit|wounded|stabbed|injured|hurt|slashed|pierced';
export function wounds(chapters, entities) {
  const people = readers(entities.filter(e => e.kind === 'person'));
  const teller = entities.find(e => e.narrator) || { name: 'The narrator', kind: 'person', traits: {} };
  const found = [];
  const taken = new RegExp(`\\b(?:was|were|been|got)\\s+(?:badly\\s+|\\p{L}+ly\\s+)?(?:${HURT})\\s+(?:on|in|through|across)\\s+(?:the|my|his|her)\\s+(?:left\\s+|right\\s+)?(${PART})\\b`, 'iu');
  const kept = new RegExp(`\\b(my|his|her|\\p{Lu}\\p{L}+['’]s)\\s+(?:old\\s+|poor\\s+)?(?:wounded|injured|shattered|broken|crippled|lame)\\s+(?:left\\s+|right\\s+)?(${PART})\\b`, 'u');
  chapters.forEach((text, i) => {
    const list = parsed(text);
    list.forEach((s, n) => {
      const { bare } = s;
      const a = taken.exec(bare), b = kept.exec(bare), m = a || b;
      if (!m) return;
      const part = (a ? a[1] : b[2]).toLowerCase(), here = mentions(people, bare);
      let owner = null;
      if (a ? /\bI\s+(?:\p{L}+\s+)?$/u.test(bare.slice(0, a.index)) : b[1] === 'my') owner = teller;
      else if (here.length === 1) owner = here[0].entity;
      else if (!here.length && n && list[n - 1].paragraph === s.paragraph) { const p = mentions(people, list[n - 1].text); if (p.length === 1) owner = p[0].entity; }
      if (owner) found.push({ entity: owner, part, chapter: i + 1, quote: s.text.trim(), at: s.at, length: s.text.length });
    });
  });
  return found;
}

// A likely death or destruction, with the sentence that says so.
export function endings(chapters, entities) {
  const found = [];
  for (const { entity } of readers(entities)) {
    const n = `(?:${namesOf(entity).map(esc).join('|')})`;
    const patterns = entity.kind === 'person' ? [
      `(?<!\\p{L})${n},?\\s+(?:was|is|lay|had been|were|lies)\\s+(?:already\\s+|quite\\s+|found\\s+)?(?:${DEAD})\\b`, `(?<!\\p{L})${n}\\s+(?:died|drowned|perished|bled to death)\\b(?!\\s+(?:his|her|its|their)\\b)`,
      `\\b(?:killed|slew|murdered|beheaded|hanged|executed|buried)\\s+(?:${TITLES})?\\s*${n}(?!['’]s|\\p{L})`, `(?<!\\p{L})${n}['’]s\\s+(?:body|corpse|funeral)\\b`
    ] : [
      `(?<!\\p{L})${n}\\s+(?:had\\s+)?(?:${PLACE_END})\\b`, `(?<!\\p{L})${n}\\s+(?:was|lay|is|had been)\\s+(?:${PLACE_ENDED})\\b`, `\\b(?:destroyed|razed|burned down|demolished)\\s+(?:the\\s+)?${n}(?!\\p{L})`
    ];
    const re = new RegExp(patterns.join('|'), 'u');
    const names = namesOf(entity);
    let first = null;
    chapters.forEach((text, i) => {
      if (first) return;
      for (const s of parsed(text)) {
        if (!names.some(name => s.text.includes(name))) continue;
        // Only the narrator can establish a death. A speech may be a lie, a dream or a rumour.
        const m = re.exec(s.bare);
        if (!m) continue;
        if (UNSURE.test(s.text.slice(0, m.index + m[0].length)) || /\?/.test(s.text)) continue;
        first = { entity, chapter: i + 1, quote: s.text.trim(), at: s.at, length: s.text.length };
        break;
      }
    });
    if (first) found.push(first);
  }
  return found;
}

function presence(entity) {
  const n = `(?:${namesOf(entity).map(esc).join('|')})`;
  const named = nameRe(namesOf(entity), 'u');
  const past = new RegExp(`(?<!\\p{L})${n}\\s+(?:had|would|used)\\b`, 'u');
  const acts = entity.kind === 'place'
    ? new RegExp(`\\b(?:cross(?:ed|ing)|climbed|entered|reached|into|inside|through|over|across|atop|up)\\s+(?:the\\s+)?(?:old\\s+|great\\s+)?${n}(?!['’]s|\\p{L})`, 'u')
    : new RegExp(`(?<!\\p{L})${n},?\\s+(?:\\p{L}+ly\\s+)?(?:${ACTION})\\b|\\b(?:${SPEECH})\\s+(?:${TITLES})?\\s*${n}(?!['’]s|\\p{L})`, 'u');
  return ({ text, bare }, prior) => named.test(bare) && acts.test(bare) && !past.test(text) && !MEMORY.test(text) &&
    !(prior && /\b(dream\w*|remember\w*|vision|years? (?:ago|before))\b/i.test(prior));
}

function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function slips(chapters, entities) {
  const known = new Set(entities.flatMap(e => namesOf(e).flatMap(n => [n, ...n.split(' ')])));
  const counts = new Map();
  chapters.forEach((text, i) => {
    for (const s of parsed(text)) for (const m of s.text.matchAll(/(?<![\p{L}'’])\p{Lu}\p{Ll}{3,}(?!\p{L})/gu)) {
      const item = counts.get(m[0]) || { word: m[0], count: 0, first: null };
      item.count++;
      item.first ||= { chapter: i + 1, quote: s.text.trim(), at: s.at, length: s.text.length };
      counts.set(m[0], item);
    }
  });
  const plain = new Set(chapters.join(' ').match(/(?<!\p{L})\p{Ll}{4,}/gu) || []);
  const out = [];
  for (const { word, count, first } of counts.values()) {
    if (known.has(word) || NOT_NAMES.has(word) || plain.has(word.toLowerCase())) continue;
    for (const entity of entities) {
      const match = namesOf(entity).flatMap(n => n.split(' ')).find(part => {
        if (part.length < 5 || part[0] !== word[0]) return false;
        const doubled = word === part + part.at(-1) || part === word + word.at(-1); // Harriet, Harriett
        if (!doubled && (word === part + 's' || part === word + 's' || word.toLowerCase().startsWith(part.toLowerCase()) || part.toLowerCase().startsWith(word.toLowerCase()))) return false;
        const max = part.length >= 9 ? 2 : 1;
        const total = counts.get(part)?.count || 0;
        return distance(word, part, max) <= max && total >= 3 && count * 3 <= total;
      });
      if (match) { out.push({ entity, word, match, first }); break; }
    }
  }
  return out;
}

const excerpt = item => ({ chapter: item.chapter, quote: item.quote.length > 320 ? item.quote.slice(0, 317) + '...' : item.quote, at: item.at, length: item.length });

// Everything that needs the author's eye, strongest first.
export function examine(chapters, entities, { hushed = [] } = {}) {
  const findings = [];
  const add = f => {
    f.key = hash([f.kind, f.entity, f.evidence.map(e => e.quote)]).slice(0, 16);
    if (!hushed.includes(f.key)) findings.push(f);
  };
  // Facts the author confirmed win over guesses.
  const ended = new Map(endings(chapters, entities).map(e => [e.entity, e]));
  for (const entity of entities) {
    if (entity.gone === false) continue;
    const guess = ended.get(entity);
    const at = entity.gone?.chapter || guess?.chapter;
    if (!at) continue;
    const proof = entity.gone?.quote ? { ...entity.gone } : guess && guess.chapter === at ? guess : { chapter: at, quote: entity.gone?.how || 'You marked this in the series bible.', at: 0, length: 0 };
    const present = presence(entity);
    for (let i = at; i < chapters.length; i++) {
      const list = parsed(chapters[i]);
      const n = list.findIndex((s, k) => present(s, list[k - 1]?.paragraph === s.paragraph ? list[k - 1].text : ''));
      if (n === -1) continue;
      const s = list[n];
      add({ kind: 'gone', entity: entity.name, strength: entity.gone ? 'sure' : 'likely', chapter: i + 1,
        title: entity.kind === 'place' ? `${entity.name} is gone, then used again` : `${entity.name} is dead, then acts again`,
        ask: entity.kind === 'place' ? 'Was it rebuilt, or should they take another way?' : 'Is this a memory, a ghost or a mistake?',
        evidence: [excerpt(proof), excerpt({ chapter: i + 1, quote: s.text.trim(), at: s.at, length: s.text.length })] });
      break;
    }
  }
  const first = new Map();
  for (const t of traits(chapters, entities)) {
    const id = t.entity.name + '/' + t.feature;
    const fixed = t.entity.traits?.[t.feature];
    const base = first.get(id)?.changed ? first.get(id) : fixed ? { colour: COLOURS[fixed] || fixed, word: fixed, chapter: 0, quote: `Your series bible says ${fixed} ${t.feature}.`, at: 0, length: 0 } : first.get(id);
    if (!base || t.changed) { first.set(id, t); continue; }
    if (near(base.colour, t.colour)) continue;
    add({ kind: 'trait', entity: t.entity.name, strength: fixed ? 'sure' : 'likely', chapter: t.chapter,
      title: `${t.entity.name}'s ${t.feature} ${t.feature === 'eyes' ? 'change' : 'changes'} from ${base.word} to ${t.word}`,
      ask: 'Which one is right?', evidence: [excerpt(base), excerpt(t)] });
    if (!fixed) first.set(id, t);
  }
  const hurt = new Map();
  for (const w of wounds(chapters, entities)) {
    const base = hurt.get(w.entity.name);
    if (!base) { hurt.set(w.entity.name, w); continue; }
    if (base.part === w.part) continue;
    add({ kind: 'wound', entity: w.entity.name, strength: 'likely', chapter: w.chapter, title: `${w.entity.name}'s wound moves from the ${base.part} to the ${w.part}`,
      ask: 'One wound or two?', evidence: [excerpt(base), excerpt(w)] });
    hurt.set(w.entity.name, w);
  }
  for (const slip of slips(chapters, entities)) {
    add({ kind: 'spelling', entity: slip.entity.name, strength: 'check', chapter: slip.first.chapter, title: `"${slip.word}" may be a misspelling of ${slip.match}`,
      ask: 'One person or two?', word: slip.word, match: slip.match, evidence: [excerpt(slip.first)] });
  }
  const order = { sure: 0, likely: 1, check: 2 };
  return findings.sort((a, b) => order[a.strength] - order[b.strength] || a.chapter - b.chapter);
}

// Who appears where, and together: the data behind the star map.
export function appearances(chapters, entities) {
  const list = readers(entities);
  const nodes = entities.map(e => ({ name: e.name, kind: e.kind, first: 0, count: 0, chapters: [] }));
  const links = new Map();
  chapters.forEach((text, i) => {
    const groups = new Map();
    for (const s of parsed(text)) {
      const g = groups.get(s.paragraph) || new Set();
      list.forEach(({ names, re }, n) => {
        if (!names.some(name => s.text.includes(name))) return;
        const hits = s.text.match(re);
        if (!hits) return;
        nodes[n].count += hits.length;
        g.add(n);
      });
      groups.set(s.paragraph, g);
    }
    const here = new Set([...groups.values()].flatMap(g => [...g]));
    for (const n of here) { nodes[n].first ||= i + 1; nodes[n].chapters.push(i + 1); }
    const join = (x, y, weight) => {
      const [a, b] = x < y ? [x, y] : [y, x], id = a + '-' + b;
      const link = links.get(id) || { a, b, first: i + 1, weight: 0 };
      link.weight += weight;
      links.set(id, link);
    };
    for (const [p, g] of groups) {
      const all = [...g];
      for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) join(all[a], all[b], 1);
      // A conversation names one person per paragraph, so neighbours count, but for less.
      for (const near of [1, 2]) for (const y of groups.get(p + near) || []) for (const x of g) if (x !== y && !g.has(y) && !groups.get(p + near).has(x)) join(x, y, 0.4 / near);
    }
  });
  return { nodes, links: [...links.values()].filter(l => l.weight >= 0.8).map(l => ({ ...l, weight: Math.round(l.weight * 10) / 10 })) };
}

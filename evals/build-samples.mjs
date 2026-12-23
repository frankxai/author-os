// node evals/build-samples.mjs DIR : makes studio/samples/*.js from public-domain books.
// DIR holds the plain-text files scarlet.txt (244), signfour.txt (2097) and oz.txt (55) from Project Gutenberg.
// The licence header, footer and front matter are removed; the authors' words are not changed.
import fs from 'node:fs';
import { scan } from '../studio/core/continuity.js';
import { worldData } from '../studio/core/world.js';
import { splitChapters } from '../studio/core/import.js';

const dir = process.argv[2];
function load(name) {
  let t = fs.readFileSync(`${dir}/${name}.txt`, 'utf8').replace(/\r/g, '');
  t = t.split(/\*\*\* START OF.*?\*\*\*/s).pop().split(/\*\*\* END OF/)[0].replace(/_/g, '').replace(/\[Illustration.*?\]/gs, '');
  return splitChapters(t.replace(/([^\n])\n(?=[^\n])/g, '$1 ')).filter(c => c.text.length > 200)
    .filter((c, i) => i || !/^Chapter \d+$|^Preface|^Contents/i.test(c.title)) // the title page and contents list
    ;
}
function write(name, data) {
  const file = `studio/samples/${name}.js`;
  fs.writeFileSync(file, `// Public domain text. Built by evals/build-samples.mjs.\nexport default ${JSON.stringify(data)};\n`);
  console.log(file, data.titles.length, 'chapters', Math.round(fs.statSync(file).size / 1024), 'KB', data.titles.slice(0, 16).join(' | '));
}
const scarlet = load('scarlet'), four = load('signfour'), oz = load('oz');
const chapters = [...scarlet, ...four].map(c => c.text);
// The cast is what the studio finds by itself, plus the one fact an author would add: who tells the story.
const cast = scan(chapters).map(({ name, aliases, kind, traits }) => ({ name, aliases, kind, traits, ...(/Watson/.test(name) ? { narrator: true } : {}) }));
if (!cast.some(e => e.narrator)) throw Error('Watson was not found.');
write('holmes', {
  title: 'Sherlock Holmes, the first two novels', author: 'Arthur Conan Doyle',
  titles: [...scarlet.map(c => `A Study in Scarlet: ${c.title}`), ...four.map(c => `The Sign of the Four: ${c.title}`)], chapters, cast
});
const ozBook = { title: 'The Wonderful Wizard of Oz', author: 'L. Frank Baum', titles: oz.map(c => c.title), chapters: oz.map(c => c.text),
  hook: 'A cyclone, a pair of silver shoes and one road to follow.',
  // Every line and fact is an exact quotation; tests check each one against its chapter.
  cast: [
    { name: 'Dorothy', kind: 'person', facts: [[1, 'Dorothy lived in the midst of the great Kansas prairies'], [3, 'she bravely resolved not to turn back'], [24, '“From the Land of Oz,” said Dorothy gravely.']] },
    { name: 'Toto', kind: 'person', facts: [[1, 'he was a little black dog, with long silky hair and small black eyes that twinkled merrily']] },
    { name: 'Scarecrow', kind: 'person', facts: [[4, 'having no brains, he walked straight ahead'], [5, '“I shall ask for brains instead of a heart; for a fool would not know what to do with a heart if he had one.”']] },
    { name: 'Tin Woodman', aliases: ['Woodman'], kind: 'person', facts: [[5, '“I shall take the heart,” returned the Tin Woodman; “for brains do not make one happy, and happiness is the best thing in the world.”']] },
    { name: 'Cowardly Lion', aliases: ['Lion'], kind: 'person', facts: [[6, '“for my life is simply unbearable without a bit of courage.”']] },
    { name: 'Oz', kind: 'person', facts: [[11, 'Oz had taken the shape of a most terrible Beast'], [15, '“I tired of that, and became a balloonist.”'], [17, 'he may have reached Omaha safely, and be there now, for all we know']] },
    { name: 'Wicked Witch of the West', aliases: ['Wicked Witch'], kind: 'person', facts: [[12, 'had but one eye, yet that was as powerful as a telescope']] },
    { name: 'Glinda', kind: 'person', facts: [[18, 'the best thing Dorothy can do is to travel to the Land of the South and ask Glinda to help her']] },
    { name: 'Boq', kind: 'person', facts: [[3, 'waited upon by the rich Munchkin himself, whose name was Boq']] },
    { name: 'Winged Monkeys', aliases: ['Winged Monkey', 'Monkeys'], kind: 'person', facts: [[14, '“Quelala being the first owner of the Golden Cap,” replied the Monkey']] },
    { name: 'Kansas', kind: 'place', facts: [[4, 'the dry, gray place you call Kansas']] },
    { name: 'Emerald City', kind: 'place', facts: [[10, 'the brightness and glory of the Emerald City would blind you'], [14, 'the green, shining walls of the Emerald City']] },
    { name: 'Munchkins', aliases: ['country of the Munchkins', 'Land of the Munchkins'], kind: 'place', facts: [[10, 'in the country of the Munchkins blue was the favorite color']] },
    { name: 'Winkies', aliases: ['country of the Winkies'], kind: 'place', facts: [[13, 'There was great rejoicing among the yellow Winkies']] },
    { name: 'Quadlings', aliases: ['country of the Quadlings'], kind: 'place', facts: [[22, 'who were short and fat and looked chubby and good-natured']] }
  ].map(e => ({ ...e, line: '', facts: e.facts.map(([chapter, text]) => ({ chapter, text })) }))
};
write('oz', ozBook);
write('oz-map', { titles: ozBook.titles, ...worldData(ozBook.chapters, ozBook.cast) });

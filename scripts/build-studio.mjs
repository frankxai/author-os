import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../',import.meta.url));
const read = file => readFileSync(join(root,file),'utf8');
const out = process.argv[2];
if (!out) throw Error('Provide a new destination directory');
mkdirSync(out);
const save = (file,body) => writeFileSync(join(out,file),body,{flag:'wx'});
// These three local ES modules have only named function exports and single-line imports.
// Fail the build on a new dependency rather than silently dropping it.
const modules = ['bin/canon.js','studio/demo.js','studio/editor.js'].map(file => {
  const js = read(file).replace(/^import \{[^}]+\} from '(?:\.\.\/bin\/canon|\.\/demo)\.js';$/gm,'')
    .replace(/^export function /gm,'function ');
  if (/^(import|export)\s/m.test(js) || /<\/script/i.test(js)) throw Error('Unsupported module '+file);
  return js;
});
const editor=read('studio/editor.html')
  .replace('<link rel="stylesheet" href="./editor.css">',()=>'<style>'+read('studio/editor.css')+'</style>')
  .replace('<script type="module" src="./editor.js"></script>',()=>'<script type="module">\n'+modules.join('\n')+'\n</script>');
if (editor.includes('./editor.js') || editor.includes('./editor.css') || !editor.includes('function demo()')) throw Error('Check Studio markup');
save('editor.html', editor);
for(const page of ['index.html','partner.html']) save(page,read('studio/'+page));
save('LICENSE',read('LICENSE'));

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validate } from '../bin/canon.js';
import {compileManuscriptEpub} from '../packages/core/src/epub.js';
import { compileBook } from '../bin/publication-program.js';

const sha = body => createHash('sha256').update(body).digest('hex');
export function proof(state, out, {author,origin,language,modifiedAt}) {
  validate(state);
  if (!author?.trim() || !['ai','human','human_ai'].includes(origin) || !language?.trim())
    throw Error('Provide author, origin (ai|human|human_ai) and language');
  const chunks = state.text.replace(/\r\n?/g,'\n').split(/^##[ \t]+/m);
  const preface = chunks.shift().trim();
  const prefaceBody = preface.startsWith('# ') && preface.split('\n')[0].slice(2).trim() === state.title
    ? preface.split('\n').slice(1).join('\n').trim() : preface;
  if (prefaceBody) chunks.unshift('Opening\n'+prefaceBody);
  if (!chunks.length) throw Error('No manuscript body');
  const chapters = chunks.map((chunk,i) => {
    const [title,...lines] = chunk.split('\n');
    const body = lines.join('\n').trim()+'\n';
    if (!title.trim() || !body.trim()) throw Error('Empty chapter '+(i+1));
    return {id:'ch-'+(i+1),title:title.trim(),path:'ch-'+(i+1)+'.md',origin,sha256:sha(body),sources:[],claims:[],body};
  });
  const book = {id:'proof',title:state.title,author,language,chapters:chapters.map(({body,...c})=>c)};
  const program = {schema_version:1,id:'studio',title:state.title,budget:{usd_cap:0,tokens_cap:0,verification_reserve:1},books:[book],tasks:[]};
  const epub = compileManuscriptEpub({
    project:{id:state.revision,title:state.title,author,language,updatedAt:modifiedAt},
    chapters:chapters.map(({id,title},order)=>({id,title,order})),
    scenes:chapters.map(({id,body})=>({id,chapterId:id,text:body}))
  });
  // One new directory per run. A partially written directory is never a successful receipt.
  mkdirSync(out);
  const write = (name,body) => writeFileSync(join(out,name),body,{flag:'wx'});
  const json = x => JSON.stringify(x,null,2)+'\n';
  for (const chapter of chapters) write(chapter.path,chapter.body);
  write('program.json',json(program));
  const result = compileBook(program,'proof',out,{selectedIds:chapters.map(c=>c.id)});
  write('reading.html',result.html);
  write('reading.epub',epub);
  write('edition.json',json(result.manifest));
  write('release-candidate.json',json({edition_id:'proof-'+result.editionId,title:state.title,
    manuscript:'reading.html',rights_owner:'Unconfirmed',rights_approved:false,editorial_approved:false,
    release_approved:false,price_eur:0,currency:'EUR',edition_type:'digital'}));
  const receipt = {state:'PRIVATE_PROOF',revision:state.revision,source_sha256:sha(state.text),edition:result.editionId,
    epub_sha256:sha(epub),modifiedAt,html_sha256:result.manifest.html_sha256,chapters:chapters.map(x=>x.sha256)};
  write('receipt.json',json(receipt));
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [file,out,author,origin,language,modifiedAt] = process.argv.slice(2);
  if (!file || !out) throw Error('studio-proof.mjs project.json NEW_DIRECTORY "Author" human_ai en 2026-12-12T00:00:00Z');
  const project = JSON.parse(readFileSync(file,'utf8'));
  console.log(JSON.stringify(proof(project.state ?? project,out,{author,origin,language,modifiedAt}),null,2));
}

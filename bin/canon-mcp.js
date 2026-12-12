#!/usr/bin/env node
// Small read-only MCP stdio adapter. The operator chooses exactly one file
// at launch. Tool arguments cannot address files or approve an edit.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { check, readerView, restore } from './canon.js';

const project = process.argv[2];
if (!project) {
  console.error('Usage: node bin/canon-mcp.js path/to/project.json');
  process.exit(1);
}
const tools = [
  {
    name: 'authoros_reader',
    description: 'Read the revision and author-released reader knowledge through a chapter.',
    inputSchema: { type:'object', required:['chapter'], additionalProperties:false,
      properties: { chapter:{type:'integer', minimum:1} } },
  },
  {
    name: 'authoros_check',
    description: 'Check exact-quote proposals against the current revision. READY still needs author approval.',
    inputSchema: { type:'object', required:['patches'], additionalProperties:false,
      properties: { patches:{ type:'array', minItems:1, items:{type:'object',
        required:['base','editor','reason','old','new'],
        properties:Object.fromEntries(['base','editor','reason','old','new','claim','value'].map(k => [k,{type:'string'}]))
      }} } },
  },
].map(t => ({...t, annotations:{readOnlyHint:true,openWorldHint:false}}));

const versions = ['2025-11-25', '2025-06-18', '2025-03-26'];
let initialized = false;
let ready = false;
function respond(id, result, error) {
  const message = error ? {error} : {result};
  process.stdout.write(JSON.stringify({jsonrpc:'2.0', id, ...message}) + '\n');
}
function handle(line) {
  let m;
  try { m = JSON.parse(line); }
  catch { return respond(null,null,{code:-32700,message:'Parse error'}); }
  if (m?.jsonrpc !== '2.0' || typeof m.method !== 'string')
    return respond(null,null,{code:-32600,message:'Invalid request'});
  const {method,params,id} = m;
  if (id === undefined) {
    if (method === 'notifications/initialized' && initialized) ready = true;
    return;
  }
  const fail = (code,message) => respond(id,null,{code,message});
  if (method === 'ping') return respond(id,{});
  if (method === 'initialize') {
    if (initialized || typeof params?.protocolVersion !== 'string') return fail(-32602,'Invalid initialization');
    initialized = true;
    return respond(id,{
      protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities:{tools:{}}, serverInfo:{name:'author-os-canon', version:'0.1.0'},
    });
  }
  if (!ready) return fail(-32002,'Initialize first');
  if (method === 'tools/list') return respond(id,{tools});
  if (method !== 'tools/call') return fail(-32601,'Unknown method');
  const args = params?.arguments;
  if (!tools.some(t => t.name === params?.name) || !args || Object.keys(args).length !== 1)
    return fail(-32602,'Invalid tool or arguments');
  const reader = params.name === 'authoros_reader';
  if (reader ? !(Number.isSafeInteger(args.chapter) && args.chapter > 0) : !Array.isArray(args.patches))
    return fail(-32602,'Invalid tool arguments');
  try {
    const packet = JSON.parse(readFileSync(project,'utf8'));
    const state = restore(packet.state ?? packet);
    const out = reader ? {revision:state.revision,claims:readerView(state,args.chapter)} : check(state,args.patches);
    // Keep private claim IDs out of gap diagnostics.
    delete out.gaps;
    respond(id,{content:[{type:'text',text:JSON.stringify(out)}]});
  } catch {
    respond(id,{isError:true,content:[{type:'text',text:'Cannot verify local project or proposal'}]});
  }
}
createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',handle);

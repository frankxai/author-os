// Claude Code hook. Two rules:
// 1. In an author-lane book, AI may not write the manuscript, the ledger or the record.
// 2. A sign-off, an accepted edit or a private memory is recorded only after the person confirms that command.
// File tools are checked exactly. Shell commands are checked by reading them, which stops the usual routes, not every one.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function laneOf(file) {
  let dir = path.resolve(file);
  for (;;) {
    const record = path.join(dir, 'record.jsonl');
    try {
      if (fs.statSync(record).isFile()) {
        try { return { dir, lane: JSON.parse(fs.readFileSync(record, 'utf8').split('\n')[0]).lane }; }
        catch { return { dir, lane: 'author' }; } // An unreadable record is treated as the stricter lane.
      }
    } catch { /* not here */ }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}
function real(file) {
  // Follow links in the part that exists, so a link cannot lead into a manuscript unseen.
  let dir = path.resolve(file), rest = '';
  for (;;) {
    try { return path.join(fs.realpathSync(dir), rest); } catch { rest = path.join(path.basename(dir), rest); const up = path.dirname(dir); if (up === dir) return path.resolve(file); dir = up; }
  }
}
const kept = file => {
  const found = laneOf(real(file));
  if (found?.lane !== 'author') return null;
  const inside = path.relative(found.dir, real(file)).split(path.sep)[0];
  return ['manuscript', 'book.json', 'record.jsonl', ''].includes(inside) ? found.dir : null;
};
const DENY = dir => `${path.basename(dir)} is in the author lane: the author writes every sentence. Give questions or mark the passage instead, without replacement words.`;
const INTO = />{1,2}\|?\s*("[^"]+"|'[^']+'|[^\s"'<>|;&()]+)/g; // where a redirect lands
const WRITES = /\b(?:tee|cp|mv|rm|dd|install|truncate|patch|rsync|ln)\b|\b(?:sed|perl|ruby)\b[^|;&]*\s-\w*i|\bgit\s+(?:apply|checkout|restore|stash|reset)\b|write(?:File|_text|FileSync)?\s*\(|\bopen\([^)]*['"][wa+]/;
const SIGNS = /\bbook\s+(?:sign|only)\b|\bdesk\s+accept\b|\bbook\s+rule\b[^;&|]*\s(?:own|kept)\b|\bbook\s+made\b[^;&|]*--(?:by-hand|none)\b/;
const SYNC = /\bbook\s+sync\b/;

export function judge({ tool_name: tool, tool_input: input = {}, cwd = process.cwd() }) {
  if (tool !== 'Bash') {
    const file = input.file_path || input.notebook_path, dir = file && kept(path.resolve(cwd, file));
    return dir ? { permissionDecision: 'deny', permissionDecisionReason: DENY(dir) } : null;
  }
  const command = String(input.command || '');
  const place = t => path.resolve(cwd, t.replace(/^['"]|['"]$/g, '').replace(/^~(?=\/)/, process.env.HOME || '~'));
  const paths = (command.match(/"[^"]+"|'[^']+'|[^\s"'<>|;&()=]+/g) || []).filter(t => !t.startsWith('-') && t.length < 1000).map(place);
  const targets = [...[...command.matchAll(INTO)].map(m => place(m[1])), ...(WRITES.test(command) ? [...paths, cwd] : [])];
  for (const p of targets) { const dir = kept(p); if (dir) return { permissionDecision: 'deny', permissionDecisionReason: DENY(dir) }; }
  if (SIGNS.test(command)) return { permissionDecision: 'ask', permissionDecisionReason: 'This records a decision in the author\'s name. Approve it only if you made that decision.' };
  if (SYNC.test(command) && paths.some(p => laneOf(p)?.lane === 'author')) return { permissionDecision: 'ask', permissionDecisionReason: 'This records the changed chapters as your own writing. Approve it only if you wrote every changed sentence.' };
  return null;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let raw = '';
  for await (const part of process.stdin) raw += part;
  const out = judge(JSON.parse(raw));
  if (out) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...out } }));
}

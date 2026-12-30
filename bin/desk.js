import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { check, create, current, decide, review, string } from '../studio/core/book.js';
import { proof } from './proof.js';

export { current };

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function save(file, value) {
  fs.writeFileSync(file, value, { flag: 'wx', mode: 0o600 });
}
function stored(value) {
  return JSON.stringify(value, null, 2) + '\n';
}
export function desk([action, file, ...args]) {
  check(string(file), 'desk init|show|check|accept|reject|export|proof BOOK ...');
  if (action === 'init') {
    const lane = args.find(a => a.startsWith('--lane='))?.slice(7), [title, ...paths] = args.filter(a => !a.startsWith('--lane='));
    const original = paths.map(p => fs.readFileSync(p, 'utf8'));
    const book = create(title, original, lane);
    save(file, stored(book));
    return { title, revision: book.head, chapters: original.length };
  }
  if (action === 'show') return current(read(file));
  if (action === 'check') return review(read(file), read(args[0]));
  if (action === 'export' || action === 'proof') {
    const view = current(read(file));
    const [out, option] = args;
    const body = action === 'proof' ? proof(view, option) : view.chapters[Number(option) - 1];
    check(string(body), 'Choose a chapter number');
    save(out, body);
    return { out, revision: view.revision };
  }
  check(['accept', 'reject'].includes(action), 'Unknown desk action');
  const [proposal, ticket, editor, why] = args;
  check(args.length === 4 && string(editor) && string(why), 'Supply proposal, ticket, editor and decision reason');
  const target = fs.realpathSync(file);
  const lock = target + '.lock';
  const temp = target + '.' + randomUUID();
  save(lock, String(process.pid));
  try {
    const book = read(target);
    const { edit, ticket: expected } = review(book, read(proposal));
    check(ticket === expected, 'Proposal changed. Check it again.');
    decide(book, { edit, decision: action, editor, why });
    save(temp, stored(book));
    fs.renameSync(temp, target);
    return { decision: action, revision: book.head };
  } finally {
    fs.rmSync(lock);
    fs.rmSync(temp, { force: true });
  }
}

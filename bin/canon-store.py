#!/usr/bin/env python3
"""Local single-head store. Node owns all canon semantics, SQLite owns the CAS."""
import argparse
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
from contextlib import closing

BRIDGE = r"""
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const {restore,check,apply} = await import(process.argv[1]);
try {
  const {state,action,patches,reviewed,author} = JSON.parse(readFileSync(0,'utf8'));
  const current = restore(state);
  let result = current;
  if (action === 'review' || action === 'approve') {
    const verdict = check(current,patches);
    if (verdict.status !== 'READY') throw Error(verdict.status+' '+verdict.reason);
    const review = {base:current.revision,patches};
    const digest = createHash('sha256').update(JSON.stringify(review)).digest('hex');
    if (action === 'review') result = {...review,digest};
    else {
      if (digest !== reviewed) throw Error('Review digest differs. Inspect the batch again.');
      result = apply(current,patches,author);
    }
  }
  process.stdout.write(JSON.stringify(result));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
"""


def canon(args, state, patches=None):
    data = dict(state=state, patches=patches, **vars(args))
    module = Path(__file__).resolve().with_name('canon.js').as_uri()
    proc = subprocess.run(['node', '--input-type=module', '-e', BRIDGE, module],
                          input=json.dumps(data).encode(), capture_output=True)
    if proc.returncode:
        raise ValueError(proc.stderr.decode().strip())
    return json.loads(proc.stdout)


def read_head(db):
    row = db.execute('SELECT revision, project FROM manuscript WHERE id=1').fetchone()
    if not row:
        raise ValueError('Uninitialized store')
    state = json.loads(row[1])
    if not isinstance(state, dict) or state.get('revision') != row[0]:
        raise ValueError('Stored revision mismatch')
    return state


def run(args):
    path = Path(args.database).absolute()
    if args.action == 'init':
        packet = json.load(sys.stdin)
        if not isinstance(packet, dict):
            raise ValueError('Expected project JSON')
        state = canon(args, packet.get('state', packet))
        # Never overwrite an existing project. Keep the private file local.
        os.close(os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR, 0o600))
        with closing(sqlite3.connect(path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            db.execute('CREATE TABLE manuscript (id INTEGER PRIMARY KEY CHECK(id=1), '
                       'revision TEXT NOT NULL, project TEXT NOT NULL)')
            db.execute('INSERT INTO manuscript VALUES (1, ?, ?)',
                       (state['revision'], json.dumps(state)))
        return {'revision': state['revision']}

    patches = None if args.action == 'head' else json.load(sys.stdin)
    with closing(sqlite3.connect(path.as_uri() + '?mode=rw', uri=True, timeout=10)) as db:
        state = read_head(db)
        result = canon(args, state, patches)
        if args.action != 'approve':
            return result
        # The comparison and update are one statement. A concurrent winner
        # causes rowcount zero even if both Node processes validated the old head.
        with db:
            changed = db.execute('UPDATE manuscript SET revision=?, project=? '
                                 'WHERE id=1 AND revision=?',
                                 (result['revision'], json.dumps(result), state['revision']))
            if changed.rowcount != 1:
                raise ValueError('STALE concurrent approval. Load the new head.')
        return {'revision': result['revision'], 'parent': state['revision']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    for action in ['init', 'head', 'review', 'approve']:
        command = commands.add_parser(action)
        command.add_argument('database')
        if action == 'approve':
            command.add_argument('--author', required=True)
            command.add_argument('--reviewed', required=True, help='Digest from review')
    try:
        print(json.dumps(run(parser.parse_args()), ensure_ascii=True, indent=2))
    except (ValueError, sqlite3.Error, OSError) as exc:
        sys.exit(str(exc))


if __name__ == '__main__':
    main()

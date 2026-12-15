import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildFiles, staleFiles } from './build-plugin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'author-os-plugin-'));
  fs.mkdirSync(path.join(dir, 'plugin'));
  fs.cpSync(path.join(ROOT, 'skills'), path.join(dir, 'skills'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
  fs.copyFileSync(path.join(ROOT, 'plugin/plugin.source.json'), path.join(dir, 'plugin/plugin.source.json'));
  return dir;
}

function write(dir) {
  for (const [file, content] of Object.entries(buildFiles(dir))) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
}

test('committed plugin files match their source', () => {
  assert.deepEqual(staleFiles(ROOT), []);
});

test('both manifests carry the package version and the same identity', () => {
  const files = buildFiles(ROOT);
  const claude = JSON.parse(files['plugin/.claude-plugin/plugin.json']);
  const codex = JSON.parse(files['plugin/.codex-plugin/plugin.json']);
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(claude.version, version);
  for (const key of ['name', 'version', 'description', 'license', 'skills']) {
    assert.deepEqual(codex[key], claude[key], key);
  }
  assert.equal(codex.interface.displayName, claude.displayName);
});

test('each top-level command becomes a SKILL.md with frontmatter and the unchanged source body', () => {
  const files = buildFiles(ROOT);
  const names = fs.readdirSync(path.join(ROOT, 'skills'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -3));
  for (const name of names) {
    const out = files[`plugin/skills/${name}/SKILL.md`];
    assert.match(out, new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n---\\n`));
    assert.ok(out.endsWith(fs.readFileSync(path.join(ROOT, `skills/${name}.md`), 'utf8')));
  }
});

test('an edited skill source is reported as stale', () => {
  const dir = fixture();
  write(dir);
  assert.deepEqual(staleFiles(dir), []);
  fs.appendFileSync(path.join(dir, 'skills/publish.md'), '\nchanged\n');
  assert.deepEqual(staleFiles(dir), ['plugin/skills/publish/SKILL.md']);
});

test('a skill without a description stops the build', () => {
  const dir = fixture();
  fs.writeFileSync(path.join(dir, 'skills/new-skill.md'), '# New\n');
  assert.throws(() => buildFiles(dir), /new-skill/);
});

test('a removed skill leaves a stale generated directory that is reported', () => {
  const dir = fixture();
  write(dir);
  fs.mkdirSync(path.join(dir, 'plugin/skills/gone'));
  assert.deepEqual(staleFiles(dir), ['plugin/skills/gone']);
});

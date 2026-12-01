#!/usr/bin/env node
// Generates the Claude and Codex plugin from one source:
//   plugin/plugin.source.json + skills/*.md + package.json version.
// `--check` writes nothing and exits 1 when a generated file is stale.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (value) => JSON.stringify(value, null, 2) + '\n';

export function buildFiles(root = ROOT) {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const src = JSON.parse(read('plugin/plugin.source.json'));
  const { version } = JSON.parse(read('package.json'));

  const onDisk = fs.readdirSync(path.join(root, 'skills'))
    .filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  const declared = Object.keys(src.skills).sort();
  if (onDisk.join() !== declared.join()) {
    throw new Error(`skills/ has [${onDisk}] but plugin.source.json describes [${declared}]`);
  }

  const base = {
    name: src.name,
    version,
    description: src.description,
    author: src.author,
    homepage: src.homepage,
    repository: src.repository,
    license: src.license,
    keywords: src.keywords,
    skills: './skills/',
  };

  const files = {
    'plugin/.claude-plugin/plugin.json': json({ ...base, displayName: src.displayName }),
    'plugin/.codex-plugin/plugin.json': json({
      ...base,
      interface: {
        displayName: src.displayName,
        developerName: src.author.name,
        category: src.category,
        websiteURL: src.homepage,
        ...src.interface,
      },
    }),
    '.claude-plugin/marketplace.json': json({
      name: src.name,
      description: src.description,
      owner: src.author,
      plugins: [{ name: src.name, source: './plugin', description: src.description, version }],
    }),
    '.agents/plugins/marketplace.json': json({
      name: src.name,
      interface: { displayName: src.displayName },
      plugins: [{
        name: src.name,
        source: { source: 'local', path: './plugin' },
        policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' },
        category: src.category,
      }],
    }),
  };

  for (const name of declared) {
    const description = src.skills[name];
    if (/[\n:]\s|^\s|["#]/.test(description)) {
      throw new Error(`description for ${name} must be one plain line without quotes, '#' or ': '`);
    }
    files[`plugin/skills/${name}/SKILL.md`] =
      `---\nname: ${name}\ndescription: ${description}\n---\n\n` +
      `<!-- Generated from skills/${name}.md by scripts/build-plugin.mjs. Edit the source. -->\n\n` +
      read(`skills/${name}.md`);
  }
  return files;
}

export function staleFiles(root = ROOT) {
  const files = buildFiles(root);
  const stale = Object.keys(files).filter((file) => {
    const target = path.join(root, file);
    return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== files[file];
  });
  const skillsDir = path.join(root, 'plugin/skills');
  const extra = fs.existsSync(skillsDir)
    ? fs.readdirSync(skillsDir).filter((d) => !(`plugin/skills/${d}/SKILL.md` in files)).map((d) => `plugin/skills/${d}`)
    : [];
  return [...stale, ...extra];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const stale = staleFiles();
    if (stale.length) {
      console.error(`Plugin files are stale. Run: npm run build:plugin\n  ${stale.join('\n  ')}`);
      process.exit(1);
    }
    console.log('Plugin files match their source.');
  } else {
    const files = buildFiles();
    fs.rmSync(path.join(ROOT, 'plugin/skills'), { recursive: true, force: true });
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, file), content);
    }
    console.log(`Wrote ${Object.keys(files).length} files.`);
  }
}

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const KIT_DIR = path.resolve(__dirname, '..')

const BANNED_PATTERNS = [
  { name: 'higgsfield', re: /\bhiggsfield\b/i },
  { name: 'countdown-scarcity', re: /\b(only \d+ (left|remaining)|offer expires in \d+|last chance before|act now before it disappears)\b/i },
  { name: 'fake-testimonial-or-income-guarantee', re: /\b(verified testimonial|guaranteed income|guaranteed revenue|autopilot income|effortless passive)\b/i },
  { name: 'oracle-current-employer', re: /\b(currently (?:at|with) oracle|works? at oracle|working at oracle|principal ai architect at oracle|oracle employee)\b/i },
]

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function collectFiles(rootDir, exts) {
  const out = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (!exts || exts.some((e) => entry.name.endsWith(e))) out.push(full)
    }
  }
  walk(rootDir)
  return out
}

test('canon snapshot, checksums, START-HERE, LICENSE-and-rights, editions, and vault exist and keep CANON_LOCKED untouched', () => {
  const startHere = path.join(KIT_DIR, 'START-HERE.md')
  const license = path.join(KIT_DIR, 'LICENSE-and-rights.md')
  const snapshot = path.join(KIT_DIR, 'canon', 'CANON_SNAPSHOT.md')
  const canonChecksums = path.join(KIT_DIR, 'canon', 'CHECKSUMS.sha256')

  for (const fp of [startHere, license, snapshot, canonChecksums]) {
    assert.equal(existsSync(fp), true, `Missing required file: ${path.relative(KIT_DIR, fp)}`)
  }

  const licenseText = readFileSync(license, 'utf8')
  assert.match(licenseText, /creator-owned|original ip|your own world/i, 'LICENSE-and-rights.md must define creator-owned world mode')

  // Verify canon/CHECKSUMS.sha256 against canon/ files
  const lines = readFileSync(canonChecksums, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  assert.ok(lines.length >= 1, 'canon/CHECKSUMS.sha256 must contain at least one digest')
  for (const line of lines) {
    const m = /^([0-9a-f]{64})\s+[* ]?(.+)$/i.exec(line)
    assert.ok(m, `Malformed checksum line: ${line}`)
    const [, expected, rel] = m
    const target = existsSync(path.join(KIT_DIR, 'canon', rel))
      ? path.join(KIT_DIR, 'canon', rel)
      : path.join(KIT_DIR, rel)
    assert.equal(existsSync(target), true, `Checksummed canon file missing: ${rel}`)
    assert.equal(sha256File(target), expected.toLowerCase(), `Canon checksum mismatch for ${rel}`)
  }

  // If external CANON_LOCKED.md exists on host, confirm it has zero uncommitted modifications in arcanea-ai-app
  const canonLockedRepo = 'C:\\Users\\frank\\starlight\\repos\\arcanea-ai-app'
  if (existsSync(path.join(canonLockedRepo, '.arcanea', 'lore', 'CANON_LOCKED.md'))) {
    const gitStatus = spawnSync('git', ['-C', canonLockedRepo, 'status', '--porcelain', '--', '.arcanea/lore/CANON_LOCKED.md'], { encoding: 'utf8' })
    assert.equal(gitStatus.status, 0)
    assert.equal(gitStatus.stdout.trim(), '', 'CANON_LOCKED.md in arcanea-ai-app must remain completely untouched')
  }

  // Check 4 editions, example-world, and Obsidian vault + .canvas JSON
  for (const edition of ['series-bible', 'campaign-ledger', 'quest-kit', 'vn-branch-kit']) {
    const edDir = path.join(KIT_DIR, 'editions', edition)
    assert.equal(existsSync(edDir), true, `Missing edition directory: editions/${edition}`)
    assert.ok(collectFiles(edDir, ['.md', '.json']).length >= 1, `editions/${edition} must contain template files`)
  }
  assert.equal(existsSync(path.join(KIT_DIR, 'example-world', 'chapter-01.md')), true, 'Missing example-world/chapter-01.md')
  const vaultFiles = collectFiles(path.join(KIT_DIR, 'vault'))
  assert.ok(vaultFiles.some((f) => f.endsWith('.canvas')), 'vault/ must include an Obsidian .canvas file')
  for (const canvasPath of vaultFiles.filter((f) => f.endsWith('.canvas'))) {
    const parsed = JSON.parse(readFileSync(canvasPath, 'utf8'))
    assert.ok(Array.isArray(parsed.nodes), `${path.basename(canvasPath)} must have nodes array`)
  }

  // Check zero banned terms across kit markdown/html/json
  for (const fp of collectFiles(KIT_DIR, ['.md', '.html', '.json'])) {
    const text = readFileSync(fp, 'utf8')
    for (const { name, re } of BANNED_PATTERNS) {
      assert.equal(re.test(text), false, `${path.relative(KIT_DIR, fp)} matched banned pattern "${name}"`)
    }
  }
})

test('tools/lint.mjs outputs tiered claim counts and rejects unknown or invented gates and gods', (t) => {
  const lintScript = path.join(KIT_DIR, 'tools', 'lint.mjs')
  const exampleFile = path.join(KIT_DIR, 'example-world', 'chapter-01.md')
  assert.equal(existsSync(lintScript), true, 'Missing tools/lint.mjs')
  assert.equal(existsSync(exampleFile), true, 'Missing example-world/chapter-01.md')

  const okRun = spawnSync(process.execPath, [lintScript, exampleFile], { encoding: 'utf8' })
  assert.equal(okRun.status, 0, `lint.mjs failed on example-world/chapter-01.md:\n${okRun.stderr}\n${okRun.stdout}`)
  const okOutput = `${okRun.stdout}\n${okRun.stderr}`
  assert.match(okOutput, /\d+\s+claims?\s+checked,\s*\d+\s+unchecked/i, 'lint.mjs must emit tiered "N claims checked, M unchecked" output')

  const tmpDir = mkdtempSync(path.join(tmpdir(), 'worldkeeper-lint-'))
  t.after(() => rmSync(tmpDir, { recursive: true, force: true }))

  const badGateFile = path.join(tmpDir, 'bad-gate.md')
  writeFileSync(
    badGateFile,
    [
      '# Test Arcanea Chapter',
      '',
      'Kael opened the Shadowgate of Zorgon (999 Hz) and swore an oath to Guardian Vexor.',
      'The Eleventh Gate of Oblivion hummed beside Lumina.',
    ].join('\n'),
    'utf8'
  )

  const badRun = spawnSync(process.execPath, [lintScript, badGateFile], { encoding: 'utf8' })
  assert.notEqual(badRun.status, 0, 'lint.mjs MUST reject unknown/invented gates and gods (no false clear)')
  const badOutput = `${badRun.stdout}\n${badRun.stderr}`
  assert.match(badOutput, /Zorgon|Vexor|Oblivion|unknown|unregistered|invalid/i, 'lint.mjs must report the unknown entity/gate')
})

test('tools/arcanea-world.mjs bundles zero-dep world-sdk hashing and manifest validation', async () => {
  const worldSdkPath = path.join(KIT_DIR, 'tools', 'arcanea-world.mjs')
  assert.equal(existsSync(worldSdkPath), true, 'Missing tools/arcanea-world.mjs')

  const source = readFileSync(worldSdkPath, 'utf8')
  assert.equal(/from\s+['"]@arcanea\/world-sdk['"]/.test(source), false, 'arcanea-world.mjs must bundle source with zero npm deps')

  const mod = await import(new URL(`file:///${worldSdkPath.replace(/\\/g, '/')}`).href)
  assert.equal(typeof mod.contentHash, 'function', 'arcanea-world.mjs must export contentHash')
  assert.equal(typeof mod.validateManifest, 'function', 'arcanea-world.mjs must export validateManifest')
  assert.equal(typeof mod.buildManifest, 'function', 'arcanea-world.mjs must export buildManifest')

  const manifest = mod.buildManifest({ name: 'Worldkeeper Test Realm', creator: { handle: 'tester' } })
  const valid = mod.validateManifest(manifest)
  assert.equal(valid.valid, true, `Expected valid manifest: ${JSON.stringify(valid.errors)}`)

  const invalid = mod.validateManifest({ ...manifest, id: 'bad-id' })
  assert.equal(invalid.valid, false, 'validateManifest must reject malformed id')

  const filesA = [{ path: 'chapters/01.md', bytes: 'Hello world\r\n' }]
  const filesB = [{ path: 'chapters/01.md', bytes: 'Hello world\n' }]
  const hashA = mod.contentHash(filesA, manifest)
  const hashB = mod.contentHash(filesB, manifest)
  assert.match(hashA, /^sha256:[0-9a-f]{64}$/)
  assert.equal(hashA, hashB, 'contentHash must normalize CRLF/LF deterministically')
})

test('tools/disclose.mjs exports KDP, Steam, and itch.io AI disclosures with legal disclaimer', (t) => {
  const discloseScript = path.join(KIT_DIR, 'tools', 'disclose.mjs')
  assert.equal(existsSync(discloseScript), true, 'Missing tools/disclose.mjs')

  const outDir = mkdtempSync(path.join(tmpdir(), 'worldkeeper-disclose-'))
  t.after(() => rmSync(outDir, { recursive: true, force: true }))

  const runAll = spawnSync(
    process.execPath,
    [discloseScript, '--target', 'all', '--format', 'json', '--out', outDir],
    { encoding: 'utf8' }
  )
  assert.equal(runAll.status, 0, `disclose.mjs --target all failed:\n${runAll.stderr}\n${runAll.stdout}`)

  const produced = collectFiles(outDir)
  assert.ok(produced.length >= 1, 'disclose.mjs must write disclosure artifacts to --out')

  const combinedText = produced.map((f) => readFileSync(f, 'utf8')).join('\n') + '\n' + runAll.stdout
  assert.match(combinedText, /kdp|amazon/i, 'Disclosure output must include KDP')
  assert.match(combinedText, /steam/i, 'Disclosure output must include Steam')
  assert.match(combinedText, /itch/i, 'Disclosure output must include itch.io')
  assert.match(combinedText, /not legal advice/i, 'Disclosure output must state "not legal advice"')

  // Also check markdown format export for a single platform
  const mdOut = mkdtempSync(path.join(tmpdir(), 'worldkeeper-disclose-md-'))
  t.after(() => rmSync(mdOut, { recursive: true, force: true }))
  const runKdpMd = spawnSync(
    process.execPath,
    [discloseScript, '--target', 'kdp', '--format', 'md', '--out', mdOut],
    { encoding: 'utf8' }
  )
  assert.equal(runKdpMd.status, 0, `disclose.mjs --target kdp --format md failed:\n${runKdpMd.stderr}`)
  const mdFiles = collectFiles(mdOut)
  assert.ok(mdFiles.length >= 1, 'disclose.mjs --format md must write output file')
  assert.match(readFileSync(mdFiles[0], 'utf8'), /not legal advice/i)
})

test('tools/provenance.mjs generates/verifies SHA-256 provenance ledger and sidecars', () => {
  const provScript = path.join(KIT_DIR, 'tools', 'provenance.mjs')
  assert.equal(existsSync(provScript), true, 'Missing tools/provenance.mjs')

  const syntax = spawnSync(process.execPath, ['--check', provScript], { encoding: 'utf8' })
  assert.equal(syntax.status, 0, `provenance.mjs syntax error:\n${syntax.stderr}`)

  const ledgerCandidates = [
    path.join(KIT_DIR, 'provenance', 'ledger.json'),
    path.join(KIT_DIR, 'proof', 'ledger.json'),
  ]
  const ledgerPath = ledgerCandidates.find((p) => existsSync(p))
  assert.ok(ledgerPath, 'Missing provenance ledger JSON (provenance/ledger.json or proof/ledger.json)')
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'))
  const entries = Array.isArray(ledger) ? ledger : (ledger.entries || ledger.files || ledger.artifacts || [])
  assert.ok(entries.length >= 1, 'Provenance ledger must contain at least one hashed artifact entry')

  for (const entry of entries) {
    const rel = entry.path || entry.file || entry.filename
    const expected = (entry.sha256 || entry.hash || '').replace(/^sha256:/, '')
    assert.ok(rel && /^[0-9a-f]{64}$/i.test(expected), `Invalid provenance entry: ${JSON.stringify(entry)}`)
    const target = path.join(KIT_DIR, rel)
    assert.equal(existsSync(target), true, `Provenance target missing: ${rel}`)
    assert.equal(sha256File(target), expected.toLowerCase(), `Provenance hash mismatch for ${rel}`)
  }

  const sidecars = collectFiles(KIT_DIR, ['.provenance.json'])
  assert.ok(sidecars.length >= 1, 'Kit must include at least one .provenance.json sidecar')
  for (const sc of sidecars) {
    const data = JSON.parse(readFileSync(sc, 'utf8'))
    const expected = (data.sha256 || data.contentHash || data.hash || '').replace(/^sha256:/, '')
    assert.match(expected, /^[0-9a-f]{64}$/i, `Sidecar ${path.basename(sc)} missing valid SHA-256`)
    if (data.file || data.path || data.target) {
      const rel = data.file || data.path || data.target
      const target = existsSync(path.join(path.dirname(sc), rel))
        ? path.join(path.dirname(sc), rel)
        : path.join(KIT_DIR, rel)
      if (existsSync(target)) {
        assert.equal(sha256File(target), expected.toLowerCase(), `Sidecar hash mismatch for ${rel}`)
      }
    }
  }
})

test('web-starter/ contains valid HTML, CSS, and JS files', () => {
  const webDir = path.join(KIT_DIR, 'web-starter')
  assert.equal(existsSync(webDir), true, 'Missing web-starter/')
  const files = collectFiles(webDir)
  const htmlFiles = files.filter((f) => f.endsWith('.html'))
  const cssFiles = files.filter((f) => f.endsWith('.css'))
  const jsFiles = files.filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))

  assert.ok(htmlFiles.length >= 1, 'web-starter/ must contain at least one HTML file')
  assert.ok(cssFiles.length >= 1 || htmlFiles.some((f) => /<style/i.test(readFileSync(f, 'utf8'))), 'web-starter/ must include CSS')
  assert.ok(jsFiles.length >= 1 || htmlFiles.some((f) => /<script/i.test(readFileSync(f, 'utf8'))), 'web-starter/ must include JS')

  for (const hf of htmlFiles) {
    const html = readFileSync(hf, 'utf8')
    assert.match(html, /<!doctype html>|<html[\s>]/i, `${path.basename(hf)} must be HTML5`)
    assert.match(html, /<\/html>/i, `${path.basename(hf)} must close </html>`)
    for (const { name, re } of BANNED_PATTERNS) {
      assert.equal(re.test(html), false, `${path.basename(hf)} matched banned pattern "${name}"`)
    }
  }
  for (const jf of jsFiles) {
    const code = readFileSync(jf, 'utf8')
    // Parse syntax without executing DOM code
    new vm.Script(code, { filename: jf })
  }
})

test('dist/arcanea-worldkeeper-kit-v1.0.0.zip passes testzip() and CHECKSUMS.sha256', () => {
  const zipPath = path.join(KIT_DIR, 'dist', 'arcanea-worldkeeper-kit-v1.0.0.zip')
  const checksumPath = path.join(KIT_DIR, 'dist', 'CHECKSUMS.sha256')
  assert.equal(existsSync(zipPath), true, 'Missing dist/arcanea-worldkeeper-kit-v1.0.0.zip')
  assert.equal(existsSync(checksumPath), true, 'Missing dist/CHECKSUMS.sha256')

  const pyZip = `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    bad = zf.testzip()
    if bad is not None:
        raise AssertionError(f'Corrupt zip entry: {bad}')
    print(json.dumps({'count': len(zf.namelist()), 'names': zf.namelist()}))
`
  const res = spawnSync('python', ['-c', pyZip, zipPath], { encoding: 'utf8' })
  assert.equal(res.status, 0, `ZIP check failed:\n${res.stderr}`)
  const zipInfo = JSON.parse(res.stdout)
  assert.ok(zipInfo.count >= 15, `Expected >= 15 ZIP entries, got ${zipInfo.count}`)
  assert.ok(zipInfo.names.some((n) => n.endsWith('tools/lint.mjs')), 'ZIP missing tools/lint.mjs')
  assert.ok(zipInfo.names.some((n) => n.endsWith('tools/disclose.mjs')), 'ZIP missing tools/disclose.mjs')
  assert.ok(zipInfo.names.some((n) => n.endsWith('tools/arcanea-world.mjs')), 'ZIP missing tools/arcanea-world.mjs')

  const lines = readFileSync(checksumPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  assert.ok(lines.length >= 1, 'dist/CHECKSUMS.sha256 must not be empty')
  let verifiedZip = false
  for (const line of lines) {
    const m = /^([0-9a-f]{64})\s+[* ]?(.+)$/i.exec(line)
    assert.ok(m, `Malformed checksum line: ${line}`)
    const [, expected, rel] = m
    const target = [
      path.join(KIT_DIR, 'dist', rel),
      path.join(KIT_DIR, rel),
      path.join(KIT_DIR, 'dist', path.basename(rel)),
    ].find((p) => existsSync(p))
    assert.ok(target, `Checksummed file missing: ${rel}`)
    assert.equal(sha256File(target), expected.toLowerCase(), `SHA-256 mismatch for ${rel}`)
    if (path.resolve(target) === path.resolve(zipPath)) verifiedZip = true
  }
  assert.equal(verifiedZip, true, 'dist/CHECKSUMS.sha256 must verify arcanea-worldkeeper-kit-v1.0.0.zip')
})

test('regression: lint.mjs catches body KV mismatches, appositive Luminor/Nero violations, and creator-owned gate/case bleed', async () => {
  const { lintDraft } = await import('../tools/lint.mjs')

  const bodyKvMismatch = lintDraft('- Gate: Foundation\n- Guardian: Aiyami\n- Frequency: 963 Hz\n')
  assert.equal(bodyKvMismatch.ok, false, 'Body key-value Gate/Guardian/Frequency mismatch must fail')

  const luminorSpecies = lintDraft('Kael belonged to a Luminor species from the outer rim.\n')
  assert.equal(luminorSpecies.ok, false, '"a Luminor species" must fail')

  const neroAppositive = lintDraft('Nero, the evil primordial of the void, struck first.\n')
  assert.equal(neroAppositive.ok, false, '"Nero, the evil primordial" must fail')

  const creatorBleedGate = lintDraft('---\nmode: creator-owned\n---\nThey entered the Foundation Gate at dawn.\n', { mode: 'creator-owned' })
  assert.equal(creatorBleedGate.ok, false, 'Creator-owned mode must catch named Arcanea Gates')

  const creatorBleedLower = lintDraft('---\nmode: creator-owned\n---\nThe shadow of malachar fell over the keep.\n', { mode: 'creator-owned' })
  assert.equal(creatorBleedLower.ok, false, 'Creator-owned mode must catch case-insensitive canon bleed')
})

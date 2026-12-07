#!/usr/bin/env node
/**
 * Arcanea Worldkeeper Kit — Bundled World SDK Runtime (Zero-Dependency)
 * Adapted from arcanea-ai-app/packages/world-sdk/src/{contenthash,manifest,validate,fs-world,proof}.mjs
 * Runs on Node 20+ with zero npm install.
 */

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA_VERSION = "1.0.0";
export const MANIFEST_FILE = "world.arcanea.json";
export const SCHEMA_URL = "https://arcanea.ai/schemas/world.arcanea.schema.json";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const TEXT_EXT = new Set([".md", ".mdx", ".json", ".txt", ".yml", ".yaml", ".mjs", ".js", ".ts", ".csv", ".svg"]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", ".turbo", ".next"]);

const ID_RE = /^wld_[0-9A-HJKMNP-TV-Z]{26}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const MOODS = new Set(["fantasy", "sci-fi", "horror", "steampunk", "mythological", "cosmic", "other"]);
const VIS = new Set(["public", "unlisted", "private"]);
const HOSTING = new Set(["repo", "hosted_private", "hosted_public"]);
const HARNESSES = new Set(["claude", "codex", "gemini", "antigravity", "grok", "any"]);

export const DEFAULT_CONTENT = {
  canon: "canon/",
  characters: "characters/",
  locations: "locations/",
  quests: "quests/",
  books: "books/",
  media: "media/",
  agents: "agents/",
};

export const VOLATILE_MANIFEST_KEYS = ["provenance", "snapshot"];

// ── Manifest primitives ─────────────────────────────────────────────────────

export function worldId(seed) {
  const digest = createHash("sha256").update(String(seed)).digest();
  let out = "";
  for (let i = 0; i < 26; i++) out += CROCKFORD[digest[i] & 31];
  return `wld_${out}`;
}

export function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "world"
  );
}

export function buildManifest(spec = {}) {
  const name = spec.name || "Untitled World";
  const seed = spec.idSeed || spec.genesisPrompt || name;
  return {
    $schema: SCHEMA_URL,
    schemaVersion: SCHEMA_VERSION,
    id: spec.id || worldId(seed),
    slug: spec.slug || slugify(name),
    name,
    tagline: spec.tagline || "",
    genesisPrompt: spec.genesisPrompt || "",
    premise: spec.premise || "",
    laws: spec.laws || [],
    mood: spec.mood || "fantasy",
    worldMode: spec.worldMode || "creator-owned",
    visualDna: spec.visualDna || { palette: [], style: "", motifs: [] },
    theme: spec.theme || { audio: "", prompt: "" },
    cover: spec.cover || "",
    creator: spec.creator || { handle: "creator" },
    license: spec.license || {
      spdx: "CC-BY-4.0",
      pointer: "LICENSE-and-rights.md",
      commercial: true,
      remix: "allow-attribution",
    },
    royalty: spec.royalty || {
      policy: "licenses/royalty.json",
      splits: [
        { to: "creator", bps: 10000 },
      ],
    },
    content: { ...DEFAULT_CONTENT, ...(spec.content || {}) },
    agents: spec.agents || [],
    index: spec.index || { embeddingModel: "local-fts", dim: 0 },
    provenance: spec.provenance || [],
    visibility: spec.visibility || "public",
    hosting: spec.hosting || "repo",
    snapshot: spec.snapshot || {},
  };
}

export function canonicalManifestForHash(manifest) {
  const m = structuredClone(manifest);
  for (const k of VOLATILE_MANIFEST_KEYS) delete m[k];
  if (m.creator) delete m.creator.wallet;
  return m;
}

// ── Validator ───────────────────────────────────────────────────────────────

export function validateManifest(m) {
  const e = [];
  const req = (cond, msg) => {
    if (!cond) e.push(msg);
  };

  req(m && typeof m === "object", "manifest must be an object");
  if (!m || typeof m !== "object") return { valid: false, errors: e };

  req(SEMVER_RE.test(m.schemaVersion || ""), "schemaVersion must be semver x.y.z");
  req(ID_RE.test(m.id || ""), "id must match wld_<26 Crockford base32>");
  req(typeof m.name === "string" && m.name.length >= 2 && m.name.length <= 80, "name must be 2..80 chars");
  req(m.creator && typeof m.creator.handle === "string" && m.creator.handle.length > 0, "creator.handle is required");
  req(m.content && typeof m.content === "object", "content (section pointers) is required");

  if (m.slug != null) req(SLUG_RE.test(m.slug), "slug must be kebab-case");
  if (m.mood != null) req(MOODS.has(m.mood), `mood must be one of ${[...MOODS].join(", ")}`);
  if (m.visibility != null) req(VIS.has(m.visibility), "visibility must be public|unlisted|private");
  if (m.hosting != null) req(HOSTING.has(m.hosting), "hosting must be repo|hosted_private|hosted_public");
  if (m.worldMode != null) req(["arcanea-canon", "creator-owned"].includes(m.worldMode), "worldMode must be arcanea-canon|creator-owned");
  if (Array.isArray(m.laws)) req(m.laws.length <= 7, "laws: max 7");

  if (m.license != null) req(typeof m.license.spdx === "string" && m.license.spdx.length > 0, "license.spdx is required when license is present");

  if (m.royalty && Array.isArray(m.royalty.splits) && m.royalty.splits.length) {
    let sum = 0;
    for (const s of m.royalty.splits) {
      req(s && typeof s.to === "string", "royalty split needs a 'to'");
      req(Number.isInteger(s?.bps) && s.bps >= 0 && s.bps <= 10000, "royalty split bps must be 0..10000");
      sum += s?.bps || 0;
    }
    req(sum === 10000, `royalty splits must sum to 10000 bps (got ${sum})`);
  }

  if (Array.isArray(m.agents)) {
    for (const a of m.agents) {
      req(a && typeof a.id === "string", "agent needs id");
      req(a && HARNESSES.has(a.harness), `agent.harness must be one of ${[...HARNESSES].join(", ")}`);
      req(a && typeof a.role === "string", "agent needs role");
    }
  }

  if (Array.isArray(m.provenance)) {
    for (const p of m.provenance) {
      req(/^sha256:[0-9a-f]{64}$/.test(p?.contentHash || ""), "provenance.contentHash must be sha256:<hex>");
      req(["solana", "polygon", "base", "local", "other"].includes(p?.chain), "provenance.chain invalid");
      req(typeof p?.timestamp === "string" && p.timestamp.length > 0, "provenance.timestamp required");
    }
  }

  return { valid: e.length === 0, errors: e };
}

// ── Content Addressing ──────────────────────────────────────────────────────

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortDeep(v[k])])
    );
  }
  return v;
}

export function canonicalJson(value) {
  return JSON.stringify(sortDeep(value));
}

function sha256hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function isTextPath(p) {
  const dot = p.lastIndexOf(".");
  return dot >= 0 && TEXT_EXT.has(p.slice(dot).toLowerCase());
}

function toBytes(file) {
  const raw = typeof file.bytes === "string" ? Buffer.from(file.bytes, "utf8") : Buffer.from(file.bytes);
  if (isTextPath(file.path)) {
    return Buffer.from(raw.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  }
  return raw;
}

function isExcluded(p) {
  return (
    p === MANIFEST_FILE ||
    p.startsWith(".arcanea/") ||
    p.includes("node_modules/") ||
    p.startsWith(".git/") ||
    p.startsWith("dist/") ||
    p.endsWith(".provenance.json")
  );
}

export function contentHash(files, manifest) {
  const entries = [];
  for (const f of files) {
    if (isExcluded(f.path)) continue;
    if ((f.visibility || "public") !== "public") continue;
    entries.push([f.path, sha256hex(toBytes(f))]);
  }
  entries.push([
    `${MANIFEST_FILE}::canonical`,
    sha256hex(Buffer.from(canonicalJson(canonicalManifestForHash(manifest)), "utf8")),
  ]);
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return `sha256:${sha256hex(Buffer.from(canonicalJson(entries), "utf8"))}`;
}

// ── Filesystem World Reader / Writer ────────────────────────────────────────

export function parseFrontmatter(text) {
  const normalized = text.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(normalized);
  if (!m) return { data: {}, body: normalized };
  const data = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line.trim());
    if (kv) data[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { data, body: normalized.slice(m[0].length) };
}

async function walk(root, rel = "") {
  const out = [];
  const dir = path.join(root, rel);
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      out.push(...(await walk(root, path.join(rel, ent.name))));
    } else if (ent.isFile()) {
      out.push(path.join(rel, ent.name).split(path.sep).join("/"));
    }
  }
  return out;
}

export async function readWorld(dir) {
  const manifestRaw = await fs.readFile(path.join(dir, MANIFEST_FILE), "utf8");
  const manifest = JSON.parse(manifestRaw);
  const paths = await walk(dir);
  const files = [];
  for (const p of paths) {
    const bytes = await fs.readFile(path.join(dir, p));
    const isText = isTextPath(p);
    let visibility = "public";
    if (isText && /\.(md|mdx)$/i.test(p)) {
      const { data } = parseFrontmatter(bytes.toString("utf8"));
      if (data.visibility) visibility = data.visibility;
    }
    files.push({ path: p, bytes, isText, visibility });
  }
  return { dir, manifest, files };
}

export async function writeManifest(dir, manifest) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + "\n", "utf8");
}

export async function writeFiles(dir, files) {
  for (const f of files) {
    const abs = path.join(dir, f.path);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    const data = typeof f.bytes === "string" ? f.bytes : Buffer.from(f.bytes);
    await fs.writeFile(abs, data);
  }
}

// ── Proof Primitives ────────────────────────────────────────────────────────

export function computeProof({ manifest, hash, chain = "local", repoPointer = "", wallet, now }) {
  return {
    worldId: manifest.id,
    creatorWallet: wallet,
    contentHash: hash,
    schemaVersion: SCHEMA_VERSION,
    licensePointer: manifest.license?.pointer || "LICENSE-and-rights.md",
    royaltyPolicy: manifest.royalty?.policy || "licenses/royalty.json",
    repoOrBundlePointer: repoPointer || manifest.repoUrl || "",
    timestamp: now,
    chain,
  };
}

export function mockChain(chain = "local", standard = "sha256-world-proof-v1") {
  return {
    chain,
    async getOrCreateWallet(handle) {
      const h = createHash("sha256").update("creator:" + handle).digest("hex");
      return { pubkey: "wk1_" + h.slice(0, 38) };
    },
    async mint(proof) {
      const ref = createHash("sha256").update(proof.contentHash + proof.worldId + chain).digest("hex");
      return { ref, standard };
    },
  };
}

export async function claimWorldProof({ dir, adapter = mockChain(), chain, repoPointer, now }) {
  const world = await readWorld(dir);
  const { manifest, files } = world;
  const hash = contentHash(files, manifest);
  const targetChain = chain || adapter.chain || "local";

  const wallet = await adapter.getOrCreateWallet(manifest.creator?.handle || "creator");
  manifest.creator = { ...(manifest.creator || {}), wallet: wallet.pubkey };

  const timestamp = now || new Date().toISOString();
  const proof = computeProof({ manifest, hash, chain: targetChain, repoPointer, wallet: wallet.pubkey, now: timestamp });
  const minted = await adapter.mint(proof);

  const entry = {
    contentHash: hash,
    chain: targetChain,
    standard: minted.standard,
    ref: minted.ref,
    schemaVersion: SCHEMA_VERSION,
    timestamp,
  };
  manifest.provenance = [...(manifest.provenance || []), entry];
  await writeManifest(dir, manifest);

  return { entry, contentHash: hash, wallet: wallet.pubkey, manifest };
}

export async function verifyWorldDir(dir) {
  const world = await readWorld(dir);
  const validation = validateManifest(world.manifest);
  const hash = contentHash(world.files, world.manifest);
  const latest = Array.isArray(world.manifest.provenance) && world.manifest.provenance.length
    ? world.manifest.provenance[world.manifest.provenance.length - 1]
    : null;
  const provenanceMatches = latest ? latest.contentHash === hash : null;
  return {
    dir,
    worldId: world.manifest.id,
    name: world.manifest.name,
    valid: validation.valid,
    errors: validation.errors,
    contentHash: hash,
    publicFileCount: world.files.filter((f) => !isExcluded(f.path) && (f.visibility || "public") === "public").length,
    latestProvenance: latest,
    provenanceMatches,
  };
}

// ── CLI Runner ──────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`Arcanea Worldkeeper — Bundled World Runtime (zero-dependency)

Usage:
  node tools/arcanea-world.mjs validate <world-dir> [--json]
  node tools/arcanea-world.mjs hash <world-dir> [--json]
  node tools/arcanea-world.mjs proof <world-dir> [--now <iso>] [--json]
  node tools/arcanea-world.mjs init <world-dir> --name "<World Name>" [--mode creator-owned|arcanea-canon] [--creator <handle>]
`);
}

async function runCli(argv) {
  const args = argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === "--help" || cmd === "-h") {
    printHelp();
    process.exit(0);
  }
  const asJson = args.includes("--json");
  const getFlag = (flag, fallback = null) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
  };

  const targetDir = path.resolve(args[1] || ".");

  if (cmd === "validate") {
    const res = await verifyWorldDir(targetDir);
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`World: ${res.name} (${res.worldId})`);
      console.log(`Manifest valid: ${res.valid ? "PASS" : "FAIL"}`);
      console.log(`Public files: ${res.publicFileCount}`);
      console.log(`Content hash: ${res.contentHash}`);
      if (res.provenanceMatches !== null) {
        console.log(`Latest provenance match: ${res.provenanceMatches ? "PASS" : "MISMATCH"}`);
      }
      for (const err of res.errors) console.error(`  ERROR: ${err}`);
    }
    process.exit(res.valid && res.provenanceMatches !== false ? 0 : 1);
  }

  if (cmd === "hash") {
    const world = await readWorld(targetDir);
    const hash = contentHash(world.files, world.manifest);
    if (asJson) {
      console.log(JSON.stringify({ worldId: world.manifest.id, contentHash: hash }, null, 2));
    } else {
      console.log(hash);
    }
    process.exit(0);
  }

  if (cmd === "proof") {
    const now = getFlag("--now", undefined);
    const res = await claimWorldProof({ dir: targetDir, now });
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Claimed local proof for ${res.manifest.name}`);
      console.log(`  Content hash: ${res.contentHash}`);
      console.log(`  Proof ref:    ${res.entry.ref}`);
      console.log(`  Timestamp:    ${res.entry.timestamp}`);
    }
    process.exit(0);
  }

  if (cmd === "init") {
    const name = getFlag("--name", "Untitled World");
    const mode = getFlag("--mode", "creator-owned");
    const handle = getFlag("--creator", "creator");
    const manifest = buildManifest({
      name,
      worldMode: mode,
      creator: { handle },
    });
    await writeManifest(targetDir, manifest);
    await writeFiles(targetDir, [
      {
        path: "canon/world-bible.md",
        bytes: `---\nmode: ${mode}\nvisibility: public\n---\n\n# ${name}\n\nReplace this note with your world's core laws and setting rules.\n`,
      },
      { path: "chapters/.gitkeep", bytes: "" },
    ]);
    if (asJson) {
      console.log(JSON.stringify(manifest, null, 2));
    } else {
      console.log(`Initialized world "${manifest.name}" (${manifest.id}) in ${targetDir} [mode=${mode}]`);
    }
    process.exit(0);
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli(process.argv).catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}

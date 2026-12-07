#!/usr/bin/env node
/**
 * Arcanea Worldkeeper Kit — SHA-256 Provenance Ledger & Sidecar Verifier
 * Zero external dependencies (Node 20+).
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TEXT_EXT = new Set([
  ".md", ".mdx", ".json", ".txt", ".yml", ".yaml", ".mjs", ".js", ".ts",
  ".tsx", ".jsx", ".css", ".html", ".csv", ".svg", ".canvas", ".sha256", ".py",
]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "__pycache__", "provenance", "tests"]);

export function isTextFile(filePath) {
  return TEXT_EXT.has(path.extname(filePath).toLowerCase());
}

export function sha256Bytes(bytes, textNormalized = false) {
  let buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (textNormalized) {
    buf = Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  }
  return createHash("sha256").update(buf).digest("hex");
}

export function sha256File(filePath) {
  const raw = fs.readFileSync(filePath);
  const textMode = isTextFile(filePath);
  return {
    sha256: sha256Bytes(raw, textMode),
    bytes: textMode ? Buffer.from(raw.toString("utf8").replace(/\r\n/g, "\n"), "utf8").length : raw.length,
    hashMode: textMode ? "utf8-lf" : "binary",
  };
}

function walkFiles(rootDir, rel = "") {
  const absDir = path.join(rootDir, rel);
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  const results = [];
  for (const ent of entries) {
    const nextRel = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      results.push(...walkFiles(rootDir, nextRel));
    } else if (ent.isFile()) {
      if (ent.name.endsWith(".provenance.json")) continue;
      results.push(nextRel);
    }
  }
  return results.sort();
}

export function createSidecar(filePath, { creator = "Creator", worldMode = "creator-owned", authorship = "human-authored", note = "", write = true } = {}) {
  const abs = path.resolve(filePath);
  const digest = sha256File(abs);
  const sidecar = {
    schemaVersion: "1.0.0",
    file: path.basename(abs),
    sha256: digest.sha256,
    bytes: digest.bytes,
    hashMode: digest.hashMode,
    creator,
    worldMode,
    authorship,
    note,
    recordedAt: new Date().toISOString(),
  };
  const sidecarPath = `${abs}.provenance.json`;
  if (write) {
    fs.writeFileSync(sidecarPath, JSON.stringify(sidecar, null, 2) + "\n", "utf8");
  }
  return { sidecarPath, sidecar };
}

export function verifySidecar(filePath, sidecarPath = `${path.resolve(filePath)}.provenance.json`) {
  const absFile = path.resolve(filePath);
  const absSidecar = path.resolve(sidecarPath);
  if (!fs.existsSync(absFile)) {
    return { valid: false, error: `Target file missing: ${absFile}` };
  }
  if (!fs.existsSync(absSidecar)) {
    return { valid: false, error: `Sidecar missing: ${absSidecar}` };
  }
  const sidecar = JSON.parse(fs.readFileSync(absSidecar, "utf8"));
  const current = sha256File(absFile);
  const match = current.sha256 === sidecar.sha256;
  return {
    valid: match,
    file: absFile,
    expected: sidecar.sha256,
    actual: current.sha256,
    error: match ? null : `SHA-256 mismatch for ${path.basename(absFile)}`,
  };
}

export function generateLedger(rootDir, { outPath = null, title = "Worldkeeper Provenance Ledger", creator = "Creator", worldMode = "creator-owned", includeDirs = null, writeSidecars = false } = {}) {
  const absRoot = path.resolve(rootDir);
  let relPaths = walkFiles(absRoot);
  if (Array.isArray(includeDirs) && includeDirs.length) {
    relPaths = relPaths.filter((p) => includeDirs.some((d) => p === d || p.startsWith(d.replace(/\/$/, "") + "/")));
  }

  const entries = [];
  for (const rel of relPaths) {
    const abs = path.join(absRoot, rel);
    const info = sha256File(abs);
    entries.push({
      path: rel,
      sha256: info.sha256,
      bytes: info.bytes,
      hashMode: info.hashMode,
    });
    if (writeSidecars && rel.endsWith(".md")) {
      createSidecar(abs, { creator, worldMode, write: true });
    }
  }

  const rootPayload = entries.map((e) => `${e.sha256}  ${e.path}`).join("\n");
  const rootHash = "sha256:" + createHash("sha256").update(rootPayload, "utf8").digest("hex");

  const ledger = {
    schemaVersion: "1.0.0",
    title,
    creator,
    worldMode,
    generatedAt: new Date().toISOString(),
    fileCount: entries.length,
    rootHash,
    entries,
  };

  if (outPath) {
    const absOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(ledger, null, 2) + "\n", "utf8");
  }

  return ledger;
}

export function verifyLedger(ledgerPath, rootDir = null) {
  const absLedger = path.resolve(ledgerPath);
  const ledger = JSON.parse(fs.readFileSync(absLedger, "utf8"));
  const baseDir = rootDir ? path.resolve(rootDir) : path.dirname(path.dirname(absLedger));

  const failures = [];
  let verifiedCount = 0;

  for (const entry of ledger.entries || []) {
    const absFile = path.join(baseDir, entry.path);
    if (!fs.existsSync(absFile)) {
      failures.push({ path: entry.path, reason: "missing" });
      continue;
    }
    const current = sha256File(absFile);
    if (current.sha256 !== entry.sha256) {
      failures.push({
        path: entry.path,
        reason: "hash-mismatch",
        expected: entry.sha256,
        actual: current.sha256,
      });
      continue;
    }
    verifiedCount++;
  }

  const rootPayload = (ledger.entries || []).map((e) => `${e.sha256}  ${e.path}`).join("\n");
  const recomputedRoot = "sha256:" + createHash("sha256").update(rootPayload, "utf8").digest("hex");
  const rootMatch = recomputedRoot === ledger.rootHash;
  if (!rootMatch) {
    failures.push({ path: "ROOT", reason: "root-hash-mismatch", expected: ledger.rootHash, actual: recomputedRoot });
  }

  return {
    valid: failures.length === 0 && rootMatch,
    ledgerPath: absLedger,
    baseDir,
    totalEntries: (ledger.entries || []).length,
    verifiedCount,
    rootMatch,
    failures,
  };
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`Arcanea Worldkeeper — Provenance Ledger & Sidecar Tool

Usage:
  node tools/provenance.mjs generate <dir> [--out provenance/ledger.json] [--sidecars] [--mode creator-owned|arcanea] [--creator "<Name>"]
  node tools/provenance.mjs verify <ledger.json> [--root <dir>]
  node tools/provenance.mjs sidecar <file> [--verify] [--creator "<Name>"]
`);
}

function runCli(argv) {
  const args = argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === "--help" || cmd === "-h") {
    printHelp();
    process.exit(0);
  }
  const getFlag = (flag, fallback = null) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
  };
  const hasFlag = (flag) => args.includes(flag);

  if (cmd === "generate") {
    const targetDir = path.resolve(args[1] || ".");
    const outPath = getFlag("--out", path.join(targetDir, "provenance/ledger.json"));
    const ledger = generateLedger(targetDir, {
      outPath,
      creator: getFlag("--creator", "Creator"),
      worldMode: getFlag("--mode", "creator-owned"),
      title: getFlag("--title", "Worldkeeper Provenance Ledger"),
      writeSidecars: hasFlag("--sidecars"),
    });
    console.log(`Generated provenance ledger (${ledger.fileCount} files)`);
    console.log(`Root hash: ${ledger.rootHash}`);
    console.log(`Output:    ${outPath}`);
    process.exit(0);
  }

  if (cmd === "verify") {
    const ledgerPath = path.resolve(args[1] || "provenance/ledger.json");
    const rootDir = getFlag("--root", null);
    const res = verifyLedger(ledgerPath, rootDir);
    console.log(`Verified ${res.verifiedCount}/${res.totalEntries} files | Root hash match: ${res.rootMatch ? "PASS" : "FAIL"}`);
    if (!res.valid) {
      for (const f of res.failures) {
        console.error(`  FAIL: ${f.path} (${f.reason})`);
      }
      process.exit(1);
    }
    process.exit(0);
  }

  if (cmd === "sidecar") {
    const filePath = path.resolve(args[1]);
    if (hasFlag("--verify")) {
      const res = verifySidecar(filePath);
      if (res.valid) {
        console.log(`Sidecar verified: ${path.basename(filePath)} (${res.actual})`);
        process.exit(0);
      } else {
        console.error(`Sidecar verification FAILED: ${res.error}`);
        process.exit(1);
      }
    } else {
      const res = createSidecar(filePath, {
        creator: getFlag("--creator", "Creator"),
        worldMode: getFlag("--mode", "creator-owned"),
      });
      console.log(`Created sidecar: ${res.sidecarPath} (${res.sidecar.sha256})`);
      process.exit(0);
    }
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli(process.argv);
}

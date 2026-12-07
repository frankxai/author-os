# License, Ownership, and Rights Boundary

> **Important Notice:** Editorial tooling — not legal advice. Nothing in this kit constitutes legal, tax, or copyright counsel. Consult qualified counsel for commercial publishing agreements or IP disputes.

---

## 1. What You Own (Creator-Owned World Mode)

When you use this kit in **Creator-Owned World Mode** (`--mode creator-owned` or a custom `--registry` JSON file):

- **100% Ownership:** You retain full copyright, commercial rights, sequel rights, and merchandising rights to every original character, setting, manuscript, quest, codebase, and asset you create.
- **Zero Royalties or Lock-In:** The bundled tools (`tools/arcanea-world.mjs`, `tools/lint.mjs`, `tools/disclose.mjs`, `tools/provenance.mjs`) run offline on your machine and generate standard SHA-256 receipts without phoning home or claiming any split on your original IP.
- **Strict Canon Separation:** Run `node tools/lint.mjs <your-file.md> --mode creator-owned` before release to confirm that zero Arcanea proper nouns (`Lumina`, `Nero`, `Lyssandria`, `Malachar`, `Shadowfen`, `Shinkami`, etc.) appear in your original work.

---

## 2. Kit Software and Template License

Upon valid purchase of the **Arcanea Worldkeeper Kit**:

- **Permitted Use:**
  - Install and run the CLI scripts, Obsidian templates, JSON schemas, and `web-starter/` components across unlimited personal or studio projects belonging to the purchasing seat/studio.
  - Modify `editions/`, `vault/`, and `web-starter/` files to build and ship your own commercial books, tabletop campaigns, visual novels, games, and companion websites.
- **Not Permitted:**
  - Reselling, redistributing, or republishing the raw `arcanea-worldkeeper-kit` archive, `canon/CANON_SNAPSHOT.md`, or template bundle as a competing worldbuilding kit or template pack.
  - Representing unofficial or third-party works as official canon-locked Arcanea releases without explicit written permission from Frank Riemer / Arcanea.

---

## 3. Arcanea Setting Reference Snapshot (`canon/`)

The files inside `canon/` (`CANON_SNAPSHOT.md`, `entity-registry.json`, `CHECKSUMS.sha256`) are provided as a **read-only reference snapshot** of the locked Arcanea cosmology:

- **Tier 1–4 Locked Lore** remains the intellectual property of Frank Riemer / Arcanea.
- You may use `canon/` for reference, personal tabletop campaigns, study, or explicitly authorized Arcanea community creations that follow `canon/CANON_SNAPSHOT.md` boundaries.
- Do not modify `canon/CANON_SNAPSHOT.md` or `canon/entity-registry.json` if you rely on `canon/CHECKSUMS.sha256` verification; copy and customize a separate `--registry <my-world.json>` file for your own worlds.

---

## 4. Platform AI Disclosure Responsibilities

The `tools/disclose.mjs` exporter formats structured checklists and submission summaries based on platform policies checked on **2026-12-07**:

- **Amazon KDP:** Distinguishes *AI-generated* content (must disclose) from *AI-assisted* editing/brainstorming (no disclosure required).
- **Steamworks:** Distinguishes *Pre-Generated* shipped assets from *Live-Generated* runtime AI (requires documented guardrails).
- **itch.io:** Uses a project-level Generative AI form (`Graphics`, `Sound`, `Text & Dialog`, `Code`) that drives automatic `AI Generated` / `No AI` discovery tags.

Platform policies change without notice, and you remain solely responsible for the accuracy of your store disclosures and copyright compliance when submitting to any storefront.

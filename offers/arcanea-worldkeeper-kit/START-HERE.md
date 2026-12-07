# Arcanea Worldkeeper Kit (`v1.0.0`)

Open your canon vault, check every lore claim against a locked registry, hash your world files locally, and export KDP, Steam, and itch.io AI-disclosure packets in one command.

Zero `npm install`. Runs offline on Node 20+ and any Markdown editor or Obsidian vault.

---

## Choose Your Path

| Path | Best For | Start File | Command to Verify |
|---|---|---|---|
| **1. Write a novel** | Series bibles, chapter drafts, continuity checks | `editions/series-bible/README.md` | `node tools/lint.mjs example-world/chapter-01.md` |
| **2. Run a tabletop campaign** | Session ledgers, faction resonance, quest arcs | `editions/campaign-ledger/README.md` | `node tools/lint.mjs editions/campaign-ledger/session-ledger-template.md` |
| **3. Ship a game or visual novel** | Quest trees, branching dialogue flags, Steam/itch.io disclosures | `editions/quest-kit/README.md` or `editions/vn-branch-kit/README.md` | `node tools/disclose.mjs --target all --out dist/disclosures` |

---

## Two World Modes (No Accidental Canon Bleed)

1. **Arcanea Canon Mode (`--mode arcanea`)**
   Checks drafts against `canon/entity-registry.json`, derived from the locked Tier 1–4 truths (Primordial Duality, Five Elements, Ten Gates, Extended Solfeggio Frequencies, Gods/Guardians, Godbeasts, Magic Ranks, Seven Wisdoms, Malachar, and the Seven Academy Houses).
   - Fixes the lint false-clear: prints `N claims checked, M unchecked` and flags invented Gates, mismatched frequencies, wrong God/Godbeast pairings, and treating `Luminor` as a species.

2. **Creator-Owned World Mode (`--mode creator-owned`)**
   Built for original commercial IPs. Keeps Arcanea canon names (`Lumina`, `Nero`, `Lyssandria`, `Malachar`, `Shinkami`, `Shadowfen`, etc.) strictly out of your manuscripts, campaigns, and games.
   - Run `node tools/lint.mjs path/to/your-chapter.md --mode creator-owned` to detect accidental canon bleed, or pass `--registry path/to/your-world-registry.json` to lint your own custom lore table.

---

## Five-Minute Quickstart

Run these commands from inside `offers/arcanea-worldkeeper-kit/`:

```bash
# 1. Lint the worked example chapter (tiered output + strict entity check)
node tools/lint.mjs example-world/chapter-01.md

# 2. Check the creator-owned sample for zero Arcanea canon bleed
node tools/lint.mjs example-world/creator-owned-sample/chapter-01.md --mode creator-owned

# 3. Validate and hash the example world with the bundled zero-dep runtime
node tools/arcanea-world.mjs validate example-world

# 4. Generate and verify SHA-256 provenance receipts
node tools/provenance.mjs verify provenance/ledger.json --root .

# 5. Export dated AI-disclosure packets for KDP, Steam, and itch.io
node tools/disclose.mjs --target all --world example-world --out dist/disclosures
```

---

## Why Use This Instead of Raw Markdown Folders?

Writers and indie studios usually keep world notes in loose Notion/Obsidian pages and copy-paste store disclosures from memory before launch. That invites **The Drift** — creative amnesia across sequels, contradictory magic rules, and rights fog at submission time.

| Capability | Loose Markdown / Notion Docs | Arcanea Worldkeeper Kit (`$69–$99`) |
|---|---|---|
| Lore consistency | Manual reading; invented entities slip past | Tiered linter (`N checked, M unchecked`) + strict registry |
| Original IP isolation | Easy to leave placeholder setting names behind | `--mode creator-owned` blocks canon bleed automatically |
| File integrity proof | None | Deterministic SHA-256 `contentHash` + `.provenance.json` sidecars |
| Storefront AI disclosures | Manual lookup across 3 store forms | One exporter for KDP, Steamworks, and itch.io (dated 2026-12-07) |
| Install footprint | SaaS lock-in or `node_modules` bloat | Plain Markdown, Obsidian `.canvas`, and zero-dep Node 20+ scripts |

---

## Kit Inventory

- `canon/` — Read-only `CANON_SNAPSHOT.md`, strict `entity-registry.json`, and `CHECKSUMS.sha256`
- `tools/arcanea-world.mjs` — Bundled `world-sdk` subset (`validate`, `hash`, `proof`, `init`)
- `tools/lint.mjs` — Tiered canon + creator-owned linter
- `tools/disclose.mjs` — KDP, Steam, and itch.io AI-disclosure exporter
- `tools/provenance.mjs` — SHA-256 ledger generator and sidecar verifier
- `editions/` — Four worked templates (`series-bible`, `campaign-ledger`, `quest-kit`, `vn-branch-kit`)
- `example-world/` — Complete worked chapter (`chapter-01.md`), `world.arcanea.json`, and creator-owned sample
- `vault/` — Obsidian-ready note templates and `worldkeeper-atlas.canvas`
- `web-starter/` — Self-contained Cinematic Web Starter (static HTML/CSS/JS atlas + Next.js component reference)

---

## Next Step

1. Read `example-world/chapter-01.md` alongside `canon/CANON_SNAPSHOT.md` to see how Gate resonance, rank discipline, and provenance sidecars work together.
2. Open `vault/` in Obsidian (or your editor of choice) and inspect `vault/worldkeeper-atlas.canvas`.
3. Run `node tools/arcanea-world.mjs init ./my-world --name "Your World" --mode creator-owned` when you are ready to build your own world folder.

> *Editorial tooling — not legal advice. See `LICENSE-and-rights.md` before publishing.*

# Visual Novel Branch Kit Edition

Structure branching dialogue scenes, deterministic state flags, and Steam/itch.io AI-disclosure mappings for narrative games.

## Files Included
- `branching-scene-template.md` — Worked branching scene using Creator-Owned World Mode (`--mode creator-owned`).
- `state-flags-schema.json` — Deterministic flag schema tracking choices, trust deltas, and ending eligibility.

## Commands
```bash
# Lint the creator-owned VN scene for zero Arcanea canon bleed
node tools/lint.mjs editions/vn-branch-kit/branching-scene-template.md --mode creator-owned

# Export Steam and itch.io disclosure drafts
node tools/disclose.mjs --target steam --title "Signal Over Salt" --preset human-authored --out dist/disclosures
node tools/disclose.mjs --target itch --title "Signal Over Salt" --preset human-authored --out dist/disclosures
```

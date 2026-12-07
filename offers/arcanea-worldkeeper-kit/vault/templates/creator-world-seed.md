---
type: world-seed
mode: creator-owned
visibility: public
---

# Original World Seed: {{world_name}}

- Character: {{protagonist}}
- Location: {{starting_location}}
- Faction: {{primary_faction}}

## Core Laws (Creator-Owned)

1. Name your magic or technology constraint and its exact cost.
2. Run `node tools/lint.mjs <this-file.md> --mode creator-owned` to confirm zero Arcanea canon bleed.
3. Export a `world.arcanea.json` manifest with `node tools/arcanea-world.mjs init`.

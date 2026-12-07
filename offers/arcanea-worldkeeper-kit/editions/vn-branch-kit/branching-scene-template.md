---
title: Scene 04 — The Harbor Telegraph (Creator-Owned Sample)
mode: creator-owned
sceneId: sc_harbor_telegraph_04
---

# Scene 04: The Harbor Telegraph

- Character: Operator Nori Halstead
- Character: Dockmaster Fenwick
- Location: Breakwater Relay Station 7
- Faction: Coastal Signal Union

## Dialogue Beat

> **Nori:** "The copper line from the outer buoy went dead at low tide. Either salt ate the splice, or someone cut the relay before the fog rolled in."

### Choice A — Inspect the splice log before accusing the watch
- **Requires Flag:** `trust_union >= 0`
- **Sets Flags:** `inspected_log = true`, `trust_union += 1`
- **Next Node:** `sc_harbor_telegraph_04a_ledger`

### Choice B — Seal the relay hatch and summon the harbor bell
- **Requires Flag:** `none`
- **Sets Flags:** `alarm_sounded = true`, `trust_union -= 1`
- **Next Node:** `sc_harbor_telegraph_04b_lockdown`

### Choice C — Patch the emergency brass wire yourself
- **Requires Flag:** `has_brass_coil == true`
- **Sets Flags:** `line_restored = true`, `morale += 2`
- **Next Node:** `sc_harbor_telegraph_04c_signal`

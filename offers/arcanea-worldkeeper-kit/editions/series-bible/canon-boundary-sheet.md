# Canon Boundary Sheet

Use this sheet before drafting Book 1 or onboarding a co-author.

## 1. Boundary Classification

| Layer | Examples | Who May Change It | Linter Behavior |
|---|---|---|---|
| **Tier 1–4 Locked Canon** | Lumina, Nero, Ten Gates, 174–1111 Hz, Magic Ranks, Seven Wisdoms, Malachar | Creator lock only (read-only in this kit) | Checked strictly by `tools/lint.mjs`; errors fail exit code 1 |
| **Book-Local Canon** | `Character: Sennah Vane`, `Location: Siltmere Cistern` | Series author | Reported as `unchecked` unless added to custom `--registry` |
| **Creator-Owned IP** | Original gods, magic systems, factions | Buyer / Studio | `--mode creator-owned` blocks Arcanea canon bleed |

## 2. Three Failure Modes This Sheet Prevents

1. **Frequency Drift:** Referring to the Foundation Gate as `285 Hz` in Book 2 when Book 1 established `174 Hz`.
2. **Rank Confusion:** Treating `Luminor` as a separate biological species rather than the 9–10 Gate rank.
3. **Rights Fog:** Leaving Arcanea proper nouns (`Shadowfen`, `Lyssandria`) inside an original commercial novel manuscript.

# Series Bible Edition

Build a multi-book story bible where magic rules, character ranks, and world laws stay consistent from Chapter 1 through Book 5.

## Files Included
- `series-bible-template.md` — Worked 3-book arc template with Gate/Rank progression and explicit Character Diamond fields.
- `canon-boundary-sheet.md` — Checklist separating locked setting truths, book-local facts, and creator-owned mode boundaries.

## Commands
```bash
# Lint your series bible in Arcanea mode
node tools/lint.mjs editions/series-bible/series-bible-template.md

# Or switch to creator-owned mode with your own registry
node tools/lint.mjs my-book/bible.md --mode creator-owned
```

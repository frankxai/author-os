![AuthorOS. A book in many hands. One author at the desk. A proofreader asks who unlocked the door.](docs/press.svg)

# AuthorOS

Write a book with an AI editorial team. Keep the manuscript, the evidence and the final say.

A good model can give you a terrific first draft. Three chapters later you change the ending. Which scenes now give too much away? Which beautiful sentence did the last rewrite quietly remove? AuthorOS gives each editor the same draft and lets you decide what survives.

[Run the desk](docs/ROOM.md) · [Meet the team](.codex/agents) · [Inspect the sample](templates/press) · [Prepare an edition](docs/PUBLICATION-PROGRAM.md)

## See one edit earn its place

> At midnight the foreman would unlock the door. Until then she had the entire pavement to herself.

The next chapter opens at eleven, with Nell already inside. A continuity editor spots the missing hour. A proofreader has found a typo in the same chapter. Both have the old draft.

```sh
git clone https://github.com/frankxai/author-os.git
cd author-os
node bin/desk-demo.js
```

Open **folio.html** in the printed folder. Compare **field.html** and **dusk.html**. Inspect **book.json** to see exactly what changed and why. The example runs locally with Node 18+ and scripted editorial choices. No model or account required.

> At twelve she heard the key turn. She waited for the foreman to leave before she started the press.

The first decision moves the clock. The desk refuses the old correction. A fresh review fixes the spelling and keeps the sound of the key. A writer might instead give Nell a key of her own. That choice changes the story. It belongs to you.

## Start your book

Open the checkout in **Codex** or **Google Antigravity**. Use a private workspace for your own material. Both workflows use the repository's [author-room](.agents/skills/author-room/SKILL.md) and [source-audit](.agents/skills/source-audit/SKILL.md) skills. Point the session at the linked files directly when skill discovery is unavailable.

**Codex** · Start a new session in the checkout. Try this with the sample first.

> Use $author-room. Spawn book_continuity and book_voice independently on templates/press/1.txt and 2.txt. Wait for both. Show the strongest objection to changing the opening and one proposed repair. Keep the original files untouched.

**Antigravity** · Open the same folder and give the editor this brief.

> Use author-room. Read templates/press in order. Give a fresh reader and a continuity editor separate passes using the instructions in .codex/agents/reader.toml and continuity.toml. Show their findings side by side. Prepare one proposal for my review. Stop before accepting it.

Codex has project agent definitions. In Antigravity use the role text in separate sessions or run sequentially. The CLI handles files and decisions. Your host runs the models. [Codex agents](https://developers.openai.com/codex/subagents/) · [Codex skills](https://developers.openai.com/codex/skills/) · [Antigravity skills](https://antigravity.google/docs/skills/)

**From a blank page** · Replace the material in brackets.

> Use author-room to turn [notes] into a short book for [one reader]. Give me two openings with different stakes, an ending worth earning and a chapter map. Mark what needs an interview or a source. Let me choose the opening before drafting chapter one. Save private work under private-books/.

## Choose the smallest team that helps

| Role | Assignment | What comes back |
|---|---|---|
| [Architect](.codex/agents/architect.toml) | Remove a scene in thought | The later payoff that breaks |
| [Drafter](.codex/agents/drafter.toml) | Write toward one irreversible choice | A scene and one line to defend |
| [Voice editor](.codex/agents/voice.toml) | Compare against the author's own samples | A change that preserves an individual voice |
| [Continuity editor](.codex/agents/continuity.toml) | Reconstruct who knows what when | Two passages in tension |
| [Source editor](.codex/agents/sources.toml) | Trace a claim to its original context | A locator, limitation and rights question |
| [First reader](.codex/agents/reader.toml) | Read without the outline | The line where curiosity became confusion |
| [Proofreader](.codex/agents/proof.toml) | Inspect copy and layout | Isolated fixes and untested surfaces |

For fiction start with [structure](skills/story-architect.md), [character](skills/character-psychologist.md) and a cold read. For nonfiction start with a claim the reader could reasonably reject. Bring the evidence. Save the [line edit](skills/line-editor.md) until the chapter earns its place.

## What the desk enforces

- **One current revision.** Every decision advances the whole book. Stale work requires another look.
- **An exact passage.** Missing and ambiguous quotes fail. A changed proposal needs a new review ticket.
- **A recoverable record.** The original chapters, accepted and rejected edits, editor names and reasons stay in one local JSON file.

The editor supplies identity and evidence. The software cannot establish truth, taste, consent or rights. Use [the review protocol and comparison test](docs/ROOM.md) to decide where another pass pays for itself.

## Production tools

Use [publication programs](docs/PUBLICATION-PROGRAM.md) for task budgets, selected chapter proofs and release checks. The desk makes private reading copies. It never uploads a book. See [publishing preparation](skills/publish.md) for conversion guidance.

The [optional semantic index](memory/memsearch-sqlite.py) uses Gemini embeddings. Keep private work local unless permission covers that service. Start with literal search.

Claude Code and Codex plugin manifests are generated from [plugin metadata](plugin/plugin.source.json) and skills/*.md. The two project skills and seven agent definitions above use the full checkout. Run `npm run build:plugin` after changing plugin sources, then `npm test` and `node scripts/build-plugin.mjs --check`.

[Architecture](docs/ARCHITECTURE.md) · [Ecosystem](docs/ECOSYSTEM.md) · [Arcanean AuthorOS](https://github.com/frankxai/arcanea-author) · [MIT license](LICENSE)

![Two passages from Sherlock Holmes side by side. In the first novel Watson is shot in the shoulder. In the second the wound is in his leg.](docs/author-studio.jpg)

# Arcanea Author Studio and AuthorOS

Write the book somebody presses on a friend. This is the room it gets made in: a continuity check that catches what tired eyes miss, editors who argue with the draft, and a record of the lines your readers carry away. Open source, runs in your browser, and the manuscript stays on your computer.

In *A Study in Scarlet* Watson is shot in the shoulder. In *The Sign of the Four* the wound is in his leg. The studio reads both novels, 86,333 words, and returns that one finding with both passages.

**[Open the studio](https://www.arcanea.ai/author-studio)**. It is free and needs no account. Choose a Word, text or Markdown file, or press **Try Sherlock Holmes**.

To run your own copy:

```sh
git clone https://github.com/frankxai/author-os.git
cd author-os
npx serve studio
```

**What you get**

- **A continuity check** for deaths, wounds, looks, lost places and misspelled names. [How we test it, including what it misses](evals/README.md).
- **Word in, Word out.** Open one file or a whole series, one file per book. **Save as Word** returns a manuscript with a comment on every passage a finding points at. Chapters and italics come along. Bold, footnotes and other formatting stay in your original.
- **Editors on your terms.** Call in a cold reader, a continuity editor or a line editor and accept or decline each note. You choose whether they may only ask, suggest small edits or offer drafts. The reading is done by an AI you already use: Claude, ChatGPT, Gemini or a local model.
- **A world page for readers.** One HTML file with a map of people and places. Readers set how far they have read, and facts you hold back are left out of the file.
- **A record of the work.** Every edit and decision, plus plain guidance on what Amazon asks you to declare.

**Start from an idea.** Choose **I have an idea**. You make six decisions about chapter one, in your own words or from three choices offered for each. Then you write the chapter, or your AI drafts it from your decisions. A second reading finds the weak lines, and **Make the e-book** gives it a cover and saves an EPUB you can send to a friend. Your idea and your decisions stay in the book's record.

**Connect Claude Code, Codex or another MCP client.** Press **Record**, then **Save the book file** in the studio, and add the server:

```sh
claude mcp add my-book -- node /path/to/author-os/bin/author.js mcp /path/to/my-book.book.json
```

The AI can read chapters, check continuity and leave notes. It has no tool that changes the manuscript or accepts a note. In Chrome or Edge, **Open a linked book file** shows those notes while you write.

[Meet the editorial team](.codex/agents) · [Command-line desk](docs/ROOM.md) · [Prepare an edition](docs/PUBLICATION-PROGRAM.md)

## Run a whole book

From the first conversation to the readers who pass it on. `book next` always gives one next step.

Decide who writes it before anyone writes. In the **house lane** you set the brief, direct the drafts and approve the exact version that ships. AI drafts and edits, and you declare that to Amazon. In the **author lane** you write every sentence, and AI may only ask, attack, mark and check. The choice is part of the book's first hash, so it cannot be switched later.

```bash
node bin/author.js book start private-books/bread --title "Bread" --lane house --editor "Ana"
node bin/author.js book next private-books/bread     # where it is, what blocks it, the one next step
node bin/author.js book claims private-books/bread --open
node bin/author.js book lines private-books/bread    # marks and questions on the prose, never words
node bin/author.js book sources private-books/bread  # what each source carries, measured or estimated, and who profits
node bin/author.js book build private-books/bread bread.epub
node bin/author.js book loved private-books/bread "Rosa" "The bread was still warm when they came back."
node bin/author.js book readers private-books/bread  # where they stop, what they carry away, who passes it on
```

`book next` reads the text and the record; nobody types a status. A line that announces its insight ("This changes everything") keeps the edit open until it is rewritten or you keep it with a reason. A release needs every number, study, quotation, citation, private scene and licence question settled, a note of how the cover, pictures and translation were made, and your sign-off on that exact version. In the author lane it also needs twelve outside readers. [How to run a book](skills/run-book.md) has both paths. In Claude Code a guard refuses AI edits to an author-lane manuscript and asks you before a decision is recorded in your name. It checks file edits exactly and shell commands by reading them, so it stops the usual routes, not a determined one.

For a novel add `--fiction`: dialogue and invented facts need no source, but epigraphs, notes and permissions do, and continuity is checked again after every change.

The claim scan finds what needs a source. It cannot say what is true, and it misses history, biography and arithmetic between sentences.

The finished EPUB is built for screen readers too: ordered headings, linked notes, real tables and described pictures.

## Review one edit on the command line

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
| [Interviewer](.codex/agents/interviewer.toml) | Ask, never write | The author's own words and what is still unanswered |
| [Skeptic](.codex/agents/skeptic.toml) | Attack the argument | The objection the book never answers |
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

Claude Code and Codex plugin manifests are generated from [plugin metadata](plugin/plugin.source.json) and skills/*.md. The nine agent definitions above are also generated as read-only Claude Code agents in `.claude/agents` and the plugin. The two project skills use the full checkout. Run `npm run build:plugin` after changing plugin sources or .codex/agents, then `npm test` and `node scripts/build-plugin.mjs --check`.

[Architecture](docs/ARCHITECTURE.md) · [Ecosystem](docs/ECOSYSTEM.md) · [Arcanean AuthorOS](https://github.com/frankxai/arcanea-author) · [MIT license](LICENSE)

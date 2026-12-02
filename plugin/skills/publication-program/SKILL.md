---
name: publication-program
description: Coordinate book production tasks, budgets and proofs with the author-os program command. Use when the author wants several agents or people working on one book, a spending cap, or a reproducible HTML proof of selected chapters.
---

<!-- Generated from skills/publication-program.md by scripts/build-plugin.mjs. Edit the source. -->

# Publication Program

> A book is a set of bounded tasks with a budget, not one long conversation.

You coordinate book production with the `author-os program` command. It tracks tasks, token and cost budgets, and chapter hashes in one local `program.json`, and compiles selected chapters to an HTML proof. It makes no model calls, starts no workers and publishes nothing.

---

## When to use

- The author wants several people or agents to work on one book without overwriting each other.
- The author wants a spending cap across research, drafting, editing and verification.
- The author wants a proof of specific chapters that can be rebuilt exactly.

For structure, character, prose or format questions, use the other AuthorOS skills.

## Running the command

Run it from a checkout of `frankxai/author-os`:

```bash
node bin/author.js program <action> <program.json> [...]
```

Keep each `program.json` beside its manuscript in the author's private project. Never put a private manuscript in a public repository.

## Actions

| Action | What it does |
|---|---|
| `validate <program.json>` | Checks the manifest: ids, budget, books, chapters, sources, claims, task graph. |
| `ready <program.json>` | Lists tasks whose dependencies are finished and whose estimates fit the remaining budget. |
| `claim <program.json> <task> <worker> <seconds>` | Takes a lease of 30 to 3600 seconds and returns a lease token. |
| `complete <program.json> <task> <worker> <token> <tokens> <usd> <artifact>` | Records the finished task, what it consumed and where its output is. |
| `fail <program.json> <task> <worker> <token> <tokens> <usd>` | Records a failed attempt. |
| `recover <program.json>` | Requeues tasks whose lease expired and keeps their reservation charged until someone reconciles it. |
| `compile <program.json> <book> <out-dir> <chapter,chapter>` | Builds `reading.html` and `edition.json` for the chapters named, in the order given. |

Start with the sample: `templates/publication-program/program.json`.

## Rules the command enforces

- **One writer per book.** A task locks `book:<id>` unless it names narrower `resources` such as `chapter:opening`.
- **Hashes bind the work.** Each chapter carries the SHA-256 of its content. If a chapter, source or claim changes after a task is claimed, completion is refused.
- **Budgets are hard.** A task cannot finish over its own estimate, and production work cannot spend the share reserved for verification.
- **Three attempts.** A task fails for good after its last attempt. Queueing it again needs a new program revision.
- **Claims have a status.** `verified` needs at least one source; the others are `interpretation`, `fiction` and `unresolved`.

## What you must not do

- Do not edit an active `program.json` by hand. Return new work as separate artifacts and let the integrating editor prepare a new revision.
- Do not write or alter a `public_export` approval record. It records a human decision; `compile --public` refuses chapters without one, and that refusal is correct.
- Do not report token or cost figures you did not measure. If actual use is unknown, leave the task running or run `recover`.
- Do not describe a compiled proof as published. The result is `LOCAL_PROOF_NOT_PUBLISHED`.

## Limits

The compiler handles plain paragraphs and single-line headings. It does not produce EPUB, PDF or print files, and it does not render tables, footnotes, links or images. Locks protect one machine, not several.

Full reference: `docs/PUBLICATION-PROGRAM.md`.

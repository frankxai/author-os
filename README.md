# AuthorOS

Keep a single accepted manuscript while several editors work on it. Review a proposed change in context, preserve disagreements about the story and take your text back to your own tools.

**Local preview · [issue #2](https://github.com/frankxai/author-os/issues/2).** Use this checkout. The package version on disk is not a release of these features. No account, external model or hosted database is required for the sample.

## Take a second reading

With Node 18 or later, from a clean checkout, build the offline site into a new directory.

```sh
npm run studio -- ../authoros-preview
```

Open **../authoros-preview/index.html** in a browser. Choose **Try the sample manuscript**. The editor also runs on its own as **editor.html**. On a phone, choose **Review**.

1. In *The Bell Register*, compare the first two proposals. Both address the same line. Read the third proposal against the missing clapper and the fourth against Nell’s belief.
2. Return to the first proposal and approve it. The competing proposal is now stale. **History → Undo last revision** restores the earlier words under a new revision. The original suggestions stay stale.
3. Import a copy of your own UTF-8 text or Markdown. Use a single title line starting with `# ` and chapter headings starting with `## `. In **Canon**, evaluate the suggested excerpts or select your own evidence. The first twelve candidate matches use English keywords. You decide the scope and value.
4. Save **Export → Save private project** before closing. Reopen this JSON via **Import**. It contains previous drafts, secrets, notes and proposals. Export **Manuscript** separately for text only. Keep both files private until reviewed.

The sample edits are prewritten. In your own book select a unique passage and use **Review → New proposal**, or edit directly and approve the revision. Notes in People and Timeline travel with the project but remain outside the canon history. Browser tabs do not synchronize. Save manually and keep backups. Word comments and tracked changes do not import.

## Choose only the parts you need

| Component | Starting point |
| --- | --- |
| Core | [Canon and revision engine](bin/canon.js) and [authority contract](docs/CANON.md). Optional Python 3 and SQLite adapter for competing local writers. |
| Studio | [Interface source](studio/) and [offline builder](scripts/build-studio.mjs). No external scripts or fonts. |
| Skills | [Two small exercises](templates/specialists/) and [existing full command sources](skills/). Use selected instructions with only authorized excerpts. |
| Forge | [JavaScript example](templates/canon/example.mjs), [read-only stdio bridge](bin/canon-mcp.js) and [API notes](docs/CANON.md). No model approval tool. |
| Proofs | [Reader proof instructions and exact demo](docs/REVIEW.md) and [existing publication programs](docs/PUBLICATION-PROGRAM.md). |
| Evaluation | [Blinded literary comparison](docs/LITERARY-LAB.md). Tests establish engineering behavior. Human readers and the author assess the writing. |

Professional methodology and dedicated Private environments are separate product proposals. The open workflow has no dependency on either. Keep your own editor, storage, agents and project rights. The [MIT license](LICENSE) covers this code. See [publishing notes](LEGAL.md) and the [renderer notices](packages/core/vendor/UPSTREAM.md).

## Maintainers

```sh
npm test
node scripts/build-plugin.mjs --check
node bin/author.js --help
```

Tests require Node and Python 3 with sqlite3. No install step is needed for the command-line suite. After editing a top-level skill or its descriptor in `plugin/plugin.source.json`, run `npm run build:plugin`. Claude and Codex manifests are generated together. A manifest check does not exercise a live client. The nested ambition skill is repository guidance outside the command generator.

The optional [semantic index](memory/memsearch-sqlite.py) uses a separate Gemini connection and may transmit excerpts or incur costs. It deduplicates content by hash. Changed and deleted text can remain searchable. Keep it separate from the authoritative revision. Neither this demo nor the tests request embeddings.

[Earlier project vision and workflow notes](https://github.com/frankxai/author-os/blob/2935d4f102ba807391179f8fbb08904e54241d60/README.md) include experimental and planned integrations. For this preview, follow the runnable scope above. Contributions should include a synthetic case, expected result and at least one failure that must be refused. Never include a private manuscript.

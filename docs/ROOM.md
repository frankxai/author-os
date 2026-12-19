# From rough pages to a reading copy

Use Node 18 or newer in a repository checkout. The desk runs offline. Model sessions follow the host's data settings. For private books, use a private checkout and local files you have permission to share with that host. Git ignore only helps prevent accidental commits.

## Start with the sample

Run these commands from the root, in order. Change the directory name for a second book. Supply plain text chapters in reading order. The ledger contains the complete manuscript and all prior edits.

```sh
mkdir -p private-books/press
cd private-books/press
desk() { node ../../bin/author.js desk "$@"; }
desk init book.json "The spaces between words" ../../templates/press/1.txt ../../templates/press/2.txt
desk show book.json
```

Ask a reviewer to return a proposal like this. Save as copy.json. Replace BASE with the full revision from show, only after reading that revision.

```json
{
  "base": "BASE",
  "chapter": 2,
  "agent": "book_proof",
  "before": "his pokcet",
  "after": "his pocket",
  "reason": "Two letters transposed",
  "reference": "Chapter 2, paragraph 2"
}
```

```sh
desk check book.json copy.json
```

Read the exact change. For an approved correction, substitute the returned ticket and the actual editor's name below. To decline, use reject with the reason instead. Neither action can be undone by rerunning it. A reversal is a fresh proposal.

```sh
desk accept book.json copy.json TICKET "Editor name" "Checked against the folded sheet passage"
desk proof book.json reading.html folio
desk export book.json chapter-02.txt 2
```

The check binds every proposal field to the ticket. Both acceptance and rejection advance the entire book revision. A second editor must reread the affected context even for a spelling fix. This conservative policy costs review time across unrelated chapters. Track that cost. Do not use global replace. Add surrounding text to disambiguate a quote. Use an empty after string for cuts. To add prose include the anchor in both fields.

One local writer, one ledger. The CLI uses an exclusive lock and same-directory rename. Keep backups. Investigate a leftover lock before removing it. Avoid shared sync folders or simultaneous manual edits. Hashes catch accidental changes. They cannot authenticate a person, enforce rights, or prevent a privileged rewrite. The author reviews evidence and canon. A clean check establishes only that the edit fits.

## Design the proof for its reader

| Treatment | Best use | Review question |
|---|---|---|
| folio | Warm paper, serif, brick red. Literary fiction. | Does a long paragraph need air or does its pressure serve the scene? |
| field | Cool white, green, sans. Practical guides. | Can a reader locate the example while doing the exercise? |
| dusk | Graphite, ivory, gold. Evening screen reading. | Is a scene break legible at low brightness? |

Open the local HTML in a browser. Check a narrow phone, enlarged text, chapter links and print preview. Proofs contain the entire current text as escaped plain text. Markdown is literal. For a selected edition use exported chapters with the [publication program](PUBLICATION-PROGRAM.md). Preserve source records and renew approvals for changed text.

## Does the process pay for itself?

Preselect six independent passages. Freeze model, source, brief, workspace context and budget. Give both arms the same free draft. Compare a free revision against a free revision plus only the relevant reviewers. Include a chronology trap, a voice choice, an unsupported claim and a deliberately redundant setup with a later payoff. In both arms introduce the same late author correction and outdated copy edit.

Record identical metrics per run. Count overwritten decisions, unresolved contradictions, unsupported additions, preserved lines and recovered typo fixes. Log human minutes, calls, tokens and actual cost separately. Rotate anonymous reading order across independent human readers. Ask which version they would keep and which line they missed. Report ties, disagreements and order effects. Keep the workflow only where it reduces consequential errors or review time without losing reader preference. Do not infer a general literary advantage from a mechanical regression test.

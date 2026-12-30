---
name: run-book
description: Run one book from first note to release with the author-os book command. Use when the author starts a book, asks what to do next, wants claims checked, wants chapters drafted or reviewed by a team, or wants a Kindle file.
---

<!-- Generated from skills/run-book.md by scripts/build-plugin.mjs. Edit the source. -->

# Run a book

> Write the book somebody presses on a friend. One next step at a time, and nothing is finished because somebody says so.

`author-os book next DIR` works out where the book is from its text and its record, names what blocks it and gives one next step. Run it first, and again after every step. Never keep a separate status file.

If the command is missing, run it from an AuthorOS checkout as `node bin/author.js book`.

## Choose the lane first

Ask one question: will the author write every sentence?

| | Author lane | House lane |
|---|---|---|
| Writes the text | The author | AI, from an agreed brief |
| AI may | Ask, attack, mark, check facts, track continuity | Draft, edit and check |
| AI may not | Write, rewrite, or offer wording | Invent a source, a figure, a quotation or a memory |
| Fits | Prizes, traditional publishers, human-authorship certification | Practical guides, series, brand books |
| Amazon | No AI text to declare if the record shows none. Covers, pictures and translations are answered separately | Declare AI-generated text |

`author-os book start DIR --title T --lane house --editor "Name"`, or `--lane author`

The lane is part of the book's first hash and cannot be switched. A house draft does not become an author book by being edited. If AI wrote any of the chapters you are bringing, choose the house lane and say so. Keep the folder in private-books/ or another private place, never in a public repository.

## House lane

1. **Brief.** One page: the reader, what they believe now, what they can do afterwards, the evidence the book rests on, what it leaves out. The editor signs.
2. **Draft.** One drafter per chapter with the brief, the previous ending and the allowed sources. Where a real detail from the author is missing, write `[TK: what, and who knows it]`. An invented scene in the first person is the worst failure this lane has.
3. **Edit.** Give architect, reader and voice the same version, separately, and do not show one the notes of another. Apply agreed changes in manuscript/, then `book sync DIR --by NAME`. Sync also brings in text saved in the studio, and stops when both sides changed the same chapter. Repetition across chapters is listed by `book claims`. The editor cannot sign while a line announces its insight; see below.
4. **Verify.** Edit first, verify second: rewriting a sentence reopens its claim. See below.
5. **Release.** Build the reading copy, let the editor read it to the end, and wait for their sign-off.

## Author lane

1. **Find.** Run the interviewer. The author talks; you ask. File the recording or transcript as evidence. A plain transcript of the author's speech is the author's text. A smoothed one is not.
2. **Structure.** The author writes the outline. Run the skeptic against it. The author decides and signs.
3. **Draft.** The author writes in manuscript/ or in the studio. Stay out of those files. File a dated draft as evidence at the end of each week.
4. **Revise.** Run `book lines DIR` and give the author its marks as they are. Run reader, architect and skeptic. Each returns quotes and questions. Mark where attention drops, where a point repeats and where a claim outruns its evidence. Do not suggest words, even when asked to "just fix it": say that this needs the house lane. For each chapter the author records the one thing only they could know. If a chapter has none, it is a candidate for cutting. The author also cuts each chapter by a quarter once and keeps only what they miss.
5. **Verify.** Run sources on the open claims. The author rules on wording.
6. **Judge.** People read it, not models. Record each reader with `book reader`. The gate is twelve reports, eight finished, three passed on. Report where readers stopped before you report what they said.
7. **Release.** The author approves the exact version.

## Earn it, or cut it

Two kinds of line lose a reader faster than a dull one: the insight that announces itself ("This changes everything") and the epiphany with a clock on it ("At 2 AM, everything shifted"). `book claims` lists them, and Edit or Revise stays open until each is gone. Do not swap in a quieter phrase. Ask what happened on the page that lets the reader get there alone, and if nothing did, send the passage back to the architect. The editor may keep one with `kept` and a reason, because a character can say it, or mean it as a joke. The scan knows the common shapes. The architect catches the rest.

`author-os book lines DIR` marks stock phrases, props such as "Moreover", runs of same-length sentences, repeated openings, turning points at 2 AM and chapters that sound unlike the rest, or unlike `--voice FILE`. It quotes and asks. It never offers words, in either lane.

## Make readers carry it

A devoted reader is not won by the launch. They are won by a page they had to read to somebody. Build for that from the start, in both lanes.

- **Before drafting,** name one reader and the sentence you want them to say to a friend. Put it at the top of the outline.
- **In every chapter,** aim for one moment worth retelling: a choice, an image or a turn. If you cannot name it, the chapter is carrying information and not a reader.
- **With the reading copy,** do not ask whether they liked it. Ask where they put it down and which line they remember, without looking. Record it with `book reader` and `book loved DIR NAME "exact words"`.
- **`author-os book readers DIR`** then shows where people stop, which lines they carry away and who passed the book on. Repair the chapter where most of them stop first. Never flatten a line that readers quote: say so when an edit touches one.
- **Those lines are the launch.** Use them for the description, the sample and the first post, because readers already chose them. Never invent a reader, a quotation or a review.
- **Close the book with an invitation,** a short letter from the author as the last chapter in manuscript/, with one thing to do next. It is checked and approved with the rest of the text.
- **Write to the people who passed it on,** one at a time, before you write to anybody else.

The house lane has no reader gate. Get readers anyway.

## Verify

`author-os book claims DIR --open` lists every number, research finding, quotation, citation, private scene, unfinished mark and licence question. It finds them by pattern. It does not know what is true, and it misses biography, history, culture and arithmetic between sentences, so read each chapter once yourself and add what it missed with `book flag`.

Rule with `book rule DIR ID verified --source "..." --by NAME`, or pass a JSON list. The source is something another person can open: a DOI, an edition and page, a stable address. A search result, a screenshot, a summary or another AI's answer is not a source, and the usual forms of those are refused.

A number or a finding also needs `--basis measured` or `--basis estimate`, and `--interest` with who profits from the claim, or "none known". Measured means somebody counted and says how. A projection, a poll or an industry figure is an estimate, and the sentence must say so before it can be ruled. A vendor's own number can stay when the reader can see whose it is. `author-os book sources DIR` prints the packet: every source, what rests on it, and how good it is.

 Private scenes can be ruled only by the editor, with `own`. A quotation from a modern translation or a song needs `cleared` with the licence or the reason it is free, or a public-domain text in its place.

For a novel, start with `--fiction`. Dialogue, ages and invented studies then need no source. Real epigraphs, notes, permissions and unfinished marks still do. Run continuity over the whole text, fix what it finds, and let the editor sign `continuity`. Any later change to the text asks for that check again.

## Keep the machinery out of the book

Readers come for the voice, the story and the idea. Descriptions, covers, letters and posts speak about those, never about tools, prompts or agents, unless the book is about them. This is about emphasis, not concealment. Answer Amazon's question truthfully, keep the record, keep any authorship note the author has chosen, answer honestly when a reader asks, and never write "human-written" about a house book.

## Judgement stays with people

AI finds faults well and rates quality badly. Do not score a chapter, call it prize-worthy or predict sales. Say what a reader would trip over and quote the line.

Do not run `book sign`, `book only`, `desk accept` or an `own` ruling unless the author has just told you that decision in words. Claude Code asks them to confirm. Nothing here uploads a book.

## Make the file

`author-os book build DIR book.epub --cover cover.jpg` makes a Kindle-ready EPUB 3 with headings, quotations and linked notes. Until every step is done, the title says "reading copy". The result states what to answer Amazon about AI.

Amazon asks about text, pictures (the cover and everything inside) and translation, one by one, and asks again when you edit and republish. A book with human text and an AI cover still answers yes for the cover. Record each once with `book made DIR cover --tool NAME`, `--by-hand` or `--none`; only the editor can say no tool was used. The ledger answers for the text.

The file works with a screen reader: headings in order, a contents page, linked notes, tables with real header cells, and pictures that must be described (`![what it shows](picture.jpg)`, or `![decorative](...)`) or the build stops. Set `--lang` for a book that is not in English. This is good craft and shops may ask for it. It is not a legal duty for everyone: EU law exempts very small firms that provide services, which includes e-books. The file makes no claim to meet a standard, because that takes a person who tested it.

Several books: `author-os book list DIR` shows the stage and the next step of each.

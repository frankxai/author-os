# How the continuity check is tested

Two questions matter: does it find real mistakes, and does it leave a clean book alone?

| Test | First run on unseen text | Current version |
|---|---|---|
| Mistakes hidden in finished novels | 6 of 8 found | 63 of 72 found |
| False alarms in untouched novels | 1 in 119,192 words | 3 in about 511,000 words |
| Short stories with planted mistakes | 6 of 6 found, 0 false alarms (12 stories kept back) | 11 of 11 found, 0 false alarms (25 stories) |
| Sherlock Holmes, first two novels | | 1 finding, the famous one, and nothing else |

The current version was improved after we saw the first results, so read the first column as the honest measure of new text. We wrote the checker and the tests. The weakest part is deaths told in indirect or old-fashioned language.

| Hidden in | Deaths | Appearance | Spelling |
|---|---|---|---|
| The Wonderful Wizard of Oz | 6 of 6 | 6 of 6 | 4 of 4 |
| The King of Elfland's Daughter | 6 of 6 | 6 of 6 | 5 of 5 |
| Dracula | 6 of 6 | 6 of 6 | 4 of 5 |
| The Wood Beyond the World | 1 of 3 | 3 of 3 | 2 of 2 |
| Robinson Crusoe | 0 of 5 | 5 of 5 | 3 of 4 |

*Phantastes* has too few recurring names for this test. Until 23 December 2026 this page showed 39 of 41, which left out *Dracula* and *Robinson Crusoe*.

## Run it

```sh
node evals/run.mjs all                 # the short stories
node evals/novels.mjs your-book.txt    # false alarms in a finished book
node evals/hidden.mjs your-book.txt    # hide mistakes in a finished book, then look for them
node evals/samples.mjs                 # the built-in books: exact quotations and the Holmes finding
```

The novels are public-domain texts from [Project Gutenberg](https://www.gutenberg.org): *The Wonderful Wizard of Oz* (55), *The King of Elfland's Daughter*, *Phantastes*, *The Wood Beyond the World*, *Dracula* (345) and *Robinson Crusoe* (521). They are not stored here. `node evals/build-samples.mjs DIR` rebuilds `studio/samples` from *A Study in Scarlet* (244), *The Sign of the Four* (2097) and *Oz*.

## The path from an idea to a first chapter

Tested on 23 December 2026 with two ideas. The same model wrote each chapter three ways: from the studio's six decisions, from the same decisions as one scene brief in the shape Novelcrafter's public guide describes, and from the bare idea. A model from another company read them in pairs without names, each pair in both orders.

| Compared with | Pairs the studio won | Average score, studio | Average score, other |
| --- | --- | --- | --- |
| Scene brief with the same decisions | 2 of 4 | 8.6 | 8.35 |
| The bare idea | 2 of 4 | 8.5 | 8.35 |

This is a tie. The chapter shown first won all eight times, so the judge could not tell them apart. With a strong model the path does not make better sentences. What it adds is an author who chose what happens, a record of those choices, an editing pass and a finished book.

On the opening lines alone, the judge scored the studio's 8 and the fantasy sample printed on Sudowrite's website 4, in both orders. That sample is two short passages from the same story, and we do not know its age or its instructions. We have not run either product with an account, and no human reader has judged these chapters.

The phrase check raises 10 lines in seven novels from before 1925, about 611,000 words. It has not been measured on a large set of AI chapters.

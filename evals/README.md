# How the continuity check is tested

Two questions matter: does it find real mistakes, and does it leave a clean book alone?

| Test | First run on unseen text | Current version |
|---|---|---|
| Mistakes hidden in finished novels | 6 of 8 found | 39 of 41 found |
| False alarms in untouched novels | 1 in 119,192 words | 3 in about 511,000 words |
| Short stories with planted mistakes | 6 of 6 found, 0 false alarms (12 stories kept back) | 11 of 11 found, 0 false alarms (25 stories) |
| Sherlock Holmes, first two novels | | 1 finding, the famous one, and nothing else |

The current version was improved after we saw the first results, so read the first column as the honest measure of new text. We wrote the checker and the tests. The weakest part is deaths told in indirect or old-fashioned language.

## Run it

```sh
node evals/run.mjs all                 # the short stories
node evals/novels.mjs your-book.txt    # false alarms in a finished book
node evals/hidden.mjs your-book.txt    # hide mistakes in a finished book, then look for them
node evals/samples.mjs                 # the built-in books: exact quotations and the Holmes finding
```

The novels are public-domain texts from [Project Gutenberg](https://www.gutenberg.org): *The Wonderful Wizard of Oz* (55), *The King of Elfland's Daughter*, *Phantastes*, *The Wood Beyond the World*, *Dracula* (345) and *Robinson Crusoe* (521). They are not stored here. `node evals/build-samples.mjs DIR` rebuilds `studio/samples` from *A Study in Scarlet* (244), *The Sign of the Four* (2097) and *Oz*.

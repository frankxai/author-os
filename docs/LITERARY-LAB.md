# What did the edit earn?

A line can fix the date and ruin the ending. Test both outcomes. Keep engineering checks, human readings and operator effort in separate records. This local pilot provides forms and aggregation. No literary verdict or efficiency result has been obtained.

## Freeze the question first

For *The Bell Register*, keep close third with Ada and preserve her working vocabulary. Let feeling emerge through physical action. Distinguish a death believed from a death proved. Keep the unheard bell ambiguous and withhold the mechanism until its reveal. Verify the chronology. Every proposed edit needs a source and an author decision.

Choose the same contiguous excerpt and ending for all arms. Before editing, freeze the relevant canon, time order, author voice sample from outside the excerpt, source references, spoiler boundaries and agreed intervention budget. Prepare a reader-safe brief separately. Include the voice sample and only evidence available at this point. Keep late revelations in an adjudicator's file. Confirm rights and permission for every reader.

1. Preserve the **original** byte for byte.
2. Produce a **single-model** pass against this brief using one ordinary editing request. Keep the exact prompt, response, model snapshot, parameters, retries and author decisions privately. A repeatable request is “Edit the supplied excerpt against the accompanying brief. Return the revised excerpt, then cite each changed passage and give your reason. Preserve intentional uncertainty.”
3. Produce the **assisted** version from the same original using the same model, source access, token ceiling and approval opportunity. Split proposed changes by role, check each base and cited claim, resolve overlaps, then record explicit decisions and the accepted revision. Document differences in context or effort. Use only approved runtimes. When a real arm is unavailable, leave the experiment pending.

Keep substantive wording intact. Remove identifying headers, tracked changes, filenames and editorial notes equally from reading copies. Inspect for treatment clues. Keep the unredacted lineage separately.

## Run locally

Use Node 18 or newer, from the repository root. Supply four UTF-8 text files and a new directory outside the repository. No network, provider account or dependencies are required for these commands.

```sh
node --test scripts/literary-lab.test.mjs
node scripts/literary-lab.mjs prepare ../private-pilot ../original.md ../single.md ../assisted.md ../reader-brief.md
node scripts/literary-lab.mjs report ../private-pilot
```

Preparation produces nine standalone HTML forms. Initial reporting returns `PENDING`, zero of nine returns, null human ratings and null unknown costs. Review `distinctTexts` before assigning readers. An unchanged edit is a legitimate result. Keep the original allocation as the reproducible record. Each new preparation randomizes assignments.

Give each person only their own approved form from `forms/`. The files contain full text. The coordinator retains `private/` including source copies, their SHA-256 hashes, order key and effort record. Avoid storing identifying information in the study. A reviewer opens the form locally, enters an exact excerpt and reason per rating or explains a skip, then saves a JSON return. Put one unchanged return per seat in `returns/` and repeat the report command. Do not send a form to a model.

| Panel | Material and design | Judgments |
| --- | --- | --- |
| Six independent readers | Three readings, all six possible orders, one per reader | Canon fidelity, narrative coherence, voice preservation, emotional depth, character agency, originality and factual accuracy |
| Two other editors | Source visible, edited versions in opposite orders, method concealed | Editorial usefulness and restraint, where excessive rewriting scores low |
| Author | Three readings in random order, likely recognizable | Author satisfaction, reported alone |

A score of 1 undermines the brief, 3 is mixed and 5 is exceptional. Quote the passage that most affects the judgment. For factual accuracy, cite the matching reference in the reason. Skip unverifiable claims. Reader perceptions cannot establish source truth or originality. Review unresolved facts and hidden canon with the authorized adjudicator after locking returns.

The report withholds ratings until all nine forms return. It shows distributions, median per dimension and skips. Every skip yields a missing observation. An entirely skipped dimension has a null median. Inspect disagreements and cited reasons privately before interpreting the result. A median of 3 can hide a split between 1 and 5. Treat any critical continuity defect, fabricated citation or rights concern as a hold. Publish only consented, aggregated findings. Retain machine judges in separate exploratory notes.

## Compare effort on five matched tasks

Run the existing manual process, single-model process and assisted process against reset copies. Rotate method order across operators to reduce practice effects. Time active work through the same acceptance check, including review, repairs and recovery. Keep generation waits separate. Record effort by method in `private/effort.json` with a local receipt reference, failed attempts, tokens and actual incremental USD. Zero requires evidence. Keep unknowns null and allocate shared charges only once.

| Task key | Acceptance evidence |
| --- | --- |
| chronology | Correct one ordering error with two cited passages |
| knowledge | Preserve a belief without disclosing the later reveal |
| voice | Replace one explanatory line while retaining the agreed viewpoint and vocabulary |
| conflict | Resolve competing edits against the current source with an author decision |
| proof | Rebuild one changed chapter, verify order and compare the proof to the accepted source |

The median active seconds requires five measured tasks per method. Totals need complete evidence for the given field. Inspect paired times individually. A claim of productivity requires lower median effort versus manual work **and** independent evidence of no quality loss against the manual outcome. The three reading arms alone cannot establish that second condition. For that comparison, repeat the reading protocol with manual output as the baseline, document the substitution privately and label the baseline explicitly in any report.

## Negative controls and limits

Calibrate separately before the study. Give reviewers “She said the ferry had sunk” alongside “The ferry had sunk.” With no witness beyond the speaker, the second crosses a knowledge boundary. In “She put the cup down. She put it down again,” ask whether the repeat can show a tremor before removing it. Include a deliberately wrong date and a supported flashback. Review the reasons for each flag. Keep calibration out of the three arms.

Automated tests fabricate temporary submissions solely to exercise order allocation, missing data, quote matching, input drift, duplicate handling, scoring and effort arithmetic. File hashes detect accidental changes against the local key. They do not authenticate participants. Human attestation, actual independence, treatment concealment and source permissions require coordinator oversight. These are small, repeated readings of one work with possible recognition and carryover effects. Avoid generalizing to other books or authors.

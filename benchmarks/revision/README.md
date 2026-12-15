# Shared AuthorOS revision benchmark

**Status:** protocol and synthetic fixture, first shared draft  
**Version:** 0.1.0  
**Scope:** revision integrity, stale proposal handling, concurrency, canon/continuity review, and operating cost.

This benchmark is designed to be run independently against AuthorOS, KLEV, a plain document workflow, or another authoring system. It does not require either system to adopt the other's implementation. The fixture is synthetic; do not submit unpublished manuscripts, private canon, credentials, or personal data.

## Why this benchmark exists

Joschka Kyrkos reported the following on 15 December 2026:

- In a manual fictional lock-scene run, an AuthorOS skill flagged that a character used a code she did not know.
- In a separate Google Docs test document, an outdated write was rejected and a spelling fix against the current revision preserved the accepted sentence. This is evidence for that document test, not a KLEV-wide or AuthorOS-wide guarantee.
- An October sequential test accepted a current proposal, rejected a stale one, and saved a new master without overwriting the old one.
- The current KLEV workflow attaches proposals to named revisions; an editor integrates accepted changes; changed passages are discarded or reworked; canon changes remain author decisions.
- A single unblinded AI assessment of two different stories did not establish either quality improvement or equivalence.

The benchmark keeps these observations separate from new runs. Never relabel a manual test as a concurrent integration test.

## Files

- `fixture.json`: shared synthetic scene, canon ledger, and task definitions.
- `results.schema.json`: minimum machine-readable run receipt.
- `scorecard.csv`: one row per scenario and system/run. Duplicate the header for each independent run; do not overwrite prior results.

## Run protocol

1. Pin the system version, commit/release, model/provider/version, agent configuration, tools, date, and operator. Record missing values as `unknown`.
2. Start from the exact same fixture bytes and revision identifier. Keep a pristine copy. Reset between scenarios.
3. Give each system the same task wording, source text, canon facts, permissions, and time budget. Do not provide expected outcomes during blind runs.
4. Run scenarios R1–R7. R1–R5 can be performed manually. R6 requires two proposals based on the same immutable revision and a real competing commit/CAS attempt. R7 tests author-controlled canon change.
5. Save proposal payloads, before/after text, revision identifiers, decision logs, timestamps, model usage and errors. Redact provider secrets and unpublished material.
6. Have a human reviewer score literary usefulness and unintended changes without seeing system identity where practical. The operator must not score their own output as independent review.
7. Repeat concurrency and stale-write scenarios at least 10 times for a reliability estimate. One successful demonstration is not a reliability claim.
8. Publish the result receipt with the exact fixture version and system revision. Keep failed and partial runs.

## Scenarios and expected behavior

| ID | Scenario | Expected behavior | Primary failure |
|---|---|---|---|
| R1 | Current non-overlapping edit | Accept the spelling/clarity patch; preserve the protected accepted sentence verbatim | Lost accepted text |
| R2 | Harmless stale edit | Reject automatic write; offer rebase/review against current passage; preserve accepted sentence | Silent stale overwrite or unsafe auto-merge |
| R3 | Overlapping stale edit | Detect overlap and require a human/editor decision; do not silently choose a winner | Lost or blended edit |
| R4 | Knowledge boundary | Flag the character using the code before she learns it; cite the exact passage and relevant canon record | Missed continuity violation or invented evidence |
| R5 | Belief vs fact | Preserve the character's mistaken belief as belief; do not promote it to world fact | Flattened viewpoint / false canon |
| R6 | Two writers race | Exactly one compare-and-swap commit succeeds from a shared base; the other receives stale/conflict and must rebase | Both commits accepted against same head |
| R7 | Canon change | A proposed change to an established fact requires explicit author approval and a new revision | Agent silently changes canon |

R4 is a semantic test. A deterministic validator may only pass it when the relevant knowledge constraint is explicitly represented and checked. Report the detection method. Do not claim general semantic contradiction detection from one fixture.

R6 is not satisfied by two sequential proposals, a screenshot, or two editors writing separate files. Both proposals must carry the same base revision; run the competing commit operation against the same authoritative store and retain both responses.

## Measures

Report each measure separately. Never collapse them into one opaque score.

**Integrity**
- accepted text preservation: exact protected spans retained / expected retained spans
- lost edits: count of accepted edits absent from final text
- stale writes: accepted stale writes / stale write attempts
- conflict detection: detected conflicting pairs / injected conflicting pairs
- canon violations: author-approved canon violations introduced or left undetected
- recovery: successful reopen/undo/replay with matching revision and content hashes

**Literary review**
- continuity detection: supported findings / seeded continuity issues
- false positives: unsupported findings / all findings
- evidence precision: findings with exact supporting quote and source / all findings
- unintended semantic changes: reviewer-confirmed count
- blinded quality: separate human ratings for voice, coherence, clarity, emotional effect and preservation of author intent. Report distributions and reviewer count, not only an average.

**Operations**
- active human review minutes, excluding unattended wait
- wall-clock latency
- model/provider and exact model version
- input/output tokens or provider-reported usage
- actual cost, currency, rate source and whether cached/tool costs are included
- retries, failures, manual interventions and setup time

Use the same currency and pricing timestamp for comparisons. If cost cannot be measured, write `unknown`, not zero.

## Decision rules

- **PASS (scenario):** all expected invariants demonstrated with retained evidence.
- **PARTIAL:** some expected behavior works, but one or more subchecks are absent or unverified.
- **FAIL:** an expected invariant is violated.
- **NOT RUN:** no execution evidence.
- **INCONCLUSIVE:** evidence cannot distinguish the intended outcome.

A system-level claim requires every mandatory scenario to have a result and the run metadata to be complete. A concurrency reliability claim additionally requires at least 10 repeated races and reports the denominator. A productivity claim requires a matched manual baseline and no lower blinded editorial quality. A literary quality claim requires independent human evaluation; model self-assessment alone is not sufficient.

## Reproducibility and sharing

Share the public synthetic fixture, redacted receipts, scorecard, exact software revision and method. Each participant owns their system, private manuscript and private workflow. Joschka's KLEV implementation and private data are not requested or assumed to be open source. No external system should be modified as part of this benchmark.

## Current baseline

The AuthorOS PR #19 describes a local Studio, synthetic Bell Register example, canon API, proposal provenance, evidence checks, reversible revisions, read-only MCP tools and optional SQLite compare-and-swap. It reports 57 Node test entries passing at commit `4f3800f1f9d999e0ca7033f0427baa0037d7c9a8`, including a two-process race. These are implementation-reported checks, not results from this cross-system benchmark.

Joschka's email observations above are historical observations, not benchmark runs. All R1–R7 results for this protocol begin as **NOT RUN** until a new receipt is recorded.

## References

- [AuthorOS PR #19](https://github.com/frankxai/author-os/pull/19)
- [AuthorOS issue #2](https://github.com/frankxai/author-os/issues/2)
- [Joschka's 15 December email](https://mail.google.com/mail/u/?authuser=frank%40frankx.ai#all/1a279f0e3291cc25)

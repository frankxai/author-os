# AuthorOS Core and Forge · canon schema 1

Use the ledger on its own. Supply your own manuscript store, editor, editorial method and model, or use no model. This module has no network calls, telemetry, database, account or runtime dependencies. Retain the repository MIT notice when distributing the code. Your application decides which project data, if any, to share.

## First integration

Run from the repository root with Node 18 or later.

```sh
node --test bin/canon.test.js
node templates/canon/example.mjs > /tmp/authoros-example.json
node bin/canon-mcp.js /tmp/authoros-example.json
```

The example writes one synthetic project to stdout. The last command starts the optional stdio bridge and waits for a client. Use Ctrl+C to exit. Open [the runnable example](../templates/canon/example.mjs) for calls to the synchronous ES module. Browser hosts can import the same [module](../bin/canon.js) over HTTP.

```js
import { create, propose, check, apply, restore } from './bin/canon.js';

const head = create('Soundings', 'Pavel lifted the lead. The line went slack.');
const patch = propose(head, {
  editor: 'M. Reed', reason: 'Give the line its own beat.',
  old: 'The line went slack.', new: 'Slack.',
});
const verdict = check(head, [patch]); // { status: 'READY' }
// Display the before and after, reason and evidence. Only on a human decision:
const next = apply(head, [patch], 'Author initials');
const reopened = restore(JSON.parse(JSON.stringify(next)));
```

**Authority.** The host chooses one accepted head per manuscript. Proposals carry that exact revision. Preserve it when importing proposals, even when re-opening an older project. A host should load the latest stored head, show a frozen proposal, verify that the human approved that exact diff and atomically replace the head only where the stored revision still equals the reviewed base. If the write loses the race, reload and request a new review. The SDK has no shared server, identity verification or lock. An author string records an assertion. It cannot authenticate a person. Keep approval functions outside model tool lists.

## Portable data

A project has `schema:1`, `title`, `text`, `claims[]`, `revision` and `history[]`. Use JSON values only. `validate(project)` returns true or throws. `restore(project)` verifies and returns an immutable snapshot. Studio's envelope wraps it under `state`. Pending proposals, decisions, relationships and timeline notes outside that field are separate workspace annotations. The revision covers the core state only. Saving plain prose discards the ledger. Treat project JSON as private, including earlier drafts and removed claims.

A claim needs a unique active `id`, a stable `key`, textual `value`, `scope`, positive integer `chapter` and an exact `quote` in the manuscript. Call `addClaim(head, claim, author)` to approve one. Record options explicitly.

| Scope | Meaning and check |
| --- | --- |
| fact, secret | Objective story state and private story state share one truth slot per key and story time. Later events may change it. |
| belief | A named `holder` can disagree with another character or with the world. A fallible narrator can be a holder. |
| reader | Only explicitly released reader claims through the requested chapter appear in `readerView(head, chapter)`. Returns key, value and chapter, including prior knowledge. |
| rule, exception | Attach `rule` with the matching rule ID to verify the exception's key and timing. An unlinked exception records a note only. |
| mystery | Preserve an open question. Resolving it requires an editorial decision. |

Use `after: ['cause-id']` for dependencies. Every cause must already exist and precede this claim in story time. Supply integer `tick` for flashbacks, simultaneous scenes or a finer clock, otherwise story time defaults to chapter. Keep ticks on one scale. Chapter orders disclosures. Reader knowledge uses chapter order even during flashbacks. Other claim families use story time for conflict checks. Supply both chapter and tick on proposals when using an explicit timeline.

Anchors are literal substrings. An accepted edit must retain every cited quote somewhere in the manuscript. A repeated quote can survive in the wrong place. The engine cannot verify placement within a chapter or whether the quotation proves the claim. Inspect these in review. To change evidence deliberately, call `retireClaim(head, id, author, reason)` after retiring dependent claims, create a fresh proposal and reattach verified evidence afterwards. Until reattachment, that claim is absent. `undo(head, author)` reverts the latest event by appending another revision. Undoing that reversal restores the intervening version.

## Proposal contract

Call `propose(head, { old, new, editor, reason })`. Include `claim` (ID) and `value` together to check a declaration, plus `scope`, `holder` and `chapter` to enforce the intended perspective and knowledge window. Add project-specific fields such as source, skill version or model ID as JSON metadata. Keep raw drafts and private notes out of prompts unless deliberately authorized.

| Result of check(head, patches) | Required action |
| --- | --- |
| READY | Inspect for unsupported meaning, voice, accidental revelation and unintended cuts before approval. |
| STALE | Reload. Reconsider the proposal against the new text and claims. |
| CONFLICT | Disambiguate missing or repeated anchors, or choose among overlapping proposals. |
| UNKNOWN_CLAIM | Correct or first review the reference. |
| CANON_REVIEW | Resolve the declared inconsistency, perspective, timing or cited evidence. |
| INVALID | Supply complete attribution and a meaningful diff. |

Each batch is all or nothing. Offsets come from the original text. Disjoint patches apply right to left. Field comparisons use exact strings. A deliberately false sentence with a truthful declaration can return READY. A regression test preserves this limitation so users can see it directly. Claims of psychological motivation, stylistic fit, emotional effect and original expression require human judgment.

## Optional MCP bridge

Configure a local stdio client with the executable `node` and argument array `["/absolute/path/bin/canon-mcp.js", "/absolute/path/project.json"]`. The bridge reads this one operator-selected file on each call. It accepts a direct project or Studio envelope and verifies the core ledger. It has no apply, search, arbitrary path or export tool.

- `authoros_reader` takes `{"chapter":1}` and returns the revision and the reader projection.
- `authoros_check` takes `{"patches":[...]}` with explicit base revisions and returns a structural verdict. Gap IDs are omitted. A client must obtain the exact source passage and proposal separately.

This is a minimal, local JSON-RPC tools adapter. The subprocess test covers initialization, discovery, projection, checks and rejection of an unknown write tool. External clients have not been certified. Use a trusted client only. Repeated checks can disclose whether guessed phrases or declarations match. A client can send inputs and outputs to its own model provider. Use the synthetic file first.

## Integrity limits

The initial revision is SHA-256 over UTF-8 compact JavaScript JSON with recursively sorted object keys. Subsequent revisions hash the parent revision plus the event (excluding its before snapshot and resulting revision). Replay must reconstruct every snapshot. This detects drift against a known head. A rewritten chain is possible without an external trusted copy. Save each accepted revision in versioned storage.

History includes full pre-edit snapshots for simple recovery. Disk use grows with manuscript size times history length. Large backlists need a storage adapter and benchmarks before rollout. No full-novel throughput, remote collaboration, literary outcome or platform compatibility claim is implied.

## Optional SQLite authority for a local project

Use [canon-store.py](../bin/canon-store.py) with Python 3.8+ (standard library SQLite) and Node 18+. This is a separate, local acceptance path. Studio does not write the database. Choose one store per project, keep it on a writable local disk and treat other copies as drafts. Do not initialize a second authority when another editor joins.

Run from the repository root in a private working environment. The example uses a temporary directory and synthetic text. For an actual project, choose a durable private directory and replace the example JSON with the Studio project export. Keep the original export. Initialization reads only its accepted `state` or a bare Core snapshot. Pending proposals, decisions, notes, relationships and events remain in the workspace envelope.

```sh
work=$(mktemp -d)
book="$work/book.sqlite"
node templates/canon/example.mjs > "$work/project.json"
python3 bin/canon-store.py init "$book" < "$work/project.json"
python3 bin/canon-store.py head "$book" > "$work/head.json"
node --input-type=module - "$work/head.json" > "$work/batch.json" <<'JS'
import {readFileSync} from 'node:fs';
import {propose} from './bin/canon.js';
const head = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const change = propose(head, {
  old: 'Waited.', new: 'Counted to ten.', editor: 'Line editor',
  reason: 'Give the pause a measurable duration. This trades uncertainty for precision.'
});
console.log(JSON.stringify([change]));
JS
python3 bin/canon-store.py review "$book" < "$work/batch.json"
```

Read the named editor's reason and the exact old and new words in context against the displayed base. Check your manuscript, canon and intended voice. Stop here to decline. To accept, replace the placeholders below with your name and the digest from the review you actually inspected. A third party's digest alone does not establish approval.

```sh
python3 bin/canon-store.py approve "$book" --author 'YOUR NAME' --reviewed 'REVIEW DIGEST' < "$work/batch.json"
python3 bin/canon-store.py head "$book" > "$work/accepted.json"
node --test bin/canon-store.test.js
```

Review binds the base revision and the ordered JSON proposals using SHA-256. Changing prose, attribution or property order requires a fresh review. Approval rechecks that digest, runs the same Core validations and replaces the head only where the stored revision still equals the reviewed parent. A competing writer receives STALE. Reload and reconsider the displaced work. Never relabel it with a new base automatically. The integration test launches two Python processes against one database and requires one surviving approval with a complete matching history.

Import the new bare JSON into Studio to read it. Keep notes and unaccepted proposals separately. This adapter currently commits text batches only. It cannot synchronize changes to claims, workspace annotations or undo actions made in separate copies. Choose the initial reviewed claims before initialization. Database access is local and trusted. Keep independent backups. Names are self-asserted and the file is unencrypted.

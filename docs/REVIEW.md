# Reproduce the review

The synthetic manuscript is original demonstration text generated for this example. The editorial constraints are in [the brief](../templates/bell-register/brief.md). Keep [before](../templates/bell-register/before.md) and [after](../templates/bell-register/after.md) open together.

## Four proposals, one decision

Run from the repository root. The command below exercises only the synthetic example. “Fixture author” is a simulated approval. Never use it to authorize someone’s manuscript.

```sh
node --test scripts/bell-register.test.mjs bin/canon.test.js bin/canon-store.test.js
node --input-type=module <<'JS'
import {demo} from './studio/demo.js';
import {apply,check} from './bin/canon.js';
import {writeFileSync} from 'node:fs';
const {state,patches} = demo();
console.log(patches.map(p=>check(state,[p]).status));
console.log(check(state,patches.slice(0,2)).status);
const next=apply(state,[patches[0]],'Local author');
console.log(next.revision,check(next,[patches[1]]).status);
writeFileSync('../bell.json',JSON.stringify(next),{flag:'wx'});
JS
node scripts/studio-proof.mjs ../bell.json ../bell-proof "AuthorOS • synthetic example" ai en 2026-12-12T00:00:00Z
```

Expect four individual verdicts in order, READY, READY, CANON_REVIEW, READY. The first pair together returns CONFLICT. The first acceptance produces revision `ae58258214bbd84912dc43459017e9024969add8471ec056564950f1e2fa65b8` and makes the competing edit STALE. The result replaces only the sentence about Ada’s fear. Compare the text with after.md. Chapter 1 gets a new checksum. Chapters 2 and 3 keep theirs. Both compiled formats change.

A belief can disagree with the author’s plan. Nell claims Tom drowned. Ivo places him across the water. The explicit secret is an author stipulation, with the name as a locator. The reader learns of a signed bill later. What Nell heard remains unresolved. The contradictory test edit would put the clapper back before its recovery. The fourth edit changes Nell’s demand while preserving her belief. Whether the firmer line improves her voice is for a reader to judge.

An edit can still lie by leaving an exact quote untouched and inserting a falsehood elsewhere. The negative control returns READY on purpose. The check concerns the supplied declarations, not the truth of arbitrary prose. Verify motive, unreliable narration, emotional register, stylistic intent and downstream implications separately. Approval by a human is a workflow boundary, not a cryptographic signature.

## Proof handoff

The proof command accepts exported Studio JSON or a bare validated project. Supply a **new output directory**, author, origin (`ai`, `human` or `human_ai`), language tag and actual ISO modification timestamp. This adapter uses one origin for the entire selection. For distinct origins, research claims, external sources and individual chapter permissions, maintain a [publication program](PUBLICATION-PROGRAM.md) instead. The command deliberately starts without rights approvals.

The existing compiler creates reading.html, chapter files, program.json and edition.json. The text EPUB uses the renderer recovered from [the earlier export branch](https://github.com/frankxai/author-os/tree/ff12ddb2b0cfbc303c9930daa27b612267769274/packages/core), with EPUB 3 navigation and a companion NCX. receipt.json binds the manuscript revision, source digest, chapter hashes, HTML and EPUB. Compare that revision to the latest approved project before using any proof. Keep older outputs separate. A failed build can leave partial files. Only a completed receipt counts.

Check reading order, Unicode, contents links, headings, reflow and the final line. HTML is a simple escaped reading proof. EPUB renders supported Markdown. Use simple paragraph text with level-two chapter headings for parity. Do not rely on complex Markdown, illustrations, custom fonts, tracked changes, footnotes, cover art or cross-file links. The exporter rejects Markdown images. Assets, print, audio, retail metadata, EPUBCheck and accessibility review belong to a separate production pass.

The optional Publishing House handoff targets reading.html only. With the sibling repository checked out, run:

```sh
python3 ../arcanea-publishing-house/tools/edition_release_gate.py ../bell-proof/release-candidate.json
```

Expect a nonzero exit and BLOCKED. The adapter supplies no rights, editorial or publication approval. Do not flip these flags to pass a demo.

## Browser verification

With Playwright for Python and Chromium already available, build a fresh offline preview and run against a new evidence directory. Set CHROMIUM to a local executable when needed.

```sh
npm run studio -- ../preview
python3 scripts/check-studio.py ../preview ../evidence
```

This checks local file operation, the sample, keyboard proposal navigation, decisions, Markdown equality, JSON recovery and the trial notebook at three widths. It writes only synthetic project material and images. See [the literary evaluation protocol](LITERARY-LAB.md) for the separate human study.

## Roadmap

The current preview handles one local project, optional serialized text commits and private reading proofs. Next verify multi-session recovery and blinded editorial usefulness with working authors. Then address compact history, tracked-change import, accessible reader validation and independent host adapters. Shared accounts, collaborative presence, hosting, commerce and publication remain outside this build.

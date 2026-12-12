# Two short editorial tests

[Witness check](witness-check/SKILL.md) asks whether two witness accounts can coexist. [Cadence check](cadence-check/SKILL.md) asks what a repeated line does on its return. Each is a standalone prompt, independent of the generated AuthorOS plugin. The repository MIT license applies.

## Use in a permitted environment

Read a single SKILL.md. Copy the text above “Evaluation fixture” into a session as instructions. Append the approved revision ID, location, author intent, protected text, relevant authority records and the smallest sufficient extract as data. Withhold author-only material by default. Keep the answer outside the manuscript until the author compares it to the current revision.

ChatGPT, Claude and Gemini are candidates for the same manual text workflow. In Codex or Hermes, reference the selected local file from a read-only task where file access is available. For any other host, supply the same text and inputs. Native discovery, tools, context limits, model behavior and data handling have not been verified for these hosts. No login, host installation or API call is required for use by a human.

## Rehearse before live use

Take only the excerpt, revision and location from fixture.json alongside the skill instructions. Ask for a decision, evidence quote and reason. Reveal the expected and rejected examples afterward. Require a human reader to compare the reasoning, flag invented details and evaluate the cost of the intervention. Record a defensible dissent separately.

Run `node verify.mjs` from this folder with Node 18 or later. This checks packaging, exact evidence, revision and reference verdicts against synthetic positive and negative records. It cannot certify literary quality or host compatibility.

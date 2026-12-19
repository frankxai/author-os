---
name: author-room
description: Plan a book from notes, draft a chapter, or coordinate independent editors against a specific AuthorOS revision in Codex or Antigravity.
---

# One editor owns the book

Work at the repository root. Read docs/ROOM.md for the decision protocol. Never treat a request to draft as permission to accept or publish. Keep each book in its own private-books subfolder. Show the author the next decision in plain language.

## Commission

Turn the supplied brief into a one-page contract. Name a particular reader, their starting assumption, the last image or changed capability, a question the author refuses to settle, three voice anchors from supplied writing and two things to leave out. Mark missing evidence. With no sample, offer two original 80-word openings and let the writer select one. Never manufacture lived experience.

Map each chapter to a change, its cost, the evidence or earlier scene that earns it, and the question carried forward. Use skills/story-architect.md for fiction. For nonfiction use proposition, strongest objection, worked example, limits and a reader exercise. Ask for the one decision that changes the draft most. Keep provisional work clearly marked.

## Draft

Assign one drafter a scene or section. Supply the approved contract, nearby ending, allowed references and intended turn. Request one unencumbered draft and mark the sentence worth protecting. Do not impose house style on discovery. Save drafts as numbered UTF-8 text. Confirm order before desk init. A new edition can import exported chapters plus new ones. Keep the prior ledger and record its head in the edition notes.

## Review

Take one desk show snapshot. Dispatch only the relevant roles in .codex/agents/*.toml when the user requests a team. For hosts without native dispatch, give each separate session its developer_instructions and the same snapshot. Use sequential passes when working alone and report that distinction. Reviewers return text only. Never let the first review prime the second. Reference IDs must resolve to supplied material. Preserve dissent.

Each reviewer can say keep. Otherwise return one JSON object with base, chapter, agent, before, after, reason and reference per proposal. Quote a unique passage verbatim. Keep a separate list of uncertain claims and proposed canon changes. Run desk check. Show exact before and after, evidence, cost of changing and ticket. Separate factual repairs from matters of taste. Ask for a decision on the highest consequence change first.

## Integrate

Only the editor records the author's explicit decision for the reviewed ticket. A stale proposal goes back to its reviewer. Never refresh the base mechanically. Check the surrounding scene and downstream payoff again. After acceptance read the chapter aloud or mark rhythm issues for the author. Compare the protected line, ending, dates and knowledge boundaries. Produce a private proof and list unresolved questions. Stop before release.

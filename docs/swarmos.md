# Working with SwarmOS

Development is tracked with [SwarmOS](https://github.com/supernovae/SwarmOS). It's optional: you can always send an ordinary pull request. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Contribute an idea with agent assistance

FORGE in the game links to no-code GitHub forms for transmissions, archive entries, characters, branching adventures, door games, network locations and mechanic improvements. Describe what a player would find or do and how you'd like to be credited. Maintainers review proposals before they reach the game and agree on the scope and attribution with the contributor.

When a proposal becomes an approved WorkUnit, you can use SwarmOS with a configured coding agent to implement and verify it. For transmissions and archives, follow the [content authoring guide](content-authoring.md). The [door authoring guide](door-authoring.md) walks through the starter, local checker, development preview and code-door registration. You can also follow those guides and send an ordinary pull request.

Use standard `attribution` for your real credit. Maintainers review the `creditKind` classification for maintainer credits and placeholder bylines. Keep fictional names and handles in the story fields.

## Complete a WorkUnit

A WorkUnit is a GitHub issue with an objective, constraints, and acceptance criteria. You need the `swarm` CLI and write access, or `--fork` from your own fork.

```bash
# Set ISSUE to the approved WorkUnit number and HARNESS and MODEL to the tools you used.
swarm issue claim "$ISSUE"
cd ".swarm/worktrees/issue-$ISSUE"
npm ci
# Read .swarm/active/WORKUNIT.md, then write .swarm/active/PLAN.md and TEST_PLAN.md
swarm issue stage "$ISSUE" --phase plan --harness "$HARNESS" --model "$MODEL"
swarm issue review-plan "$ISSUE"
# Implement the approved plan
swarm issue stage "$ISSUE" --phase implement --harness "$HARNESS" --model "$MODEL"
swarm issue submit "$ISSUE"
```

To run the workflow with a configured agent, use `swarm issue work "$ISSUE"`. After validation, `swarm issue submit "$ISSUE"` opens the draft PR for maintainer review.

## Plan a group of contributions

A parent issue tracks the outcome, and contributors claim its approved children. Compare the [community door roadmap](../Deep%20Field%20community%20door%20pair.yaml) with its [published children](https://github.com/supernovae/signal-lost/issues/56). Two games share a design brief and a final playthrough while different contributors build each door.

Maintainers can save a roadmap in the checkout and preview its children with `swarm repo plan --from "$ROADMAP"`, where `ROADMAP` is the file path. Check the proposed prerequisites and which children can run together. Publish the parent and draft children with `swarm repo plan --from "$ROADMAP" --apply`. Review each child before approving it with `swarm issue approve "$ISSUE"`.

## Validation

Required checks are in `.swarm/validation/required-checks.yaml`: `format`, `lint`, `build`, and `test`.

Browser tests are not among them, because Chromium cannot start in the native validation sandbox ([SwarmOS #370](https://github.com/supernovae/SwarmOS/issues/370)). They run in the `Browser tests` workflow on every PR, and it must pass before merge. Sandboxed agents should leave browser verification to that workflow.

Sandboxes have no network. A new npm dependency has to reach `package-lock.json` on `main` first, through a maintainer change. See `.swarm/rules/lessons.md`.

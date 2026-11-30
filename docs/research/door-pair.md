# Two optional Deep Field doors

Night Shift Switchboard asks players to route three interrupted callers. Dead Letter Office asks them to decide which of two unsigned packets belongs in the delivery spool. Each fits the declarative adventure shipped at source baseline `30bb629`.

## What the earlier door PRs shared

The coordinator compared each merge with its first parent. This two-PR file-overlap sample covers two TypeScript doors, Signal Hunter and Relay Trader. Each row counts unique changed paths.

| Merge                                                                                                                    | Total changed paths | Paths unique to this PR | Shared paths |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------: | ----------------------: | -----------: |
| [Signal Hunter, PR #50 merge](https://github.com/supernovae/signal-lost/commit/674167adec3ff5d85bcc820fb23f415a5f000d85) |                  14 |                       9 |            5 |
| [Relay Trader, PR #51 merge](https://github.com/supernovae/signal-lost/commit/e654ccb429669fd5f4e93c6da084aabc5d416f1f)  |                  10 |                       5 |            5 |

### Paths shared by both merges

- `src/doors/code-doors.ts`
- `src/doors/signal-hunter/signal-hunter.ts`
- `tests/e2e/bbs.spec.ts`
- `tests/unit/bbs.test.ts`
- `tests/unit/content.test.ts`

The sample measures changed-file overlap. It cannot establish merge conflict counts, work duration or model comparisons. The declared two-file game write sets below predict an empty intersection once the shared test prerequisite lands. Integration can compare that prediction with the two actual game merges.

The coordinator supplied the figures because this source snapshot lacks Git history. PRs #48 and #52 are additional history references whose changes were unavailable for inspection in the snapshot. The shipped catalog shows how both TypeScript doors are registered, and Forgotten Archive shows how a JSON adventure uses order submissions and ending rewards. [PR #48](https://github.com/supernovae/signal-lost/pull/48) · [PR #52](https://github.com/supernovae/signal-lost/pull/52) · [Shipped code-door catalog](../../src/doors/code-doors.ts) · [Forgotten Archive](../../content/doors/forgotten-archive.json)

### Reproduce the comparison

From a full Git checkout, run this Bash block to count and list the shared and exclusive paths. The log filter locates related references when the first-parent subjects carry PR numbers.

```bash
set -euo pipefail
export LC_ALL=C

git rev-parse --verify '30bb629^{commit}'
git log --first-parent --format='%h %s' 30bb629 |
  awk '/#(48|50|51|52)([^[:digit:]]|$)/'

sample_dir=$(mktemp -d)
trap 'rm -rf -- "$sample_dir"' EXIT
hunter=674167adec3ff5d85bcc820fb23f415a5f000d85
trader=e654ccb429669fd5f4e93c6da084aabc5d416f1f

git diff --name-only "${hunter}^1" "$hunter" -- | sort -u > "$sample_dir/50"
git diff --name-only "${trader}^1" "$trader" -- | sort -u > "$sample_dir/51"
comm -12 "$sample_dir/50" "$sample_dir/51" > "$sample_dir/shared"
comm -23 "$sample_dir/50" "$sample_dir/51" > "$sample_dir/50-only"
comm -13 "$sample_dir/50" "$sample_dir/51" > "$sample_dir/51-only"

wc -l "$sample_dir/50" "$sample_dir/51" "$sample_dir/shared" \
  "$sample_dir/50-only" "$sample_dir/51-only"
for group in shared 50-only 51-only; do
  printf '\n%s\n' "$group"
  cat "$sample_dir/$group"
done
```

## How the doors fit Deep Field

Each door uses `"kind": "adventure"`, `"version": 1`, `"requires": { "all": [] }` and `"returnTo": "bbs-menu"`. The loader discovers its JSON in `content/doors/`. Players can select it from `DOORS` after signing in to Deep Field, whose admission still requires `completed:episode.000`. The BBS supplies `DOORS` and `OPEN <door-id>`, and its door session supplies the reserved `EXIT` command on every door screen. Each record has its own versioned slot at `doorState[doorId]`. The completion rewards belong to their respective doors and neither reward is used for entry or chapter progression. [Architecture and discovery](../architecture.md#extension-points) · [Deep Field admission](../../content/bbs/deep-field.json) · [Door registry](../../src/doors/registry.ts) · [Save and reward handling](../../src/doors/host.ts) · [BBS door session](../../src/bbs/door-session.ts)

The six action kinds are `move`, `inspect`, `talk`, `show`, `order` and `end`. Each action has a `command`, a button `label` and an optional `when`. Use distinct button labels that match the commands in the tables below. Conditions accept a fact string or nested `all`, `any` and `not` objects. For adventure actions and reward rules, `read:<item-id>`, `flag:<flag-id>` and `completed:<ending-id>` are evaluated against the current door's checkpoint. List each global reward under `rewards` and tie it to that checkpoint with a `rewardRules` entry. [Content authoring guide](../content-authoring.md#bbs-adventures) · [Adventure schema](../../src/content/schema.ts#L580-L639) · [Condition evaluator](../../src/content/conditions.ts#L16-L22) · [Adventure reference checks](../../src/content/validate.ts#L676-L785)

## Night Shift Switchboard

### Decision

**Go, once the [shared test prerequisite](#shared-test-prerequisite) lands.** The three line cards give the player one deducible route. Authored permutations and missing-input feedback allow immediate retries, and logging the shift uses a saved ending to grant one door-specific reward.

### Switchboard play loop

```mermaid
flowchart TD
  accTitle: Night Shift Switchboard play loop
  accDescr: Read three line cards, retry blocked routes, then log the successful shift and exit to Deep Field.
  B["Deep Field door list"] -->|OPEN night-shift-switchboard| S["Switchboard"]
  S -->|Read a line card| S
  S -->|Submit a route order| O{"Inputs in sequence and all cards read?"}
  O -->|Missing input or unread card| S
  O -->|Correct order and cards read| R["Circuit steady. Log available"]
  R -->|Read a card or submit an order| R
  R -->|LOG SHIFT| E["Shift logged"]
  E -->|Read a card or submit an order| E
  S -->|EXIT| M["Deep Field main menu"]
  R -->|EXIT| M
  E -->|EXIT| M
```

1. From Deep Field's `DOORS` list, use `OPEN night-shift-switchboard`. This opens the `switchboard` location on a fresh visit. Its description gives the operating rule. Each caller passes an output to the caller who needs it. Beacon's card says it can start and issues the line tag. Bridge's card says it needs the line tag and sends the bridge tone. Return's card says it needs the bridge tone.
2. Choose a route from the six offered orders. `BRIDGE / BEACON / RETURN` reports that Bridge needs Beacon's line tag. `BEACON / RETURN / BRIDGE` reports that Return needs Bridge's tone. The player can read a card or retry immediately. Each submission starts with an empty set of tokens.
3. Submit `BEACON / BRIDGE / RETURN`. If a card is unread, the result prompts the player to read all three, and `LOG SHIFT` stays unavailable. After all cards are read, that order reports “Circuit steady. All three callers are connected.” and enables `LOG SHIFT`.
4. Use `LOG SHIFT` to see “Shift logged. All three callers routed.” and earn `flag:night-shift-switchboard-routed`. The card and order actions remain available after logging. The host saves the ending and the reward together.
5. Use `EXIT` at any point to return to the signed-in BBS main menu. Use `DOORS` and open Switchboard again to restore the evidence and any saved ending. The ending text appears again and `LOG SHIFT` stays unavailable after filing. Repeating the order leaves a single copy of the reward. [Order and ending behavior](../../src/doors/adventure.ts) · [Host persistence](../../src/doors/host.ts)

### Commands and JSON fields

| Player command                                                                                                                                                         | JSON and effect                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOORS`, `OPEN night-shift-switchboard`, `EXIT`                                                                                                                        | BBS commands. The host uses the slot `doorState["night-shift-switchboard"]`.                                                                                                                                                                    |
| `READ BEACON`, `READ BRIDGE`, `READ RETURN`                                                                                                                            | Three `inspect` actions with `itemId` values `beacon-card`, `bridge-card` and `return-card`, respectively. They record `read:beacon-card`, `read:bridge-card` and `read:return-card`.                                                           |
| `BEACON / BRIDGE / RETURN`, `BEACON / RETURN / BRIDGE`, `BRIDGE / BEACON / RETURN`, `BRIDGE / RETURN / BEACON`, `RETURN / BEACON / BRIDGE`, `RETURN / BRIDGE / BEACON` | Six `order` actions with `puzzleId: "caller-route"`. Each action's `operationIds` lists `beacon`, `bridge` and `return` once in command order. Use matching button labels so keyboard users can identify each permutation.                      |
| `LOG SHIFT`                                                                                                                                                            | `end` with `when: "flag:circuit-steady"` and `endingId: "shift-logged"`. Put the confirmation in `endings[].text`. The sole `rewards` entry is `flag:night-shift-switchboard-routed`, earned by `rewardRules[].when: "completed:shift-logged"`. |

In `orderPuzzles`, define `caller-route` with `requiredItemIds` set to the three card IDs and `successFlag: "circuit-steady"` declared in the door's `flags`. Define the operations as follows.

| Operation ID | `inputs[].token` and `inputs[].missing`       | `outputs`         |
| ------------ | --------------------------------------------- | ----------------- |
| `beacon`     | Empty inputs                                  | `["line-tag"]`    |
| `bridge`     | `line-tag`. “Bridge needs Beacon's line tag.” | `["bridge-tone"]` |
| `return`     | `bridge-tone`. “Return needs Bridge's tone.”  | `[]`              |

The runtime checks token dependencies first. It prints an input's `missing` text at the first failed dependency. If the token chain succeeds, it checks the cards and prints `inspectFirst` if any are missing. With the cards read, it prints `success` and sets the local flag. These responses are text arrays. The first `end` latches its `endingId` and removes every `end` action for the slot. [Order execution](../../src/doors/adventure.ts#L44-L115) · [Forgotten Archive order puzzle](../../content/doors/forgotten-archive.json)

## Dead Letter Office

### Decision

**Go, once the [shared test prerequisite](#shared-test-prerequisite) lands.** The nested evidence condition supports two investigation routes and the two endings make the filing choice durable. Filing B closes the case and permanently forfeits its only reward for that save's intact slot. Tell players at the counter that filing is final. If the maintainer wants both outcomes recognized, a second door-specific reward for `completed:duplicate-held` fits the same rules, as Forgotten Archive demonstrates with its `indexed` and `restricted` endings. [Forgotten Archive ending rewards](../../content/doors/forgotten-archive.json)

### Dead Letter Office play loop

```mermaid
flowchart TD
  accTitle: Dead Letter Office play loop
  accDescr: Compare both receipts or read the dispatch register, then file one packet and exit to Deep Field.
  B["Deep Field door list"] -->|OPEN dead-letter-office| C["Counter"]
  C -->|Read the first receipt| C
  C -->|Read the second receipt| D["Evidence reviewed at counter"]
  C -->|REGISTER| R["Register desk"]
  D -->|REGISTER| R
  R -->|READ REGISTER| R
  R -->|COUNTER with register read or both receipts read| D
  R -->|COUNTER with evidence still missing| C
  D -->|FILE PACKET A| A["Live packet accepted to delivery spool"]
  D -->|FILE PACKET B| H["Duplicate held for review"]
  C -->|EXIT| M["Deep Field main menu"]
  R -->|EXIT| M
  D -->|EXIT| M
  A -->|EXIT| M
  H -->|EXIT| M
```

1. From Deep Field's `DOORS` list, use `OPEN dead-letter-office`. On a fresh visit, start at the `counter`. The counter description explains that when two live receipts claim the same route, the later dispatch sequence supersedes the earlier one. Only the live packet goes to the spool. Filing closes the case for this save.
2. Use `READ RECEIPT A` and `READ RECEIPT B` in either order. Both receipts claim to be the live release for Tray 4. A shows dispatch sequence 208 and B shows 205, so comparing them establishes that A supersedes B. Before the register has been read, one receipt alone leaves both filing commands unavailable.
3. For a second route, use `REGISTER`, then `READ REGISTER`, then `COUNTER`. The register independently marks packet A as live and packet B as superseded. Both filing commands are now available even if the player skipped both receipts. Returning from the register desk before reading it also preserves access to filing when both receipts were already read.
4. Choose `FILE PACKET A` to see “Live packet accepted to the delivery spool.” and earn `flag:dead-letter-office-filed`. The wrong turn is `FILE PACKET B`. It displays “Duplicate held for review.” and closes the case without granting a reward. The host saves either ending.
5. Use `EXIT` from either location before or after filing to return to the signed-in main menu. Reopen the door to see the saved ending. Inspecting evidence and visiting either location remain available. Both filing commands stay unavailable, and the successful reward remains singular. [Ending restore and action availability](../../src/doors/adventure.ts) · [BBS exit and return](../../src/bbs/door-session.ts)

### Commands and JSON fields

| Player command                             | JSON and effect                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOORS`, `OPEN dead-letter-office`, `EXIT` | BBS commands. The host uses the slot `doorState["dead-letter-office"]`.                                                                                                |
| `READ RECEIPT A`, `READ RECEIPT B`         | Two `inspect` actions at `counter` with `itemId` values `receipt-a` and `receipt-b`. Each adds its own `read:` fact and prints the receipt.                            |
| `REGISTER`                                 | `move` from `counter` with `toLocationId: "register-desk"`.                                                                                                            |
| `READ REGISTER`                            | `inspect` at `register-desk` with `itemId: "dispatch-register"`. Records `read:dispatch-register`.                                                                     |
| `COUNTER`                                  | `move` from `register-desk` with `toLocationId: "counter"`. Available before and after reading the register.                                                           |
| `FILE PACKET A`, `FILE PACKET B`           | Two `end` actions at `counter` with `endingId` values `packet-filed` and `duplicate-held`. Both use the evidence condition below and print their own `endings[].text`. |

Use this `when` value on both filing actions.

```json
{ "any": [{ "all": ["read:receipt-a", "read:receipt-b"] }, "read:dispatch-register"] }
```

Set `flags` and `orderPuzzles` to empty arrays. Declare `flag:dead-letter-office-filed` as the only `rewards` entry with `rewardRules[].when: "completed:packet-filed"`. Test the two endings on separate fresh saves because the first filing latches the outcome for its slot.

## Ownership and verification

| Owner                                  | Files                                                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Night Shift Switchboard game task      | `content/doors/night-shift-switchboard.json` and `tests/unit/doors/night-shift-switchboard.test.ts` |
| Dead Letter Office game task           | `content/doors/dead-letter-office.json` and `tests/unit/doors/dead-letter-office.test.ts`           |
| Integration, after both game PRs merge | `tests/e2e/bbs.spec.ts` and `docs/research/door-pair-results.md`                                    |

Each game owner runs `npm run door:check -- night-shift-switchboard` or `npm run door:check -- dead-letter-office` on Node 24. The checker validates the selected door, checks launch and exit with the authoring host, and runs the matching door-specific suite when present. The authoring host opens the preview gate. Cover the full walkthrough in the focused unit suite using shipped JSON and a serialized save, including unavailable actions, feedback, both investigation routes where applicable, re-entry and reward counts. The production admission and the shared keyboard journey belong in the integrated BBS test. [Door authoring guide](../door-authoring.md) · [Checker script](../../scripts/check-door.ts) · [Lifecycle smoke test](../../scripts/door-check.smoke.ts) · [Existing serialized-save tests](../../tests/unit/adventure.test.ts#L285-L333)

Integration enters both doors through Deep Field using the keyboard, exits each to the signed-in menu and verifies the two rewards are independent. Use the existing Browser tests CI job for that journey. In the results document, link both game merges and compare their actual changed-path intersection with the predicted zero and the earlier sample of five. [Pilot task definitions](../../Deep%20Field%20community%20door%20pair.yaml) · [Browser tests workflow](../../.github/workflows/browser-tests.yml)

### Shared test prerequisite

At `30bb629`, the discovery test expects exactly two bundled JSON door IDs, and two BBS assertions expect exact `OPEN` lists. Adding either unconditional adventure would change all three expectations. The pilot already assigns the discovery test to a prerequisite task. The maintainer should assign the two BBS assertions to that prerequisite or approve a separate test-only change before either game lands. Keep positive checks for the original eligible doors and negative checks for locked story doors. Keep the test-only adventure out of bundled results and verify it still loads when explicitly injected. [Adventure discovery test](../../tests/unit/adventure.test.ts#L372-L386) · [Unlocked BBS list](../../tests/unit/bbs.test.ts#L1294-L1301) · [Gated BBS list](../../tests/unit/bbs.test.ts#L1347-L1355)

If a later requirement needs an engine primitive or a change to earlier story content, pause the affected door and seek a separate maintainer decision. Scope the follow-up to the missing behavior and a focused test that demonstrates it.

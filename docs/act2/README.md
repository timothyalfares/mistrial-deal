# Act II: Federal Appeals — Feature Spec Index

**Branch:** `feat/act-2-federal-appeals` (branched from `main` at `b6bf3f1`)
**Goal:** Ship Act II as a cohesive, reviewable expansion — every major feature has its own spec below so we can approve/adjust design details before writing code, then squash-merge to `main` in one commit.

## Locked Decisions
- **Continuous Act I → Act II Run:** Clearing the Act I Boss (`node_b1`) transitions to Act II (*Federal Appeals*).
- **Full Recovery Between Acts:** Sweat resets to `0` (`maxSweat` carries over).
- **1-of-2 Federal Boss Relic:** Between Act I and Act II, pick 1 of 2 high-impact Federal Boss Relics.
- **6-Row Federal Docket:** Compact Act II map (~3–4 trials: Arraignment → Web → Tribunal Boss).
- **~8 New Witnesses / Enemies:** Distinct Federal cast across tiers (see [05_content_roster_and_balance.md](05_content_roster_and_balance.md)).
- **No 3-Judge Panel:** Skipped because the game has no judge portrait art.
- **New Features Approved for Speccing:**
  - `PRECEDENT` cards (ongoing Power-style rulings)
  - Briefcase **Item Slots** (consumables — rare in Act I, more common in Act II)
  - Extended **Enemy Intents** + new **Curse** (`snc_02`)
  - New **Breaking News Headlines**, **Judges**, **Boss Twists**, **Events**, **Relics** (including Stonewall parity)

## Spec Suite
| # | Spec | Scope | Status |
|---|---|---|---|
| 01 | [01_act_structure_and_transition.md](01_act_structure_and_transition.md) | 6-row Federal Docket, full recovery, Boss Relic pick, Save v2, Career stats, Skip to Act II | **Approved** |
| 02 | [02_precedent_cards.md](02_precedent_cards.md) | 4 `3E RARE` `PRECEDENT` cards (1/archetype, no Neutral), stacking, UI strip, power budget | **Approved** |
| 03 | [03_item_slots_consumables.md](03_item_slots_consumables.md) | 2→3 briefcase slots (`rel_24`), 2-tap confirm, 8 universal items, `SUPPLY_DROP` | **Approved** |
| 04 | [04_enemy_escalation_and_curses.md](04_enemy_escalation_and_curses.md) | Extended intents (`+1E` Redact, sparse strip/drain), `snc_02` *Gag Notice*, invariants | **Approved** |
| 05 | [05_content_roster_and_balance.md](05_content_roster_and_balance.md) | 8 witnesses, 10 cards, `inv_02` rework, Stonewall + Boss relics (`1-of-2`), judges, twists, headlines, events | **Approved** |
| 06 | [06_ideas_backlog.md](06_ideas_backlog.md) | In scope: Multi-Phase Bosses, Keyword Tooltips, Act II visual/audio shift; Shop/Bond/Achievements deferred | **Approved** |

## Planned Execution Order (Once Specs Are Approved)
1. **Engine Foundation:** Act I→II transition, Save v2, Boss Relic pick, `PRECEDENT` + Item Slot + Enemy Intent engine hooks, invariants, Vitest tests.
2. **Roster Data & Balance Budget:** Expand `docs/ROSTER_DATA.json`, `src/engine/dataLoader.ts`, `docs/CARD_POWER_BUDGET.md`, and run `npm run audit:power`.
3. **UI & Visual Assets:** Inter-Act transition screen, Federal visual accent, Precedent strip, Item tray, Redaction/intent badges, witness portraits, `RunSummaryView` update.
4. **Simulation & QA:** Extend `scripts/simulate.ts` for full Act I→II runs, tune win rates, verify mobile portrait/landscape, squash-merge `feat/act-2-federal-appeals` → `main`.

## Merge Workflow
Keep unrelated untracked files (`assets-source/stops_sheet*.jpeg`, `promo/`) out of branch commits. Commit each approved phase cleanly on `feat/act-2-federal-appeals`; when ready, merge to `main` via `git merge --squash feat/act-2-federal-appeals`.

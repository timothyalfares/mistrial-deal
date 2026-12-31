# Spec 01 — Act Structure & Inter-Act Transition

**Status:** Approved

## 1. Run Flow
```
Title → Archetype Select → Act I (8-row Municipal Docket, ~4–5 trials)
  → Clear Act I Boss (node_b1)
  → INTER_ACT: "Transferred to Federal Appeals"
      1. Full Sweat Recovery (sweat = 0)
      2. Pick 1 of 2 Federal Boss Relics (or Skip)
      3. Generate 6-row Federal Docket (deterministic from run.seed + act salt)
  → Act II (6-row Federal Docket, ~3–4 trials)
  → Clear Act II Boss (node_a2_b1)
  → RUN_VICTORY ("FEDERAL APPEAL OVERTURNED")
```

> **Approved:** Act I Boss grants **Full Recovery + 1-of-2 Federal Boss Relic only** (no extra card draft after Act I Boss).

## 2. 6-Row Federal Docket DAG (Act II)
| Row | Role | Nodes | Tier |
|---:|---|---|---|
| 0 | Federal Arraignment (Opener) | 1 (`node_a2_m1`) | `FEDERAL_1` (`trial_04`) |
| 1–2 | Early Federal Web | 2–3 nodes/row (non-crossing) | `FEDERAL_1` / utility stops |
| 3–4 | Deep Federal Web | 2–4 nodes/row, **1 guaranteed Federal Elite** | `FEDERAL_2` (`trial_05`) / utility stops |
| 5 | En Banc Tribunal (Final Boss) | 1 (`node_a2_b1`) | `FEDERAL_BOSS` (`trial_06`) |

- Reuses the existing non-crossing 4-lane DAG generator in `src/engine/run.ts` with `lastRow` parameterized (`7` for Act I, `5` for Act II).
- Preserves the **no-duplicate-witness** ancestor invariant (with 8 Federal witnesses split across tiers — see [05_content_roster_and_balance.md](05_content_roster_and_balance.md)).
- Utility stops in Act II can roll a slightly richer mix (e.g., higher chance of **Item Supply / Contraband Drop**, **Notarize**, and **Federal Events**).
- `SUPREME` difficulty carries into Act II: Act II Boss gets **2 Boss Twists** on `SUPREME` (1 on `STANDARD`).
- **Unlock rule (Approved):** `SUPREME` unlocks after beating **Act II** (*Federal Appeals*).
- **Skip to Act II (Approved):** Provide a dev/testing entry to start directly at Act II (e.g., seeded Act II starter state with a chosen Boss Relic or default deck) so both development and balance/UI QA can jump straight into Federal Appeals without replaying Act I.

## 3. Inter-Act Screen (`phase: 'INTER_ACT'`)
- **Header:** *"APPEAL GRANTED — FEDERAL CIRCUIT"* with gavel/seal stamp.
- **Recovery Summary:** `Sweat cleared: X → 0` (plus deck/relic snapshot).
- **Boss Relic Choice:** 2 distinct unowned relics from the `BOSS` pool (`tier: 'BOSS'`), showing exact mechanical trade-off + upside.
- **Action:** `Accept & Enter Federal Docket` (or `Skip Relic` fallback).

## 4. State, Persistence & Career Schema
- **`RunState` additions (`src/engine/run.ts`):**
  - `act: 1 | 2` (default `1`)
  - `act2BossRelicOffer: string[]` (empty outside `INTER_ACT`)
  - `itemSlots: string[]` & `maxItemSlots: number` (defined in [03_item_slots_consumables.md](03_item_slots_consumables.md))
- **`RunPhase`:** add `'INTER_ACT'`.
- **`RunAction`:** add `{ type: 'PICK_BOSS_RELIC'; relicId: string }` and `{ type: 'SKIP_BOSS_RELIC' }`.
- **Save Schema (`src/engine/saveValidation.ts`):**
  - Bump `RUN_SAVE_SCHEMA_VERSION` from `1` to `2`.
  - v1 active saves: either auto-migrate by defaulting `act: 1, act2BossRelicOffer: [], itemSlots: [], maxItemSlots: 2` OR cleanly discard with a notice (auto-migration is painless since fields are additive!).
- **Career Record (`src/engine/career.ts`):**
  - Add optional `act1Clears?: number`, `federalWins?: number`, `bestFederalTurns?: number | null` per archetype (keeps `version: 1` backward-compatible with existing career saves).
  - Add `actReached?: 1 | 2` on `RunHistoryEntry`.
  - Update `isSupremeUnlocked(record, archetype)` to require beating Act II (`(federalWins ?? 0) > 0`). (When implementing, decide whether to exclude debug/skip-to-Act-II runs from career unlocks & leaderboards — recommended: mark skipped runs `isPractice?: true` so they don't pollute career stats.)
- **UI (`RunSummaryView.tsx`):**
  - Remove *"Act II · Coming Soon"* teaser once Act II ships.
  - Distinguish Act I defeat, Act II defeat, and full Federal victory.
- **Visual Theme Accent:**
  - Subtle CSS custom-property shift on `data-act="2"` (e.g., marble/slate-navy accents & embossed Federal Seal stamp vs Act I cork/manila palette) so Act II *feels* higher-stakes immediately.

## 5. Scaling Targets (Initial Hypotheses — Tuned via `scripts/simulate.ts`)
| Trial | Target Jury | Max Witness Credibility | Base Enemy Sweat/Turn |
|---|---:|---:|---:|
| Act I Opener (`trial_01`) | 104 | 32 | ~6–9 |
| Act I Boss (`trial_03`) | 134 | 55 | ~9–13 |
| Act II Opener (`trial_04`) | ~145 | ~52 | ~10–13 |
| Act II Felony (`trial_05`) | ~165 | ~62 | ~12–16 |
| Act II Boss (`trial_06`) | ~195 | ~75 | ~14–18 |

## 6. Approved Decisions
1. **Act I Boss Reward:** **Boss Relic only** (+ full Sweat recovery), no card draft.
2. **`SUPREME` Unlock:** Unlocked after beating **Act II** (*Federal Appeals*).
3. **Skip to Act II:** **Included** (for faster testing, tuning, and iteration). Mark skipped runs as practice/non-career by default during implementation.

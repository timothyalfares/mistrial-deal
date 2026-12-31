# Spec 02 — `PRECEDENT` Cards (Ongoing Courtroom Rulings)

**Status:** Approved

## 1. Concept
Mistrial Deal currently has `SETUP`, `ATTACK`, `DEFENSE`, `PAYOFF`, and `SANCTION` cards — **zero ongoing / Power-style cards**.
**`PRECEDENT`** cards are rare, high-commitment **`3E` capstone rulings** (1 per archetype, **4 total — no Neutral Precedent**):
- Playing a `PRECEDENT` costs your **entire standard turn (`3E`)**, creating real tempo tension (eat Sweat now or rely on Block/Crack/Items to survive) for a trial-defining passive engine.
- When played, the card **exhausts out of your deck for the rest of the trial** and installs a persistent **Ruling chip** on the courtroom Bench strip.
- Clears cleanly between trials — never carries across encounters.
- Because all 4 Precedents are **`3E`**, they sidestep `rel_13` (*Broken Watch*, which only discounts `card.cost === 2`).

## 2. Core Rules & Constraints
- **Card Type:** Add `'PRECEDENT'` to `CardType` in `src/types/cards.ts`.
  - Strict card conservation stays exact: played `PRECEDENT` moves into `exhaustPile` (just like `exhaust: true`).
- **Scope:** **4 cards total** — **1 `3E RARE` Precedent per archetype**, no Neutral Precedent.
- **Per-Run Cap (`MAX_PRECEDENT_PER_RUN = 1`):** Players may hold **at most `1` `PRECEDENT` card per run**. Once drafted, no further `PRECEDENT` cards appear in draft offers (keeps the UI Bench strip to a single clean chip and guarantees capstone rarity).
- **Recursion Guard:** Bonus Drama granted by `sho_10` (*Play to the Cameras*) **must not** re-trigger itself — it fires strictly once per played card whose effects increase Drama.
- **Relic Synergy Guard:** Start-of-turn Evidence from `inv_10` does **not** trigger `rel_08` (*Duct-Taped Glasses*), which only applies to played cards with `effects.evidence > 0`.
- **Interaction with `Judge Stickler` (`STRICT_PROCEDURE`):** `PRECEDENT` is its own distinct card type, so it won't trigger repeated-type penalties.
- **Default Policy (can revisit during implementation):**
  - **Permanent for the trial** (no Boss Twist strips Precedents by default).
  - **Act II draft pool (`minAct: 2`)** so Precedents feel like a true Federal Appeals unlock.
  - **Upgrades keep `3E` cost** and buff passive magnitude (avoids *Broken Watch* double-discounting a `2E+` card to `1E`).

## 3. Data Schema Proposal
```ts
// src/types/cards.ts
export type PrecedentId =
  | 'prec_stare_decisis'       // Investigator: start of turn +Evidence
  | 'prec_play_to_cameras'     // Showman: whenever a card raises Drama, +Jury & +Drama (no self-trigger)
  | 'prec_standing_objection'  // Stonewall: start of turn +Block & retain up to N Block
  | 'prec_contempt_as_art';    // Chaos Gremlin: Sanction grants +Energy & +Jury; SANCTION draws 1
```
On `CardEffects`:
```ts
installPrecedent?: {
  id: PrecedentId;
  amount: number; // scaled by stacks
};
```
On `CombatState`:
```ts
activePrecedents: Array<{
  id: PrecedentId;
  cardId: string;
  stacks: number;
  amount: number;
}>;
```
Typed `CombatEvent`:
```ts
| { type: 'PRECEDENT_ESTABLISHED'; precedentId: PrecedentId; cardId: string; stacks: number }
| { type: 'PRECEDENT_TRIGGERED'; precedentId: PrecedentId; detail: string }
```

## 4. The 4 Approved `PRECEDENT` Cards (`3E RARE`, 1 per Archetype)
| ID | Archetype | Cost | Name | Effect (per copy) | Upgrade (`+`) |
|---|---|---:|---|---|---|
| `inv_10` | Investigator | **3E** | *Stare Decisis* | Start of each turn: **`+3` Evidence**. | Start of each turn: **`+4` Evidence**. |
| `sho_10` | Showman | **3E** | *Play to the Cameras* | Whenever a card raises Drama: **`+3` Jury & `+8` extra Drama** *(no self-trigger)*. | **`+4` Jury & `+10` extra Drama** *(no self-trigger)*. |
| `sto_10` | Stonewall | **3E** | *Standing Objection* | Start of each turn: **`+4` Block** and retain up to **`10` Block** between turns. | **`+6` Block** / retain up to **`14` Block**. |
| `cha_10` | Chaos Gremlin | **3E** | *Contempt as Art* | When Sanctioned: **`+1` Energy & `+6` Jury**. Playing any `SANCTION` card draws **`1`**. | **`+9` Jury** per Sanction. |

*(Numbers calibrated for Act II's longer 6–8 turn fights; final balance verified via `npm run audit:power` + `scripts/simulate.ts`.)*

## 5. Power Budget Addition (`CARD_POWER_BUDGET.md`)
Add a **`3E` Rare archetype row** (`~32–36` power, since `3E` consumes a full base turn), evaluating `PRECEDENT` payoffs over `~3.5–4` remaining turns (accounting for setup turn delay).

## 6. Boss Relic Interaction Note
- In Spec 05, tune `rel_boss_04` (*Gavel of Precedent*) to **`-1E` on first Precedent played** (instead of `0E`), so a `3E` Precedent becomes `2E` instead of free.

## 7. UI Impact
- **Card Frame:** Distinct *Seal / Ribbon* badge (`PRECEDENT`) + subtle gold-ink border so players instantly know it establishes a permanent ruling and exhausts.
- **Bench Precedent Strip:** Single compact ruling chip right under the Status Ribbon (desktop) or along the stage edge (mobile), since runs are capped at **`1` Precedent**. Tapping shows name and effect.
- **Juice:** Brief `RULING ENTERED` stamp flash + gavel SFX.

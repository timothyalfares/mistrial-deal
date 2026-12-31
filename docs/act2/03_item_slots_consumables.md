# Spec 03 — Briefcase Item Slots (Consumables)

**Status:** Approved

## 1. Concept
A classic roguelike *Potion*-equivalent themed around an underprepared Public Defender's **briefcase items**:
- **Single-use consumables** carried between trials in a small tray (automatically consumed on use).
- **Free action (`0 Energy`)** during `PLAYER_TURN` — does not end your turn or trigger `Judge Stickler` card-type repetition.
- **No rarity tiers & no archetype-specific items** — a tight, flat pool of **8 balanced, universal items** useful to every Public Defender.

## 2. Slot & Interaction Rules
- **Base Capacity:** **`2` slots**, expandable to **`3`** via a **normal pool relic** (`rel_24` *Leather Briefcase*, moved out of the Boss Relic pool).
- **Use Interaction:** **2-tap confirmation** (`tap item → tap "Use"` / `"Cancel"`) to prevent accidental wastes on mobile.
- **When Full:** Earning a new item opens a quick **Swap or Discard** prompt (never silently wastes the drop).
- **Timing:** Combat-only, during `phase === 'PLAYER_TURN'`.
- **Victory-First Tie-Breaker:** If using an item hits `targetJuryScore`, combat ends immediately as `VICTORY`.

## 3. Acquisition Sources
- **Post-Trial Drops:** Rare in Act I (`~15%`), boosted in Act II (`~40%`), guaranteed on **Federal Elites**.
- **Event Drops:** Included as reward/risk options in both Act I & Act II courthouse events.
- **Supply Drop Docket Stop:** New utility node (`kind: 'SUPPLY_DROP'`, *Clerk's Supply Closet*) offering 1 of 2–3 random items (or take 1 + small Sweat heal). Rare in Act I, more frequent in Act II.

## 4. The 8 Approved Universal Items (No Rarity, No Archetype Lock)
All tuned around a tight **`~8–10` power band** (per [CARD_POWER_BUDGET.md](../CARD_POWER_BUDGET.md)) and strictly **universal** (no Evidence-only or Showman-only items):

| ID | Name | Effect | Approx. Power |
|---|---|---|---:|
| `itm_espresso` | **Double Espresso** | **`+2` Energy** this turn, **`+2` Sweat** *(caffeine jitters)*. | `~10.0` |
| `itm_tissues` | **Emergency Tissues** | Heal `6` Sweat. | `~9.0` |
| `itm_binder` | **Thick Binder** | Gain `+7` Block. | `~9.1` |
| `itm_sticky_note` | **Cheat-Sheet Sticky** | Draw `2` cards. | `~8.0` |
| `itm_subpoena` | **Pocket Subpoena** | `-12` Witness Credibility. | `~8.4` |
| `itm_breath_mint` | **Strong Breath Mint** | `-20` Contempt & `+4` Block. | `~8.2` |
| `itm_bagel` | **Bribe Bagel** | `+9` Jury. | `~9.0` |
| `itm_dropped_folder` | **Dropped Folder** | Discard your hand and **draw `4` fresh cards** *(mulligan)*. | Utility / variable |

*(Cut `itm_highlighter`, `itm_foam_finger`, and `itm_whiteout` to keep every drop universally useful and punchy.)*

## 5. Data & Engine Schema
```ts
// src/types/items.ts (new file)
export interface ItemEffects {
  energy?: number;
  sweat?: number;              // negative = heal, positive = self-Sweat (bypasses Block)
  block?: number;
  contempt?: number;
  witness?: number;
  jury?: number;
  draw?: number;
  discardHandAndDraw?: number; // e.g. Dropped Folder = 4
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  effects: ItemEffects;
}
```
- **RunState additions:**
  - `itemSlots: string[]` (length `<= maxItemSlots`)
  - `maxItemSlots: number` (default `2`, `3` with `rel_24`)
  - `draftItemOffer: string | null` (post-trial offer)
- **DocketNodeKind addition:** `'SUPPLY_DROP'`
- **New Actions & Events:**
  - `CombatAction`: `{ type: 'USE_ITEM'; slotIndex: number }`
  - `CombatEvent`: `{ type: 'ITEM_USED'; itemId: string; slotIndex: number; detail: string }`
  - `RunAction`: `{ type: 'CLAIM_DRAFT_ITEM'; replaceSlotIndex?: number }` / `{ type: 'SKIP_DRAFT_ITEM' }` / `{ type: 'DISCARD_ITEM'; slotIndex: number }`
- **Invariants (`src/engine/invariants.ts`):** Add `state.itemSlots.length <= state.maxItemSlots`. Items are not cards, so card conservation is unaffected.
- **Validation (`src/engine/dataLoader.ts`):** Add `items` array (8 items) to `docs/ROSTER_DATA.json` and validate strictly in `dataLoader.ts` + `dataLoader.test.ts`.

## 6. UI Placement (Desktop & Mobile)
- **Desktop:** Compact 2–3 briefcase slots pinned next to Energy or Stash bar. Click → popover (`Use` / `Cancel`).
- **Mobile Portrait (375px) & Landscape:** Compact icon slots in top bar / console edge; tap opens compact bottom sheet with `Use` / `Cancel`. Zero extra height added to card hand.
- **Draft Screen:** Optional loot strip *"Found: Double Espresso"* with `Take` (or `Swap Slot 1/2/3` when full).

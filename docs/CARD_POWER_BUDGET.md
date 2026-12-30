# Mistrial Deal — Card Power Budget

Run `npm run audit:power` anytime to audit all 48 cards in `docs/ROSTER_DATA.json`.

## 1. Rarity × Energy-Cost Budget (Model A)
Tolerance band: `±3.5` power (`OK`).

**Archetype cards (`INV / SHO / STO / CHA`):**

| Energy | Common | Uncommon | Rare |
|---:|---:|---:|---:|
| **0E** *(saves 1E, costs 1 draw)* | `5` | `9` | `13` |
| **1E** *(baseline)* | **`10`** | **`14`** | **`18`** |
| **2E** *(costs 2E, saves 1 draw)* | `18` | `22` | `26` |

**Neutral cards (`NEUTRAL`, `−2` baseline so class identity leads):**

| Energy | Common | Uncommon | Rare |
|---:|---:|---:|---:|
| **0E** | `3` | `7` | `11` |
| **1E** *(baseline)* | **`8`** | **`12`** | **`16`** |
| **2E** | `16` | `20` | `24` |

## 2. Stat Power Weights
- **Jury (`+1`):** `+1.0`
- **Evidence (`+1`):** `+2.0` (matches `GOTCHA_JURY_PER_EVIDENCE = 2`)
- **Block (`+1`):** `+1.3` *(calibrated for `50` Max Sweat vs `94–119` Jury target and Block→Jury synergy)*
- **Draw (`+1`):** `+4.0`
- **Witness Poise (`−1`):** `+0.7`
- **Sweat (`−1` heal / `+1` self):** `+1.5` / `−1.5`
- **Drama (`+10`):** `+1.5` (Showman) / `+1.0` (other); **Drama (`−10` cool):** `+1.0`
- **Contempt (`+10`):** `−1.0` (non-Chaos tax) / `+1.0` (Chaos resource); **Contempt (`−10` relief):** `+1.5`
- **Energy (`+1`):** `+6.5`; **Next Turn `−1` Energy:** `−5.5`
- **Exhaust:** `−1.0`

## 3. Canonical Conditional / Scaling Benchmarks
- `GOTCHA!` payoff: evaluated at `3 Evidence` (`+6.0` power)
- `drawOnGotcha`: `+3.0` per card
- `Per Sanction`: evaluated at `2 Sanctions`
- `refundEnergyIfSanctioned`: `+4.5`
- `juryFromBlockRatio`: evaluated at `10 Block`
- `Drama` ratios (`juryFromDramaRatio`, `blockFromDramaRatio`, `sweatCoolFromDramaRatio`): evaluated at `75 Drama`, `cashOutDrama`: `−1.0`
- `TOTAL CIRCUS` conditional (`bonusAtTotalCircus`, `refundEnergyAtTotalCircus`): `50%` uptime

## 4. Roster & Starter Deck Symmetry
- **Every archetype pool (9 cards):** `3 COM / 4 UNC / 2 RAR`
- **Every starter deck (10 cards):** **`8 COM / 1 UNC / 1 RAR`** = `9` fixed archetype cards (`7 COM / 1 UNC / 1 RAR`) + **`1` deterministic random Neutral `1E COMMON` card** rolled from `run.seed` (Chaos excludes `neu_02` Polite Bow).
- No starter deck includes `neu_07` *Emergency Sidebar* by default.

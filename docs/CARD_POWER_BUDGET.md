# Mistrial Deal — Card Power & Complexity Budget

Run `npm run audit:power` anytime to audit all 58 cards in `docs/ROSTER_DATA.json`.

## 1. Rarity × Energy-Cost Budget
Tolerance band: `±3.5` power (`OK`).

**Archetype cards (`INV / SHO / STO / CHA`):**

| Energy | Common | Uncommon | Rare |
|---:|---:|---:|---:|
| **0E** *(saves 1E, costs 1 draw)* | `3.5` | `7.5` | `11.5` |
| **1E** *(baseline)* | **`7`** | **`11`** | **`15`** |
| **2E** *(costs 2E, saves 1 draw)* | `13` | `17` | `21` |
| **3E** *(Precedents)* | — | — | `31` |

**Neutral cards (`NEUTRAL`, `−1` baseline so class identity leads):**

| Energy | Common | Uncommon | Rare |
|---:|---:|---:|---:|
| **0E** | `2.5` | `6.5` | `10.5` |
| **1E** *(baseline)* | **`6`** | **`10`** | **`14`** |
| **2E** | `12` | `16` | `20` |

## 2. Complexity & Readability Caps
- **`COMMON`:** Max **1–2 effects**; zero conditionals (`If Blocked:` / `At X+ Block:`), zero fractional ratios, zero `Exhaust`.
- **`UNCOMMON` / `RARE`:** Max **2–3 effects**; only clean human-friendly ratios (`1×`, `per 10 Drama`).
- **Plain-English Wording:** No math symbols (`≤`, `→`, `-=`), no abbreviations (`Blk`, `Ev.`), and consistent `Nerve` / `Cool` / `Take` terminology across `src/ui/formatCard.ts`.

## 3. Stat Power Weights
- **Jury (`+1`):** `+1.0`
- **Evidence (`+1`):** `+2.0` (matches `GOTCHA_JURY_PER_EVIDENCE = 2`)
- **Block (`+1`):** `+1.3`
- **Draw (`+1`):** `+4.0`
- **Witness Nerve (`−1`):** `+0.7`
- **Sweat (`−1` heal / `+1` self):** `+1.5` / `−1.5`
- **Drama (`+10`):** `+1.5` (Showman) / `+1.0` (other); **Drama (`−10` cool):** `+1.0`
- **Contempt (`+10`):** `−1.0` (non-Chaos tax) / `+1.0` (Chaos resource); **Contempt (`−10` relief):** `+1.5`
- **Energy (`+1`):** `+6.5`; **Next Turn `−1` Energy:** `−5.5`
- **Exhaust:** `−1.0`

## 4. Roster & Starter Deck Symmetry
- **Every Act I archetype pool (9 cards):** `3 COM / 4 UNC / 2 RAR` (+ `1 UNC / 1 RAR` in Act II = `11` cards)
- **Every starter deck (10 cards):** Strictly **`10 COMMON` cards built from `3` unique cards (`4 + 4 + 2`)**, with `0` random Neutral cards (`randomNeutralCommons: 0`).
- **Trial scaling curve:** Act I Misdemeanor `58` → Felony `88` → Boss `126` → Act II Federal 1 `112` → Federal 2 `130` → Federal Boss `154`.

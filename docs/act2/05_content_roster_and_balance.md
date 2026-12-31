# Spec 05 — Act II Content Roster & Balance Blueprint

**Status:** Approved

## 1. Federal Witnesses (8 New Enemies)
Split **3 `FEDERAL_1` / 3 `FEDERAL_2` / 2 `FEDERAL_BOSS`** so the 6-row Federal Docket can guarantee **zero repeated witnesses** on any path:

| ID | Tier | Concept / Archetype | Signature Intent Twist |
|---|---|---|---|
| `wit_fed_1` | `FEDERAL_1` | **TSA Supervisor Herb** | Procedural stall — Contempt pressure + steady Sweat |
| `wit_fed_2` | `FEDERAL_1` | **HOA Attorney Miranda** | Injects `snc_02` *Gag Notice* + Contempt pressure |
| `wit_fed_3` | `FEDERAL_1` | **IRS Auditor Kenji** | Methodical scaling Sweat + `healWitness` recovery |
| `wit_fed_4` | `FEDERAL_2` | **PR Fixer Celeste** | `redactCards` + Drama spikes (pushes you into risky `TOTAL CIRCUS`) |
| `wit_fed_5` | `FEDERAL_2` | **Tech Lobbyist Brad** | High Credibility + `healWitness` + heavy Sweat *(Elite: `stripBlock`)* |
| `wit_fed_6` | `FEDERAL_2` | **Forensic Influencer Zoe** | Alternates `redactCards` and big Drama turns *(Elite: `drainEvidence`)* |
| `wit_fed_b1` | `FEDERAL_BOSS` | **Solicitor General Vance Sr.** | Father of Act I's ADA! Mixes `snc_02`, `redactCards`, `drainEvidence` & relentless Sweat |
| `wit_fed_b2` | `FEDERAL_BOSS` | **Chief Magistrate Hale** | High Credibility, `stripBlock`, Contempt barrage, Boss Twists |

*(Each witness gets portrait art under `public/assets/`, `idleQuote`, `caseTitle`, `prosecutorName`, and bespoke `intents[]`.)*

## 2. New Cards (~10 Cards, Bringing Roster `48 → 58`)
Focuses on **4 iconic `3E` `PRECEDENT` rulings** (1 per archetype, see [02_precedent_cards.md](02_precedent_cards.md)) + **Act II synergy hooks** (anti-redact, late-game scaling):

- **Investigator (+2):** `inv_10` *Stare Decisis* (`3E` Precedent, RAR), `inv_11` *Freedom of Info* (counter-redact & Evidence dig, COM/UNC).
- **Showman (+2):** `sho_10` *Play to the Cameras* (`3E` Precedent, RAR), `sho_11` *Viral Meltdown* (Act II payoff bridging Drama & Witness Crack, UNC).
- **Stonewall (+2):** `sto_10` *Standing Objection* (`3E` Precedent, RAR), `sto_11` *Steel Briefcase* (Defense + Block-retain / Contempt relief, COM/UNC).
- **Chaos Gremlin (+2):** `cha_10` *Contempt as Art* (`3E` Precedent, RAR), `cha_11` *Leak to the Press* (high-risk curse/Sanction payoff, UNC).
- **Neutral (+2):** `neu_13` *Motion to Unseal* (clears Redaction, draws `1`, small Block/Jury, UNC), `neu_14` *Federal Appeal Brief* (high-impact late-game Exhaust payoff, RAR).

All cards must pass `npm run audit:power` within `±3.5` power band.

### Existing Act I Card Rework Note
- **`inv_02` *Paper Trail* (`INVESTIGATOR`, `1E UNC`):** Currently `{ evidence: 1, jury: 3, draw: 2 }`. Trim draw from `2 → 1` and shift value into extra effects — locked candidate: `{ evidence: 2, jury: 4, block: 2, draw: 1 }` (~`14.6` power, upgrade: `jury: 5, block: 4`) *(alternative offense-tilt to compare in sim: `{ evidence: 2, jury: 3, witness: -4, draw: 1 }` ~`13.8`)*.

## 3. Relics — Fixing Stonewall Gap + Boss Relic Pool
**Real Gap in Act I:** Of `rel_01..rel_20`, **Stonewall has 0 archetype relics** (Investigator 3, Showman 4, Chaos Gremlin 3, All 10).

### New Regular Pool Relics (4 — added to regular pool)
| ID | Archetype | Name | Effect |
|---|---|---|---|
| `rel_21` | Stonewall | **Heavy Law Book** | Start each combat with `+5` Block. |
| `rel_22` | Stonewall | **Brass Paperweight** | Whenever you retain Block across turns, gain `+2` bonus Jury. |
| `rel_23` | Stonewall | **Tweed Elbow Patch** | First time each turn you play a `DEFENSE` card while at `>= 8` Block, reduce Witness Credibility by `-3`. |
| `rel_24` | All | **Leather Briefcase** | **`+1` Item Slot** (`2 → 3`) & gain `1` random Item on pickup. |

### New Federal Boss Relics (5 — "Pick 1 of 2" after Act I Boss)
| ID | Name | Upside | Catch / Cost |
|---|---|---|---|
| `rel_boss_01` | **Black Espresso Thermos** | **`+1` Max Energy** every turn | Start every trial with `+15` Contempt |
| `rel_boss_02` | **Federal Bar Pin** | **`+1` Card Draw** every turn | Enemies deal `+1` unblocked Sweat |
| `rel_boss_03` | **Gavel of Precedent** | First `PRECEDENT` played each trial costs **`-1` Energy** & grants `+5` Jury *(if none drafted, guarantees `+1` Precedent slot in Act II drafts)* | Max Sweat `-5` |
| `rel_boss_04` | **Shady Retainer** | Start every trial with **`+10` Jury & heal `4` Sweat** | Cannot trigger `TOTAL CIRCUS` bonuses on Turn 1 |
| `rel_boss_05` | **Sealed Affidavit** | Immune to `redactCards` + gain `+2` Block when a Curse is added | **`+12` Target Jury** *(flat)* |

*(Wait: keep Boss Relic catches punchy and readable in one short line — tune catches in `scripts/simulate.ts` so every relic feels genuinely exciting to pick!)*

## 4. New Federal Judges (3 New `JudgeRuleId`s)
| ID | Name | Rule ID | Summary |
|---|---|---|---|
| `judge_redact` | Judge Blackout | `SEALED_RECORD` | First card drawn on Turn 3 & Turn 5 is Redacted. |
| `judge_precedent` | Justice Marshall | `PRECEDENT_COURT` | First `PRECEDENT` played each trial grants `+1` Energy & `+5` Jury. |
| `judge_burden` | Judge Stern | `BURDEN_SHIFT` | Cracking a Witness grants `+5` extra Jury, but enemy Sweat is `+2` until first Crack. |

## 5. New Boss Twists (3–4 Appellate Twists)
| ID | Name | Effect |
|---|---|---|
| `twist_injunction` | Injunction! | Redact `2` cards in your next hand and `+1` Energy to counter. |
| `twist_gag_notice` | Courtroom Gag! | Add `1` `snc_02` *Gag Notice* to your discard pile & cool Drama `-25`. |
| `twist_en_banc` | En Banc Override! | Witness regains `20` Credibility & `+10` Max Credibility, `stripBlock` `6`. |
| `twist_record_sealed` | Record Sealed! | Drain all Evidence (min `0`) and gain `+1` random Item to fight back. |

## 6. New Breaking News Headlines (4 Federal Headlines)
| ID | Sample Headline | Effect |
|---|---|---|
| `news_scotus_watch` | *"SCOTUS CLERK TWEETS FROM GALLERY"* | First `PRECEDENT` costs `0` (or `+6` starting Jury). |
| `news_cspan_surge` | *"C-SPAN RATINGS BEAT SUPER BOWL"* | Start at `+30` Drama, `+1` Jury on first card each turn. |
| `news_leak_scandal` | *"BRIEFCASE FOUND IN COURTHOUSE FOUNTAIN"* | Start with `1` random Item in an open slot, `+10` Contempt. |
| `news_appeal_mania` | *"LIVESTREAM HITS 4M CONCURRENT VIEWERS"* | Target Jury `+10%`, Turn 1 `+1` Energy. |

## 7. New Jury Profiles (2), Witness Traits (2), Federal Events (4)
- **Jury Profiles:** *Retired Judges* (bonus on `PRECEDENT` / crack, higher target) & *Constitutional Nerds* (bonus on `DEFENSE` + `SETUP` variety).
- **Witness Traits:** *Redaction-Happy* (occasional redact aura / harder first hit) & *Media Trained* (higher Credibility, Drama spike on Crack).
- **Courthouse Events (Act II):**
  1. *Federal Law Library* (install free upgrade / draft `PRECEDENT` / heal Sweat)
  2. *The Clerk's Whisper* (free random Item vs risky gamble for Relic + `snc_02`)
  3. *Courthouse Security Checkpoint* (purge card / lose item for maxSweat / walk away)
  4. *Lobbyist's Coffee Cart* (full heal + `+1` `snc_01` curse vs rare card vs walk away)

## 8. Simulation Balance Targets (`scripts/simulate.ts`)
- Current Act I `STANDARD` smart-bot win rate: `~40%` (after commit `ac86ed7`).
- **Act I + Act II Full Run Target:**
  - `STANDARD`: `~22–30%` full Act II clear rate (feels earned, ~55–65% of Act I winners survive Act II).
  - `SUPREME`: `~10–18%` full Act II clear rate.
  - All 4 archetypes within `±8%` of each other.

## 9. Approved Defaults
1. **8 Federal Witnesses:** Locked as drafted (with `stripBlock`/`drainEvidence` reserved for Elites & Bosses per Spec 04; portrait names/art can be refined during asset creation).
2. **4 New Regular Relics (`rel_21..rel_24`):** Added to **both Act I & Act II** pools so Stonewall parity and *Leather Briefcase* (`+1` Item Slot) work from Act I onward.
3. **10 New Cards (`48 → 58`):** Locked as drafted (verified against `npm run audit:power` + `scripts/simulate.ts`).

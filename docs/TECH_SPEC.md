# Mistrial Deal — Technical Specification

## 1. Architecture Overview
- **UI Layer:** React + TypeScript + Vite (stateless renderer, consumes immutable `{ state, events }` snapshots).
- **Simulation Layer (`src/engine/`):** Pure headless TypeScript. Zero DOM/React/Capacitor imports, zero `Math.random()` / `Date.now()` calls.
- **Data Layer (`docs/ROSTER_DATA.json`):** Single source of truth for cards, sanction cards, relics, starter decks, and trial encounters. Validated at runtime by `dataLoader.ts`.
- **Platform Layer (`src/services/PlatformService.ts`):** Abstract interface for storage, audio, haptics, and platform lifecycle.

## 2. Folder Structure
```text
src/
├── engine/
│   ├── rng.ts            # Pure deterministic Mulberry32 PRNG advancing rngState
│   ├── state.ts          # CombatState, CardInstance, CombatEvent, TrialConfig & initializers
│   ├── reducer.ts        # Pure transition dispatcher: (state, action, roster) => { state, events }
│   ├── resolver.ts       # Deterministic card play, Drama/Contempt/Sanction, GOTCHA!, Witness Crack
│   ├── relics.ts         # Structured deterministic handlers for all 20 relics
│   ├── invariants.ts     # Runtime state invariant checker (used in tests & simulator)
│   └── dataLoader.ts     # Loads & strictly validates docs/ROSTER_DATA.json
├── types/
│   ├── cards.ts
│   ├── relics.ts
│   ├── trials.ts
│   └── platform.ts
├── services/
│   ├── PlatformService.ts
│   └── WebPlatformService.ts
└── ui/                   # Phase 2+ React components
scripts/
└── simulate.ts           # Headless CLI playtester / balance verifier
```

## 3. Core State Machine Schema
```ts
export type Archetype = 'INVESTIGATOR' | 'SHOWMAN' | 'STONEWALL' | 'CHAOS_GREMLIN';
export type DramaTier = 'ORDERLY' | 'HEATED' | 'UNHINGED' | 'EXPLOSIVE' | 'TOTAL_CIRCUS';

export interface CardInstance {
  instanceId: string;     // Deterministic ID (e.g., "c_1", "c_2")
  cardId: string;         // Template ID from ROSTER_DATA.json
}

export interface EnemyIntent {
  name: string;
  sweat?: number;
  drama?: number;
  contempt?: number;
}

export interface CombatState {
  seed: number;
  rngState: number;               // Advancing Mulberry32 internal uint32 state
  nextInstanceSeq: number;        // Monotonic counter for deterministic CardInstance IDs
  trialId: string;
  archetype: Archetype;
  turn: number;
  phase: 'PLAYER_TURN' | 'ENEMY_TURN' | 'VICTORY' | 'DEFEAT';

  energy: number;
  maxEnergy: number;
  sweat: number;                  // Current pressure taken (lose at maxSweat)
  maxSweat: number;
  block: number;                  // Temporary Sweat mitigation for current turn
  drama: number;                  // 0..100 (cools -5 at end of enemy turn)
  contempt: number;               // 0..99 (resets to 0 on Sanction at >= 100)
  sanctionsCount: number;         // Total times 100% Contempt triggered

  juryScore: number;              // Current persuasion score
  targetJuryScore: number;        // Win threshold for this trial
  witnessCredibility: number;     // 0..maxWitnessCredibility
  maxWitnessCredibility: number;
  witnessBroken: boolean;         // True after hitting 0 until end of enemy turn
  intentIndex: number;            // Index into trial.intents

  evidenceStacks: number;         // Consumed by GOTCHA! payoffs
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  relicIds: string[];
  triggeredRelicsThisTrial: string[];
  triggeredRelicsThisTurn: string[];
  activeLog: string[];
}
```

### Structured Domain Events (`CombatEvent`)
The reducer returns `{ state: CombatState; events: CombatEvent[] }` so UI animations, SFX, and haptics react to typed events instead of parsing strings:
- `TURN_STARTED` (`turn`, `drawnCount`)
- `CARD_PLAYED` (`instanceId`, `cardId`, `costPaid`)
- `GOTCHA_TRIGGERED` (`cardId`, `consumedEvidence`, `bonusJury`)
- `TOTAL_CIRCUS_TRIGGERED` (`drama`)
- `SANCTION_ISSUED` (`sanctionsCount`, `sanctionInstanceId`)
- `WITNESS_CRACKED` (`bonusJury`)
- `WITNESS_RECOVERED` (`witnessCredibility`)
- `RELIC_TRIGGERED` (`relicId`, `detail`)
- `UNPLAYED_SANCTION_STING` (`cardId`, `sweatTaken`)
- `ENEMY_ACTION_RESOLVED` (`intentName`, `sweatBlocked`, `sweatTaken`, `dramaDelta`, `contemptDelta`)
- `TRIAL_WON` (`juryScore`, `turn`)
- `TRIAL_LOST` (`sweat`, `turn`)

### Actions (`CombatAction`)
- `{ type: 'PLAY_CARD'; handIndex: number }`
- `{ type: 'END_TURN' }`

## 4. Randomized Courtroom Pools (Decoupled from `trials`)
In addition to `cards`, `sanctionCards`, `relics`, and baseline `trials`, `docs/ROSTER_DATA.json` defines 5 deterministic courtroom pools rolled per run in `src/engine/run.ts` (`buildDocketMap`):
- `judges` (5): `WAKE_UP_JURY`, `STRICT_PROCEDURE`, `CIRCUS_BENCH`, `FAST_DOCKET`, `NO_COOLING`.
- `juryProfiles` (5): trial-level persuasion bonuses and `targetJuryMultiplier`.
- `jurorTypes` (6): 5 unique seats per trial at `JUROR_SEAT_THRESHOLDS = [15, 35, 55, 75, 90]`, flipped once via `checkJurorFlips` (supports chain flips on Witness Crack).
- `witnessTraits` (6): demeanor modifiers (`maxWitnessMultiplier`, first-hit reduction, Crack bonuses, intent skew, Drama-on-hit).
- `witnesses` (11): portrait path, idle quote, case title, prosecutor name, and custom `intents[]`.

`createCombatState` accepts optional overrides for each pool so direct combat tests remain backward-compatible with baseline `trial_01`–`trial_03` definitions while full runs compose fresh courtrooms from `run.seed`. Row 2 branches into `node_f1` (Courtroom A) and `node_f2` (Courtroom B) with guaranteed distinct judges, jury profiles, witness traits, and witnesses.

## 5. Exact Resolution Rules & Deterministic Order

### Trial Initialization (`createCombatState`)
1. Initialize `rngState = seed >>> 0`, base `maxEnergy = 3`, `maxSweat = 50`.
2. Apply trial-start relics:
   - `rel_20` (*Public Defender Badge*): `maxSweat += 5`
   - `rel_01` (*Coffee-Stained Briefcase*): `evidenceStacks += 2`
   - `rel_10` (*Courtroom Sketch*): `drama = Math.min(100, drama + 25)`
3. Build `CardInstance[]` from starter deck (or custom deck list), shuffle deterministically with Mulberry32.
4. Run Turn 1 Start:
   - `block = hasRelic('rel_12') ? 2 : 0` (*Lucky Tie Pin*, also `+2 Block` on Witness Crack)
   - Draw `4 + (hasRelic('rel_06') ? 1 : 0)` cards (*Pocket Statute Book*).

### Effective Card Cost
- Base `card.cost`.
- If `card.id === 'snc_01'` and `hasRelic('rel_15')` (*Bailiff's Donut*) not triggered this trial: `0`.
- If `card.cost === 2` and `hasRelic('rel_13')` (*Broken Watch*) not triggered this turn: `Math.max(0, card.cost - 1)`.

### Play Card Resolution Order (`PLAY_CARD`)
1. **Validate:** Must be `phase === 'PLAYER_TURN'`, `handIndex` in bounds, and `energy >= effectiveCost`. Invalid actions throw or return unchanged state with error (no mutation).
2. **Pay Cost & Remove from Hand:** Subtract `effectiveCost` from `energy`; splice instance out of `hand`.
3. **Snapshot Pre-State:** Capture `preEvidence = state.evidenceStacks` and `preDrama = state.drama`.
4. **Drama Update:**
   - `dramaDelta = (effects.drama ?? 0) + (card.archetype === 'SHOWMAN' && hasRelic('rel_07') ? 5 : 0)`.
   - Clamp `drama` to `[0, 100]`.
   - If `preDrama < 100 && drama === 100`: emit `TOTAL_CIRCUS_TRIGGERED`; if `rel_17` (*Tape Recorder*), `evidenceStacks += 1`; if `rel_11` (*Energy Drink*) not used this turn, `energy += 1` and mark `rel_11` used this turn.
5. **Block & Self-Sweat:**
   - `blockGain = (effects.block ?? 0) + (effects.blockPerSanction ?? 0) * sanctionsCount + dramaBlockGain`.
   - Add `blockGain` to `block`; apply `multiplyBlock` if present.
   - If `effects.sweat > 0`: add directly to `sweat` (self-inflicted Sweat bypasses Block). If `effects.sweat < 0`: heal `sweat = Math.max(0, sweat + effects.sweat)`.
6. **Contempt & Sanctions:**
   - `contemptDelta = effects.contempt ?? 0`.
   - `contempt = Math.max(0, contempt + contemptDelta)`.
   - If `contempt >= 50` and `hasRelic('rel_03')` (*Squeaky Gavel*) not triggered this trial: `energy += 1`, mark `rel_03` triggered this trial.
   - If `contempt >= 100`:
     - `sanctionsCount += 1`, `contempt = 0` (clean reset, no overflow).
     - Mint new `snc_01` (*Contempt Fine*) `CardInstance` and push to `discardPile`; emit `SANCTION_ISSUED`.
     - *Shredded Receipt* (`rel_09`) repeats the card for 0 Energy after it directly triggers a Sanction and leaves the trial active. This can happen once per turn. The original card stays out of draw and discard until both plays finish.
     - If `hasRelic('rel_19')` (*Judge's Cold Coffee*): gain `+1` Evidence and heal `2` Sweat.
   - If `effects.refundEnergyIfSanctioned` and `sanctionsCount > 0`: `energy += effects.refundEnergyIfSanctioned`.
7. **Evidence & `GOTCHA!` Resolution:**
   - `gotchaTriggered = Boolean(card.isGotchaPayoff && preEvidence > 0)`.
   - If `gotchaTriggered`:
     - `consumedEvidence = preEvidence`; `evidenceStacks -= consumedEvidence` (removes all pre-existing stacks; preserves any Evidence added by `rel_17` on the same card).
     - `gotchaBonusJury = consumedEvidence * 2 + (hasRelic('rel_04') ? 4 : 0)`.
     - If `effects.refundEnergyOnGotcha`: `energy += effects.refundEnergyOnGotcha`.
     - Emit `GOTCHA_TRIGGERED`.
   - Apply `effects.evidence`:
     - If `(effects.evidence ?? 0) > 0` and `hasRelic('rel_08')` (*Duct-Taped Glasses*) not used this turn: add `+1` extra Evidence and mark `rel_08` used this turn.
     - `evidenceStacks = Math.max(0, evidenceStacks + evidenceDelta)`.
8. **Witness Credibility & Witness Crack:**
   - `witnessDelta = (effects.witness ?? 0) + (effects.witnessPerSanction ?? 0) * sanctionsCount`.
   - If `witnessDelta < 0` and `hasRelic('rel_14')` (*Red Marker*): `witnessDelta -= 2`.
   - `witnessCredibility = Math.max(0, witnessCredibility + witnessDelta)`.
   - If `witnessCredibility === 0 && !witnessBroken`:
     - `witnessBroken = true`.
     - `crackBonus = drama === 100 ? Math.floor(10 * 1.5) : 10`; `juryScore += crackBonus`.
     - Emit `WITNESS_CRACKED`.
9. **Jury Score:**
   - Showman tier bonus (applies to `SHOWMAN` cards with `(effects.jury ?? 0) > 0`):
     - `0–24` (`ORDERLY`): `+0`
     - `25–49` (`HEATED`): `+1`
     - `50–74` (`UNHINGED`): `+2`
     - `75–100` (`EXPLOSIVE` / `TOTAL_CIRCUS`): `+4`
   - Sum raw Jury gain:
     - `effects.jury ?? 0`
     - `+ (effects.juryPerSanction ?? 0) * sanctionsCount`
     - `+ (effects.juryFromBlockRatio ? Math.floor(block * effects.juryFromBlockRatio) : 0)`
     - `+ (gotchaTriggered ? gotchaBonusJury : 0)`
     - `+ showmanTierBonus`
     - `+ (drama === 100 && effects.bonusAtTotalCircus ? effects.bonusAtTotalCircus : 0)`
     - `+ (card.type === 'DEFENSE' && hadBlockBeforePlay && hasRelic('rel_02') ? 2 : 0)` (*Cheap Polyester Suit*)
     - `+ (card.archetype === 'CHAOS_GREMLIN' && hasRelic('rel_18') ? 3 : 0)`
   - If `rawJury > 0` and `drama === 100`: `finalJury = Math.floor(rawJury * 1.5)`, else `rawJury`.
   - `juryScore += finalJury`.
10. **Card Draw:**
    - `drawCount = (effects.draw ?? 0) + (gotchaTriggered ? (effects.drawOnGotcha ?? 0) : 0)`.
    - Draw `drawCount` cards deterministically (reshuffling `discardPile` into `drawPile` when `drawPile` empties).
11. **Card Destination:**
    - Push played instance to `exhaustPile` if `effects.exhaust`, else `discardPile`.
12. **Victory / Defeat Check (Victory-First):**
    - If `juryScore >= targetJuryScore` → `phase = 'VICTORY'`, emit `TRIAL_WON`.
    - Else if `sweat >= maxSweat` → `phase = 'DEFEAT'`, emit `TRIAL_LOST`.

### End Turn & Enemy Turn Order (`END_TURN`)
1. **Unplayed Hand Penalties:**
   - For each card left in `hand` with `effects.unplayedEndOfTurnSweat` (e.g., `snc_01` = `3`):
     - Compute `sting = drama === 100 ? Math.ceil(base * 1.5) : base`.
     - If `hasRelic('rel_05')` (*Stress Ball*): `sting = Math.max(0, sting - 1)`.
     - Add `sting` directly to `sweat` (unblocked); emit `UNPLAYED_SANCTION_STING`.
2. **Discard Remaining Hand:** Move all remaining `hand` cards into `discardPile`.
3. **Check Defeat:** If `sweat >= maxSweat` → `phase = 'DEFEAT'`, emit `TRIAL_LOST`, stop.
4. **Resolve Telegraphed Enemy Intent:**
   - Sweat attack:
     - `incoming = intent.sweat ?? 0`.
     - If `witnessBroken`: `incoming = Math.floor(incoming * 0.5)`.
     - If `drama === 100`: `incoming = Math.ceil(incoming * 1.5)`.
     - `blocked = Math.min(block, incoming)`; `block -= blocked`; `unblocked = incoming - blocked`.
     - If `unblocked > 0 && hasRelic('rel_05')`: `unblocked = Math.max(0, unblocked - 1)`.
     - `sweat += unblocked`.
   - Enemy Drama & Contempt deltas resolve with the exact same `TOTAL_CIRCUS` / Sanction hooks.
   - Emit `ENEMY_ACTION_RESOLVED`.
5. **Post-Enemy Cleanup:**
   - If `witnessBroken`: `witnessBroken = false`, `witnessCredibility = maxWitnessCredibility`, emit `WITNESS_RECOVERED`.
   - Natural Drama cooldown: `drama = Math.max(0, drama - 5)`.
   - Advance `intentIndex = (intentIndex + 1) % trial.intents.length`.
6. **Victory / Defeat Check (Victory-First):**
   - If `juryScore >= targetJuryScore` → `phase = 'VICTORY'`, emit `TRIAL_WON`, stop.
   - Else if `sweat >= maxSweat` → `phase = 'DEFEAT'`, emit `TRIAL_LOST`, stop.
7. **Start Next Player Turn:**
   - `turn += 1`, `triggeredRelicsThisTurn = []`.
   - `block = Math.max(hasRelic('rel_16') ? Math.min(6, Math.floor(block * 0.5)) : 0, cardRetained)` (*Folded Note* / `retainBlockCap` / `retainAllBlock`).
   - `energy = maxEnergy`.
   - If `drama === 100 && hasRelic('rel_11')`: `energy += 1`, mark `rel_11` used this turn.
   - Draw `4` cards; emit `TURN_STARTED`.

## 6. PlatformService Contract
```ts
export interface PlatformService {
  saveRun(serializedState: string): Promise<void>;
  loadRun(): Promise<string | null>;
  clearRun(): Promise<void>;
  playSfx(sfxId: string): void;
  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void;
}
```

## 7. Testing & Guardrail Strategy (Vitest)
1. **Architecture Guardrail Test:** Fails if any file in `src/engine/` imports `react`, `capacitor`, `window`, `document`, `Math.random`, or `Date.now`.
2. **Schema Validation Test:** Fails if `docs/ROSTER_DATA.json` fails strict validation or card/relic counts drift.
3. **Determinism & Replay Test:** Identical seed + identical action sequence produces byte-identical `CombatState` and `CombatEvent[]`.
4. **State Invariants (checked after every action):**
   - `0 <= drama <= 100`, `0 <= contempt < 100`, `0 <= witnessCredibility <= maxWitnessCredibility`, `energy >= 0`, `sweat >= 0`, `block >= 0`.
   - Strict card conservation: `drawPile.length + hand.length + discardPile.length + exhaustPile.length === initialDeckSize + sanctionsCount`.
5. **Full Roster Coverage:** Dedicated deterministic tests covering all 48 cards, `snc_01`, all 20 relics, Witness Crack, `TOTAL_CIRCUS`, `GOTCHA!` combos (including `inv_09`), Sanctions, and simultaneous win/loss tie-breaking.

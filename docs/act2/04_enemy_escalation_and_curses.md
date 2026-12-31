# Spec 04 — Enemy Escalation & New Curse (`snc_02`)

**Status:** Approved

## 1. Why Act II Needs Smarter Enemies
In Act I, every `EnemyIntent` is strictly `{ name, sweat?, drama?, contempt? }`. Extending intents with **tactical verbs** plus a second curse makes Federal courtrooms feel genuinely adversarial instead of *"same puzzle, bigger math."*

## 2. Extended `EnemyIntent` Schema
```ts
export interface EnemyIntent {
  name: string;
  sweat?: number;
  drama?: number;
  contempt?: number;
  // Act II extensions (all optional — 100% backward-compatible with Act I)
  redactCards?: number;              // Redact N random cards drawn next turn (+1E tax)
  addCurseId?: 'snc_01' | 'snc_02';  // Insert 1 curse into discard pile
  stripBlock?: number;               // Remove up to N Block (Elites & Bosses only)
  drainEvidence?: number;            // Remove up to N Evidence stacks (Elites & Bosses only)
  healWitness?: number;              // Witness regains N Credibility (capped at max)
}
```
> **UX Rule:** Never stack more than **2 effects** on a single intent badge, so the telegraphed Intent Badge stays scannable at `375px` mobile width.

### Approved `redactCards` Rule
- Enemy queues `pendingRedactions += intent.redactCards` (applied when the next player turn draws its hand).
- Mark `N` deterministic random cards in the newly drawn hand with `redacted: true` (via `rngState` — zero `Math.random()`).
- **Redacted effect:** Playing a redacted card costs **`+1` extra Energy** (still playable, never deadlocks your turn). Redaction clears cleanly at the end of the turn.

### Approved `stripBlock` / `drainEvidence` Guardrail
- Used sparingly on **Federal Elites & Bosses only** so Stonewall & Investigator never feel hard-countered every fight.
- Caps: `drainEvidence` at **`1–2`**, `stripBlock` at **`4–6`** (or `50%`).

## 3. New Curse: `snc_02` — *Gag Notice*
Compare side-by-side with existing `snc_01` (*Contempt Fine*):

| Property | `snc_01` Contempt Fine (Act I+) | `snc_02` Gag Notice (Act II) |
|---|---|---|
| Cost | `1E` + `2` self-Sweat | `1E` |
| On Play | **Exhaust** (`+2` Jury for Chaos Gremlin) | **Exhaust** (`-10` Drama) |
| Unplayed in Hand | `+3` unblocked Sweat | **`+10` Contempt & `-1` Draw next turn** |
| Source | Reaching `100%` Contempt (or `twist_media_leak`) | Act II enemy intents / Judge / Boss Twist |

- **Counterplay:** Can be paid out directly, or discarded out of hand using `itm_dropped_folder` (*Dropped Folder*, Spec 03) to avoid the unplayed penalty.
- **Chaos Gremlin interaction:** Playing `snc_02` counts as a `SANCTION` card (so `cha_10` *Contempt as Art* draws `1`!), **without** incrementing `sanctionsCount` (`sanctionsCount` remains strictly 100% Contempt slaps / `issueSanction`).

## 4. Invariant Impact (`src/engine/invariants.ts`)
Currently `twist_media_leak` calls `issueSanction` (incrementing `sanctionsCount`). For curses injected directly via `addCurseId` / `twist_gag_notice` without issuing a Sanction, track `addedCursesCount` on `CombatState`:
```ts
const expectedTotal = initialDeckSize + state.sanctionsCount + state.addedCursesCount;
```
Also track `nextTurnDrawPenalty?: number` for `snc_02` unplayed penalties (clamped so player always draws at least `1` card).

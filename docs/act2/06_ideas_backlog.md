# Spec 06 — Act II Polish & Deferred Backlog

**Status:** Approved

## 1. Included in Act II Scope
### A. Multi-Phase Federal Bosses
- Act II Bosses (`wit_fed_b1`, `wit_fed_b2`) switch from **Phase 1 (*Opening Arguments*)** to **Phase 2 (*Closing Rebuttal*)** at `50%` Target Jury (or when their first Boss Twist triggers), swapping their `intents[]` loop to a deadlier `phase2Intents[]` set.
- Engine fields: optional `phase2Intents?: EnemyIntent[]` on `WitnessDefinition`, `bossPhase: 1 | 2` on `CombatState`, typed event `BOSS_PHASE_SHIFTED`.
- UI: Stamp banner flash (`CLOSING REBUTTAL`) with gavel impact — zero new portrait art required.

### B. Inline Card Keyword Tooltips
- Tapping/hovering keywords on cards (`PRECEDENT`, `REDACT`, `CRACK`, `GOTCHA!`, `TOTAL CIRCUS`, `EXHAUST`, `SANCTION`) opens a compact 1-line glossary pill.
- Essential on mobile (`375px`) now that Act II introduces `PRECEDENT`, `REDACT`, and `snc_02` *Gag Notice*.

### C. Act II Visual & Audio Atmosphere
- **Visuals:** Marble/slate-navy CSS palette shift via `data-act="2"`, embossed Federal Seal stamp replacing the Municipal rubber stamp, subtle rain/overhead lamp tweak inside `CourtroomAtmosphere`.
- **Audio:** Deeper gavel reverb on Act II Boss twists & Federal stamp SFX (wired through `PlatformService.playSfx`).

## 2. Deferred to Post-Act II Branches
- **Retainer Fees (Gold) + Shady Paralegal Shop:** Deferred (keeps Act II lean; natural Act II.5 follow-up paired with Item Slots).
- **Appeal Bond Opt-In Challenge:** Deferred.
- **Achievements & Firm Rank (*Junior Intern → Managing Partner*):** Deferred to its own pre-mobile branch (per `docs/MONETIZATION_PLAN.md`).

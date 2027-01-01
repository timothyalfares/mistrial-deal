# Mistrial Deal — Game Design Document (GDD)

## 1. High Concept
**Mistrial Deal** is a *Slay the Spire*-style courtroom roguelike deckbuilder. You play as an underprepared **Public Defender** trying to survive absurd trials, cross-examine hostile witnesses, and win over the jury before the judge throws you in jail.

- **Tone:** Sharp, chaotic, comedic courtroom drama.
- **Visual Style:** Clean 2D editorial/illustrated ink style—high contrast, crisp typography, tactile cards, gavel/docket motifs.
- **Platforms:** Web / Steam first, wrapped with Capacitor for iOS & Android.

## 2. Core Combat Loop
Each trial encounter is a turn-based puzzle built around **3 tactical pressure points** (Jury Persuasion, Witness Credibility, and Judicial Patience), telegraphed Prosecutor/Witness intents, and 4 signature meters:

1. **Sweat (Player Health / Composure):**
   - Represents your composure under fire.
   - Prosecutors and hostile witnesses telegraph their next-turn intent (Sweat, Drama, or Contempt pressure). Reaching `maxSweat` loses the trial.
   - Mitigation cards (*Objection!*, *Request Sidebar*, *Motion to Delay*) grant **Block** to absorb incoming Sweat. Self-inflicted Sweat costs on cards bypass Block.
   - **Simultaneous Win/Loss Tie-Breaker:** If a single action hits both `targetJuryScore` and `maxSweat`, **Victory takes precedence**.

2. **Witness Credibility (Breakable Poise Bar):**
   - Every witness starts with a Credibility pool. Cross-examination cards reduce it.
   - Dropping Witness Credibility to `0` **CRACKS** the witness: you gain an instant **+10 Jury Score** burst, and their next Sweat attack is **halved** (`Math.floor(sweat * 0.5)`). After that shaken turn, the witness recovers back to full Credibility.

3. **Drama Tiers & `TOTAL CIRCUS` (Push-Your-Luck):**
   - Theatrical plays and risky stunts raise the **Drama** meter (`0–100`). Drama cools naturally by **-5** at the end of every enemy turn.
   - Escalating Drama grants flat Jury bonuses to *Showman* Jury-scoring cards:
     - **Tier 0 (`0–24` — Orderly):** `+0` Jury
     - **Tier 1 (`25–49` — Heated):** `+1` Jury
     - **Tier 2 (`50–74` — Unhinged):** `+2` Jury
     - **Tier 3 (`75–99` — Explosive):** `+4` Jury
     - **`TOTAL CIRCUS` (`100`):** `+4` Showman Jury bonus, PLUS **all positive Jury gains are amplified by +50%** (`Math.floor(jury * 1.5)`) and **all incoming enemy/end-of-turn Sweat is amplified by +50%** (`Math.ceil(sweat * 1.5)`).

4. **Contempt & Sanctions (`100% CONTEMPT`):**
   - Antagonizing the bench increases the Judge's **Contempt** meter (`0–100`).
   - At `>= 100` Contempt, the Judge slaps you with a **Sanction**: `sanctionsCount` increments, Contempt resets cleanly to `0` (no overflow), and a **Contempt Fine** (`snc_01`) curse card is added to your discard pile.
   - `sanctionsCount` **persists for the entire trial** — paying/exhausting a **Contempt Fine** removes the curse from your deck without lowering your Sanction count.
   - **Contempt Fine (`snc_01`):** Costs 1 Energy & 2 self-Sweat to **Exhaust** out of your deck; if left unplayed in hand at end of turn, it stings for **+3 unblocked Sweat**. As **Chaos Gremlin**, playing a Contempt Fine turns it into a stunt for **+2 Jury**.
   - *Chaos Gremlin* builds intentionally trigger Sanctions to scale offensive and defensive payoffs.

5. **`GOTCHA!` Combos:**
   - Sequencing **Evidence / Setup** cards into `isGotchaPayoff` cards triggers a **`GOTCHA!`** burst whenever you have `evidenceStacks > 0` *before* playing the payoff card.
   - Triggering `GOTCHA!` consumes **all** current Evidence stacks, grants **+2 bonus Jury per Evidence consumed**, and fires the card's bonus refund/draw effects. Playing a payoff card with `0` Evidence still resolves its base effects without triggering `GOTCHA!`.
   - Payoff cards that also generate Evidence (like *Subpoena Surprise*) apply their own Evidence *after* the `GOTCHA!` check so they act as combo extenders rather than self-triggering from zero.

## 3. Public Defender Archetypes
1. **The Investigator:** Methodical Evidence stacking, deck manipulation, and high-multiplier `GOTCHA!` traps.
2. **The Showman:** High-Drama theatrics, jury-swinging monologues, surfing the edge of `TOTAL CIRCUS`.
3. **The Stonewall:** Fortifying Block across turns, doubling the wall (*Bury in Paperwork*), and cashing out Block into huge Jury slams (*Stonewall Stare*) or witness-cracking Nerve hits (*Procedural Trap*).
4. **The Chaos Gremlin:** Sequence cards to hit 100% Contempt with the move you want to repeat. Shredded Receipt replays it for free once per turn. Sanctions still add Fines and power up the Gremlin's payoffs.

## 4. Run Structure & Randomized Courtrooms
- Branching docket map across escalating trials (Minor Misdemeanors → **two competing Felony courtrooms** → Supreme Showdown).
- Every trial node is deterministically composed from `run.seed` by mixing **5 independent courtroom pools**:
  - **Witness Pool** (2 witnesses per tier with distinct portraits, quotes, case titles, and intent loops).
  - **Witness Traits** (*Nervous*, *Smug*, *Well-Coached*, *Loose Lips*, *Hot-Headed*, *Over-Actor*).
  - **Presiding Judges** (*Judge Snooze*, *Judge Stickler*, *Justice Chaos*, *Judge Rush*, *Judge Velvet*).
  - **Jury Profiles** (*True-Crime Addicts*, *Tabloid Regulars*, *Retired Paralegals*, *Hungover Night-Shift*, *Impatient Commuters*).
  - **5 Individual Juror Seats** (rolled per trial at `15 / 35 / 55 / 75 / 90%`, flipping once for immediate icon-badged bonuses).
- All rolled courtroom modifiers are previewed on the Docket Map before you choose a path or draft rewards.
- Between trials: draft cards, collect stash items, purge cards, or cut shady plea bargains.

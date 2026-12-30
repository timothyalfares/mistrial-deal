# Mistrial Deal — Project Rules

You are building **Mistrial Deal**, a courtroom roguelike deckbuilder (formerly *Bad Counsel* / *Overruled*).

## Source of Truth
- Game design & rules: `docs/mistrial_deal_gdd.md`
- Card & relic data (48 cards, 20 relics): `docs/ROSTER_DATA.json`
- Engine schema & state machine: `docs/TECH_SPEC.md`

Always follow the definitions in those files for mechanics (**Sweat**, **Drama** tiers & `TOTAL CIRCUS`, **Contempt** & **Sanctions** at 100%, and **`GOTCHA!`** combos) and the 4 Public Defender archetypes (**Investigator**, **Showman**, **Stonewall**, **Chaos Gremlin**).

## Tech Stack & Architecture
- **Frontend:** React + TypeScript + Vite (wrapped with Capacitor for iOS/Android).
- **Decoupled Engine:** All game rules, combat resolution, RNG seeding, and state transitions MUST live in a pure, headless TypeScript engine (`src/engine/`). Never put game logic inside React components.
- **Platform Layer:** Isolate saves, audio, haptics, and native hooks behind a `PlatformService` interface (`src/services/PlatformService.ts`).
- **Data-Driven:** Load cards, relics, and archetypes directly from `docs/ROSTER_DATA.json` with strict TypeScript types.

## Visual & UI Direction
- Clean, tactile 2D editorial/illustrated courtroom style (sharp ink, high contrast, crisp typography).
- Keep the card-game and courtroom identity unmistakable (cards, gavel, docket motifs).
- Avoid generic 3D effects, bloated gradients, or formulaic dashboard layouts.
- Design for mobile ergonomics and responsive desktop play.

## Workflow
- Keep changes small and focused; propose a plan (`/plan`) before multi-file edits.
- Write deterministic Vitest unit tests for `src/engine/` whenever adding or changing card or combat logic.

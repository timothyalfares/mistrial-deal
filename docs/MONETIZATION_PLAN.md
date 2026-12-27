# Mistrial Deal — App Store & Google Play Monetization Plan

Goal: Monetize cleanly on iOS & Android **without ever obstructing gameplay** (no forced ads, no energy timers, no pay-to-win).

---

## 1. Recommended Model — Free-to-Try + One-Time `Full Bar License`

*Proven by Slice & Dice and Dawncaster — maximizes installs while protecting indie trust.*

- **Free Tier (Zero ads, zero timers):**
  - Full **Act I** (5-trial Docket)
  - 2 Public Defenders: **The Investigator** & **The Showman**
  - Case History, Breaking News, Courthouse Incidents
- **One-Time IAP — `Full Bar License` (`$4.99–$6.99` USD):**
  - Unlocks **The Stonewall** & **The Chaos Gremlin**
  - Unlocks **Supreme Appeals** (Nightmare Double-Twist Boss)
  - Full **Achievements & Firm Rank**
  - Access to future **Act II** updates (or sold separately as DLC — see below)

**Why this wins:** Low friction for cold App Store/Play Store traffic, high conversion from players who finish their first Act I run, zero ad SDK bloat, and 100% offline-friendly.

---

## 2. Alternatives to Consider

### Option B — Straight Paid Premium (`$3.99–$4.99`)
*Proven by Balatro and Slay the Spire.*
- Zero IAP logic, purest prestige, works 100% offline.
- Requires stronger organic marketing — best paired with the **free Vercel web version** acting as the demo funnel.

### Option C — Expansion Packs & Pure Cosmetics *(Stackable with Option A or B)*
- **DLC Case Books (`$1.99–$2.99`):** e.g., *Act II: Federal Appeals* (new Judges, 6 new Witnesses, new Boss Twists, 12 new Cards) or *Defender #5: The Corrupt Prosecutor*.
- **Cosmetic Packs (`$0.99–$1.99`):** Card-stock themes (*Midnight Noir*, *Yellow Legal Pad*, *Classified Redacted*), gold gavel skin, witness portrait frames.
- Zero balance impact.

### Option D — Opt-In Rewarded Ads *(Fallback only if keeping 100% free)*
- Never force interstitials or combat banners.
- Only strictly opt-in buttons (e.g., *1× Draft Reroll per run* or *1× Retrial on Defeat*).
- Optional `$2.99` Remove Ads / Supporter Pass.
- *Trade-off:* Slightly weakens the editorial noir aesthetic and adds AdMob + iOS ATT privacy compliance.

---

## 3. Hard Red Lines (What to Strictly Avoid)
- Forced interstitial ads after trials or deaths.
- Stamina / daily energy timers.
- Paid permanent stat boosts (`+1 Energy`, `+10 Max Sweat`, stronger cards).
- Banner ads on the combat screen.

---

## 4. Phased Rollout
1. **Web Launch (Vercel):** 100% free demo & community feedback funnel.
2. **Pre-Mobile Value Build:** **Batch 4 (Achievements & Firm Rank)** + **Act II (*Federal Appeals*)** + real foley SFX (gavel, paper, stamp, crowd).
3. **Mobile Launch (Capacitor iOS/Android):** Ship with **Option A (`Full Bar License` `$4.99`)**, wired behind the existing `PlatformService` interface (e.g., via RevenueCat for unified StoreKit + Play Billing).

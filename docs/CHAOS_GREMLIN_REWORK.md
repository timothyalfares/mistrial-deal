# Chaos Gremlin — Say It Again!

Shredded Receipt (`rel_09`), the Chaos Gremlin's starting relic, replaces its flat +4 Jury bonus with a free replay.

> **Shredded Receipt**  
> Once per turn, when a card pushes Contempt to 100, automatically play it again for free.

The player decides which move to repeat by ordering their cards. The judge still issues the usual Fine. The repeat adds its own Contempt, so the Gremlin gets a head start on the next Sanction. There is no extra Sweat cost or prompt.

## One hand, three plays

At 85 Contempt, any of these starter cards can trigger the relic. Each costs 1 Energy total. Assume unupgraded cards, no other modifiers and enough cards to draw.

| First card played | Combined result | Contempt afterward |
| --- | --- | --- |
| Insult the Bailiff | Gain 14 Jury | 35 |
| Cite Bird Law | Draw 4 cards | 20 |
| Fake Fainting | Gain 10 Block and clear up to 4 Sweat | 18 |

At 80 Contempt, Fake Fainting only gets you to 98. Play it first to defend, then decide whether to double the Jury gain or the draw.

## How the engine should resolve it

1. Trigger on the first card each player turn that reaches 100 through its own Contempt or the judge's Strict Procedure penalty. Neutral cards qualify. Enemy actions, boss twists, Mistrial Deal and end-of-turn penalties cannot spend the trigger.
2. Apply normal Sanction effects, including the counter, reset and Fine. Finish the original play. Skip the repeat if the trial has ended.
3. Mark Shredded Receipt used in the existing per-turn relic list. Replay the same upgraded or base card against the updated board at zero Energy, even if the player spent their last Energy. Apply the card's effects again, including Contempt, draw, refunds and any printed costs in Sweat. Move the physical card only once.
4. Further Sanctions resolve normally. The repeat cannot trigger another repeat. Resolve both plays within one action, so the existing save flow needs no pending decision.

## Balance check

**SAY IT AGAIN!** appears on the triggering card before play and as a relic notification when it fires.

Each row uses 1,000 matched smart-bot seeds with the same card-selection policy. The comparison checks for Mistrial Deal eligibility before the bot attempts it.

| Mode | First-trial defeat, before → after | Act I clear, before → after | Run win, before → after |
| --- | ---: | ---: | ---: |
| Standard | 9.6% → 8.8% | 34.1% → 48.8% | 15.5% → 31.3% |
| Supreme | 20.7% → 13.8% | 15.9% → 30.9% | 3.6% → 14.4% |
| Act I demo, Standard | 9.6% → 8.8% | 36.0% → 50.3% | 36.0% → 50.3% |

All runs completed. The bot uses its existing single-play previews. A human playtest can show whether players deliberately save different cards for the moment the judge intervenes.

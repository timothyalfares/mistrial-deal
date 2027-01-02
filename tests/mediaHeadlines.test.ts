import { describe, expect, it } from 'vitest';
import {
  getCardById,
  getMediaHeadlineById,
  loadRosterData,
} from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import { previewCardOutcome } from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { createRunState, dispatchRun } from '../src/engine/run';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 2B — Surprise Breaking News Media Headlines', () => {
  it('loads all 10 headlines with randomized headline label variants', () => {
    expect(roster.mediaHeadlines).toHaveLength(10);
    for (const h of roster.mediaHeadlines) {
      expect(h.headlines.length).toBeGreaterThanOrEqual(2);
    }
    expect(getMediaHeadlineById(roster, 'news_bad_review').turn1BonusEnergy).toBe(1);
    expect(() => getMediaHeadlineById(roster, 'nope')).toThrow(/Unknown media headline id/);
  });

  it('Viral Courtroom Clip opens trial at +35 Drama and emits MEDIA_HEADLINE_ACTIVE', () => {
    const init = createCombatState(roster, {
      seed: 1,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_viral_clip',
      mediaHeadlineText: 'Law Meme Page Posts Your Face!',
    });
    expect(init.state.drama).toBe(35);
    expect(init.state.mediaHeadlineText).toBe('Law Meme Page Posts Your Face!');
    expect(
      init.events.some(
        (e) =>
          e.type === 'MEDIA_HEADLINE_ACTIVE' &&
          e.headlineId === 'news_viral_clip' &&
          e.headlineText === 'Law Meme Page Posts Your Face!',
      ),
    ).toBe(true);
  });

  it('True-Crime Podcast trims Witness Max Nerve by 20% universally (no dead Evidence)', () => {
    const init = createCombatState(roster, {
      seed: 2,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_podcast',
    });
    expect(init.state.maxWitnessCredibility).toBe(Math.round(18 * 0.8));
    expect(init.state.evidenceStacks).toBe(0);
  });

  it('Bad Review starts at +15 Contempt with +1 Energy on Turn 1 only', () => {
    const init = createCombatState(roster, {
      seed: 3,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_bad_review',
    });
    expect(init.state.contempt).toBe(15);
    expect(init.state.energy).toBe(4);
    const next = dispatch({ ...init.state, hand: [] }, { type: 'END_TURN' }, roster);
    expect(next.state.energy).toBe(3); // Turn 2 returns to base maxEnergy
  });

  it('Snack Scandal opens at +20 Contempt, +10 Drama, and +4 Jury', () => {
    const init = createCombatState(roster, {
      seed: 4,
      archetype: 'CHAOS_GREMLIN',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_snack_scandal',
    });
    expect(init.state.contempt).toBe(20);
    expect(init.state.drama).toBe(10);
    expect(init.state.juryScore).toBe(4);
  });

  it('Prosecutor Ex opens at +6 Jury and +10 Contempt (universal, no dead Evidence)', () => {
    const init = createCombatState(roster, {
      seed: 5,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_prosecutor_ex',
    });
    expect(init.state.evidenceStacks).toBe(0);
    expect(init.state.juryScore).toBe(6);
    expect(init.state.contempt).toBe(10);
  });

  it('Leak Scandal opens at +10 Contempt and trims Witness Max Nerve by 15% (no dead Evidence)', () => {
    const init = createCombatState(roster, {
      seed: 7,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      relicIds: [],
      mediaHeadlineId: 'news_leak_scandal',
    });
    expect(init.state.contempt).toBe(10);
    expect(init.state.maxWitnessCredibility).toBe(Math.round(18 * 0.85));
    expect(init.state.evidenceStacks).toBe(0);
  });

  it('no media headline grants archetype-locked Evidence', () => {
    for (const h of roster.mediaHeadlines) {
      expect(h.startingEvidence ?? 0, `${h.id} grants dead Evidence`).toBe(0);
    }
  });

  it('VIP Watching boosts Target Jury +10% and grants +1 Jury on the first card each turn (matching preview)', () => {
    const init = createCombatState(roster, {
      seed: 6,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01', 'inv_01'],
      relicIds: [],
      mediaHeadlineId: 'news_vip_watching',
    });
    expect(init.state.targetJuryScore).toBe(Math.round(58 * 1.1));

    const start = {
      ...init.state,
      judgeRuleId: null,
      hand: [
        { instanceId: 'v1', cardId: 'inv_01' },
        { instanceId: 'v2', cardId: 'inv_01' },
      ],
    };
    const card = getCardById(roster, 'inv_01');
    expect(previewCardOutcome(start, card).finalJury).toBe(6); // 5 + 1
    const r1 = dispatch(start, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r1.state.juryScore).toBe(6);

    expect(previewCardOutcome(r1.state, card).finalJury).toBe(5); // second card no bonus
    const r2 = dispatch(r1.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(r2.state.juryScore).toBe(11);

    const deckSize =
      init.state.drawPile.length +
      init.state.hand.length +
      init.state.discardPile.length +
      init.state.exhaustPile.length;
    assertCombatInvariants(r2.state, deckSize);
  });

  it('never assigns a headline to node_m1 and propagates rolled headlines on later stages', () => {
    let sawHeadline = false;
    let sawPlain = false;
    const seenTexts = new Set<string>();

    for (let seed = 1; seed <= 40; seed++) {
      const { state } = createRunState(roster, { seed, archetype: 'SHOWMAN' });
      const m1 = state.mapNodes.find((n) => n.id === 'node_m1');
      expect(m1?.mediaHeadlineId).toBeUndefined();

      const laterTrials = state.mapNodes.filter(
        (n) => n.kind === 'TRIAL' && n.id !== 'node_m1',
      );
      const withNews = laterTrials.filter((n) => n.mediaHeadlineId !== undefined);
      // Unique headlines per run
      expect(new Set(withNews.map((n) => n.mediaHeadlineId)).size).toBe(withNews.length);

      for (const n of withNews) {
        sawHeadline = true;
        if (n.mediaHeadlineText) seenTexts.add(n.mediaHeadlineText);
      }
      if (withNews.length < laterTrials.length) sawPlain = true;

      const boss = state.mapNodes.find((n) => n.id === 'node_b1');
      if (boss?.mediaHeadlineId) {
        const preBoss = state.mapNodes.find((n) => n.nextIds.includes('node_b1'))!;
        const ready = {
          ...state,
          currentNodeId: preBoss.id,
          completedNodeIds: ['node_m1', 'node_f1', preBoss.id],
        };
        const entered = dispatchRun(ready, { type: 'SELECT_NODE', nodeId: 'node_b1' }, roster);
        expect(entered.state.activeCombat?.mediaHeadlineId).toBe(boss.mediaHeadlineId);
        expect(entered.state.activeCombat?.mediaHeadlineText).toBe(boss.mediaHeadlineText);
      }
    }

    expect(sawHeadline).toBe(true);
    expect(sawPlain).toBe(true);
    expect(seenTexts.size).toBeGreaterThan(6); // confirms randomized label variants!
  });
});

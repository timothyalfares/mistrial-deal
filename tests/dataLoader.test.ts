import { describe, expect, it } from 'vitest';
import {
  getCardById,
  getInstanceCardDef,
  getJudgeById,
  getJurorTypeById,
  getJuryProfileById,
  getMediaHeadlineById,
  getTrialById,
  getWitnessById,
  getWitnessTraitById,
  loadRosterData,
  validateRosterData,
} from '../src/engine/dataLoader';

describe('ROSTER_DATA.json validation', () => {
  const roster = loadRosterData();

  it('matches expected counts for cards, sanctions, relics, starters, and trials', () => {
    expect(roster.meta.cardCount).toBe(roster.cards.length);
    expect(roster.meta.relicCount).toBe(roster.relics.length);
    expect(roster.meta.trialCount).toBe(roster.trials.length);
    expect(roster.cards).toHaveLength(66);
    expect(roster.sanctionCards).toHaveLength(2);
    expect(roster.relics).toHaveLength(29);
    expect(roster.items).toHaveLength(8);
    expect(roster.judges).toHaveLength(8);
    expect(roster.juryProfiles).toHaveLength(5);
    expect(roster.jurorTypes).toHaveLength(6);
    expect(roster.witnessTraits).toHaveLength(6);
    expect(roster.witnesses).toHaveLength(19);
    expect(roster.bossTwists).toHaveLength(11);
    expect(roster.mediaHeadlines).toHaveLength(10);
    expect(roster.trials).toHaveLength(6);
    expect(roster.archetypes).toEqual([
      'INVESTIGATOR',
      'SHOWMAN',
      'STONEWALL',
      'CHAOS_GREMLIN',
    ]);
    for (const arch of roster.archetypes) {
      const starter = roster.starterDecks[arch];
      expect(starter.cardIds).toHaveLength(10);
      expect(starter.randomNeutralCommons ?? 0).toBe(0);
    }
  });

  it('resolves cards, sanction cards, and trials by id', () => {
    expect(getCardById(roster, 'inv_06').name).toBe('GOTCHA: Contradiction');
    expect(getCardById(roster, 'inv_06')).toMatchObject({ rarity: 'COMMON' });
    expect(getCardById(roster, 'inv_07')).toMatchObject({ rarity: 'RARE' });
    expect(getCardById(roster, 'inv_09')).toMatchObject({ rarity: 'RARE' });
    expect(getCardById(roster, 'snc_01').type).toBe('SANCTION');
    expect(getJudgeById(roster, 'judge_chaos').ruleId).toBe('CIRCUS_BENCH');
    expect(getJuryProfileById(roster, 'jury_true_crime').targetJuryMultiplier).toBe(1.08);
    expect(getJurorTypeById(roster, 'juror_energizer').shortLabel).toBe('+1E');
    expect(getWitnessTraitById(roster, 'trait_smug').maxWitnessMultiplier).toBe(1.25);
    expect(getWitnessById(roster, 'wit_trevor').tier).toBe('FELONY');
    expect(getMediaHeadlineById(roster, 'news_viral_clip').startingDrama).toBe(35);
    expect(getTrialById(roster, 'trial_03').tier).toBe('BOSS');
  });

  it('fails loudly on invalid schema data', () => {
    expect(() => validateRosterData(null)).toThrow(/root must be an object/);
    expect(() => validateRosterData({ meta: {} })).toThrow(/meta\.title/);
    expect(() => getCardById(roster, 'nonexistent')).toThrow(/Unknown card id/);
    expect(() => getTrialById(roster, 'nonexistent')).toThrow(/Unknown trial id/);
    expect(() => getJudgeById(roster, 'nonexistent')).toThrow(/Unknown judge id/);
    expect(() => getJuryProfileById(roster, 'nonexistent')).toThrow(/Unknown jury profile id/);
    expect(() => getJurorTypeById(roster, 'nonexistent')).toThrow(/Unknown juror type id/);
    expect(() => getWitnessTraitById(roster, 'nonexistent')).toThrow(/Unknown witness trait id/);
    expect(() => getWitnessById(roster, 'nonexistent')).toThrow(/Unknown witness id/);
    expect(() => getMediaHeadlineById(roster, 'nonexistent')).toThrow(/Unknown media headline id/);
  });

  it('caches upgraded card definitions by reference for memoized CardView equality', () => {
    const first = getInstanceCardDef(roster, { instanceId: 'u1', cardId: 'inv_06', upgraded: true });
    const second = getInstanceCardDef(roster, { instanceId: 'u2', cardId: 'inv_06', upgraded: true });
    expect(first).toBe(second);
    expect(first.name).toBe('GOTCHA: Contradiction+');
  });
});

import { describe, expect, it } from 'vitest';
import { loadRosterData } from '../src/engine/dataLoader';
import { dispatch } from '../src/engine/reducer';
import { createCombatState } from '../src/engine/state';

const roster = loadRosterData();

describe('Batch 2B — Individual Juror Seats', () => {
  it('flips each juror once when crossing its threshold and applies its perk', () => {
    const init = createCombatState(roster, {
      seed: 20,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_06'],
      relicIds: [],
      jurorSeatIds: [
        'juror_energizer',
        'juror_evidence',
        'juror_drama',
        'juror_contempt',
        'juror_shield',
      ],
    });

    // targetJuryScore is 112; thresholds are 15%, 35%, 55%, 75%, 90%
    // Start at 40 jury (35.7%), crossing seat 0 (15%) and seat 1 (35%) on next Jury gain
    const armed = {
      ...init.state,
      judgeRuleId: null,
      juryScore: 10,
      energy: 1,
      evidenceStacks: 1,
      hand: [{ instanceId: 'j1', cardId: 'inv_06' }], // costs 1, refunds 1 on GOTCHA, grants 8+3=11 -> 21 (>=15% = 16.8)
    };

    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    // Seat 0 (juror_energizer) flipped -> +1 Energy
    expect(res.state.jurorSeats[0]?.flipped).toBe(true);
    expect(res.state.jurorSeats[1]?.flipped).toBe(false);
    expect(res.state.energy).toBe(2); // 1 - 1 + 1 (gotcha refund) + 1 (energizer juror)
    expect(
      res.events.some((e) => e.type === 'JUROR_FLIPPED' && e.jurorId === 'juror_energizer'),
    ).toBe(true);

    // Playing another card without crossing seat 1 must NOT double-trigger seat 0
    const again = {
      ...res.state,
      energy: 2,
      hand: [{ instanceId: 'j2', cardId: 'inv_06' }],
    };
    const res2 = dispatch(again, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res2.events.some((e) => e.type === 'JUROR_FLIPPED' && e.seatIndex === 0)).toBe(false);
  });

  it('triggers drama, contempt, shield, and skeptic witness crack chain flips cleanly', () => {
    const init = createCombatState(roster, {
      seed: 21,
      archetype: 'SHOWMAN',
      trialId: 'trial_01',
      deckCardIds: ['sho_01'],
      relicIds: [],
      jurorSeatIds: [
        'juror_skeptic',
        'juror_drama',
        'juror_contempt',
        'juror_shield',
        'juror_evidence',
      ],
    });

    // Place witness at 5 credibility so Skeptic (-8) cracks it (+10 Jury),
    // pushing total Jury from 18 (16%, flips seat 0) to 28... if start jury is 32 + 8 (sho_01) = 40 (35.7%),
    // Wait: make juryScore 10 + 8 = 18 (16.1%) -> flips Skeptic (-8W -> CRACK +10 Jury -> 28)...
    // Instead start at 26 + 8 (sho_01) = 34 (30.4%) -> Skeptic cracks (+10) -> 44 (39.3%) -> CHAIN FLIPS Drama!
    const armed = {
      ...init.state,
      judgeRuleId: null,
      juryScore: 26,
      witnessCredibility: 5,
      drama: 0,
      contempt: 20,
      block: 0,
      hand: [{ instanceId: 's1', cardId: 'sho_01' }], // +10 Jury, +20 Drama
    };

    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.witnessBroken).toBe(true);
    expect(res.state.juryScore).toBe(46); // 26 + 10 + 10 (crack)
    expect(res.state.jurorSeats[0]?.flipped).toBe(true); // skeptic
    expect(res.state.jurorSeats[1]?.flipped).toBe(true); // drama chain-flipped from crack bonus!
    expect(res.state.drama).toBe(35); // 20 (sho_01) + 15 (juror_drama)
    expect(
      res.events.filter((e) => e.type === 'JUROR_FLIPPED').map((e) => e.jurorId),
    ).toEqual(['juror_skeptic', 'juror_drama']);
  });

  it('triggers contempt reduction, shield block, and evidence perks on multi-seat jump', () => {
    const init = createCombatState(roster, {
      seed: 22,
      archetype: 'STONEWALL',
      trialId: 'trial_01',
      deckCardIds: ['sho_07'],
      relicIds: [],
      jurorSeatIds: [
        'juror_contempt',
        'juror_shield',
        'juror_evidence',
        'juror_energizer',
        'juror_drama',
      ],
    });

    const armed = {
      ...init.state,
      judgeRuleId: null,
      juryScore: 38, // +19 from sho_07 -> 57 (63.3%) -> flips seats 0 (15%), 1 (35%), 2 (55%)
      contempt: 30,
      block: 0,
      evidenceStacks: 0,
      hand: [{ instanceId: 'm1', cardId: 'sho_07' }],
    };

    const res = dispatch(armed, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.state.contempt).toBe(18); // 30 - 12
    expect(res.state.block).toBe(6);
    expect(res.state.evidenceStacks).toBe(1);
    expect(res.state.jurorSeats.slice(0, 3).every((s) => s.flipped)).toBe(true);
    expect(res.state.jurorSeats.slice(3).every((s) => !s.flipped)).toBe(true);
  });

  it('does not crash or flip when jurorSeats is empty (backward compatible)', () => {
    const init = createCombatState(roster, {
      seed: 23,
      archetype: 'INVESTIGATOR',
      trialId: 'trial_01',
      deckCardIds: ['inv_01'],
      relicIds: [],
    });
    expect(init.state.jurorSeats).toEqual([]);
    const res = dispatch(init.state, { type: 'PLAY_CARD', handIndex: 0 }, roster);
    expect(res.events.some((e) => e.type === 'JUROR_FLIPPED')).toBe(false);
  });
});

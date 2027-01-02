import { describe, expect, it } from 'vitest';
import { computeMistrialDealSweat, getDramaTierBadge } from '../src/ui/combatViewHelpers';
import {
  contemptRing,
  dealStampState,
  dramaRing,
  endTurnTone,
  pipRingPositions,
  ringDashOffset,
  seatStatus,
  seatStatuses,
  sweatRing,
} from '../src/ui/components/hud/hudHelpers';

describe('HUD helpers (src/ui/components/hud/hudHelpers.ts)', () => {
  it('flags Sweat danger at 60%, marks 50% bailout notch, and projects lethal KO!', () => {
    expect(sweatRing(29, 50).danger).toBe(false);
    expect(sweatRing(29, 50).notchFraction).toBe(0.5);
    expect(sweatRing(30, 50)).toMatchObject({ fraction: 0.6, danger: true, circus: false });
    expect(sweatRing(80, 50).fraction).toBe(1);
    expect(sweatRing(5, 0).fraction).toBe(0);

    const projected = sweatRing(10, 50, 6);
    expect(projected.hasProjection).toBe(true);
    expect(projected.projectedFraction).toBeCloseTo(0.32);
    expect(projected.thresholdPip).toBeNull();

    const lethal = sweatRing(44, 50, 8);
    expect(lethal.danger).toBe(true);
    expect(lethal.thresholdPip).toBe('KO!');
  });

  it('flags Total Circus at 100 Drama and projects CIRCUS! threshold', () => {
    expect(dramaRing(99).circus).toBe(false);
    expect(dramaRing(100)).toMatchObject({ fraction: 1, danger: false, circus: true });

    const proj = dramaRing(82, 20);
    expect(proj.hasProjection).toBe(true);
    expect(proj.projectedFraction).toBe(1);
    expect(proj.thresholdPip).toBe('CIRCUS!');
  });

  it('maps Contempt fraction and projects SANCT! threshold', () => {
    expect(contemptRing(35).fraction).toBeCloseTo(0.35);
    const proj = contemptRing(90, 12);
    expect(proj.hasProjection).toBe(true);
    expect(proj.projectedFraction).toBe(1);
    expect(proj.thresholdPip).toBe('SANCT!');
  });

  it('computes ring dash offset', () => {
    const c = 2 * Math.PI * 20;
    expect(ringDashOffset(0, 20)).toBeCloseTo(c);
    expect(ringDashOffset(1, 20)).toBeCloseTo(0);
    expect(ringDashOffset(0.5, 20)).toBeCloseTo(c / 2);
    expect(ringDashOffset(2, 20)).toBeCloseTo(0);
  });

  it('scopes Drama tier Jury bonus badges to Showman while keeping TOTAL CIRCUS for all', () => {
    expect(getDramaTierBadge(40, 'SHOWMAN')).toBe('+1');
    expect(getDramaTierBadge(55, 'SHOWMAN')).toBe('+2');
    expect(getDramaTierBadge(80, 'SHOWMAN')).toBe('+3');
    expect(getDramaTierBadge(100, 'SHOWMAN')).toBe('×1.5');

    expect(getDramaTierBadge(40, 'INVESTIGATOR')).toBeNull();
    expect(getDramaTierBadge(80, 'STONEWALL')).toBeNull();
    expect(getDramaTierBadge(100, 'INVESTIGATOR')).toBe('×1.5');
  });

  it('matches engine Mistrial Deal Sweat rounding for odd values', () => {
    expect(computeMistrialDealSweat(29)).toEqual({ nextSweat: 14, sweatSaved: 15 });
    expect(computeMistrialDealSweat(26)).toEqual({ nextSweat: 13, sweatSaved: 13 });
    expect(computeMistrialDealSweat(25)).toEqual({ nextSweat: 12, sweatSaved: 13 });
  });

  it('resolves seat status', () => {
    expect(seatStatus(40, 40)).toBe('convinced');
    expect(seatStatus(10, 40, { flipped: true })).toBe('convinced');
    expect(seatStatus(30, 40)).toBe('leaning');
    expect(seatStatus(0, 20)).toBe('idle');
    expect(seatStatus(10, 60, { circus: true })).toBe('shocked');
  });

  it('derives all five seats from jury progress', () => {
    expect(seatStatuses(50, false)).toEqual(['convinced', 'convinced', 'leaning', 'idle', 'idle']);
    expect(seatStatuses(42, false)).toEqual(['convinced', 'convinced', 'idle', 'idle', 'idle']);
  });

  it('places pips clockwise starting at 12 o\u2019clock', () => {
    const pips = pipRingPositions(4);
    expect(pips[0]).toEqual({ left: 50, top: 0 });
    expect(pips[1]?.left).toBeCloseTo(100);
    expect(pips[2]?.top).toBeCloseTo(100);
    expect(pipRingPositions(0)).toEqual([]);
  });

  it('chooses the End Turn tone', () => {
    expect(endTurnTone(true, 3)).toBe('lethal');
    expect(endTurnTone(false, 3)).toBe('fine');
    expect(endTurnTone(false, 0)).toBe('normal');
  });

  it('derives DealStamp state', () => {
    expect(dealStampState(true, 34, 32)).toBe('ready');
    expect(dealStampState(false, 34, 32)).toBe('need_energy');
    expect(dealStampState(false, 12, 32)).toBe('need_sweat');
  });
});

import { useEffect, useRef, useState } from 'react';
import type { CombatEvent, CombatState } from '../engine/state';
import type { FloatingPopup } from './components/FloatingPopups';

export type ImpactKind = 'hit' | 'gotcha' | 'sweat' | 'sanction' | 'crack' | 'circus' | null;
export type WitnessAnimKind = 'flinch' | 'crack' | 'smug' | null;

export interface EnemyHitCallout {
  seq: number;
  sweatTaken: number;
  sweatBlocked: number;
  fineSting: number;
  intentName: string;
  tone: 'sweat' | 'mixed' | 'blocked';
}

export interface MeterBumpState {
  jury: boolean;
  sweat: boolean;
  drama: boolean;
  contempt: boolean;
  block: boolean;
  evidence: boolean;
  energy: boolean;
}

export interface CombatJuiceState {
  popups: FloatingPopup[];
  impactSeq: number;
  impactKind: ImpactKind;
  activeImpactKind: ImpactKind;
  witnessSeq: number;
  witnessKind: WitnessAnimKind;
  activeWitnessKind: WitnessAnimKind;
  enemyAttackSeq: number;
  activeIntentLunge: boolean;
  enemyHitCallout: EnemyHitCallout | null;
  activeEnemyHitCallout: EnemyHitCallout | null;
  turnBanner: { seq: number; turn: number } | null;
  activeTurnBanner: { seq: number; turn: number } | null;
  triggeredRelicIds: string[];
  activeRelicIds: string[];
  relicPulseSeq: number;
  activeMeterBump: MeterBumpState;
  meterPulse: {
    jury: number;
    sweat: number;
    drama: number;
    contempt: number;
    block: number;
    evidence: number;
    energy: number;
  };
}

const INITIAL_PULSE = {
  jury: 0,
  sweat: 0,
  drama: 0,
  contempt: 0,
  block: 0,
  evidence: 0,
  energy: 0,
};

const INITIAL_BUMP: MeterBumpState = {
  jury: false,
  sweat: false,
  drama: false,
  contempt: false,
  block: false,
  evidence: false,
  energy: false,
};

const INITIAL_JUICE: CombatJuiceState = {
  popups: [],
  impactSeq: 0,
  impactKind: null,
  activeImpactKind: null,
  witnessSeq: 0,
  witnessKind: null,
  activeWitnessKind: null,
  enemyAttackSeq: 0,
  activeIntentLunge: false,
  enemyHitCallout: null,
  activeEnemyHitCallout: null,
  turnBanner: null,
  activeTurnBanner: null,
  triggeredRelicIds: [],
  activeRelicIds: [],
  relicPulseSeq: 0,
  activeMeterBump: INITIAL_BUMP,
  meterPulse: INITIAL_PULSE,
};

/**
 * Pure UI-only animation driver. Observes resolved engine state + CombatEvents
 * and produces short-lived transient visual cues without touching game logic.
 * Transient `active*` fields auto-expire inside this hook (which stays mounted
 * above the portrait/landscape branch) so rotating never replays stale cues.
 */
export function useCombatJuice(
  state: CombatState,
  events: CombatEvent[],
  actionSeq: number,
): CombatJuiceState {
  const prevRef = useRef<{ trialId: string; actionSeq: number; state: CombatState }>({
    trialId: state.trialId,
    actionSeq,
    state,
  });
  const timersRef = useRef<Record<string, number>>({});
  const [juice, setJuice] = useState<CombatJuiceState>(INITIAL_JUICE);

  const clearAllTimers = () => {
    for (const key of Object.keys(timersRef.current)) {
      window.clearTimeout(timersRef.current[key]);
      delete timersRef.current[key];
    }
  };

  const scheduleClear = (key: string, ms: number, clearFn: (cur: CombatJuiceState) => CombatJuiceState) => {
    const existing = timersRef.current[key];
    if (existing !== undefined) {
      window.clearTimeout(existing);
    }
    timersRef.current[key] = window.setTimeout(() => {
      delete timersRef.current[key];
      setJuice(clearFn);
    }, ms);
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  useEffect(() => {
    const prev = prevRef.current;

    // Reset cleanly when starting a brand-new trial/run
    if (prev.trialId !== state.trialId || actionSeq === 0) {
      prevRef.current = { trialId: state.trialId, actionSeq, state };
      clearAllTimers();
      setJuice(INITIAL_JUICE);
      return;
    }

    if (prev.actionSeq === actionSeq) return;

    const p = prev.state;
    prevRef.current = { trialId: state.trialId, actionSeq, state };

    const popups: FloatingPopup[] = [];
    const makeId = (key: string) => `${actionSeq}_${key}`;

    const dJury = state.juryScore - p.juryScore;
    const dSweat = state.sweat - p.sweat;
    const dBlock = state.block - p.block;
    const dPoise = state.witnessCredibility - p.witnessCredibility;
    const dDrama = state.drama - p.drama;
    const dContempt = state.contempt - p.contempt;
    const dEv = state.evidenceStacks - p.evidenceStacks;
    const dEnergy = state.energy - p.energy;

    if (dJury > 0) {
      popups.push({ id: makeId('jury'), text: `+${dJury} Jury`, tone: 'jury', slot: 'jury' });
    }
    if (dPoise < 0) {
      popups.push({ id: makeId('poise'), text: `${dPoise} Poise`, tone: 'witness', slot: 'witness' });
    }
    if (dSweat > 0) {
      popups.push({ id: makeId('sweat'), text: `+${dSweat} Sweat`, tone: 'sweat', slot: 'sweat' });
    } else if (dSweat < 0) {
      popups.push({ id: makeId('cool'), text: `${dSweat} Sweat`, tone: 'jury', slot: 'sweat' });
    }
    if (dDrama !== 0) {
      popups.push({
        id: makeId('drama'),
        text: `${dDrama > 0 ? '+' : ''}${dDrama} Drama`,
        tone: 'drama',
        slot: 'drama',
      });
    }
    if (dContempt !== 0) {
      popups.push({
        id: makeId('contempt'),
        text: `${dContempt > 0 ? '+' : ''}${dContempt} Contempt`,
        tone: 'contempt',
        slot: 'contempt',
      });
    }
    if (dBlock > 0) {
      popups.push({ id: makeId('blk'), text: `+${dBlock} Blk`, tone: 'block', slot: 'desk' });
    }
    if (dEv > 0) {
      popups.push({ id: makeId('ev'), text: `+${dEv} Ev`, tone: 'evidence', slot: 'desk' });
    }

    const enemyAction = events.find((e) => e.type === 'ENEMY_ACTION_RESOLVED');
    if (enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED') {
      if (enemyAction.sweatBlocked > 0 && enemyAction.sweatTaken === 0) {
        popups.push({ id: makeId('blocked'), text: 'BLOCKED!', tone: 'blocked', slot: 'sweat' });
      } else if (enemyAction.sweatBlocked > 0) {
        popups.push({
          id: makeId('partblk'),
          text: `Blk ${enemyAction.sweatBlocked}`,
          tone: 'block',
          slot: 'sweat',
        });
      }
    }

    const hasGotcha = events.some((e) => e.type === 'GOTCHA_TRIGGERED');
    const hasCrack = events.some((e) => e.type === 'WITNESS_CRACKED');
    const hasCircus = events.some((e) => e.type === 'TOTAL_CIRCUS_TRIGGERED');
    const hasSanction = events.some((e) => e.type === 'SANCTION_ISSUED');
    const hasFineSting = events.some((e) => e.type === 'UNPLAYED_SANCTION_STING');
    const fineStingTotal = events.reduce(
      (sum, e) => sum + (e.type === 'UNPLAYED_SANCTION_STING' ? e.sweatTaken : 0),
      0,
    );
    const turnStarted = events.find((e) => e.type === 'TURN_STARTED');
    const triggeredRelicIds = events
      .filter((e): e is Extract<CombatEvent, { type: 'RELIC_TRIGGERED' }> => e.type === 'RELIC_TRIGGERED')
      .map((e) => e.relicId);

    const enemySweatTaken =
      enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED' ? enemyAction.sweatTaken : 0;
    const enemySweatBlocked =
      enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED' ? enemyAction.sweatBlocked : 0;
    const totalSweatHit = enemySweatTaken + fineStingTotal;
    const hasHitCallout = totalSweatHit > 0 || enemySweatBlocked > 0;
    const hitTone: EnemyHitCallout['tone'] =
      totalSweatHit === 0 && enemySweatBlocked > 0
        ? 'blocked'
        : enemySweatBlocked > 0 && totalSweatHit > 0
          ? 'mixed'
          : 'sweat';

    let impactKind: ImpactKind = null;
    if (hasGotcha) impactKind = 'gotcha';
    else if (hasCrack) impactKind = 'crack';
    else if (hasCircus) impactKind = 'circus';
    else if (hasSanction) impactKind = 'sanction';
    else if (dSweat > 0 || hasFineSting) impactKind = 'sweat';
    else if (dPoise < 0 || dJury >= 8) impactKind = 'hit';

    let witnessKind: WitnessAnimKind = null;
    if (hasCrack) witnessKind = 'crack';
    else if (dPoise < 0 || hasGotcha) witnessKind = 'flinch';
    else if (enemyAction && dSweat > 0) witnessKind = 'smug';

    const nextBump: MeterBumpState = {
      jury: dJury !== 0,
      sweat: dSweat !== 0,
      drama: dDrama !== 0,
      contempt: dContempt !== 0,
      block: dBlock !== 0,
      evidence: dEv !== 0,
      energy: dEnergy !== 0,
    };
    const anyBump = Object.values(nextBump).some(Boolean);

    setJuice((cur) => {
      const nextTurnBanner =
        turnStarted && turnStarted.type === 'TURN_STARTED'
          ? { seq: (cur.turnBanner?.seq ?? 0) + 1, turn: turnStarted.turn }
          : cur.turnBanner;
      const nextHitCallout = hasHitCallout
        ? {
            seq: (cur.enemyHitCallout?.seq ?? 0) + 1,
            sweatTaken: enemySweatTaken,
            sweatBlocked: enemySweatBlocked,
            fineSting: fineStingTotal,
            intentName:
              enemyAction && enemyAction.type === 'ENEMY_ACTION_RESOLVED'
                ? enemyAction.intentName
                : 'Contempt Fine',
            tone: hitTone,
          }
        : cur.enemyHitCallout;

      return {
        popups,
        impactSeq: impactKind ? cur.impactSeq + 1 : cur.impactSeq,
        impactKind: impactKind ?? cur.impactKind,
        activeImpactKind: impactKind ?? cur.activeImpactKind,
        witnessSeq: witnessKind ? cur.witnessSeq + 1 : cur.witnessSeq,
        witnessKind: witnessKind ?? cur.witnessKind,
        activeWitnessKind: witnessKind ?? cur.activeWitnessKind,
        enemyAttackSeq: enemyAction ? cur.enemyAttackSeq + 1 : cur.enemyAttackSeq,
        activeIntentLunge: enemyAction ? true : cur.activeIntentLunge,
        enemyHitCallout: nextHitCallout,
        activeEnemyHitCallout: hasHitCallout ? nextHitCallout : cur.activeEnemyHitCallout,
        turnBanner: nextTurnBanner,
        activeTurnBanner:
          turnStarted && turnStarted.type === 'TURN_STARTED' ? nextTurnBanner : cur.activeTurnBanner,
        triggeredRelicIds,
        activeRelicIds: triggeredRelicIds.length > 0 ? triggeredRelicIds : cur.activeRelicIds,
        relicPulseSeq: triggeredRelicIds.length > 0 ? cur.relicPulseSeq + 1 : cur.relicPulseSeq,
        activeMeterBump: anyBump ? nextBump : cur.activeMeterBump,
        meterPulse: {
          jury: dJury !== 0 ? cur.meterPulse.jury + 1 : cur.meterPulse.jury,
          sweat: dSweat !== 0 ? cur.meterPulse.sweat + 1 : cur.meterPulse.sweat,
          drama: dDrama !== 0 ? cur.meterPulse.drama + 1 : cur.meterPulse.drama,
          contempt: dContempt !== 0 ? cur.meterPulse.contempt + 1 : cur.meterPulse.contempt,
          block: dBlock !== 0 ? cur.meterPulse.block + 1 : cur.meterPulse.block,
          evidence: dEv !== 0 ? cur.meterPulse.evidence + 1 : cur.meterPulse.evidence,
          energy: dEnergy !== 0 ? cur.meterPulse.energy + 1 : cur.meterPulse.energy,
        },
      };
    });

    if (popups.length > 0) {
      scheduleClear('popups', 1020, (cur) => (cur.popups.length > 0 ? { ...cur, popups: [] } : cur));
    }
    if (impactKind) {
      scheduleClear('impact', 360, (cur) =>
        cur.activeImpactKind !== null ? { ...cur, activeImpactKind: null } : cur,
      );
    }
    if (witnessKind) {
      scheduleClear('witness', 540, (cur) =>
        cur.activeWitnessKind !== null ? { ...cur, activeWitnessKind: null } : cur,
      );
    }
    if (enemyAction) {
      scheduleClear('lunge', 400, (cur) =>
        cur.activeIntentLunge ? { ...cur, activeIntentLunge: false } : cur,
      );
    }
    if (hasHitCallout) {
      scheduleClear('hit', 1150, (cur) =>
        cur.activeEnemyHitCallout !== null ? { ...cur, activeEnemyHitCallout: null } : cur,
      );
    }
    if (turnStarted) {
      scheduleClear('banner', 860, (cur) =>
        cur.activeTurnBanner !== null ? { ...cur, activeTurnBanner: null } : cur,
      );
    }
    if (triggeredRelicIds.length > 0) {
      scheduleClear('relic', 540, (cur) =>
        cur.activeRelicIds.length > 0 ? { ...cur, activeRelicIds: [] } : cur,
      );
    }
    if (anyBump) {
      scheduleClear('bump', 300, (cur) =>
        cur.activeMeterBump !== INITIAL_BUMP ? { ...cur, activeMeterBump: INITIAL_BUMP } : cur,
      );
    }
  }, [state, events, actionSeq]);

  return juice;
}

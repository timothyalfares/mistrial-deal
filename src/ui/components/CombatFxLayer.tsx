import { memo } from 'react';
import type { AnyCardDefinition } from '../../engine/dataLoader';
import { getClosingArgumentsSweatBonus } from '../../engine/state';
import type { ImpactKind } from '../useCombatJuice';
import { CardView } from './CardView';

export interface PlayedCardGhost {
  seq: number;
  card: AnyCardDefinition;
  cost: number;
}

interface CombatFxLayerProps {
  impactSeq: number;
  activeImpactKind: ImpactKind;
  activeTurnBanner: { seq: number; turn: number } | null;
  suppressTurn1Banner: boolean;
  activePlayedGhost: PlayedCardGhost | null;
}

/**
 * Isolated transient FX overlay consuming auto-expiring cues from CombatScreen
 * so switching portrait ↔ landscape never replays stale animations.
 */
export const CombatFxLayer = memo(function CombatFxLayer({
  impactSeq,
  activeImpactKind,
  activeTurnBanner,
  suppressTurn1Banner,
  activePlayedGhost,
}: CombatFxLayerProps) {
  const showBanner =
    activeTurnBanner !== null && !(activeTurnBanner.turn === 1 && suppressTurn1Banner);

  return (
    <>
      {activeImpactKind && activeImpactKind !== 'hit' && (
        <div
          key={`flash_${impactSeq}`}
          className={`impact-flash impact-flash--${activeImpactKind}`}
          aria-hidden="true"
        />
      )}

      {activePlayedGhost && (
        <div key={`ghost_${activePlayedGhost.seq}`} className="played-card-ghost" aria-hidden="true">
          <CardView card={activePlayedGhost.card} effectiveCost={activePlayedGhost.cost} playable />
        </div>
      )}

      {showBanner && (
        <div key={`tb_${activeTurnBanner.seq}`} className="turn-banner" aria-hidden="true">
          <span>Turn {activeTurnBanner.turn}</span>
          {getClosingArgumentsSweatBonus(activeTurnBanner.turn) > 0 && (
            <span className="turn-banner__sub tnum">
              Closing Arguments · +{getClosingArgumentsSweatBonus(activeTurnBanner.turn)} Sweat
            </span>
          )}
        </div>
      )}
    </>
  );
});

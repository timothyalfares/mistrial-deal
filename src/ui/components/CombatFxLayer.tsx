import { memo, useEffect, useState } from 'react';
import type { AnyCardDefinition } from '../../engine/dataLoader';
import type { ImpactKind } from '../useCombatJuice';
import { CardView } from './CardView';

export interface PlayedCardGhost {
  seq: number;
  card: AnyCardDefinition;
  cost: number;
}

interface CombatFxLayerProps {
  impactSeq: number;
  impactKind: ImpactKind;
  turnBanner: { seq: number; turn: number } | null;
  suppressTurn1Banner: boolean;
  playedGhost: PlayedCardGhost | null;
}

/**
 * Isolated transient FX overlay so 360ms/860ms cleanup timers never re-render
 * the combat HUD or card hand.
 */
export const CombatFxLayer = memo(function CombatFxLayer({
  impactSeq,
  impactKind,
  turnBanner,
  suppressTurn1Banner,
  playedGhost,
}: CombatFxLayerProps) {
  const [visibleBanner, setVisibleBanner] = useState<{ seq: number; turn: number } | null>(null);
  const [visibleGhost, setVisibleGhost] = useState<PlayedCardGhost | null>(null);

  useEffect(() => {
    if (!turnBanner) return;
    if (turnBanner.turn === 1 && suppressTurn1Banner) return;
    setVisibleBanner(turnBanner);
    const timer = window.setTimeout(() => setVisibleBanner(null), 860);
    return () => window.clearTimeout(timer);
  }, [turnBanner, suppressTurn1Banner]);

  useEffect(() => {
    if (!playedGhost) return;
    setVisibleGhost(playedGhost);
    const timer = window.setTimeout(() => setVisibleGhost(null), 360);
    return () => window.clearTimeout(timer);
  }, [playedGhost]);

  return (
    <>
      {impactSeq > 0 && impactKind && impactKind !== 'hit' && (
        <div
          key={`flash_${impactSeq}`}
          className={`impact-flash impact-flash--${impactKind}`}
          aria-hidden="true"
        />
      )}

      {visibleGhost && (
        <div key={`ghost_${visibleGhost.seq}`} className="played-card-ghost" aria-hidden="true">
          <CardView card={visibleGhost.card} effectiveCost={visibleGhost.cost} playable />
        </div>
      )}

      {visibleBanner && (
        <div key={`tb_${visibleBanner.seq}`} className="turn-banner" aria-hidden="true">
          Turn {visibleBanner.turn}
        </div>
      )}
    </>
  );
});

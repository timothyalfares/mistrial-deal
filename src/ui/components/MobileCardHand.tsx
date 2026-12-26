import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react';
import type { AnyCardDefinition, RosterData } from '../../engine/dataLoader';
import { getInstanceCardDef } from '../../engine/dataLoader';
import type { CardPreview } from '../../engine/preview';
import { previewCardOutcome } from '../../engine/preview';
import { getEffectiveCardCost } from '../../engine/relics';
import type { CombatState } from '../../engine/state';
import { CardView } from './CardView';

export interface MobileDragCue {
  active: boolean;
  armed: boolean;
  card: AnyCardDefinition;
  preview: CardPreview;
  gotchaReady: boolean;
  targetsWitness: boolean;
}

interface MobileCardHandProps {
  state: CombatState;
  roster: RosterData;
  isPlayerTurn: boolean;
  focusedIndex: number | null;
  onFocusChange: (index: number | null) => void;
  onPlayCard: (handIndex: number) => void;
  onDragCueChange: (cue: MobileDragCue | null) => void;
}

interface ActiveDrag {
  index: number;
  dx: number;
  dy: number;
  armed: boolean;
  blocked: boolean;
}

interface GestureTracker {
  pointerId: number;
  cardIndex: number;
  startX: number;
  startY: number;
  mode: 'PENDING' | 'DRAGGING' | 'SCRUBBING';
  playable: boolean;
  card: AnyCardDefinition;
  preview: CardPreview;
  gotchaReady: boolean;
  targetsWitness: boolean;
  armed: boolean;
  blocked: boolean;
}

const ARM_THRESHOLD_Y = -92;

export function MobileCardHand({
  state,
  roster,
  isPlayerTurn,
  focusedIndex,
  onFocusChange,
  onPlayCard,
  onDragCueChange,
}: MobileCardHandProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<GestureTracker | null>(null);

  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth - 12 : 378,
  );
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 844,
  );
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [shakingIndex, setShakingIndex] = useState<number | null>(null);

  const handKey = state.hand.map((c) => c.instanceId).join('|');

  useEffect(() => {
    onFocusChange(null);
    setDrag(null);
    onDragCueChange(null);
    gestureRef.current = null;
  }, [handKey, state.turn, state.phase, onFocusChange, onDragCueChange]);

  useEffect(() => {
    const el = stageRef.current;
    const updateDims = () => {
      if (el) setStageWidth(el.clientWidth || window.innerWidth - 12);
      setViewportHeight(window.innerHeight);
    };
    updateDims();

    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(updateDims);
      ro.observe(el);
      window.addEventListener('resize', updateDims);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', updateDims);
      };
    }

    window.addEventListener('resize', updateDims);
    return () => window.removeEventListener('resize', updateDims);
  }, []);

  const isCompactSE = viewportHeight <= 700;
  const isLargeMobile = stageWidth >= 404 && !isCompactSE;
  const count = state.hand.length;
  const baseCardWidth = isCompactSE ? 114 : isLargeMobile ? 136 : count <= 3 ? 118 : 126;
  const cardWidth = baseCardWidth;
  const cardHeight = isCompactSE ? 170 : isLargeMobile ? 204 : 194;
  const focusScale = isCompactSE ? 1.24 : 1.3;
  const focusLift = isCompactSE ? -46 : -60;

  const maxHalfSpread =
    count <= 3
      ? Math.min(4.2, Math.max(0, count - 1) * 2.1)
      : Math.min(10.5, Math.max(0, count - 1) * 2.4);
  const rotSwing = Math.sin((maxHalfSpread * Math.PI) / 180) * (cardHeight * 0.42);
  const availWidth = Math.max(260, stageWidth - 12 - rotSwing * 2);
  const maxSpan = Math.max(0, availWidth - cardWidth);
  const idealStep = cardWidth * (count <= 3 ? 1.03 : 0.84);
  const stepX = count <= 1 ? 0 : Math.min(idealStep, maxSpan / (count - 1));
  const maxArcDrop = count <= 3 ? Math.min(8, Math.max(0, count - 1) * 3.5) : Math.min(18, Math.max(0, count - 1) * 4);

  function triggerShake(idx: number) {
    setShakingIndex(idx);
    window.setTimeout(() => {
      setShakingIndex((prev) => (prev === idx ? null : prev));
    }, 220);
  }

  function resolveNearestCardIndex(clientX: number): number {
    const el = stageRef.current;
    if (!el || count <= 1) return 0;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const relX = clientX - centerX;
    const mid = (count - 1) / 2;
    const raw = stepX > 0 ? Math.round(relX / stepX + mid) : 0;
    return Math.max(0, Math.min(count - 1, raw));
  }

  function handleCardPointerDown(
    e: PointerEvent<HTMLDivElement>,
    handIndex: number,
    card: AnyCardDefinition,
    preview: CardPreview,
    playable: boolean,
    gotchaReady: boolean,
  ) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }

    const targetsWitness =
      (card.effects.witness !== undefined && card.effects.witness < 0) ||
      (card.effects.witnessPerSanction !== undefined && card.effects.witnessPerSanction < 0);

    gestureRef.current = {
      pointerId: e.pointerId,
      cardIndex: handIndex,
      startX: e.clientX,
      startY: e.clientY,
      mode: 'PENDING',
      playable,
      card,
      preview,
      gotchaReady,
      targetsWitness,
      armed: false,
      blocked: false,
    };
  }

  function handleCardPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.mode === 'PENDING') {
      if (dy < -16 && Math.abs(dy) >= Math.abs(dx) * 0.8) {
        g.mode = 'DRAGGING';
      } else if (Math.abs(dx) > 16 && count >= 2) {
        g.mode = 'SCRUBBING';
      } else {
        return;
      }
    }

    if (g.mode === 'DRAGGING') {
      if (g.playable) {
        const armed = dy <= ARM_THRESHOLD_Y;
        g.armed = armed;
        g.blocked = false;
        setDrag({
          index: g.cardIndex,
          dx: dx * 0.65,
          dy,
          armed,
          blocked: false,
        });
        onDragCueChange({
          active: true,
          armed,
          card: g.card,
          preview: g.preview,
          gotchaReady: g.gotchaReady,
          targetsWitness: g.targetsWitness,
        });
      } else {
        g.armed = false;
        g.blocked = true;
        setDrag({
          index: g.cardIndex,
          dx: dx * 0.2,
          dy: Math.max(-36, dy * 0.22),
          armed: false,
          blocked: true,
        });
      }
      return;
    }

    if (g.mode === 'SCRUBBING') {
      const nextIdx = resolveNearestCardIndex(e.clientX);
      if (nextIdx !== focusedIndex) {
        onFocusChange(nextIdx);
      }
    }
  }

  function handleCardPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;

    if (g.mode === 'DRAGGING') {
      setDrag(null);
      onDragCueChange(null);
      if (g.armed && g.playable) {
        onFocusChange(null);
        onPlayCard(g.cardIndex);
      } else if (g.blocked) {
        onFocusChange(g.cardIndex);
        triggerShake(g.cardIndex);
      }
      return;
    }

    if (g.mode === 'SCRUBBING') {
      return;
    }

    // Clean tap: 1st tap focuses/inspects, 2nd tap on focused card plays!
    if (focusedIndex !== g.cardIndex) {
      onFocusChange(g.cardIndex);
      return;
    }

    if (g.playable) {
      onFocusChange(null);
      onPlayCard(g.cardIndex);
    } else {
      triggerShake(g.cardIndex);
    }
  }

  function handleCardPointerCancel(e: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;
    setDrag(null);
    onDragCueChange(null);
  }

  const focusedInstance = focusedIndex !== null ? state.hand[focusedIndex] : undefined;
  const focusedCard = focusedInstance ? getInstanceCardDef(roster, focusedInstance) : undefined;
  const focusedCost = focusedCard ? getEffectiveCardCost(state, focusedCard) : 0;
  const focusedPlayable = focusedCard !== undefined && isPlayerTurn && state.energy >= focusedCost;
  const focusedGotcha =
    focusedCard !== undefined &&
    'isGotchaPayoff' in focusedCard &&
    focusedCard.isGotchaPayoff === true &&
    state.evidenceStacks > 0;

  return (
    <section
      ref={stageRef}
      className="m-hand-stage"
      aria-label="Card hand"
      onClick={() => {
        if (focusedIndex !== null) onFocusChange(null);
      }}
    >
      {count === 0 ? (
        <div className="hand-empty">No cards left — tap End Turn.</div>
      ) : (
        <div className="m-fan-track">
          {state.hand.map((instance, handIndex) => {
            const card = getInstanceCardDef(roster, instance);
            const effectiveCost = getEffectiveCardCost(state, card);
            const playable = isPlayerTurn && state.energy >= effectiveCost;
            const unaffordable = !playable;
            const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
            const gotchaReady = isGotchaPayoff && state.evidenceStacks > 0;
            const preview = previewCardOutcome(state, card);

            const mid = (count - 1) / 2;
            const offset = handIndex - mid;
            const baseX = offset * stepX;
            const baseRot = count <= 1 ? 0 : offset * ((maxHalfSpread * 2) / (count - 1));
            const norm = count <= 1 ? 0 : offset / ((count - 1) / 2);
            const baseY = norm * norm * maxArcDrop;

            const isFocused = focusedIndex === handIndex;
            const isDragging = drag?.index === handIndex;
            const isDimmedNeighbor = focusedIndex !== null && !isFocused && !isDragging;

            let tx = baseX;
            let ty = baseY + (gotchaReady ? -10 : 0) + (unaffordable ? 7 : 0);
            let rot = baseRot;
            let scale = 1;
            let zIndex = handIndex + 1;

            if (isDragging && drag) {
              tx = baseX + drag.dx;
              ty = baseY + drag.dy;
              rot = Math.max(-14, Math.min(14, drag.dx * 0.05));
              scale = drag.armed ? 1.16 : 1.1;
              zIndex = 50;
            } else if (isFocused) {
              const halfScaled = (cardWidth * focusScale) / 2;
              const maxCenterX = Math.max(0, stageWidth / 2 - halfScaled - 10);
              tx = Math.max(-maxCenterX, Math.min(maxCenterX, baseX * 0.45));
              ty = focusLift;
              rot = 0;
              scale = focusScale;
              zIndex = 40;
            } else if (focusedIndex !== null) {
              tx += handIndex < focusedIndex ? -14 : 14;
              ty += 8;
            }

            const slotStyle: CSSProperties = {
              width: `${cardWidth}px`,
              height: `${cardHeight}px`,
              zIndex,
              transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale})`,
            };

            const slotClasses = [
              'm-fan-slot',
              isDragging ? 'm-fan-slot--dragging' : '',
              isFocused ? 'm-fan-slot--focused' : '',
              isDimmedNeighbor ? 'm-fan-slot--neighbor' : '',
              shakingIndex === handIndex ? 'm-fan-slot--shake' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={instance.instanceId}
                className={slotClasses}
                style={slotStyle}
                role="button"
                tabIndex={0}
                aria-label={`${card.name}, cost ${effectiveCost}${playable ? '' : ', not enough energy'}`}
                aria-pressed={isFocused}
                onPointerDown={(e) =>
                  handleCardPointerDown(e, handIndex, card, preview, playable, gotchaReady)
                }
                onPointerMove={handleCardPointerMove}
                onPointerUp={handleCardPointerUp}
                onPointerCancel={handleCardPointerCancel}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isFocused && playable) {
                      onFocusChange(null);
                      onPlayCard(handIndex);
                    } else {
                      onFocusChange(handIndex);
                    }
                  }
                }}
              >
                <CardView
                  card={card}
                  effectiveCost={effectiveCost}
                  playable={playable}
                  gotchaReady={gotchaReady}
                  mobileFan
                  focused={isFocused}
                  unaffordable={unaffordable}
                  preview={preview}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Focused Card Explicit Action Pill */}
      {focusedCard && focusedIndex !== null && !drag && (
        <div
          className="m-focus-cue"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {focusedPlayable ? (
            <button
              type="button"
              className={`m-play-pill ${focusedGotcha ? 'm-play-pill--gotcha' : ''}`}
              onClick={() => {
                onFocusChange(null);
                onPlayCard(focusedIndex);
              }}
            >
              <span>{focusedGotcha ? `SLAM GOTCHA! · ${focusedCost}E` : `Play · ${focusedCost}E`}</span>
              <span className="m-play-pill__hint">or drag up</span>
            </button>
          ) : (
            <span className="m-play-pill m-play-pill--locked">Need {focusedCost} Energy</span>
          )}
        </div>
      )}
    </section>
  );
}

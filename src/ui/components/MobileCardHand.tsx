import { isTotalCircusBonusActive } from '../../engine/combatMath';
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AnyCardDefinition, RosterData } from '../../engine/dataLoader';
import { getInstanceCardDef } from '../../engine/dataLoader';
import type { CardPreview } from '../../engine/preview';
import { previewHandCardOutcome } from '../../engine/preview';
import { getEffectiveCardCost } from '../../engine/relics';
import type { CombatState } from '../../engine/state';
import type { PlaySfxOptions, SfxId } from '../../types/platform';
import { GOTCHA_GLOW_THRESHOLD } from '../combatViewHelpers';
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
  suppressInitialDeal?: boolean;
  tutorialCardIndex?: number | null;
  onPlaySfx?: (sfxId: SfxId, options?: PlaySfxOptions) => void;
  onHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
}

interface GestureTracker {
  pointerId: number;
  cardIndex: number;
  startX: number;
  startY: number;
  baseX: number;
  baseY: number;
  restTransform: string;
  restZIndex: string;
  mode: 'PENDING' | 'DRAGGING' | 'SCRUBBING';
  playable: boolean;
  card: AnyCardDefinition;
  preview: CardPreview;
  gotchaReady: boolean;
  targetsWitness: boolean;
  armed: boolean;
  blocked: boolean;
  cueSent: boolean;
  slotEl: HTMLDivElement;
  stageCenterX: number;
}

const ARM_THRESHOLD_Y = -92;

function formatSlotTransform(tx: number, ty: number, rot: number, scale: number): string {
  return `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale})`;
}

export function MobileCardHand({
  state,
  roster,
  isPlayerTurn,
  focusedIndex,
  onFocusChange,
  onPlayCard,
  onDragCueChange,
  suppressInitialDeal = false,
  tutorialCardIndex = null,
  onPlaySfx,
  onHaptic,
}: MobileCardHandProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<GestureTracker | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragRef = useRef<{
    el: HTMLDivElement;
    tx: number;
    ty: number;
    rot: number;
    scale: number;
  } | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const drawTimerRef = useRef<number | null>(null);
  const seenHandRef = useRef<{ trialId: string; turn: number; ids: Set<string> }>({
    trialId: '',
    turn: 0,
    ids: new Set(),
  });

  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth - 12 : 378,
  );
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 844,
  );
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [shakingIndex, setShakingIndex] = useState<number | null>(null);
  const [dealDelays, setDealDelays] = useState<Record<string, number>>({});

  const handKey = state.hand.map((c) => c.instanceId).join('|');

  const handCards = useMemo(() => {
    return state.hand.map((instance, handIndex) => {
      const card = getInstanceCardDef(roster, instance);
      const effectiveCost = getEffectiveCardCost(state, card, instance);
      const playable = isPlayerTurn && state.energy >= effectiveCost;
      const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
      const gotchaReady = isGotchaPayoff && state.evidenceStacks >= GOTCHA_GLOW_THRESHOLD;
      const circusActionLabel: 'CASH OUT!' | 'ENCORE!' | null =
        state.drama === 100
          ? card.effects.refundEnergyAtTotalCircus && isTotalCircusBonusActive(state)
            ? 'ENCORE!'
            : card.effects.cashOutDrama
              ? 'CASH OUT!'
              : null
          : null;
      const preview = previewHandCardOutcome(state, card, handIndex, roster);
      const targetsWitness =
        (card.effects.witness !== undefined && card.effects.witness < 0) ||
        (card.effects.witnessPerSanction !== undefined && card.effects.witnessPerSanction < 0);
      return {
        instance,
        card,
        effectiveCost,
        playable,
        unaffordable: !playable,
        gotchaReady,
        circusActionLabel,
        preview,
        targetsWitness,
      };
    });
  }, [state, roster, isPlayerTurn]);

  function cancelPendingDragRaf() {
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    pendingDragRef.current = null;
  }

  function scheduleDragTransform(
    el: HTMLDivElement,
    tx: number,
    ty: number,
    rot: number,
    scale: number,
  ) {
    pendingDragRef.current = { el, tx, ty, rot, scale };
    if (dragRafRef.current !== null) return;
    dragRafRef.current = window.requestAnimationFrame(() => {
      dragRafRef.current = null;
      const next = pendingDragRef.current;
      pendingDragRef.current = null;
      if (!next) return;
      next.el.style.transform = formatSlotTransform(next.tx, next.ty, next.rot, next.scale);
      next.el.style.zIndex = '50';
    });
  }

  useEffect(() => {
    return () => {
      cancelPendingDragRaf();
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
      if (drawTimerRef.current !== null) {
        window.clearTimeout(drawTimerRef.current);
        drawTimerRef.current = null;
      }
    };
  }, []);

  // Animate newly drawn cards (mid-turn draws immediately; new-turn deals after brief hit beat)
  useLayoutEffect(() => {
    const prev = seenHandRef.current;
    const isInitialMount = prev.trialId === '';
    const isNewTrial = prev.trialId !== state.trialId;
    const isNewTurn = !isNewTrial && prev.turn !== state.turn;
    const currentIds = state.hand.map((c) => c.instanceId);
    const newlyDrawn = isNewTrial ? currentIds : currentIds.filter((id) => !prev.ids.has(id));

    seenHandRef.current = {
      trialId: state.trialId,
      turn: state.turn,
      ids: new Set(currentIds),
    };

    if (newlyDrawn.length === 0 || (isInitialMount && suppressInitialDeal)) return;

    const leadInMs = isNewTurn ? 190 : 0;
    const nextDelays: Record<string, number> = {};
    let maxDelay = 0;
    newlyDrawn.forEach((id, idx) => {
      const delay = leadInMs + idx * 45;
      nextDelays[id] = delay;
      if (delay > maxDelay) maxDelay = delay;
    });

    setDealDelays(nextDelays);
    if (drawTimerRef.current !== null) {
      window.clearTimeout(drawTimerRef.current);
    }
    drawTimerRef.current = window.setTimeout(() => {
      drawTimerRef.current = null;
      setDealDelays({});
    }, maxDelay + 360);
  }, [state.trialId, state.turn, handKey, state.hand]);

  useEffect(() => {
    cancelPendingDragRaf();
    const activeGesture = gestureRef.current;
    if (activeGesture) {
      activeGesture.slotEl.style.transform = activeGesture.restTransform;
      activeGesture.slotEl.style.zIndex = activeGesture.restZIndex;
      gestureRef.current = null;
    }
    onFocusChange(null);
    setDraggingIndex(null);
    onDragCueChange(null);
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
  const minCardHeight = isCompactSE ? 176 : isLargeMobile ? 212 : 198;
  const focusScale = isCompactSE ? 1.24 : 1.3;
  const focusLift = isCompactSE ? -46 : -60;

  const maxHalfSpread =
    count <= 3
      ? Math.min(4.2, Math.max(0, count - 1) * 2.1)
      : Math.min(10.5, Math.max(0, count - 1) * 2.4);
  const rad = (maxHalfSpread * Math.PI) / 180;
  const rotExtraHalf =
    Math.max(0, Math.cos(rad) * (cardWidth / 2) + Math.sin(rad) * (minCardHeight / 2) - cardWidth / 2);
  const availWidth = Math.max(240, stageWidth - 24 - rotExtraHalf * 2);
  const maxSpan = Math.max(0, availWidth - cardWidth);
  const idealStep = cardWidth * (count <= 3 ? 1.03 : 0.84);
  const stepX = count <= 1 ? 0 : Math.min(idealStep, maxSpan / (count - 1));
  const maxArcDrop = count <= 3 ? Math.min(8, Math.max(0, count - 1) * 3.5) : Math.min(18, Math.max(0, count - 1) * 4);

  function triggerShake(idx: number) {
    onPlaySfx?.('error_buzz');
    onHaptic?.('medium');
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setShakingIndex(idx);
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null;
      setShakingIndex((prev) => (prev === idx ? null : prev));
    }, 220);
  }

  function resolveNearestCardIndex(clientX: number, stageCenterX: number): number {
    if (count <= 1) return 0;
    const relX = clientX - stageCenterX;
    const mid = (count - 1) / 2;
    const raw = stepX > 0 ? Math.round(relX / stepX + mid) : 0;
    return Math.max(0, Math.min(count - 1, raw));
  }

  function handleCardPointerDown(
    e: PointerEvent<HTMLDivElement>,
    handIndex: number,
    baseX: number,
    baseY: number,
    restTransform: string,
    restZIndex: string,
    card: AnyCardDefinition,
    preview: CardPreview,
    playable: boolean,
    gotchaReady: boolean,
    targetsWitness: boolean,
  ) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }

    const stageRect = stageRef.current?.getBoundingClientRect();
    const stageCenterX = stageRect ? stageRect.left + stageRect.width / 2 : window.innerWidth / 2;

    gestureRef.current = {
      pointerId: e.pointerId,
      cardIndex: handIndex,
      startX: e.clientX,
      startY: e.clientY,
      baseX,
      baseY,
      restTransform,
      restZIndex,
      mode: 'PENDING',
      playable,
      card,
      preview,
      gotchaReady,
      targetsWitness,
      armed: false,
      blocked: false,
      cueSent: false,
      slotEl: e.currentTarget,
      stageCenterX,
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
        setDraggingIndex(g.cardIndex);
      } else if (Math.abs(dx) > 16 && count >= 2) {
        g.mode = 'SCRUBBING';
      } else {
        return;
      }
    }

    if (g.mode === 'DRAGGING') {
      if (g.playable) {
        const armed = dy <= ARM_THRESHOLD_Y;
        const nextDx = dx * 0.65;
        const rot = Math.max(-14, Math.min(14, nextDx * 0.05));
        const scale = armed ? 1.16 : 1.1;
        scheduleDragTransform(g.slotEl, g.baseX + nextDx, g.baseY + dy, rot, scale);

        if (!g.cueSent || armed !== g.armed) {
          if (armed && !g.armed) {
            onPlaySfx?.('card_arm');
            onHaptic?.('light');
          }
          g.armed = armed;
          g.blocked = false;
          g.cueSent = true;
          onDragCueChange({
            active: true,
            armed,
            card: g.card,
            preview: g.preview,
            gotchaReady: g.gotchaReady,
            targetsWitness: g.targetsWitness,
          });
        }
      } else {
        g.armed = false;
        g.blocked = true;
        const nextDx = dx * 0.2;
        const nextDy = Math.max(-36, dy * 0.22);
        const rot = Math.max(-14, Math.min(14, nextDx * 0.05));
        scheduleDragTransform(g.slotEl, g.baseX + nextDx, g.baseY + nextDy, rot, 1.1);
      }
      return;
    }

    if (g.mode === 'SCRUBBING') {
      const nextIdx = resolveNearestCardIndex(e.clientX, g.stageCenterX);
      if (nextIdx !== focusedIndex) {
        onFocusChange(nextIdx);
        onPlaySfx?.('card_focus', { pan: count > 1 ? ((nextIdx / (count - 1)) - 0.5) * 0.5 : 0 });
        onHaptic?.('light');
      }
    }
  }

  function clearDragVisual(g: GestureTracker) {
    cancelPendingDragRaf();
    // Restore the exact React-owned inline transform & z-index; clearing to ''
    // lets React skip re-applying them when props didn't change, dropping the
    // card at left: 50% (center overlap).
    g.slotEl.style.transform = g.restTransform;
    g.slotEl.style.zIndex = g.restZIndex;
    setDraggingIndex(null);
    if (g.cueSent) {
      onDragCueChange(null);
    }
  }

  function handleCardPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;

    if (g.mode === 'DRAGGING') {
      clearDragVisual(g);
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
      onPlaySfx?.('card_focus', { pan: count > 1 ? ((g.cardIndex / (count - 1)) - 0.5) * 0.5 : 0 });
      onHaptic?.('light');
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
    clearDragVisual(g);
  }

  const focusedEntry = focusedIndex !== null ? handCards[focusedIndex] : undefined;
  const focusedCard = focusedEntry?.card;
  const focusedCost = focusedEntry?.effectiveCost ?? 0;
  const focusedPlayable = focusedEntry?.playable ?? false;
  const focusedGotcha = focusedEntry?.gotchaReady ?? false;

  return (
    <section
      ref={stageRef}
      className="m-hand-stage"
      style={{ '--mobile-card-min-height': `${minCardHeight}px` } as CSSProperties}
      aria-label="Card hand"
      onClick={() => {
        if (focusedIndex !== null) onFocusChange(null);
      }}
    >
      {count === 0 ? (
        <div className="hand-empty">No cards left — tap End Turn.</div>
      ) : (
        <div className="m-fan-track">
          {handCards.map((entry, handIndex) => {
            const {
              instance,
              card,
              effectiveCost,
              playable,
              unaffordable,
              gotchaReady,
              circusActionLabel,
              preview,
              targetsWitness,
            } = entry;

            const mid = (count - 1) / 2;
            const offset = handIndex - mid;
            const baseX = offset * stepX;
            const baseRot = count <= 1 ? 0 : offset * ((maxHalfSpread * 2) / (count - 1));
            const norm = count <= 1 ? 0 : offset / ((count - 1) / 2);
            const baseY = norm * norm * maxArcDrop;
            const restY = baseY + (gotchaReady ? -10 : 0) + (unaffordable ? 7 : 0);

            const isFocused = focusedIndex === handIndex;
            const isDragging = draggingIndex === handIndex;
            const isDimmedNeighbor = focusedIndex !== null && !isFocused && !isDragging;

            let tx = baseX;
            let ty = restY;
            let rot = baseRot;
            let scale = 1;
            let zIndex = handIndex + 1;

            if (isFocused && !isDragging) {
              const halfScaled = (cardWidth * focusScale) / 2;
              const maxCenterX = Math.max(0, stageWidth / 2 - halfScaled - 10);
              tx = Math.max(-maxCenterX, Math.min(maxCenterX, baseX * 0.45));
              ty = focusLift;
              rot = 0;
              scale = focusScale;
              zIndex = 40;
            } else if (focusedIndex !== null && !isDragging) {
              tx += handIndex < focusedIndex ? -14 : 14;
              ty += 8;
            }

            const restTransform = formatSlotTransform(tx, ty, rot, scale);
            const restZIndex = String(zIndex);

            const slotStyle: CSSProperties = {
              width: `${cardWidth}px`,
              zIndex,
              transform: restTransform,
            };

            const slotClasses = [
              'm-fan-slot',
              isDragging ? 'm-fan-slot--dragging' : '',
              isFocused ? 'm-fan-slot--focused' : '',
              isDimmedNeighbor ? 'm-fan-slot--neighbor' : '',
              shakingIndex === handIndex ? 'm-fan-slot--shake' : '',
              tutorialCardIndex === handIndex && playable && !isDragging
                ? 'm-fan-slot--tutorial'
                : '',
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
                  handleCardPointerDown(
                    e,
                    handIndex,
                    baseX,
                    restY,
                    restTransform,
                    restZIndex,
                    card,
                    preview,
                    playable,
                    gotchaReady,
                    targetsWitness,
                  )
                }
                onPointerMove={handleCardPointerMove}
                onPointerUp={handleCardPointerUp}
                onPointerCancel={handleCardPointerCancel}
                onLostPointerCapture={handleCardPointerCancel}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    if (isFocused && playable) {
                      onFocusChange(null);
                      onPlayCard(handIndex);
                    } else {
                      onFocusChange(handIndex);
                    }
                  }
                }}
              >
                <div
                  className={
                    dealDelays[instance.instanceId] !== undefined
                      ? 'm-card-deal-wrap m-card-deal-in'
                      : 'm-card-deal-wrap'
                  }
                  style={
                    dealDelays[instance.instanceId] !== undefined
                      ? ({ '--draw-delay': `${dealDelays[instance.instanceId]}ms` } as CSSProperties)
                      : undefined
                  }
                >
                  <CardView
                    card={card}
                    effectiveCost={effectiveCost}
                    playable={playable}
                    gotchaReady={gotchaReady}
                    redacted={Boolean(instance.redacted)}
                    circusActionLabel={circusActionLabel}
                    mobileFan
                    focused={isFocused}
                    unaffordable={unaffordable}
                    preview={preview}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Focused Card Explicit Action Pill */}
      {focusedCard && focusedIndex !== null && draggingIndex === null && (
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
              <span>{focusedGotcha ? `SLAM GOTCHA! · ${focusedCost} Energy` : `Play · ${focusedCost} Energy`}</span>
              <span className="m-play-pill__hint">or drag up</span>
            </button>
          ) : (
            <span className="m-play-pill m-play-pill--locked">
              {isPlayerTurn ? `Need ${focusedCost} Energy` : 'Wait for your turn'}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

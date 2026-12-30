import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { DetailModal } from './DetailModal';
import { AlertIcon, BoltIcon, FlameIcon, GavelIcon, ScaleIcon, ShieldIcon } from './Icons';

interface QuickGuideModalProps {
  onClose: () => void;
  finalActionLabel?: string;
  onFinalAction?: () => void;
  onStepChange?: () => void;
}

interface GuideSlide {
  id: string;
  title: string;
  accent: 'verdict' | 'stonewall' | 'gold' | 'drama';
  icon: ReactNode;
  body: ReactNode;
  extra?: ReactNode;
}

const SLIDES: GuideSlide[] = [
  {
    id: 'goal',
    title: 'Win the Jury First',
    accent: 'verdict',
    icon: <ScaleIcon size={20} />,
    body: (
      <>
        Fill the <strong>Jury</strong> meter before your <strong>Sweat</strong> hits max.
      </>
    ),
    extra: (
      <div className="guide-callout">
        <ShieldIcon size={14} />
        <span>
          <strong>Block</strong> absorbs incoming Sweat. Winning beats losing on a tie.
        </span>
      </div>
    ),
  },
  {
    id: 'poise',
    title: 'Crack the Witness',
    accent: 'stonewall',
    icon: <ShieldIcon size={20} />,
    body: (
      <>
        Lower Witness <strong>Poise</strong> to <strong>0</strong> to <strong>CRACK</strong> them.
      </>
    ),
    extra: (
      <div className="guide-callout">
        <BoltIcon size={14} />
        <span>
          Instant <strong>+10 Jury</strong> burst and their next Sweat attack is <strong>halved</strong>.
        </span>
      </div>
    ),
  },
  {
    id: 'meters',
    title: 'Combos & Risk Meters',
    accent: 'drama',
    icon: <FlameIcon size={20} />,
    body: (
      <>
        Stack <strong>Evidence</strong> for <strong>GOTCHA!</strong> (+2 Jury/stack), or dance in
        and out of <strong>Drama 100</strong>.
      </>
    ),
    extra: (
      <div className="guide-chip-list">
        <div className="guide-callout guide-callout--drama">
          <FlameIcon size={14} />
          <span>
            <strong>Drama 100 (TOTAL CIRCUS):</strong> +50% Jury <em>and</em> +50% enemy Sweat.{' '}
            <strong>Cash Out</strong> resets Drama to 0 for Block, Jury, or Sweat relief.
          </span>
        </div>
        <div className="guide-callout guide-callout--chaos">
          <AlertIcon size={14} />
          <span>
            <strong>Contempt 100%:</strong> Adds a Fine curse (1 Energy &amp; 2 Sweat to clear, or +3
            Sweat left in hand).
          </span>
        </div>
      </div>
    ),
  },
  {
    id: 'turn',
    title: 'Your Turn & Keywords',
    accent: 'gold',
    icon: <GavelIcon size={20} />,
    body: (
      <>
        Spend <strong>Energy (3/turn)</strong>, check the Witness&apos;s <strong>next move</strong>,
        then tap <strong>End Turn</strong>.
      </>
    ),
    extra: (
      <div className="guide-chip-list">
        <div className="guide-callout">
          <BoltIcon size={14} />
          <span>
            <strong>Exhaust</strong> removes a card for the trial. <strong>Next Turn −1 Energy</strong>{' '}
            borrows Energy for a clutch turn.
          </span>
        </div>
        <div className="guide-callout">
          <ScaleIcon size={14} />
          <span>
            <strong>Closing Arguments (Turn 8+):</strong> +25% Jury, enemy Sweat ramps{' '}
            <strong>+3/turn</strong> (+3, +6, +9…).
          </span>
        </div>
        <div className="guide-callout">
          <ScaleIcon size={14} />
          <span>
            <strong>Neutral</strong> cards fit any deck. Tap any meter or <strong>?</strong>{' '}
            anytime to inspect rules.
          </span>
        </div>
      </div>
    ),
  },
];

export function QuickGuideModal({
  onClose,
  finalActionLabel = 'Start Playing →',
  onFinalAction,
  onStepChange,
}: QuickGuideModalProps) {
  const [step, setStep] = useState(0);
  const [swipeDir, setSwipeDir] = useState<'next' | 'prev' | null>(null);
  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const slide = SLIDES[step] ?? SLIDES[0]!;
  const isFirst = step === 0;
  const isLast = step === SLIDES.length - 1;

  function goToStep(next: number) {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, next));
    if (clamped === step) return;
    setSwipeDir(clamped > step ? 'next' : 'prev');
    setStep(clamped);
    onStepChange?.();
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToStep(step + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToStep(step - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  }

  function handlePointerUp(e: PointerEvent<HTMLDivElement>) {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    pointerStartRef.current = null;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goToStep(step + 1);
      else goToStep(step - 1);
    }
  }

  function handlePointerCancel(e: PointerEvent<HTMLDivElement>) {
    if (pointerStartRef.current?.id === e.pointerId) {
      pointerStartRef.current = null;
    }
  }

  function handleFinish() {
    if (onFinalAction) {
      onFinalAction();
    } else {
      onClose();
    }
  }

  return (
    <DetailModal
      kicker={`Quick Guide · ${step + 1} / ${SLIDES.length}`}
      title={slide.title}
      onClose={onClose}
    >
      <div
        key={`${slide.id}_${swipeDir ?? 'init'}`}
        className={`guide-slide guide-slide--${slide.accent} ${
          swipeDir ? `guide-slide--enter-${swipeDir}` : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div className="guide-slide__head">
          <div className="guide-slide__icon">{slide.icon}</div>
          <p className="guide-slide__body">{slide.body}</p>
        </div>
        {slide.extra}
      </div>

      <div className="guide-dots" role="tablist" aria-label="Guide steps">
        {SLIDES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={idx === step}
            aria-label={`Step ${idx + 1}: ${s.title}`}
            className={`guide-dot ${idx === step ? 'guide-dot--active' : ''}`}
            onClick={() => goToStep(idx)}
          />
        ))}
      </div>

      <div className="guide-actions">
        {isFirst ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Skip
          </button>
        ) : (
          <button type="button" className="btn btn--sm" onClick={() => goToStep(step - 1)}>
            ← Back
          </button>
        )}

        {isLast ? (
          <button type="button" className="btn btn--gold btn--sm" onClick={handleFinish}>
            {finalActionLabel}
          </button>
        ) : (
          <button type="button" className="btn btn--gold btn--sm" onClick={() => goToStep(step + 1)}>
            Next →
          </button>
        )}
      </div>
    </DetailModal>
  );
}

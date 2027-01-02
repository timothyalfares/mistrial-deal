import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { DetailModal } from './DetailModal';
import { AlertIcon, BoltIcon, FlameIcon, GavelIcon, ScaleIcon, ShieldIcon } from './Icons';

interface QuickGuideModalProps {
  onClose: () => void;
  finalActionLabel?: string;
  onFinalAction?: () => void;
  onStepChange?: () => void;
  act2Unlocked?: boolean;
}

interface GuideSlide {
  id: string;
  title: string;
  accent: 'verdict' | 'stonewall' | 'gold' | 'drama';
  icon: ReactNode;
  body: ReactNode;
  extra?: ReactNode;
}

function getSlides(act2Unlocked: boolean): GuideSlide[] {
  return [
  {
    id: 'goal',
    title: 'Win Over the Jury',
    accent: 'verdict',
    icon: <ScaleIcon size={20} />,
    body: (
      <>
        Fill the <strong>Jury</strong> bar before your <strong>Sweat</strong> fills up.
      </>
    ),
    extra: (
      <div className="guide-callout">
        <ShieldIcon size={14} />
        <span>
          <strong>Block</strong> shields you from incoming Sweat. Ties count as a win!
        </span>
      </div>
    ),
  },
  {
    id: 'poise',
    title: 'Make ’Em Crack',
    accent: 'stonewall',
    icon: <ShieldIcon size={20} />,
    body: (
      <>
        Drop a witness&apos;s <strong>Nerve</strong> to <strong>0</strong> to rattle them.
      </>
    ),
    extra: (
      <div className="guide-callout">
        <BoltIcon size={14} />
        <span>
          You score an instant <strong>+8 Jury</strong> boost, and their next attack is{' '}
          <strong>cut in half</strong>.
        </span>
      </div>
    ),
  },
  {
    id: 'meters',
    title: 'Big Moves, Big Risk',
    accent: 'drama',
    icon: <FlameIcon size={20} />,
    body: (
      <>
        Play flashy combos — just keep an eye on the Judge!
      </>
    ),
    extra: (
      <div className="guide-chip-list">
        <div className="guide-callout">
          <BoltIcon size={14} />
          <span>
            <strong>Evidence &amp; GOTCHA!:</strong> Stack Evidence to fire off huge Jury combos.
          </span>
        </div>
        <div className="guide-callout guide-callout--drama">
          <FlameIcon size={14} />
          <span>
            <strong>Drama (Hype):</strong> At 100, everyone hits harder (×1.5). Some cards cash out
            Drama to cool down or burst.
          </span>
        </div>
        <div className="guide-callout guide-callout--chaos">
          <AlertIcon size={14} />
          <span>
            <strong>Contempt:</strong> Push the Judge too far and you&apos;ll get stuck with a Fine
            card.
          </span>
        </div>
      </div>
    ),
  },
  {
    id: 'turn',
    title: 'You’re All Set!',
    accent: 'gold',
    icon: <GavelIcon size={20} />,
    body: (
      <>
        You get <strong>3 Energy</strong> each turn. Peek at the witness&apos;s next move, play your
        hand, and hit <strong>End Turn</strong>.
      </>
    ),
    extra: (
      <div className="guide-chip-list">
        <div className="guide-callout">
          <FlameIcon size={14} />
          <span>
            <strong>Wrap it up:</strong> If a trial drags to Turn 8, attacks start hitting harder.
          </span>
        </div>
        <div className="guide-callout">
          <ScaleIcon size={14} />
          <span>
            <strong>{act2Unlocked ? 'Mistrial Deal & Items:' : 'Mistrial Deal:'}</strong> At 50%
            Sweat + 2 Energy, cut a Mistrial Deal to halve Sweat.
            {act2Unlocked ? ' Briefcase Items can be used free during trials.' : ''} Tap any meter
            or <strong>?</strong> anytime.
          </span>
        </div>
      </div>
    ),
  },
  ];
}

export function QuickGuideModal({
  onClose,
  finalActionLabel = 'Start Playing →',
  onFinalAction,
  onStepChange,
  act2Unlocked = true,
}: QuickGuideModalProps) {
  const slides = getSlides(act2Unlocked);
  const [step, setStep] = useState(0);
  const [swipeDir, setSwipeDir] = useState<'next' | 'prev' | null>(null);
  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const slide = slides[step] ?? slides[0]!;
  const isFirst = step === 0;
  const isLast = step === slides.length - 1;

  function goToStep(next: number) {
    const clamped = Math.max(0, Math.min(slides.length - 1, next));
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
  }, [step]);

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
      kicker={`Quick Guide · ${step + 1} / ${slides.length}`}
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
        {slides.map((s, idx) => (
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

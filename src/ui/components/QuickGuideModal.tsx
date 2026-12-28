import { useState, type ReactNode } from 'react';
import { DetailModal } from './DetailModal';
import { AlertIcon, BoltIcon, FlameIcon, GavelIcon, ScaleIcon, ShieldIcon } from './Icons';

interface QuickGuideModalProps {
  onClose: () => void;
  finalActionLabel?: string;
  onFinalAction?: () => void;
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
        Stack <strong>Evidence</strong>, then play a <strong>GOTCHA!</strong> payoff for{' '}
        <strong>+3 Jury per stack</strong>.
      </>
    ),
    extra: (
      <div className="guide-chip-list">
        <div className="guide-callout guide-callout--drama">
          <FlameIcon size={14} />
          <span>
            <strong>Drama 100 (TOTAL CIRCUS):</strong> +50% Jury <em>and</em> +50% enemy Sweat.
          </span>
        </div>
        <div className="guide-callout guide-callout--chaos">
          <AlertIcon size={14} />
          <span>
            <strong>Contempt 100%:</strong> Adds a Fine curse (1E &amp; 2 Sweat to clear, or +3
            Sweat left in hand).
          </span>
        </div>
      </div>
    ),
  },
  {
    id: 'turn',
    title: 'Your Turn Loop',
    accent: 'gold',
    icon: <GavelIcon size={20} />,
    body: (
      <>
        Spend <strong>Energy (3/turn)</strong> to play cards, check the Witness&apos;s{' '}
        <strong>next move</strong> badge, then tap <strong>End Turn</strong>.
      </>
    ),
    extra: (
      <div className="guide-callout">
        <ScaleIcon size={14} />
        <span>
          Tap any meter in combat to inspect its rules, or tap <strong>?</strong> anytime to reopen
          this guide.
        </span>
      </div>
    ),
  },
];

export function QuickGuideModal({
  onClose,
  finalActionLabel = 'Start Playing →',
  onFinalAction,
}: QuickGuideModalProps) {
  const [step, setStep] = useState(0);
  const slide = SLIDES[step] ?? SLIDES[0]!;
  const isFirst = step === 0;
  const isLast = step === SLIDES.length - 1;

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
      <div className={`guide-slide guide-slide--${slide.accent}`}>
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
            onClick={() => setStep(idx)}
          />
        ))}
      </div>

      <div className="guide-actions">
        {isFirst ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Skip
          </button>
        ) : (
          <button type="button" className="btn btn--sm" onClick={() => setStep((s) => s - 1)}>
            ← Back
          </button>
        )}

        {isLast ? (
          <button type="button" className="btn btn--gold btn--sm" onClick={handleFinish}>
            {finalActionLabel}
          </button>
        ) : (
          <button type="button" className="btn btn--gold btn--sm" onClick={() => setStep((s) => s + 1)}>
            Next →
          </button>
        )}
      </div>
    </DetailModal>
  );
}

import { SparkIcon } from '../Icons';
import type { InlineTutorialStep } from './inlineTutorial';

interface InlineTutorialBannerProps {
  step: InlineTutorialStep;
  compact?: boolean;
  onDismiss: () => void;
}

export function InlineTutorialBanner({
  step,
  compact = false,
  onDismiss,
}: InlineTutorialBannerProps) {
  return (
    <aside
      className={`inline-tutorial ${
        step.layer === 'ARCHETYPE' ? 'inline-tutorial--arch' : 'inline-tutorial--core'
      } ${compact ? 'inline-tutorial--compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="inline-tutorial__icon" aria-hidden="true">
        <SparkIcon size={14} />
      </div>
      <div className="inline-tutorial__content">
        <div className="inline-tutorial__top">
          <span className="inline-tutorial__kicker">{step.kicker}</span>
          {step.stepIndex !== undefined && step.stepCount !== undefined && (
            <span className="inline-tutorial__dots" aria-hidden="true">
              {Array.from({ length: step.stepCount }, (_, idx) => (
                <span
                  key={idx}
                  className={`inline-tutorial__dot ${
                    idx + 1 <= step.stepIndex! ? 'inline-tutorial__dot--active' : ''
                  }`}
                />
              ))}
            </span>
          )}
        </div>
        <div className="inline-tutorial__text">
          <strong>{step.title}:</strong> {step.body}
        </div>
      </div>
      <button
        type="button"
        className="inline-tutorial__dismiss"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
      >
        {step.dismissLabel}
      </button>
    </aside>
  );
}

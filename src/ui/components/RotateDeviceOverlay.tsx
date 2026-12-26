import { useState } from 'react';

export function RotateDeviceOverlay() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="rotate-overlay" role="dialog" aria-modal="true" aria-label="Rotate your device">
      <div className="rotate-overlay__card">
        <div className="rotate-overlay__icon" aria-hidden="true">
          <svg
            width="52"
            height="52"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="6" y="3" width="12" height="18" rx="2.2" />
            <line x1="12" y1="17.5" x2="12.01" y2="17.5" strokeWidth="2.4" />
          </svg>
        </div>

        <span className="rotate-overlay__kicker">Best in Landscape</span>
        <h2 className="rotate-overlay__title">Turn Your Phone Sideways</h2>
        <p className="rotate-overlay__copy">
          Mistrial Deal is framed for widescreen play so you can see the Judge, the witness, and
          your full card hand together.
        </p>

        <button
          type="button"
          className="btn btn--sm btn--ghost rotate-overlay__skip"
          onClick={() => setDismissed(true)}
        >
          Continue in portrait anyway
        </button>
      </div>
    </div>
  );
}

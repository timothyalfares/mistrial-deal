import { useEffect, useState } from 'react';

interface BreakingNewsBannerProps {
  trialKey: string;
  headlineText: string | null;
  statTag: string | null;
}

export function BreakingNewsBanner({
  trialKey,
  headlineText,
  statTag,
}: BreakingNewsBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!headlineText) return;
    const timer = window.setTimeout(() => {
      setDismissedKey(trialKey);
    }, 2050);
    return () => window.clearTimeout(timer);
  }, [trialKey, headlineText]);

  if (!headlineText || dismissedKey === trialKey) return null;

  return (
    <div className="breaking-overlay" aria-live="polite">
      <div className="breaking-flash" aria-hidden="true" />
      <button
        type="button"
        className="breaking-strip"
        onClick={() => setDismissedKey(trialKey)}
        title="Tap to dismiss"
      >
        <span className="breaking-strip__kicker">Breaking News</span>
        <span className="breaking-strip__headline">{headlineText}</span>
        {statTag && <span className="breaking-strip__tag tnum">{statTag}</span>}
      </button>
    </div>
  );
}

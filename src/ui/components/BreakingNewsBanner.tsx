import { useEffect, useState } from 'react';

const SEEN_STORAGE_KEY = 'mistrial_deal_seen_headlines_v1';
const BANNER_DURATION_MS = 4400;
const seenHeadlineKeys = new Set<string>();

function loadSeenHeadlines(): void {
  try {
    const raw = window.sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string') seenHeadlineKeys.add(item);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function hasSeenHeadline(key: string): boolean {
  if (seenHeadlineKeys.size === 0) {
    loadSeenHeadlines();
  }
  return seenHeadlineKeys.has(key);
}

function markHeadlineSeen(key: string): void {
  seenHeadlineKeys.add(key);
  try {
    window.sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...seenHeadlineKeys].slice(-40)));
  } catch {
    // ignore storage errors
  }
}

interface BreakingNewsBannerProps {
  trialKey: string;
  headlineText: string | null;
  summary?: string | null;
  statTag: string | null;
  onDismiss?: () => void;
}

export function BreakingNewsBanner({
  trialKey,
  headlineText,
  summary,
  statTag,
  onDismiss,
}: BreakingNewsBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(() =>
    hasSeenHeadline(trialKey) ? trialKey : null,
  );

  useEffect(() => {
    if (!headlineText || hasSeenHeadline(trialKey)) {
      if (hasSeenHeadline(trialKey)) setDismissedKey(trialKey);
      return;
    }
    const timer = window.setTimeout(() => {
      markHeadlineSeen(trialKey);
      setDismissedKey(trialKey);
    }, BANNER_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [trialKey, headlineText]);

  if (!headlineText || dismissedKey === trialKey || hasSeenHeadline(trialKey)) return null;

  return (
    <div className="breaking-overlay" aria-live="polite">
      <div className="breaking-flash" aria-hidden="true" />
      <button
        type="button"
        className="breaking-strip"
        onClick={() => {
          markHeadlineSeen(trialKey);
          setDismissedKey(trialKey);
          onDismiss?.();
        }}
        title="Tap to dismiss"
      >
        <div className="breaking-strip__row">
          <span className="breaking-strip__kicker">Breaking News</span>
          <span className="breaking-strip__headline">{headlineText}</span>
          {statTag && <span className="breaking-strip__tag tnum">{statTag}</span>}
        </div>
        {summary && <div className="breaking-strip__summary">{summary}</div>}
        <span className="breaking-strip__hint">Tap to dismiss</span>
        <span className="breaking-strip__progress" aria-hidden="true" />
      </button>
    </div>
  );
}

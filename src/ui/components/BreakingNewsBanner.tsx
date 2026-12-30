import { useEffect, useState } from 'react';

const SEEN_STORAGE_KEY = 'mistrial_deal_seen_headlines_v2';
const BANNER_DURATION_MS = 8800;
const seenHeadlineStartedAt = new Map<string, number>();

function loadSeenHeadlines(): void {
  try {
    const raw = window.sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          seenHeadlineStartedAt.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistSeenHeadlines(): void {
  try {
    const entries = [...seenHeadlineStartedAt.entries()].slice(-40);
    window.sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage errors
  }
}

function getHeadlineTiming(key: string): { startedAt: number; elapsed: number; remaining: number } {
  if (seenHeadlineStartedAt.size === 0) {
    loadSeenHeadlines();
  }
  let startedAt = seenHeadlineStartedAt.get(key);
  if (startedAt === undefined) {
    startedAt = Date.now();
    seenHeadlineStartedAt.set(key, startedAt);
    persistSeenHeadlines();
  }
  const elapsed = Math.max(0, Date.now() - startedAt);
  return { startedAt, elapsed, remaining: BANNER_DURATION_MS - elapsed };
}

function markHeadlineDone(key: string): void {
  seenHeadlineStartedAt.set(key, 0);
  persistSeenHeadlines();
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
  const [mountTiming] = useState(() =>
    headlineText ? getHeadlineTiming(trialKey) : { startedAt: 0, elapsed: BANNER_DURATION_MS, remaining: 0 },
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(() =>
    !headlineText || mountTiming.remaining <= 0 ? trialKey : null,
  );

  useEffect(() => {
    if (!headlineText) return;
    const { remaining } = getHeadlineTiming(trialKey);
    if (remaining <= 0) {
      setDismissedKey(trialKey);
      return;
    }
    const timer = window.setTimeout(() => {
      markHeadlineDone(trialKey);
      setDismissedKey(trialKey);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [trialKey, headlineText]);

  if (!headlineText || dismissedKey === trialKey) return null;
  const skipFlash = mountTiming.elapsed > 150;

  const handleDismiss = () => {
    markHeadlineDone(trialKey);
    setDismissedKey(trialKey);
    onDismiss?.();
  };

  return (
    <div className="breaking-overlay" aria-live="polite">
      {!skipFlash && <div className="breaking-flash" aria-hidden="true" />}
      <div
        role="status"
        className="breaking-strip"
        onClick={handleDismiss}
      >
        <div className="breaking-strip__row">
          <span className="breaking-strip__kicker">Breaking News</span>
          <span className="breaking-strip__headline">{headlineText}</span>
          {statTag && <span className="breaking-strip__tag tnum">{statTag}</span>}
        </div>
        {summary && <div className="breaking-strip__summary">{summary}</div>}
        <button
          type="button"
          className="banner-dismiss-btn"
          onClick={(e) => {
            e.stopPropagation();
            handleDismiss();
          }}
          aria-label="Dismiss breaking news"
        >
          <span>Dismiss</span>
          <span aria-hidden="true">✕</span>
        </button>
        <span className="breaking-strip__progress" aria-hidden="true" />
      </div>
    </div>
  );
}

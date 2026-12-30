import { useEffect, useState } from 'react';

const SEEN_STORAGE_KEY = 'mistrial_deal_seen_twists_v2';
const TWIST_DURATION_MS = 9200;
const seenTwistStartedAt = new Map<string, number>();

function loadSeenTwists(): void {
  try {
    const raw = window.sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          seenTwistStartedAt.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistSeenTwists(): void {
  try {
    const entries = [...seenTwistStartedAt.entries()].slice(-40);
    window.sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage errors
  }
}

function getTwistTiming(key: string): { startedAt: number; elapsed: number; remaining: number } {
  if (seenTwistStartedAt.size === 0) {
    loadSeenTwists();
  }
  let startedAt = seenTwistStartedAt.get(key);
  if (startedAt === undefined) {
    startedAt = Date.now();
    seenTwistStartedAt.set(key, startedAt);
    persistSeenTwists();
  }
  const elapsed = Math.max(0, Date.now() - startedAt);
  return { startedAt, elapsed, remaining: TWIST_DURATION_MS - elapsed };
}

function markTwistDone(key: string): void {
  seenTwistStartedAt.set(key, 0);
  persistSeenTwists();
}

interface BossTwistBannerProps {
  twistKey: string;
  phaseLabel: string;
  twistName: string | null;
  twistSummary: string | null;
  witnessName: string;
  witnessPortraitSrc: string;
  onDismiss?: () => void;
}

/**
 * Dramatic "Second Form / Phase II" courtroom announcement styled like BreakingNewsBanner
 * with boss portrait impact art, crimson starburst badge, effect summary, and reading progress bar.
 */
export function BossTwistBanner({
  twistKey,
  phaseLabel,
  twistName,
  twistSummary,
  witnessName,
  witnessPortraitSrc,
  onDismiss,
}: BossTwistBannerProps) {
  const [mountTiming] = useState(() =>
    twistName ? getTwistTiming(twistKey) : { startedAt: 0, elapsed: TWIST_DURATION_MS, remaining: 0 },
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(() =>
    !twistName || mountTiming.remaining <= 0 ? twistKey : null,
  );

  useEffect(() => {
    if (!twistName) return;
    const { remaining } = getTwistTiming(twistKey);
    if (remaining <= 0) {
      setDismissedKey(twistKey);
      return;
    }
    const timer = window.setTimeout(() => {
      markTwistDone(twistKey);
      setDismissedKey(twistKey);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [twistKey, twistName]);

  if (!twistName || dismissedKey === twistKey) return null;
  const skipFlash = mountTiming.elapsed > 150;

  const handleDismiss = () => {
    markTwistDone(twistKey);
    setDismissedKey(twistKey);
    onDismiss?.();
  };

  return (
    <div className="boss-twist-overlay" aria-live="assertive">
      {!skipFlash && <div className="boss-twist-flash" aria-hidden="true" />}
      <div
        role="alert"
        className="boss-twist-strip"
        onClick={handleDismiss}
      >
        <div className="boss-twist-art" aria-hidden="true">
          <svg className="boss-twist-burst" viewBox="0 0 120 120">
            <polygon
              points="60,2 72,30 102,16 90,46 118,60 90,74 102,104 72,90 60,118 48,90 18,104 30,74 2,60 30,46 18,16 48,30"
              fill="#d6323e"
              stroke="#161310"
              strokeWidth="3"
            />
          </svg>
          <div className="boss-twist-portrait-frame">
            <img
              src={witnessPortraitSrc}
              alt=""
              className="boss-twist-portrait"
              decoding="async"
              draggable={false}
            />
          </div>
          <span className="boss-twist-phase-seal">{phaseLabel}</span>
        </div>

        <div className="boss-twist-copy">
          <span className="boss-twist-kicker">Court Order · {witnessName}</span>
          <span className="boss-twist-title">{twistName}</span>
          {twistSummary && <span className="boss-twist-summary">{twistSummary}</span>}
          <button
            type="button"
            className="banner-dismiss-btn banner-dismiss-btn--dark"
            onClick={(e) => {
              e.stopPropagation();
              handleDismiss();
            }}
            aria-label="Dismiss announcement"
          >
            <span>Dismiss</span>
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <span className="boss-twist-progress" aria-hidden="true" />
      </div>
    </div>
  );
}

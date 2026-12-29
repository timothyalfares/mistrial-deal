import { useEffect, useState } from 'react';

const SEEN_STORAGE_KEY = 'mistrial_deal_seen_twists_v1';
const TWIST_DURATION_MS = 4600;
const seenTwistKeys = new Set<string>();

function loadSeenTwists(): void {
  try {
    const raw = window.sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string') seenTwistKeys.add(item);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function hasSeenTwist(key: string): boolean {
  if (seenTwistKeys.size === 0) {
    loadSeenTwists();
  }
  return seenTwistKeys.has(key);
}

function markTwistSeen(key: string): void {
  seenTwistKeys.add(key);
  try {
    window.sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...seenTwistKeys].slice(-40)));
  } catch {
    // ignore storage errors
  }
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
  const [dismissedKey, setDismissedKey] = useState<string | null>(() =>
    hasSeenTwist(twistKey) ? twistKey : null,
  );

  useEffect(() => {
    if (!twistName || hasSeenTwist(twistKey)) {
      if (hasSeenTwist(twistKey)) setDismissedKey(twistKey);
      return;
    }
    const timer = window.setTimeout(() => {
      markTwistSeen(twistKey);
      setDismissedKey(twistKey);
    }, TWIST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [twistKey, twistName]);

  if (!twistName || dismissedKey === twistKey || hasSeenTwist(twistKey)) return null;

  return (
    <div className="boss-twist-overlay" aria-live="assertive">
      <div className="boss-twist-flash" aria-hidden="true" />
      <button
        type="button"
        className="boss-twist-strip"
        onClick={() => {
          markTwistSeen(twistKey);
          setDismissedKey(twistKey);
          onDismiss?.();
        }}
        title="Tap to dismiss"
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
          <span className="boss-twist-hint">Tap to dismiss</span>
        </div>

        <span className="boss-twist-progress" aria-hidden="true" />
      </button>
    </div>
  );
}

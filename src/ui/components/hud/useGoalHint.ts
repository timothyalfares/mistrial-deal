import { useCallback, useState } from 'react';

const GOAL_HINT_STORAGE_KEY = 'mistrial_deal_goal_hint_seen_v1';

function readSeen(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(GOAL_HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Shows the Turn 1 Jury goal callout once per browser until dismissed or first card played. */
export function useGoalHint() {
  const [seen, setSeen] = useState<boolean>(readSeen);

  const dismiss = useCallback(() => {
    setSeen((prev) => {
      if (prev) return prev;
      try {
        window.localStorage.setItem(GOAL_HINT_STORAGE_KEY, '1');
      } catch {
        // Ignore storage errors (private mode / quota).
      }
      return true;
    });
  }, []);

  return { showGoalHint: !seen, dismissGoalHint: dismiss };
}

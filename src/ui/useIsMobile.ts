import { useEffect, useState } from 'react';

export function useIsMobile(breakpointPx = 760): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(`(max-width: ${breakpointPx}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpointPx]);

  return isMobile;
}

export function useIsPortraitMobile(): boolean {
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait) and (max-width: 760px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(orientation: portrait) and (max-width: 760px)');
    const update = () => setIsPortraitMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isPortraitMobile;
}

export type CombatLayout = 'portrait' | 'landscape' | 'desktop';

/** Shared combat layout classifier: portrait phone, short landscape phone/window, or desktop. */
export function useCombatLayout(): CombatLayout {
  const getLayout = (): CombatLayout => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.matchMedia('(orientation: portrait) and (max-width: 760px)').matches) {
      return 'portrait';
    }
    if (window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches) {
      return 'landscape';
    }
    return 'desktop';
  };

  const [layout, setLayout] = useState<CombatLayout>(getLayout);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqPortrait = window.matchMedia('(orientation: portrait) and (max-width: 760px)');
    const mqLandscape = window.matchMedia('(orientation: landscape) and (max-height: 520px)');
    const update = () => setLayout(getLayout());
    update();
    mqPortrait.addEventListener('change', update);
    mqLandscape.addEventListener('change', update);
    return () => {
      mqPortrait.removeEventListener('change', update);
      mqLandscape.removeEventListener('change', update);
    };
  }, []);

  return layout;
}

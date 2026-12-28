import { sanitizeAssetPath } from '../../engine/saveValidation';
import type { CombatEvent } from '../../engine/state';
import { resolveAssetUrl } from '../assetUrl';

interface WitnessPortraitProps {
  trialId: string;
  witnessBroken: boolean;
  isTotalCircus: boolean;
  events: CombatEvent[];
}

const IDLE_QUOTES: Record<string, string> = {
  trial_01: '“The curb was CLEARLY painted!”',
  trial_02: '“The alpaca signed the invoice.”',
  trial_03: '“Your case is paper-thin, counselor.”',
};

const WITNESS_ART: Record<string, string> = {
  trial_01: 'assets/witness_brenda.webp',
  trial_02: 'assets/witness_gary.webp',
  trial_03: 'assets/witness_vance.webp',
};

export function getWitnessQuote(
  trialId: string,
  witnessBroken: boolean,
  isTotalCircus: boolean,
  events: CombatEvent[],
  overrideQuote?: string | null,
): string {
  if (events.some((e) => e.type === 'WITNESS_CRACKED') || witnessBroken) {
    return '“I—I plead the Fifth! Get me a lawyer!”';
  }
  if (events.some((e) => e.type === 'GOTCHA_TRIGGERED')) {
    return '“Wait—where did you get that receipt?!”';
  }
  if (events.some((e) => e.type === 'SANCTION_ISSUED')) {
    return '“Ha! Lock ’em up, Your Honor!”';
  }
  if (isTotalCircus) {
    return '“Someone call security, it’s a ZOO!”';
  }
  return overrideQuote ?? IDLE_QUOTES[trialId] ?? '“Just doing my civic duty.”';
}

export function getWitnessArt(trialId: string, overridePortrait?: string | null): string {
  const safeOverride = sanitizeAssetPath(overridePortrait);
  return resolveAssetUrl(safeOverride ?? WITNESS_ART[trialId] ?? 'assets/witness_brenda.webp');
}

export function WitnessPortrait({ trialId, witnessBroken }: WitnessPortraitProps) {
  const src = getWitnessArt(trialId);

  return (
    <div className={`portrait-frame portrait-frame--art ${witnessBroken ? 'portrait-frame--cracked' : ''}`}>
      <img src={src} alt="Witness portrait" className="portrait-img" />
      {witnessBroken && <span className="portrait-cracked-stamp">CRACKED</span>}
    </div>
  );
}

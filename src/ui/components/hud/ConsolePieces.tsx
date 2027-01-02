import type { ReactNode } from 'react';
import { computeMistrialDealSweat } from '../../combatViewHelpers';
import { BoltIcon, FolderIcon, GavelIcon, ShieldIcon } from '../Icons';
import { dealStampState, pipRingPositions, ringDashOffset, type EndTurnTone } from './hudHelpers';

const SEAL_RADIUS = 24;

/* ─── Energy seal (dark-ink dial with draining brass/gold SVG ring) ─── */
export function EnergySeal({ energy, maxEnergy }: { energy: number; maxEnergy: number }) {
  const total = Math.max(maxEnergy, energy);
  const pips = pipRingPositions(total);
  const fraction = maxEnergy > 0 ? Math.max(0, Math.min(1, energy / maxEnergy)) : 0;
  const circumference = 2 * Math.PI * SEAL_RADIUS;
  return (
    <div
      className={`hud-seal hud-seal--ring ${energy === 0 ? 'hud-seal--empty' : ''}`}
      role="img"
      aria-label={`Energy ${energy} of ${maxEnergy}`}
    >
      <svg className="hud-seal__svg" viewBox="0 0 58 58" aria-hidden="true">
        <circle className="hud-seal__bg" cx="29" cy="29" r={SEAL_RADIUS} />
        <circle
          className="hud-seal__arc"
          cx="29"
          cy="29"
          r={SEAL_RADIUS}
          strokeDasharray={circumference}
          strokeDashoffset={ringDashOffset(fraction, SEAL_RADIUS)}
        />
      </svg>
      <span className="hud-seal__pips" aria-hidden="true">
        {pips.map((p, i) => (
          <span
            key={i}
            className={`hud-seal__pip ${i < energy ? 'hud-seal__pip--lit' : ''}`}
            style={{ left: `${p.left}%`, top: `${p.top}%`, transform: 'translate(-50%, -50%)' }}
          />
        ))}
      </span>
      <span className="hud-seal__inner">
        <span className="hud-seal__val tnum">
          {energy}/{maxEnergy}
        </span>
        <span className="hud-seal__label">
          <BoltIcon size={8} /> Energy
        </span>
      </span>
    </div>
  );
}

/* ─── Block + Evidence tokens (always visible, dim at 0) ─── */
export function ResourceTokens({
  block,
  evidence,
  evidenceHot,
  pulseBlock = false,
  pulseEvidence = false,
  onEvidenceClick,
}: {
  block: number;
  evidence: number;
  evidenceHot: boolean;
  pulseBlock?: boolean;
  pulseEvidence?: boolean;
  onEvidenceClick?: () => void;
}) {
  return (
    <>
      <span
        className={`hud-token ${block === 0 ? 'hud-token--idle' : ''} ${pulseBlock ? 'tutorial-pulse' : ''}`}
        aria-label={`Block ${block}`}
      >
        <ShieldIcon size={13} />
        <span className="tnum">{block}</span>
      </span>
      <button
        type="button"
        className={`hud-token ${evidence === 0 ? 'hud-token--idle' : ''} ${evidenceHot ? 'hud-token--hot' : ''} ${pulseEvidence ? 'tutorial-pulse' : ''}`}
        onClick={onEvidenceClick}
        aria-label={`Evidence ${evidence}`}
      >
        <FolderIcon size={13} />
        <span className="tnum">{evidence}</span>
      </button>
    </>
  );
}

/* ─── Mistrial Deal stamp ─── */
export function DealStamp({
  ready,
  sweat,
  sweatSaved,
  threshold,
  compact = false,
  onClick,
}: {
  ready: boolean;
  sweat?: number;
  sweatSaved?: number;
  threshold: number;
  compact?: boolean;
  onClick: () => void;
}) {
  const safeThreshold = threshold > 0 ? threshold : 1;
  const currentSweat = sweat ?? 0;
  const chargePct = Math.max(0, Math.min(100, (currentSweat / safeThreshold) * 100));
  const saved = sweatSaved ?? computeMistrialDealSweat(currentSweat).sweatSaved;
  const state = dealStampState(ready, currentSweat, threshold);

  return (
    <button
      type="button"
      className={[
        'hud-stamp-tab',
        compact ? 'hud-stamp-tab--compact' : '',
        state === 'ready' ? 'hud-stamp-tab--ready' : '',
        state === 'need_energy' ? 'hud-stamp-tab--need-energy' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      aria-label={
        state === 'ready'
          ? `Mistrial Deal ready: cut ${saved} Sweat for 2 Energy`
          : state === 'need_energy'
            ? `Mistrial Deal unlocked at ${threshold} Sweat, but needs 2 Energy`
            : `Mistrial Deal unlocks at ${threshold} Sweat (currently ${currentSweat})`
      }
    >
      {state === 'need_sweat' && (
        <span
          className="hud-stamp-tab__charge"
          style={{ transform: `scaleX(${chargePct / 100})` }}
          aria-hidden="true"
        />
      )}
      <span className="hud-stamp-tab__text tnum">
        {state === 'ready' ? (
          compact ? (
            <strong>Deal −{saved}</strong>
          ) : (
            <>
              <strong>Mistrial Deal</strong>
              <span className="hud-stamp-tab__sub">−{saved} Sw · 2⚡</span>
            </>
          )
        ) : state === 'need_energy' ? (
          compact ? (
            <strong>Deal 2⚡</strong>
          ) : (
            <>
              <strong>Deal</strong>
              <span className="hud-stamp-tab__sub">Need 2⚡</span>
            </>
          )
        ) : compact ? (
          `Deal ${currentSweat}/${threshold}`
        ) : (
          `Deal · ${currentSweat}/${threshold} Sw`
        )}
      </span>
    </button>
  );
}

/* ─── Pile button ─── */
export function PileButton({
  label,
  count,
  icon,
  subCount,
  subLabel,
  dim = false,
  onClick,
}: {
  label: string;
  count: number;
  icon?: ReactNode;
  /** Optional small badge (e.g. Exhaust count on Discard). */
  subCount?: number;
  subLabel?: string;
  dim?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`hud-pile ${dim ? 'hud-pile--dim' : ''}`}
      onClick={onClick}
      aria-label={`${label} pile, ${count} cards${
        subCount !== undefined ? `, ${subLabel ?? 'other'} ${subCount}` : ''
      }`}
    >
      {icon ?? <BoltIcon size={16} />}
      <span className="hud-pile__count tnum">{count}</span>
      {subCount !== undefined && (
        <span className="hud-pile__sub tnum">
          {subLabel ?? ''}
          {subCount}
        </span>
      )}
    </button>
  );
}

/* ─── End Turn plate ─── */
export function EndTurnPlate({
  tone,
  fineStingTotal,
  incomingSweat,
  handPenalties,
  disabled,
  keyHint,
  className,
  onClick,
}: {
  tone: EndTurnTone;
  fineStingTotal: number;
  /** Total unblocked Sweat if the turn ended now (shown in the lethal state). */
  incomingSweat: number;
  handPenalties: { contempt: number; drawPenalty: number };
  disabled?: boolean;
  keyHint?: string;
  className?: string;
  onClick: () => void;
}) {
  const warnings: string[] = [];
  if (handPenalties.contempt > 0) warnings.push(`+${handPenalties.contempt} Contempt`);
  if (handPenalties.drawPenalty > 0) warnings.push(`−${handPenalties.drawPenalty} draw`);
  return (
    <button
      type="button"
      className={[
        'hud-end-plate',
        tone === 'normal' ? '' : `hud-end-plate--${tone}`,
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      disabled={disabled}
    >
      <GavelIcon size={20} />
      <span className="hud-end-plate__stack">
        <span>{tone === 'lethal' ? 'Order!' : 'End Turn'}</span>
        {tone === 'lethal' ? (
          <small className="hud-end-plate__warn tnum">+{incomingSweat} Sweat incoming</small>
        ) : (
          tone === 'fine' && (
            <small className="hud-end-plate__warn tnum">+{fineStingTotal} Sweat from Fines</small>
          )
        )}
        {tone !== 'lethal' && warnings.length > 0 && (
          <small className="hud-end-plate__warn tnum">{warnings.join(' · ')}</small>
        )}
        {keyHint && tone !== 'lethal' && warnings.length === 0 && (
          <small className="hud-end-plate__warn">[{keyHint}]</small>
        )}
      </span>
    </button>
  );
}

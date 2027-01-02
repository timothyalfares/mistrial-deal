import { useEffect, useRef, useState } from 'react';
import type { AnyCardDefinition } from '../../engine/dataLoader';

interface KeywordDef {
  id: string;
  label: string;
  desc: string;
}

const KEYWORD_DEFS: Record<string, KeywordDef> = {
  PRECEDENT: {
    id: 'PRECEDENT',
    label: 'Precedent',
    desc: 'Exhausts when played and installs a permanent ruling for the rest of the trial (max 1 per run).',
  },
  REDACT: {
    id: 'REDACT',
    label: 'Redact',
    desc: 'Redacted cards cost +1 Energy until the end of the turn.',
  },
  GOTCHA: {
    id: 'GOTCHA',
    label: 'GOTCHA!',
    desc: 'Consumes all Evidence stacks for +2 bonus Jury each plus card bonus effects.',
  },
  CIRCUS: {
    id: 'CIRCUS',
    label: 'Total Circus',
    desc: 'At 100 Drama: positive Jury gains ×1.5 and incoming Sweat ×1.5.',
  },
  EXHAUST: {
    id: 'EXHAUST',
    label: 'Exhaust',
    desc: 'Removed from play for the rest of this trial.',
  },
  SANCTION: {
    id: 'SANCTION',
    label: 'Sanction',
    desc: 'Issued at 100 Contempt. Adds a Contempt Fine and persists all trial.',
  },
  CRACK: {
    id: 'CRACK',
    label: 'Crack',
    desc: 'Drop Witness Nerve to 0 for +8 Jury and halved enemy Sweat next turn.',
  },
};

export function extractCardKeywords(card: AnyCardDefinition, redacted = false): KeywordDef[] {
  const keys: string[] = [];
  const fx = card.effects;
  if (card.type === 'PRECEDENT') keys.push('PRECEDENT');
  if (redacted || fx.clearRedactions) keys.push('REDACT');
  if ('isGotchaPayoff' in card && card.isGotchaPayoff) keys.push('GOTCHA');
  if (fx.bonusAtTotalCircus || fx.refundEnergyAtTotalCircus) keys.push('CIRCUS');
  if (
    card.type === 'SANCTION' ||
    fx.juryPerSanction ||
    fx.blockPerSanction ||
    fx.witnessPerSanction ||
    fx.blockIfHoldingSanction
  ) {
    keys.push('SANCTION');
  }
  if (fx.exhaust) keys.push('EXHAUST');
  if ((fx.witness && fx.witness <= -6) || fx.juryIfWitnessCracked) keys.push('CRACK');
  return keys.map((k) => KEYWORD_DEFS[k]!).filter(Boolean);
}

interface KeywordChipsProps {
  card: AnyCardDefinition;
  redacted?: boolean;
}

export function KeywordChips({ card, redacted = false }: KeywordChipsProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const keywords = extractCardKeywords(card, redacted);

  useEffect(() => {
    setActiveId(null);
  }, [card.id]);

  useEffect(() => {
    if (!activeId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setActiveId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveId(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [activeId]);

  if (keywords.length === 0) return null;
  const active = keywords.find((k) => k.id === activeId) ?? null;

  return (
    <div ref={rootRef} className="keyword-chips" aria-label="Card keywords">
      <div className="keyword-chips__row">
        {keywords.map((kw) => (
          <button
            key={kw.id}
            type="button"
            className={`keyword-chip ${activeId === kw.id ? 'keyword-chip--active' : ''}`}
            aria-pressed={activeId === kw.id}
            onClick={(e) => {
              e.stopPropagation();
              setActiveId((prev) => (prev === kw.id ? null : kw.id));
            }}
          >
            {kw.label}
          </button>
        ))}
      </div>
      {active && (
        <div className="keyword-chips__tip" role="tooltip">
          <strong>{active.label}:</strong> {active.desc}
        </div>
      )}
    </div>
  );
}

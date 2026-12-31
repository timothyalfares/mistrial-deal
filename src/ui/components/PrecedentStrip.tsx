import { useState } from 'react';
import type { RosterData } from '../../engine/dataLoader';
import { getCardById } from '../../engine/dataLoader';
import type { ActivePrecedent } from '../../engine/state';
import { GavelIcon } from './Icons';

interface PrecedentStripProps {
  precedents: ActivePrecedent[];
  roster: RosterData;
}

function summarizePrecedent(p: ActivePrecedent): string {
  switch (p.id) {
    case 'prec_stare_decisis':
      return `Start of turn: +${p.amount} Evidence.`;
    case 'prec_play_to_cameras':
      return `When a card raises Drama: +${p.amount} Jury & +${p.secondaryAmount ?? 0} Drama.`;
    case 'prec_standing_objection':
      return `Start of turn: +${p.amount} Block & retain up to ${p.secondaryAmount ?? 0} Block.`;
    case 'prec_contempt_as_art':
      return `On Sanction: +1 Energy & +${p.amount} Jury. SANCTION cards draw 1.`;
  }
}

export function PrecedentStrip({ precedents, roster }: PrecedentStripProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (precedents.length === 0) return null;

  return (
    <div className="precedent-strip" role="region" aria-label="Active courtroom rulings">
      {precedents.map((p) => {
        const card = getCardById(roster, p.cardId);
        const isOpen = openId === p.id;
        return (
          <div key={p.id} className="precedent-chip-wrap">
            <button
              type="button"
              className="precedent-chip"
              aria-expanded={isOpen}
              onClick={() => setOpenId((prev) => (prev === p.id ? null : p.id))}
            >
              <GavelIcon size={12} />
              <span>{card.name}</span>
            </button>
            {isOpen && (
              <div className="precedent-popover" role="tooltip">
                <strong>Ruling: {card.name}</strong>
                <span>{summarizePrecedent(p)}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

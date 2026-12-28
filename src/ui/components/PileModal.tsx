import { useRef } from 'react';
import type { RosterData } from '../../engine/dataLoader';
import { getInstanceCardDef } from '../../engine/dataLoader';
import type { CardInstance } from '../../types/cards';
import { CardView } from './CardView';
import { useModalBehavior } from './useModalBehavior';

interface PileModalProps {
  title: string;
  cards: CardInstance[];
  roster: RosterData;
  onClose: () => void;
}

export function PileModal({ title, cards, roster, onClose }: PileModalProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useModalBehavior(sheetRef, closeBtnRef, onClose);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={sheetRef} className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-kicker">Docket Inspection</div>
            <h2 className="modal-title">
              {title} ({cards.length})
            </h2>
          </div>
          <button ref={closeBtnRef} type="button" className="btn btn--sm" onClick={onClose}>
            Close
          </button>
        </header>

        {cards.length === 0 ? (
          <p className="modal-empty">No cards in {title.toLowerCase()}.</p>
        ) : (
          <div className="modal-cards-grid">
            {cards.map((instance) => {
              const card = getInstanceCardDef(roster, instance);
              return (
                <CardView
                  key={instance.instanceId}
                  card={card}
                  effectiveCost={card.cost}
                  playable={false}
                  compact
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

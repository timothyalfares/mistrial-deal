import { useRef } from 'react';
import type { RosterData } from '../../engine/dataLoader';
import { getInstanceCardDef } from '../../engine/dataLoader';
import type { CardInstance } from '../../types/cards';
import { CardView } from './CardView';
import { useModalBehavior } from './useModalBehavior';

export type PileTab = 'DRAW' | 'DISCARD' | 'EXHAUST';

interface PileModalProps {
  title: string;
  cards: CardInstance[];
  roster: RosterData;
  tabs?: {
    active: PileTab;
    drawCount: number;
    discardCount: number;
    exhaustCount: number;
    onSelect: (tab: PileTab) => void;
  };
  onClose: () => void;
}

export function PileModal({ title, cards, roster, tabs, onClose }: PileModalProps) {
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

        {tabs && (
          <div className="pile-tabs" role="tablist" aria-label="Card piles">
            <button
              type="button"
              role="tab"
              aria-selected={tabs.active === 'DRAW'}
              className={`pile-tab ${tabs.active === 'DRAW' ? 'pile-tab--active' : ''}`}
              onClick={() => tabs.onSelect('DRAW')}
            >
              Draw ({tabs.drawCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tabs.active === 'DISCARD'}
              className={`pile-tab ${tabs.active === 'DISCARD' ? 'pile-tab--active' : ''}`}
              onClick={() => tabs.onSelect('DISCARD')}
            >
              Discard ({tabs.discardCount})
            </button>
            {tabs.exhaustCount > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={tabs.active === 'EXHAUST'}
                className={`pile-tab ${tabs.active === 'EXHAUST' ? 'pile-tab--active' : ''}`}
                onClick={() => tabs.onSelect('EXHAUST')}
              >
                Exhaust ({tabs.exhaustCount})
              </button>
            )}
          </div>
        )}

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

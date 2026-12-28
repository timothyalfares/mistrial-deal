import { useMemo, useRef } from 'react';
import type { AnyCardDefinition, RosterData } from '../../engine/dataLoader';
import { getCardById, upgradeCardDefinition } from '../../engine/dataLoader';
import { CardView } from './CardView';
import { useModalBehavior } from './useModalBehavior';

interface DeckViewerModalProps {
  title: string;
  deckCardIds: string[];
  upgradedDeckIndices?: number[];
  roster: RosterData;
  onSelectIndex?: (index: number) => void;
  onClose: () => void;
}

interface GroupedDeckEntry {
  key: string;
  card: AnyCardDefinition;
  count: number;
}

export function DeckViewerModal({
  title,
  deckCardIds,
  upgradedDeckIndices,
  roster,
  onSelectIndex,
  onClose,
}: DeckViewerModalProps) {
  const isSelectable = onSelectIndex !== undefined;
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useModalBehavior(sheetRef, closeBtnRef, onClose);

  const { grouped, avgCost, upgradedSet } = useMemo(() => {
    const upgSet = new Set(upgradedDeckIndices ?? []);
    const counts = new Map<string, GroupedDeckEntry>();
    let totalCost = 0;

    deckCardIds.forEach((id, idx) => {
      const base = getCardById(roster, id);
      const isUpgraded = upgSet.has(idx);
      const card = isUpgraded ? upgradeCardDefinition(base) : base;
      totalCost += card.cost;
      const key = `${id}_${isUpgraded ? 'plus' : 'base'}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { key, card, count: 1 });
      }
    });

    const sorted = Array.from(counts.values()).sort((a, b) => {
      if (a.card.cost !== b.card.cost) return a.card.cost - b.card.cost;
      return a.card.name.localeCompare(b.card.name);
    });

    const avg = deckCardIds.length > 0 ? totalCost / deckCardIds.length : 0;
    return { grouped: sorted, avgCost: avg.toFixed(1), upgradedSet: upgSet };
  }, [deckCardIds, upgradedDeckIndices, roster]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={sheetRef} className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <div className="modal-kicker">Case File</div>
            <h2 className="modal-title">
              {title} ({deckCardIds.length})
            </h2>
          </div>
          <div className="run-header-actions">
            <span className="tag tnum">Avg {avgCost}E</span>
            <button ref={closeBtnRef} type="button" className="btn btn--sm" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="modal-cards-grid">
          {isSelectable
            ? deckCardIds.map((cardId, idx) => {
                const base = getCardById(roster, cardId);
                const card = upgradedSet.has(idx) ? upgradeCardDefinition(base) : base;
                return (
                  <CardView
                    key={`${cardId}_${idx}`}
                    card={card}
                    effectiveCost={card.cost}
                    playable
                    compact
                    onClick={() => onSelectIndex(idx)}
                  />
                );
              })
            : grouped.map(({ key, card, count }) => (
                <div key={key} className="deck-card-stack">
                  <CardView card={card} effectiveCost={card.cost} playable={false} compact />
                  {count > 1 && <span className="deck-card-count tnum">×{count}</span>}
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}

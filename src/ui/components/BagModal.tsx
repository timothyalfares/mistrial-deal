import { useRef, useState } from 'react';
import type { RosterData } from '../../engine/dataLoader';
import { getItemById } from '../../engine/dataLoader';
import { resolveAssetUrl } from '../assetUrl';
import { useModalBehavior } from './useModalBehavior';

interface BagModalProps {
  itemSlots: string[];
  maxItemSlots: number;
  roster: RosterData;
  act?: 1 | 2;
  disabled?: boolean;
  onUseItem?: (slotIndex: number) => void;
  onClose: () => void;
}

function ItemArt({ itemId, alt }: { itemId: string; alt: string }) {
  const [fallback, setFallback] = useState(false);
  return (
    <img
      src={resolveAssetUrl(fallback ? 'assets/stop_supply.png' : `assets/items/${itemId}.png`)}
      alt={alt}
      className="bag-slot__img"
      onError={() => {
        if (!fallback) setFallback(true);
      }}
    />
  );
}

export function BagModal({
  itemSlots,
  maxItemSlots,
  roster,
  act = 1,
  disabled = false,
  onUseItem,
  onClose,
}: BagModalProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [armedSlot, setArmedSlot] = useState<number | null>(null);
  useModalBehavior(sheetRef, closeBtnRef, onClose);

  const slotCount = Math.max(maxItemSlots, itemSlots.length);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Briefcase Bag"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        className={`modal-sheet modal-sheet--narrow bag-modal ${act === 2 ? 'bag-modal--act2' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <div className="modal-kicker">Briefcase</div>
            <h2 className="modal-title">
              Bag ({itemSlots.length}/{slotCount})
            </h2>
          </div>
          <button ref={closeBtnRef} type="button" className="btn btn--sm" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="bag-slots">
          {Array.from({ length: slotCount }, (_, idx) => {
            const itemId = itemSlots[idx];
            const item = itemId ? getItemById(roster, itemId) : undefined;
            if (!item) {
              return (
                <div key={`empty-${idx}`} className="bag-slot bag-slot--empty">
                  <div className="bag-slot__icon bag-slot__icon--empty" aria-hidden="true">
                    ·
                  </div>
                  <div className="bag-slot__meta">
                    <strong className="bag-slot__name">Empty Slot</strong>
                    {itemSlots.length === 0 && idx === 0 && (
                      <span className="bag-slot__desc">
                        Consumable items earned from trials and supply stops — use free during combat.
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            const isArmed = armedSlot === idx;
            const canUse = onUseItem !== undefined && !disabled;

            return (
              <div
                key={`${item.id}-${idx}`}
                className={`bag-slot bag-slot--filled ${isArmed ? 'bag-slot--armed' : ''}`}
              >
                <div className="bag-slot__icon">
                  <ItemArt itemId={item.id} alt={item.name} />
                </div>
                <div className="bag-slot__meta">
                  <strong className="bag-slot__name">{item.name}</strong>
                  <span className="bag-slot__desc">{item.description}</span>
                </div>
                {onUseItem && (
                  <div className="bag-slot__actions">
                    {isArmed ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--gold btn--sm"
                          disabled={disabled}
                          onClick={() => {
                            setArmedSlot(null);
                            onUseItem(idx);
                            onClose();
                          }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => setArmedSlot(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--gold btn--sm"
                        disabled={!canUse}
                        onClick={() => setArmedSlot(idx)}
                      >
                        Use
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

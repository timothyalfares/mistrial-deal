import { useState } from 'react';
import type { RosterData } from '../../engine/dataLoader';
import { getItemById } from '../../engine/dataLoader';
import { resolveAssetUrl } from '../assetUrl';

interface ItemTrayProps {
  itemSlots: string[];
  maxItemSlots: number;
  roster: RosterData;
  disabled?: boolean;
  compact?: boolean;
  onUseItem?: (slotIndex: number) => void;
}

/**
 * Briefcase consumable item tray with 2-tap confirmation to prevent accidental taps on mobile.
 */
export function ItemTray({
  itemSlots,
  maxItemSlots,
  roster,
  disabled = false,
  compact = false,
  onUseItem,
}: ItemTrayProps) {
  const [armedSlot, setArmedSlot] = useState<number | null>(null);
  const slotCount = Math.max(maxItemSlots, itemSlots.length);
  const armedItemId = armedSlot !== null ? itemSlots[armedSlot] : undefined;
  const armedItem = armedItemId ? getItemById(roster, armedItemId) : undefined;

  return (
    <div
      className={`item-tray ${compact ? 'item-tray--compact' : ''}`}
      aria-label="Briefcase items"
    >
      {Array.from({ length: slotCount }, (_, idx) => {
        const itemId = itemSlots[idx];
        const item = itemId ? getItemById(roster, itemId) : undefined;
        const isArmed = armedSlot === idx;
        if (!item) {
          return (
            <span
              key={`empty-${idx}`}
              className="item-slot item-slot--empty"
              aria-label={`Empty item slot ${idx + 1}`}
            >
              ·
            </span>
          );
        }
        return (
          <button
            key={`${item.id}-${idx}`}
            type="button"
            className={`item-slot item-slot--filled item-slot--icon ${isArmed ? 'item-slot--armed' : ''}`}
            disabled={disabled || !onUseItem}
            title={`${item.name}: ${item.description}`}
            aria-label={`${item.name}: ${item.description}`}
            aria-pressed={isArmed}
            onClick={() => setArmedSlot((prev) => (prev === idx ? null : idx))}
          >
            <img
              src={resolveAssetUrl(`assets/items/${item.id}.png`)}
              alt=""
              className="item-slot__img"
              aria-hidden="true"
            />
          </button>
        );
      })}

      {armedItem && armedSlot !== null && onUseItem && !disabled && (
        <div className="item-confirm-popover" role="dialog" aria-label={armedItem.name}>
          <strong className="item-confirm-popover__name">{armedItem.name}</strong>
          <span className="item-confirm-popover__desc">{armedItem.description}</span>
          <div className="item-confirm-popover__actions">
            <button
              type="button"
              className="btn btn--gold btn--sm"
              onClick={() => {
                const idx = armedSlot;
                setArmedSlot(null);
                onUseItem(idx);
              }}
            >
              Use
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setArmedSlot(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

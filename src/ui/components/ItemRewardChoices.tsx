import { getItemById, type RosterData } from '../../engine/dataLoader';

interface ItemRewardChoicesProps {
  itemId: string;
  itemSlots: string[];
  maxItemSlots: number;
  roster: RosterData;
  onPack: (replaceSlotIndex?: number) => void;
  onLeave: () => void;
}

export function ItemRewardChoices({
  itemId, itemSlots, maxItemSlots, roster, onPack, onLeave,
}: ItemRewardChoicesProps) {
  const item = getItemById(roster, itemId);
  return (
    <div className="callout-banner callout-banner--item">
      <div>
        <div className="callout-banner__kicker">Briefcase Item Found</div>
        <div className="callout-banner__text">
          <strong>{item?.name ?? itemId}</strong> {item?.description}
        </div>
      </div>
      <div className="callout-banner__actions">
        {itemSlots.length < maxItemSlots ? (
          <button type="button" className="btn btn--gold btn--sm" onClick={() => onPack()}>
            Pack Item
          </button>
        ) : itemSlots.map((id, index) => (
          <button key={index} type="button" className="btn btn--sm" onClick={() => onPack(index)}>
            Replace {getItemById(roster, id)?.name ?? `Slot ${index + 1}`}
          </button>
        ))}
        <button type="button" className="btn btn--ghost btn--sm" onClick={onLeave}>
          Leave Item
        </button>
      </div>
    </div>
  );
}

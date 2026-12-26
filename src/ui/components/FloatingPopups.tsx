export type PopupTone =
  | 'jury'
  | 'block'
  | 'blocked'
  | 'sweat'
  | 'witness'
  | 'evidence'
  | 'drama'
  | 'contempt'
  | 'energy';

export interface FloatingPopup {
  id: string;
  text: string;
  tone: PopupTone;
  slot: 'jury' | 'witness' | 'sweat' | 'drama' | 'contempt' | 'desk';
}

interface FloatingPopupsProps {
  popups: FloatingPopup[];
  slot?: FloatingPopup['slot'];
  className?: string;
}

export function FloatingPopups({ popups, slot, className = '' }: FloatingPopupsProps) {
  const visible = slot ? popups.filter((p) => p.slot === slot) : popups;
  if (visible.length === 0) return null;

  return (
    <div className={`float-layer ${slot ? `float-layer--${slot}` : ''} ${className}`} aria-hidden="true">
      {visible.map((popup, idx) => (
        <span
          key={popup.id}
          className={`float-pop float-pop--${popup.tone}`}
          style={{ animationDelay: `${idx * 45}ms` }}
        >
          {popup.text}
        </span>
      ))}
    </div>
  );
}

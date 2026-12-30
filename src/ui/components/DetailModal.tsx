import { useId, useRef, type ReactNode } from 'react';
import { useModalBehavior } from './useModalBehavior';

interface DetailModalProps {
  kicker: string;
  title: string;
  size?: 'narrow' | 'briefing' | 'wide';
  variant?: 'default' | 'dossier';
  onClose: () => void;
  children: ReactNode;
}

export function DetailModal({
  kicker,
  title,
  size = 'narrow',
  variant = 'default',
  onClose,
  children,
}: DetailModalProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useModalBehavior(sheetRef, closeBtnRef, onClose);

  const sizeClass =
    size === 'wide' ? '' : size === 'briefing' ? 'modal-sheet--briefing' : 'modal-sheet--narrow';
  const variantClass = variant === 'dossier' ? 'modal-sheet--dossier' : '';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        className={`modal-sheet ${sizeClass} ${variantClass}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <div className="modal-kicker">{kicker}</div>
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
          </div>
          <button ref={closeBtnRef} type="button" className="btn btn--sm" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="detail-body">{children}</div>
      </div>
    </div>
  );
}

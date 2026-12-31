import { useState, type FormEvent } from 'react';
import { verifyAct2AccessCode } from '../../engine/edition';
import { DetailModal } from './DetailModal';

interface Act2AccessModalProps {
  onClose: () => void;
  onUnlocked: () => void;
}

export function Act2AccessModal({ onClose, onUnlocked }: Act2AccessModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || checking) return;
    setChecking(true);
    setError(null);
    const ok = await verifyAct2AccessCode(code);
    setChecking(false);
    if (ok) {
      onUnlocked();
    } else {
      setError('Invalid preview code.');
    }
  }

  return (
    <DetailModal kicker="Early Access" title="Unlock Act II Preview" onClose={onClose}>
      <form className="access-code-form" onSubmit={(e) => void handleSubmit(e)}>
        <p className="access-code-copy">
          Enter your playtester code to unlock <strong>Act II: Federal Appeals</strong> on this device.
        </p>
        <input
          type="text"
          className="access-code-input"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Preview code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
        />
        {error && <div className="access-code-error">{error}</div>}
        <div className="access-code-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn--primary btn--sm"
            disabled={!code.trim() || checking}
          >
            {checking ? 'Checking…' : 'Unlock Act II'}
          </button>
        </div>
      </form>
    </DetailModal>
  );
}

import { useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getCardById } from '../engine/dataLoader';
import type { RunState } from '../engine/run';
import { CardView } from './components/CardView';
import { GavelIcon } from './components/Icons';
import { useIsMobile } from './useIsMobile';

interface DraftViewProps {
  runState: RunState;
  roster: RosterData;
  onClaimRelic: () => void;
  onPickCard: (cardId: string) => void;
  onSkip: () => void;
}

export function DraftView({
  runState,
  roster,
  onClaimRelic,
  onPickCard,
  onSkip,
}: DraftViewProps) {
  const isMobile = useIsMobile(640);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const bonusRelic =
    runState.draftRelicOffer !== null
      ? roster.relics.find((r) => r.id === runState.draftRelicOffer)
      : undefined;

  const selectedCard =
    selectedCardId !== null && runState.draftOffer.includes(selectedCardId)
      ? getCardById(roster, selectedCardId)
      : null;

  function handleCardTap(cardId: string) {
    if (!isMobile) {
      onPickCard(cardId);
      return;
    }
    if (selectedCardId === cardId) {
      onPickCard(cardId);
    } else {
      setSelectedCardId(cardId);
    }
  }

  return (
    <div className="run-screen">
      <div className="run-container">
        <header className="run-header">
          <div className="brand-lockup">
            <div className="brand-seal">
              <GavelIcon size={20} />
            </div>
            <div>
              <h1 className="brand-title">Trial Won — Draft Evidence</h1>
              <p className="brand-sub">
                {isMobile ? 'Swipe & tap a tactic to add to your deck' : 'Add 1 tactic to your case file'}
              </p>
            </div>
          </div>
          <span className="tag tag--verdict tnum">Deck: {runState.deckCardIds.length} cards</span>
        </header>

        <main className="run-main">
          {bonusRelic && (
            <div className="callout-banner">
              <div>
                <div className="callout-banner__kicker">Felony Bonus Stash</div>
                <div className="callout-banner__text">
                  <strong>{bonusRelic.name}</strong> — {bonusRelic.effect}
                </div>
              </div>
              <button type="button" className="btn btn--gold btn--sm" onClick={onClaimRelic}>
                Claim Stash
              </button>
            </div>
          )}

          <div className="draft-cards-row">
            {runState.draftOffer.map((cardId) => {
              const card = getCardById(roster, cardId);
              const rarity = 'rarity' in card ? card.rarity ?? 'COMMON' : 'COMMON';
              const isWildcard =
                'archetype' in card && card.archetype !== runState.archetype;
              return (
                <div key={cardId} className="draft-card-slot">
                  <span
                    className={`draft-card-badge draft-card-badge--${rarity.toLowerCase()}`}
                  >
                    {isWildcard ? `${rarity} · Wildcard` : rarity}
                  </span>
                  <CardView
                    card={card}
                    effectiveCost={card.cost}
                    playable
                    selected={isMobile && selectedCardId === cardId}
                    onClick={() => handleCardTap(cardId)}
                  />
                </div>
              );
            })}
          </div>
        </main>

        <footer className="run-footer">
          {isMobile && selectedCard ? (
            <>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onSkip}>
                Skip
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onPickCard(selectedCard.id)}
              >
                Add &ldquo;{selectedCard.name}&rdquo;
              </button>
            </>
          ) : (
            <>
              <span className="brand-sub">Cross-archetype combos are welcome.</span>
              <button type="button" className="btn btn--sm" onClick={onSkip}>
                Skip Draft →
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

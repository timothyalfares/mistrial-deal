import { useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getCardById, getRelicById } from '../engine/dataLoader';
import type { RunState } from '../engine/run';
import { CardView } from './components/CardView';
import { DeckViewerModal } from './components/DeckViewerModal';
import { DetailModal } from './components/DetailModal';
import { FolderIcon, GavelIcon, VolumeIcon, VolumeOffIcon } from './components/Icons';
import { ItemRewardChoices } from './components/ItemRewardChoices';
import { KeywordChips } from './components/KeywordChips';
import { formatCardEffectItems } from './formatCard';
import { useIsMobile } from './useIsMobile';

interface DraftViewProps {
  runState: RunState;
  roster: RosterData;
  muted?: boolean;
  onToggleMute?: () => void;
  onClaimRelic: () => void;
  onClaimItem?: (replaceSlotIndex?: number) => void;
  onSkipItem?: () => void;
  onPickCard: (cardId: string) => void;
  onSkip: () => void;
  onPlaySfx?: (sfxId: 'ui_click' | 'card_focus' | 'modal_open') => void;
}

export function DraftView({
  runState,
  roster,
  muted = false,
  onToggleMute,
  onClaimRelic,
  onClaimItem,
  onSkipItem,
  onPickCard,
  onSkip,
  onPlaySfx,
}: DraftViewProps) {
  const isMobile = useIsMobile(640);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  const [activeRelicId, setActiveRelicId] = useState<string | null>(null);
  const activeRelic = activeRelicId ? getRelicById(roster, activeRelicId) ?? null : null;

  const bonusRelic =
    runState.draftRelicOffer !== null
      ? getRelicById(roster, runState.draftRelicOffer)
      : undefined;
  const itemOffer = runState.draftItemOffer;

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
      onPlaySfx?.('card_focus');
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
                {isMobile ? 'Tap a tactic to inspect, then add to your deck' : 'Add 1 tactic to your case file'}
              </p>
            </div>
          </div>
          <div className="run-header-actions">
            <button
              type="button"
              className="btn btn--sm docket-hdr-btn"
              onClick={() => {
                onPlaySfx?.('modal_open');
                setDeckOpen(true);
              }}
            >
              <FolderIcon size={14} />
              <span>Deck ({runState.deckCardIds.length})</span>
            </button>
            {onToggleMute && (
              <button
                type="button"
                className="btn btn--sm docket-hdr-btn"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                aria-pressed={muted}
              >
                {muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
              </button>
            )}
          </div>
        </header>

        <main className="run-main">
          {bonusRelic && (
            <div className="callout-banner">
              <div>
                <div className="callout-banner__kicker">Bonus Stash</div>
                <div className="callout-banner__text">
                  <strong>{bonusRelic.name}</strong> — {bonusRelic.effect}
                </div>
              </div>
              <button type="button" className="btn btn--gold btn--sm" onClick={onClaimRelic}>
                Claim Stash
              </button>
            </div>
          )}

          {itemOffer && onClaimItem && onSkipItem && (
            <>
              <ItemRewardChoices
                itemId={itemOffer}
                itemSlots={runState.itemSlots}
                maxItemSlots={runState.maxItemSlots}
                roster={roster}
                onPack={onClaimItem}
                onLeave={onSkipItem}
              />
              <p className="run-lead" role="status">
                Pack or leave the briefcase item above before drafting a card.
              </p>
            </>
          )}

          <div className="draft-cards-row">
            {runState.draftOffer.map((cardId) => {
              const card = getCardById(roster, cardId);
              const rarity = 'rarity' in card ? card.rarity ?? 'COMMON' : 'COMMON';
              const isNeutral =
                'archetype' in card && card.archetype === 'NEUTRAL';
              const isWildcard =
                'archetype' in card && card.archetype !== runState.archetype && !isNeutral;
              return (
                <div key={cardId} className="draft-card-slot">
                  <span
                    className={`draft-card-badge draft-card-badge--${rarity.toLowerCase()}`}
                  >
                    {isNeutral
                      ? isMobile
                        ? 'Neutral'
                        : `${rarity} · Neutral`
                      : isWildcard
                        ? isMobile
                          ? 'Wildcard'
                          : `${rarity} · Wildcard`
                        : rarity}
                  </span>
                  <CardView
                    card={card}
                    effectiveCost={card.cost}
                    playable={itemOffer === null}
                    selected={isMobile && selectedCardId === cardId}
                    onClick={() => handleCardTap(cardId)}
                  />
                  {!isMobile && <KeywordChips card={card} />}
                </div>
              );
            })}
          </div>

          {isMobile && selectedCard && (
            <div className="draft-mobile-inspector" role="region" aria-label="Selected card details">
              <div className="draft-mobile-inspector__head">
                <strong>{selectedCard.name}</strong>
                <span className="draft-mobile-inspector__cost tnum">{selectedCard.cost} Energy</span>
              </div>
              <p className="draft-mobile-inspector__desc">
                {formatCardEffectItems(selectedCard)
                  .map((item) => item.text)
                  .join(' · ')}
              </p>
              <KeywordChips card={selectedCard} />
            </div>
          )}
        </main>

        <footer className="run-footer">
          {isMobile && selectedCard ? (
            <>
              <button type="button" className="btn btn--ghost btn--sm" disabled={itemOffer !== null} onClick={onSkip}>
                Skip
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={itemOffer !== null}
                onClick={() => onPickCard(selectedCard.id)}
              >
                Add &ldquo;{selectedCard.name}&rdquo;
              </button>
            </>
          ) : (
            <>
              <div className="relic-strip">
                {runState.relicIds.map((id) => {
                  const relic = getRelicById(roster, id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="tag tag--gold relic-chip-btn"
                      onClick={() => {
                        onPlaySfx?.('modal_open');
                        setActiveRelicId(id);
                      }}
                    >
                      {relic?.name ?? id}
                    </button>
                  );
                })}
              </div>
              <button type="button" className="btn btn--sm" disabled={itemOffer !== null} onClick={onSkip}>
                Skip Draft →
              </button>
            </>
          )}
        </footer>
      </div>

      {deckOpen && (
        <DeckViewerModal
          title="Current Deck"
          deckCardIds={runState.deckCardIds}
          upgradedDeckIndices={runState.upgradedDeckIndices}
          roster={roster}
          onClose={() => setDeckOpen(false)}
        />
      )}

      {activeRelic && (
        <DetailModal
          kicker="Active Stash"
          title={activeRelic.name}
          onClose={() => setActiveRelicId(null)}
        >
          <div className="detail-section">
            <span className="detail-label">Effect</span>
            <div>{activeRelic.effect}</div>
          </div>
        </DetailModal>
      )}
    </div>
  );
}

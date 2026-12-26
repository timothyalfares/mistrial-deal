import { useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getCardById, upgradeCardDefinition } from '../engine/dataLoader';
import type { RunState } from '../engine/run';
import { CardView } from './components/CardView';
import { GavelIcon } from './components/Icons';
import { useIsMobile } from './useIsMobile';

interface EventViewProps {
  runState: RunState;
  roster: RosterData;
  onChooseOption: (optionId: string) => void;
  onPurgeCard: (deckIndex: number) => void;
  onUpgradeCard: (deckIndex: number) => void;
  onSkip: () => void;
}

export function EventView({
  runState,
  roster,
  onChooseOption,
  onPurgeCard,
  onUpgradeCard,
  onSkip,
}: EventViewProps) {
  const isMobile = useIsMobile(640);
  const [selectedPurgeIdx, setSelectedPurgeIdx] = useState<number | null>(null);
  const [selectedUpgradeIdx, setSelectedUpgradeIdx] = useState<number | null>(null);
  const [browsingOptions, setBrowsingOptions] = useState(false);

  const node = runState.mapNodes.find((n) => n.id === runState.currentNodeId);
  const showUpgradeMode = runState.upgradeMode && !browsingOptions;
  const showPurgeMode = runState.purgeMode && !browsingOptions;
  const canGoBackToOptions =
    ((showUpgradeMode && node?.kind !== 'NOTARIZE') ||
      (showPurgeMode && node?.kind !== 'PURGE')) &&
    runState.eventOptions.length > 0;
  const selectedPurgeCardId =
    selectedPurgeIdx !== null ? runState.deckCardIds[selectedPurgeIdx] : undefined;
  const selectedPurgeCard = selectedPurgeCardId ? getCardById(roster, selectedPurgeCardId) : null;
  const selectedUpgradeCardId =
    selectedUpgradeIdx !== null ? runState.deckCardIds[selectedUpgradeIdx] : undefined;
  const selectedUpgradeCard = selectedUpgradeCardId
    ? upgradeCardDefinition(getCardById(roster, selectedUpgradeCardId))
    : null;

  function handlePurgeTap(idx: number) {
    if (runState.deckCardIds.length <= 1) return;
    if (!isMobile) {
      onPurgeCard(idx);
      return;
    }
    if (selectedPurgeIdx === idx) {
      setSelectedPurgeIdx(null);
      onPurgeCard(idx);
    } else {
      setSelectedPurgeIdx(idx);
    }
  }

  function handleUpgradeTap(idx: number) {
    if (runState.upgradedDeckIndices.includes(idx)) return;
    if (!isMobile) {
      onUpgradeCard(idx);
      return;
    }
    if (selectedUpgradeIdx === idx) {
      setSelectedUpgradeIdx(null);
      onUpgradeCard(idx);
    } else {
      setSelectedUpgradeIdx(idx);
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
              <h1 className="brand-title">{node?.label ?? 'Docket Stop'}</h1>
              <p className="brand-sub">{node?.subtitle ?? 'Choose an option'}</p>
            </div>
          </div>
          <span className="tag tnum">
            Sweat {runState.sweat} / {runState.maxSweat}
          </span>
        </header>

        <main className="run-main">
          {showUpgradeMode ? (
            <>
              <div className="run-intro">
                <h2 className="run-heading">Notarize 1 Card (+)</h2>
                <p className="run-lead">
                  {isMobile
                    ? 'Tap a card to preview its permanent + upgrade, then confirm below.'
                    : 'Each card below shows its permanent Notarized (+) stats. Click one to upgrade it.'}
                </p>
              </div>
              <div className="modal-cards-grid">
                {runState.deckCardIds.map((cardId, idx) => {
                  const base = getCardById(roster, cardId);
                  const alreadyUpgraded = runState.upgradedDeckIndices.includes(idx);
                  const previewCard = upgradeCardDefinition(base);
                  return (
                    <CardView
                      key={`upg_${cardId}_${idx}`}
                      card={previewCard}
                      effectiveCost={previewCard.cost}
                      playable={!alreadyUpgraded}
                      compact
                      selected={isMobile && selectedUpgradeIdx === idx}
                      onClick={() => handleUpgradeTap(idx)}
                    />
                  );
                })}
              </div>
            </>
          ) : showPurgeMode ? (
            <>
              <div className="run-intro">
                <h2 className="run-heading">Select 1 Card to Shred</h2>
                <p className="run-lead">
                  {isMobile
                    ? 'Tap a card to mark it, then confirm below to shred it permanently.'
                    : 'A leaner deck draws your strongest combos faster. Click a card to remove it permanently.'}
                </p>
              </div>
              <div className="modal-cards-grid">
                {runState.deckCardIds.map((cardId, idx) => {
                  const base = getCardById(roster, cardId);
                  const card = runState.upgradedDeckIndices.includes(idx)
                    ? upgradeCardDefinition(base)
                    : base;
                  return (
                    <CardView
                      key={`${cardId}_${idx}`}
                      card={card}
                      effectiveCost={card.cost}
                      playable={runState.deckCardIds.length > 1}
                      compact
                      selected={isMobile && selectedPurgeIdx === idx}
                      onClick={() => handlePurgeTap(idx)}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <div className="event-options-grid">
              {runState.eventOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`event-choice ${
                    option.clearSweat
                      ? 'event-choice--recess'
                      : option.opensUpgrade
                        ? 'event-choice--upgrade'
                        : ''
                  }`}
                  onClick={() => {
                    setBrowsingOptions(false);
                    onChooseOption(option.id);
                  }}
                >
                  <div className="event-choice__title">{option.label}</div>
                  <div className="event-choice__desc">{option.description}</div>
                </button>
              ))}
            </div>
          )}
        </main>

        <footer className="run-footer">
          {isMobile && showUpgradeMode && selectedUpgradeCard && selectedUpgradeIdx !== null ? (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setSelectedUpgradeIdx(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--gold btn--sm"
                onClick={() => {
                  const idx = selectedUpgradeIdx;
                  setSelectedUpgradeIdx(null);
                  onUpgradeCard(idx);
                }}
              >
                Notarize {selectedUpgradeCard.name}
              </button>
            </>
          ) : isMobile && showPurgeMode && selectedPurgeCard && selectedPurgeIdx !== null ? (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setSelectedPurgeIdx(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--crimson btn--sm"
                onClick={() => {
                  const idx = selectedPurgeIdx;
                  setSelectedPurgeIdx(null);
                  onPurgeCard(idx);
                }}
              >
                Shred &ldquo;{selectedPurgeCard.name}&rdquo;
              </button>
            </>
          ) : (
            <>
              <span className="brand-sub tnum">Deck: {runState.deckCardIds.length} cards</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                {canGoBackToOptions && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      setSelectedPurgeIdx(null);
                      setSelectedUpgradeIdx(null);
                      setBrowsingOptions(true);
                    }}
                  >
                    ← Back
                  </button>
                )}
                <button type="button" className="btn btn--sm" onClick={onSkip}>
                  Leave &amp; Continue →
                </button>
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

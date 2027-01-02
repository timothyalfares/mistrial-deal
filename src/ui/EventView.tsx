import { useState } from 'react';
import type { RosterData } from '../engine/dataLoader';
import { getCardById, getRelicById, upgradeCardDefinition } from '../engine/dataLoader';
import type { RunState } from '../engine/run';
import { CardView } from './components/CardView';
import { ItemRewardChoices } from './components/ItemRewardChoices';
import { BagModal } from './components/BagModal';
import { BriefcaseIcon } from './components/Icons';
import { DeckViewerModal } from './components/DeckViewerModal';
import { DetailModal } from './components/DetailModal';
import { FolderIcon, GavelIcon, VolumeIcon, VolumeOffIcon } from './components/Icons';
import { useIsMobile } from './useIsMobile';

interface EventViewProps {
  runState: RunState;
  roster: RosterData;
  muted?: boolean;
  onToggleMute?: () => void;
  onChooseOption: (optionId: string) => void;
  onPurgeCard: (deckIndex: number) => void;
  onUpgradeCard: (deckIndex: number) => void;
  onDismissResult: () => void;
  onResolveItem: (replaceSlotIndex: number | null) => void;
  onSkip: () => void;
  onPlaySfx?: (sfxId: 'ui_click' | 'card_focus' | 'modal_open') => void;
}

export function EventView({
  runState,
  roster,
  muted = false,
  onToggleMute,
  onChooseOption,
  onPurgeCard,
  onUpgradeCard,
  onDismissResult,
  onResolveItem,
  onSkip,
  onPlaySfx,
}: EventViewProps) {
  const isMobile = useIsMobile(640);
  const [selectedPurgeIdx, setSelectedPurgeIdx] = useState<number | null>(null);
  const [selectedUpgradeIdx, setSelectedUpgradeIdx] = useState<number | null>(null);
  const [browsingOptions, setBrowsingOptions] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [activeRelicId, setActiveRelicId] = useState<string | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const activeRelic = activeRelicId ? getRelicById(roster, activeRelicId) ?? null : null;

  const node = runState.mapNodes.find((n) => n.id === runState.currentNodeId);
  const eventResult = runState.eventResult;
  const showUpgradeMode = runState.upgradeMode && !browsingOptions && !eventResult;
  const showPurgeMode = runState.purgeMode && !browsingOptions && !eventResult;
  const canGoBackToOptions =
    ((showUpgradeMode && node?.kind !== 'NOTARIZE') ||
      (showPurgeMode && node?.kind !== 'PURGE' && node?.kind !== 'COURTHOUSE_EVENT')) &&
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
      onPlaySfx?.('card_focus');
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
      onPlaySfx?.('card_focus');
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
              <h1 className="brand-title">{runState.eventTitle ?? node?.label ?? 'Docket Stop'}</h1>
              <p className="brand-sub">
                {node?.kind === 'COURTHOUSE_EVENT'
                  ? 'Courthouse Incident · Mystery Stop'
                  : (node?.subtitle ?? 'Choose an option')}
              </p>
            </div>
          </div>
          <div className="run-header-actions">
            <span className="tag tnum">
              Sweat {runState.sweat} / {runState.maxSweat}
            </span>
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
          {eventResult ? (
            <div className={`event-result-card event-result-card--${eventResult.tone.toLowerCase()}`}>
              <div className="event-result-stamp">{eventResult.title}</div>
              <p className="event-result-summary">{eventResult.summary}</p>
              {eventResult.chips.length > 0 && (
                <div className="event-result-chips">
                  {eventResult.chips.map((chip, idx) => (
                    <span key={`${chip}_${idx}`} className="event-result-chip">
                      {chip}
                    </span>
                  ))}
                </div>
              )}
              {eventResult.grantedCardId && (
                <div className="event-result-preview">
                  <CardView
                    card={getCardById(roster, eventResult.grantedCardId)}
                    effectiveCost={getCardById(roster, eventResult.grantedCardId).cost}
                    playable
                    compact
                  />
                </div>
              )}
              {eventResult.itemOfferId ? (
                <ItemRewardChoices
                  itemId={eventResult.itemOfferId}
                  itemSlots={runState.itemSlots}
                  maxItemSlots={runState.maxItemSlots}
                  roster={roster}
                  onPack={(slotIndex) => onResolveItem(slotIndex ?? runState.itemSlots.length)}
                  onLeave={() => onResolveItem(null)}
                />
              ) : (
                <button
                  type="button"
                  className={`btn ${
                    eventResult.tone === 'BAD'
                      ? 'btn--crimson'
                      : eventResult.tone === 'GOOD'
                        ? 'btn--gold'
                        : ''
                  }`}
                  onClick={onDismissResult}
                >
                  {eventResult.pendingPurge ? 'Shred 1 Card →' : 'Continue to Docket →'}
                </button>
              )}
            </div>
          ) : showUpgradeMode ? (
            <>
              <div className="run-intro">
                <h2 className="run-heading">Notarize 1 Card (+)</h2>
                <p className="run-lead">
                  {runState.upgradedDeckIndices.length >= runState.deckCardIds.length
                    ? 'Every card in your deck is already Notarized (+). Hit Skip below to continue.'
                    : isMobile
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
                      {...(alreadyUpgraded ? { alreadyUpgraded: true } : { upgradeFrom: base })}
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
            <>
              {runState.eventFlavor && (
                <div className="event-flavor">
                  <p>{runState.eventFlavor}</p>
                </div>
              )}
              <div className="event-options-grid">
                {runState.eventOptions.map((option) => {
                  const pct = option.gamble ? Math.round(option.gamble.winChance * 100) : null;
                  const oddsLabel =
                    pct === 50 ? '50 / 50' : pct !== null ? `${pct} / ${100 - pct}` : null;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`event-choice ${
                        option.clearSweat
                          ? 'event-choice--recess'
                          : option.opensUpgrade
                            ? 'event-choice--upgrade'
                            : option.gamble
                              ? 'event-choice--gamble'
                              : option.isWalkAway
                                ? 'event-choice--walk'
                                : ''
                      }`}
                      onClick={() => {
                        setBrowsingOptions(false);
                        onChooseOption(option.id);
                      }}
                    >
                      <div className="event-choice__header">
                        <div className="event-choice__title">{option.label}</div>
                        {oddsLabel && <span className="event-odds-badge tnum">{oddsLabel}</span>}
                      </div>
                      <div className="event-choice__desc">{option.description}</div>
                    </button>
                  );
                })}
              </div>
            </>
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
              <div className="relic-strip">
                {!runState.act1Only && (
                  <button
                    type="button"
                    className="tag bag-footer-btn"
                    onClick={() => {
                      onPlaySfx?.('modal_open');
                      setBagOpen(true);
                    }}
                  >
                    <BriefcaseIcon size={14} />
                    <span>
                      Bag {runState.itemSlots.length}/{Math.max(runState.maxItemSlots, runState.itemSlots.length)}
                    </span>
                  </button>
                )}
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
                {!eventResult && (
                  <button type="button" className="btn btn--sm" onClick={onSkip}>
                    Leave &amp; Continue →
                  </button>
                )}
              </div>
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

      {bagOpen && (
        <BagModal
          itemSlots={runState.itemSlots}
          maxItemSlots={runState.maxItemSlots}
          roster={roster}
          act={runState.act}
          onClose={() => setBagOpen(false)}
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

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  getArchetypeUnlockHint,
  isArchetypeUnlocked,
  isSupremeUnlocked,
  type CareerRecord,
} from '../engine/career';
import type { RosterData } from '../engine/dataLoader';
import { getCardById, getRelicById } from '../engine/dataLoader';
import type { RunDifficulty } from '../engine/run';
import type { Archetype } from '../types/cards';
import { ArchetypeIcon, GavelIcon, VolumeIcon, VolumeOffIcon } from './components/Icons';
import { resolveAssetUrl } from './assetUrl';
import { DetailModal } from './components/DetailModal';
import { useIsMobile } from './useIsMobile';

interface ArchetypeSelectProps {
  roster: RosterData;
  careerRecord?: CareerRecord;
  savedRunLabel?: string | null;
  act2Unlocked?: boolean;
  canUseAccessCode?: boolean;
  onOpenAccessCode?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  onBack?: () => void;
  onResumeRun?: () => void;
  onDiscardSave?: () => void;
  onSelectArchetype: (archetype: Archetype, difficulty: RunDifficulty) => void;
  onPlaySfx?: (sfxId: 'ui_click' | 'card_focus' | 'error_buzz') => void;
}

const ARCHETYPE_INFO: Record<
  Archetype,
  { name: string; shortName: string; pitch: string; tag: string; shortTag: string; image: string }
> = {
  INVESTIGATOR: {
    name: 'The Investigator',
    shortName: 'Investigator',
    pitch: 'Stack Evidence for GOTCHA! combos.',
    tag: 'Setup → Payoff',
    shortTag: 'Combos',
    image: resolveAssetUrl('assets/card_investigator.webp'),
  },
  SHOWMAN: {
    name: 'The Showman',
    shortName: 'Showman',
    pitch: 'Hit 100 Drama for ×1.5 Jury, then Cash Out before the hit.',
    tag: 'Drama Stance',
    shortTag: 'Cash Out',
    image: resolveAssetUrl('assets/card_showman.webp'),
  },
  STONEWALL: {
    name: 'The Stonewall',
    shortName: 'Stonewall',
    pitch: 'Block Sweat, turn Block into Jury.',
    tag: 'Defense → Jury',
    shortTag: 'Defense',
    image: resolveAssetUrl('assets/card_stonewall.webp'),
  },
  CHAOS_GREMLIN: {
    name: 'The Chaos Gremlin',
    shortName: 'Chaos Gremlin',
    pitch: 'Get Sanctioned and play the offending card again.',
    tag: 'Say It Again!',
    shortTag: 'Sanctions',
    image: resolveAssetUrl('assets/card_chaos.webp'),
  },
};

function summarizeStarterDeck(roster: RosterData, archetype: Archetype): string {
  const starter = roster.starterDecks[archetype];
  const cardIds = starter.cardIds;
  const randomCount = starter.randomNeutralCommons ?? 0;
  const totalCount = cardIds.length + randomCount;
  const counts = new Map<string, number>();
  for (const id of cardIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const parts: string[] = [];
  for (const [id, n] of counts.entries()) {
    const card = getCardById(roster, id);
    const shortName = card.name.replace(/^GOTCHA:\s*/, 'GOTCHA ');
    parts.push(`${n}× ${shortName}`);
  }
  if (randomCount > 0) {
    parts.push(`+${randomCount} Neutral`);
  }
  return `${totalCount} cards · ${parts.join(' · ')}`;
}

export function ArchetypeSelect({
  roster,
  careerRecord,
  savedRunLabel,
  act2Unlocked = true,
  canUseAccessCode = false,
  onOpenAccessCode,
  muted = false,
  onToggleMute,
  onBack,
  onResumeRun,
  onDiscardSave,
  onSelectArchetype,
  onPlaySfx,
}: ArchetypeSelectProps) {
  const isMobile = useIsMobile(640);
  const [selectedArch, setSelectedArch] = useState<Archetype | null>(null);
  const [difficulty, setDifficulty] = useState<RunDifficulty>('STANDARD');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    archetype: Archetype;
    difficulty: RunDifficulty;
  } | null>(null);

  const act1Only = !act2Unlocked;
  const orderedArchetypes = useMemo<Archetype[]>(() => {
    const preferred: Archetype[] = ['INVESTIGATOR', 'STONEWALL', 'SHOWMAN', 'CHAOS_GREMLIN'];
    const present = preferred.filter((a) => roster.archetypes.includes(a));
    for (const a of roster.archetypes) {
      if (!present.includes(a)) present.push(a);
    }
    return present;
  }, [roster]);
  const isUnlocked = (arch: Archetype): boolean =>
    careerRecord !== undefined
      ? isArchetypeUnlocked(careerRecord, arch, { act1Only })
      : arch === 'INVESTIGATOR' || arch === 'STONEWALL';
  const selectedInfo = selectedArch ? ARCHETYPE_INFO[selectedArch] : null;
  const selectedArchUnlocked = selectedArch !== null && isUnlocked(selectedArch);
  const selectedArchUnlockHint =
    selectedArch !== null && !selectedArchUnlocked
      ? (getArchetypeUnlockHint(selectedArch, { act1Only }) ?? 'Locked')
      : null;
  const canPlaySupremeSelected =
    selectedArch !== null &&
    selectedArchUnlocked &&
    careerRecord !== undefined &&
    isSupremeUnlocked(careerRecord, selectedArch, { act1Only });
  const effectiveDifficulty: RunDifficulty =
    difficulty === 'SUPREME' && canPlaySupremeSelected ? 'SUPREME' : 'STANDARD';
  const deckSummaries = useMemo(() => {
    const map = new Map<Archetype, string>();
    for (const arch of roster.archetypes) {
      map.set(arch, summarizeStarterDeck(roster, arch));
    }
    return map;
  }, [roster]);

  function requestStartRun(arch: Archetype, diff: RunDifficulty) {
    if (!isUnlocked(arch)) {
      onPlaySfx?.('error_buzz');
      return;
    }
    if (savedRunLabel) {
      setPendingOverwrite({ archetype: arch, difficulty: diff });
      return;
    }
    onSelectArchetype(arch, diff);
  }

  function handleCardClick(arch: Archetype) {
    const archUnlocked = isUnlocked(arch);
    const archSupreme =
      archUnlocked &&
      careerRecord !== undefined &&
      isSupremeUnlocked(careerRecord, arch, { act1Only });
    if (isMobile) {
      if (arch === selectedArch) {
        if (!archUnlocked || (difficulty === 'SUPREME' && !archSupreme)) {
          onPlaySfx?.('error_buzz');
          return;
        }
        requestStartRun(arch, difficulty === 'SUPREME' ? 'SUPREME' : 'STANDARD');
        return;
      }
      onPlaySfx?.('card_focus');
      setSelectedArch(arch);
      return;
    }
    if (!archUnlocked || (difficulty === 'SUPREME' && !archSupreme)) {
      onPlaySfx?.('error_buzz');
      return;
    }
    requestStartRun(arch, difficulty === 'SUPREME' ? 'SUPREME' : 'STANDARD');
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!isMobile) return;
    const count = orderedArchetypes.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextArch = orderedArchetypes[nextIndex];
    if (!nextArch) return;
    setSelectedArch(nextArch);
    const parent = event.currentTarget.parentElement;
    const nextButton = parent?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[nextIndex];
    nextButton?.focus();
  }

  function handleConfirmDiscard() {
    setConfirmDiscard(false);
    onDiscardSave?.();
  }

  return (
    <div className="run-screen run-screen--select">
      <div className="run-container run-container--select">
        <header className="select-header">
          <div className="select-header__left">
            {onBack ? (
              <button type="button" className="btn btn--sm select-back-btn" onClick={onBack}>
                ← Title
              </button>
            ) : (
              <div className="brand-lockup brand-lockup--compact">
                <div className="brand-seal">
                  <GavelIcon size={16} />
                </div>
                <span className="brand-title brand-title--compact">Mistrial Deal</span>
              </div>
            )}
          </div>

          <div className="select-header__right">
            <span className="tag tag--gold select-docket-tag">
              <GavelIcon size={12} />
              <span>{act2Unlocked ? '2 Acts · Federal Appeals' : 'Docket Open · 5 Trials'}</span>
            </span>
            {onToggleMute && (
              <button
                type="button"
                className="btn btn--sm select-mute-btn"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                aria-pressed={muted}
              >
                {muted ? <VolumeOffIcon size={15} /> : <VolumeIcon size={15} />}
                <span className="select-mute-label">{muted ? 'Muted' : 'Audio'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="run-main run-main--select">
          {savedRunLabel && onResumeRun && (
            <div className="callout-banner" role="region" aria-label="Saved run">
              <div>
                <div className="callout-banner__kicker">Active Case File</div>
                <strong className="callout-banner__text">{savedRunLabel}</strong>
              </div>
              <div className="run-header-actions">
                {confirmDiscard && onDiscardSave ? (
                  <>
                    <button
                      type="button"
                      className="btn btn--crimson btn--sm"
                      onClick={handleConfirmDiscard}
                    >
                      Confirm Discard
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setConfirmDiscard(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn--gold btn--sm" onClick={onResumeRun}>
                      Continue Case
                    </button>
                    {onDiscardSave && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setConfirmDiscard(true)}
                      >
                        Discard
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          <div className="run-intro run-intro--select">
            <h1 className="run-heading">Pick Your Defender</h1>
            <p className="run-lead">
              {act2Unlocked
                ? 'Clear County Court, then overturn Federal Appeals.'
                : '5 trials to the Supreme Showdown.'}
            </p>
            <div className="difficulty-bar">
              <div className="difficulty-tabs" role="tablist" aria-label="Run difficulty">
                <button
                  type="button"
                  role="tab"
                  aria-selected={difficulty === 'STANDARD'}
                  className={`difficulty-pill ${difficulty === 'STANDARD' ? 'difficulty-pill--active' : ''}`}
                  onClick={() => {
                    onPlaySfx?.('ui_click');
                    setDifficulty('STANDARD');
                  }}
                >
                  Standard
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={difficulty === 'SUPREME'}
                  className={`difficulty-pill difficulty-pill--supreme ${
                    difficulty === 'SUPREME' ? 'difficulty-pill--active' : ''
                  }`}
                  onClick={() => {
                    onPlaySfx?.('ui_click');
                    setDifficulty('SUPREME');
                  }}
                >
                  Supreme
                </button>
              </div>
              <span
                className={`difficulty-hint ${
                  difficulty === 'SUPREME' ? 'difficulty-hint--supreme' : ''
                }`}
              >
                {difficulty === 'SUPREME'
                  ? 'Harder trials · Double boss twist'
                  : act2Unlocked
                    ? 'Standard 2-Act courtroom docket'
                    : 'Standard 5-trial docket'}
              </span>
            </div>
          </div>

          <div
            className="archetype-grid"
            role={isMobile ? 'radiogroup' : undefined}
            aria-label={isMobile ? 'Pick Your Defender' : undefined}
          >
            {orderedArchetypes.map((arch, index) => {
              const info = ARCHETYPE_INFO[arch];
              const starter = roster.starterDecks[arch];
              const relic = getRelicById(roster, starter.startingRelicId);
              const isSelected = isMobile && selectedArch === arch;
              const deckSummary = deckSummaries.get(arch) ?? '';
              const archStats = careerRecord?.byArchetype[arch];
              const hasRecord = archStats !== undefined && archStats.runs > 0;
              const archUnlocked = isUnlocked(arch);
              const archUnlockHint = !archUnlocked
                ? (getArchetypeUnlockHint(arch, { act1Only }) ?? 'Locked')
                : null;
              const archSupremeUnlocked =
                archUnlocked &&
                careerRecord !== undefined &&
                isSupremeUnlocked(careerRecord, arch, { act1Only });
              const archSupremeWins = archStats?.supremeWins ?? 0;
              const supremeLockedHere = archUnlocked && difficulty === 'SUPREME' && !archSupremeUnlocked;
              const lockedHere = !archUnlocked || supremeLockedHere;
              const lockBannerText = archUnlockHint ?? (supremeLockedHere ? 'Win Standard to unlock' : null);

              return (
                <button
                  key={arch}
                  type="button"
                  disabled={!isMobile && lockedHere}
                  role={isMobile ? 'radio' : undefined}
                  aria-checked={isMobile ? isSelected : undefined}
                  tabIndex={
                    isMobile
                      ? isSelected || (selectedArch === null && index === 0)
                        ? 0
                        : -1
                      : undefined
                  }
                  className={`dossier-card dossier-card--${arch} ${
                    isSelected ? 'dossier-card--selected' : ''
                  } ${lockedHere ? 'dossier-card--supreme-locked' : ''}`}
                  style={{ '--deal-delay': `${index * 55}ms` } as CSSProperties}
                  onClick={() => handleCardClick(arch)}
                  onKeyDown={(e) => handleCardKeyDown(e, index)}
                >
                  <div className="dossier-card__stripe" />
                  <div className="dossier-card__art">
                    <img
                      src={info.image}
                      alt=""
                      className="dossier-card__art-img"
                      decoding="async"
                      draggable={false}
                    />
                    <div className="dossier-card__art-scrim" aria-hidden="true" />
                    <div className="dossier-card__icon">
                      <ArchetypeIcon archetype={arch} size={17} />
                    </div>
                    <span className="dossier-card__tag">{isMobile ? info.shortTag : info.tag}</span>
                  </div>

                  <div className="dossier-card__body">
                    <div className="dossier-card__heading-row">
                      <h2 className="dossier-card__name">{info.name}</h2>
                      {hasRecord && (
                        <span
                          className="dossier-card__record tnum"
                          title={`${archStats.wins} Wins, ${archStats.runs - archStats.wins} Losses`}
                          aria-label={`${archStats.wins} wins, ${archStats.runs - archStats.wins} losses`}
                        >
                          {archStats.wins}W–{archStats.runs - archStats.wins}L
                          {archSupremeWins > 0 ? ` · ★${archSupremeWins}` : ''}
                        </span>
                      )}
                    </div>
                    {lockBannerText && (
                      <div className="dossier-card__supreme-lock">{lockBannerText}</div>
                    )}
                    <p className="dossier-card__pitch">{info.pitch}</p>
                    <div className="dossier-card__deck tnum">{deckSummary}</div>
                    <div className="dossier-card__relic">
                      <span className="dossier-card__relic-label">Stash</span>
                      <strong>{relic?.name ?? starter.startingRelicId}</strong>
                      <div className="dossier-card__relic-effect">{relic?.effect}</div>
                    </div>
                  </div>

                  <div className="dossier-card__cta">
                    <span>
                      {isMobile
                        ? lockedHere
                          ? 'Locked'
                          : isSelected
                            ? '✓ Selected'
                            : 'Select'
                        : lockedHere
                          ? `Locked — ${lockBannerText}`
                          : difficulty === 'SUPREME' && archSupremeUnlocked
                            ? 'Take Supreme Appeal'
                            : 'Take the Case'}
                    </span>
                    <span aria-hidden="true">
                      {lockedHere ? '🔒' : isMobile ? '' : '→'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {!act2Unlocked && (
            <div className="act2-skip-row act2-skip-row--teaser">
              <span className="act2-locked-pill">
                Act II: Federal Appeals · Coming on Mobile
              </span>
              {canUseAccessCode && onOpenAccessCode && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={onOpenAccessCode}
                >
                  Have a preview code?
                </button>
              )}
            </div>
          )}
        </main>

        {/* Mobile-only Sticky Action Bar */}
        <footer
          className={`m-defender-dock ${
            selectedArch ? `m-defender-dock--${selectedArch}` : 'm-defender-dock--none'
          }`}
        >
          <button
            type="button"
            className="m-defender-dock__cta"
            disabled={
              selectedArch === null ||
              !selectedArchUnlocked ||
              (difficulty === 'SUPREME' && !canPlaySupremeSelected)
            }
            onClick={() => {
              if (!selectedArch || !selectedArchUnlocked) return;
              requestStartRun(selectedArch, effectiveDifficulty);
            }}
          >
            <span>
              {selectedInfo === null
                ? 'Select a Defender'
                : !selectedArchUnlocked
                  ? `Locked · ${selectedArchUnlockHint}`
                  : difficulty === 'SUPREME' && !canPlaySupremeSelected
                    ? 'Locked · Win Standard'
                    : effectiveDifficulty === 'SUPREME'
                      ? `Supreme · ${selectedInfo.shortName}`
                      : `Take Case · ${selectedInfo.shortName}`}
            </span>
            <span aria-hidden="true">
              {selectedInfo === null
                ? ''
                : !selectedArchUnlocked || (difficulty === 'SUPREME' && !canPlaySupremeSelected)
                  ? '🔒'
                  : '→'}
            </span>
          </button>
        </footer>
      </div>

      {pendingOverwrite && (
        <DetailModal
          kicker="Active Case File"
          title="Overwrite saved run?"
          onClose={() => setPendingOverwrite(null)}
        >
          <div className="detail-section">
            <span>
              Starting a new case as{' '}
              <strong>{ARCHETYPE_INFO[pendingOverwrite.archetype].name}</strong> will discard your
              active run: <strong>{savedRunLabel}</strong>.
            </span>
          </div>
          <div className="guide-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setPendingOverwrite(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--crimson btn--sm"
              onClick={() => {
                const target = pendingOverwrite;
                setPendingOverwrite(null);
                onSelectArchetype(target.archetype, target.difficulty);
              }}
            >
              Start New Run
            </button>
          </div>
        </DetailModal>
      )}
    </div>
  );
}

import { useState } from 'react';
import type { CareerRecord } from '../engine/career';
import { resolveAssetUrl } from './assetUrl';
import { CaseHistoryModal } from './components/CaseHistoryModal';
import { CourtroomAtmosphere } from './components/CourtroomAtmosphere';
import { GavelIcon, VolumeIcon, VolumeOffIcon } from './components/Icons';
import { QuickGuideModal } from './components/QuickGuideModal';

interface TitleScreenProps {
  savedRunLabel?: string | null;
  careerRecord?: CareerRecord;
  act2Unlocked?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onStartSelect: () => void;
  onResumeRun?: () => void;
  onPlaySfx?: (sfxId: 'ui_click' | 'modal_open' | 'page_turn') => void;
}

const TEASER_CARDS = [
  {
    id: 'investigator',
    label: 'Investigator',
    role: 'GOTCHA!',
    image: resolveAssetUrl('assets/card_investigator.webp'),
    accent: 'gold',
  },
  {
    id: 'showman',
    label: 'Showman',
    role: 'Drama',
    image: resolveAssetUrl('assets/card_showman.webp'),
    accent: 'drama',
  },
  {
    id: 'stonewall',
    label: 'Stonewall',
    role: 'Objection',
    image: resolveAssetUrl('assets/card_stonewall.webp'),
    accent: 'stonewall',
  },
  {
    id: 'chaos',
    label: 'Chaos Gremlin',
    role: 'Contempt',
    image: resolveAssetUrl('assets/card_chaos.webp'),
    accent: 'chaos',
  },
] as const;

export function TitleScreen({
  savedRunLabel,
  careerRecord,
  act2Unlocked = true,
  muted,
  onToggleMute,
  onStartSelect,
  onResumeRun,
  onPlaySfx,
}: TitleScreenProps) {
  const [showRules, setShowRules] = useState(false);
  const [showRecord, setShowRecord] = useState(false);

  return (
    <div className="title-screen">
      <div className="title-spotlight" aria-hidden="true" />
      <CourtroomAtmosphere mode="title" />
      <div className="title-vignette" aria-hidden="true" />

      <header className="title-topbar">
        <div className="title-docket-chip">
          <GavelIcon size={14} />
          <span>{act2Unlocked ? '2 Acts · Federal Appeals' : 'Docket Open · 5 Trials'}</span>
        </div>

        <button
          type="button"
          className="btn btn--sm title-mute-btn"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          aria-pressed={muted}
        >
          {muted ? <VolumeOffIcon size={15} /> : <VolumeIcon size={15} />}
          <span>{muted ? 'Muted' : 'Audio'}</span>
        </button>
      </header>

      <main className="title-stage">
        <div className="title-lockup">
          <div className="title-eyebrow">
            <span className="title-eyebrow__line" aria-hidden="true" />
            <span>Courtroom Roguelike Deckbuilder</span>
            <span className="title-eyebrow__line" aria-hidden="true" />
          </div>

          <div className="title-heading-wrap">
            <h1 className="title-logo">
              <span className="title-logo__top">Mistrial</span>
              <span className="title-logo__bottom">Deal</span>
            </h1>
            <div className="title-stamp" aria-hidden="true">
              State v. You
            </div>
          </div>

          <p className="title-tagline">
            Win the jury. Break the witness. Don&apos;t let the judge jail you.
          </p>
        </div>

        <nav className="title-actions" aria-label="Main menu">
          {savedRunLabel && onResumeRun ? (
            <>
              <button
                type="button"
                className="title-cta title-cta--gold"
                onClick={onResumeRun}
              >
                <span className="title-cta__label">
                  <GavelIcon size={18} />
                  <span>Continue Case</span>
                </span>
                <span className="title-cta__sub">{savedRunLabel}</span>
              </button>

              <div className={`title-actions__row ${careerRecord ? 'title-actions__row--three' : ''}`}>
                <button
                  type="button"
                  className="btn title-secondary-btn"
                  onClick={onStartSelect}
                >
                  <span>New Run</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className="btn title-secondary-btn"
                  onClick={() => {
                    onPlaySfx?.('modal_open');
                    setShowRules(true);
                  }}
                >
                  How to Play
                </button>
                {careerRecord && (
                  <button
                    type="button"
                    className="btn title-secondary-btn"
                    onClick={() => {
                      onPlaySfx?.('modal_open');
                      setShowRecord(true);
                    }}
                  >
                    Record{careerRecord.totalRuns > 0 ? ` (${careerRecord.totalWins}–${careerRecord.totalRuns - careerRecord.totalWins})` : ''}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="title-cta title-cta--crimson"
                onClick={onStartSelect}
              >
                <span className="title-cta__label">
                  <GavelIcon size={18} />
                  <span>Play</span>
                </span>
                <span className="title-cta__arrow" aria-hidden="true">
                  →
                </span>
              </button>

              <div className="title-actions__row">
                <button
                  type="button"
                  className="btn title-secondary-btn"
                  onClick={() => {
                    onPlaySfx?.('modal_open');
                    setShowRules(true);
                  }}
                >
                  How to Play
                </button>
                {careerRecord && (
                  <button
                    type="button"
                    className="btn title-secondary-btn"
                    onClick={() => {
                      onPlaySfx?.('modal_open');
                      setShowRecord(true);
                    }}
                  >
                    Record{careerRecord.totalRuns > 0 ? ` (${careerRecord.totalWins}–${careerRecord.totalRuns - careerRecord.totalWins})` : ''}
                  </button>
                )}
              </div>
            </>
          )}
        </nav>
      </main>

      <div className="title-fan" aria-hidden="true">
        {TEASER_CARDS.map((card, index) => (
          <div
            key={card.id}
            className={`title-card title-card--${card.accent} title-card--slot-${index}`}
          >
            <div className="title-card__stripe" />
            <div className="title-card__art-wrap">
              <img src={card.image} alt="" className="title-card__art" decoding="async" draggable={false} />
            </div>
            <div className="title-card__meta">
              <span className="title-card__label">{card.label}</span>
              <span className="title-card__role">{card.role}</span>
            </div>
          </div>
        ))}
      </div>

      <footer className="title-footer">
        <span>4 Public Defenders</span>
        <span className="title-footer__dot" aria-hidden="true" />
        <span>{act2Unlocked ? '66 Cards' : '56 Cards'}</span>
        <span className="title-footer__dot" aria-hidden="true" />
        <span>{act2Unlocked ? '29 Stash Items' : '20 Stash Items'}</span>
        {act2Unlocked && (
          <>
            <span className="title-footer__dot" aria-hidden="true" />
            <span>8 Briefcase Items</span>
          </>
        )}
      </footer>

      {showRules && (
        <QuickGuideModal
          act2Unlocked={act2Unlocked}
          onClose={() => {
            onPlaySfx?.('ui_click');
            setShowRules(false);
          }}
          onStepChange={() => onPlaySfx?.('page_turn')}
          finalActionLabel={savedRunLabel && onResumeRun ? 'Continue Case' : 'Pick Your Defender →'}
          onFinalAction={() => {
            setShowRules(false);
            if (savedRunLabel && onResumeRun) {
              onResumeRun();
            } else {
              onStartSelect();
            }
          }}
        />
      )}

      {showRecord && careerRecord && (
        <CaseHistoryModal
          record={careerRecord}
          onClose={() => {
            onPlaySfx?.('ui_click');
            setShowRecord(false);
          }}
        />
      )}
    </div>
  );
}

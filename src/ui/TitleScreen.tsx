import { useState } from 'react';
import type { CareerRecord } from '../engine/career';
import { resolveAssetUrl } from './assetUrl';
import { CaseHistoryModal } from './components/CaseHistoryModal';
import { CourtroomAtmosphere } from './components/CourtroomAtmosphere';
import { DetailModal } from './components/DetailModal';
import {
  AlertIcon,
  BoltIcon,
  FlameIcon,
  GavelIcon,
  ScaleIcon,
  ShieldIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';

interface TitleScreenProps {
  savedRunLabel?: string | null;
  careerRecord?: CareerRecord;
  muted: boolean;
  onToggleMute: () => void;
  onStartSelect: () => void;
  onResumeRun?: () => void;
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
  muted,
  onToggleMute,
  onStartSelect,
  onResumeRun,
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
          <span>Docket Open · 5 Trials</span>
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
                  onClick={() => setShowRules(true)}
                >
                  How to Play
                </button>
                {careerRecord && (
                  <button
                    type="button"
                    className="btn title-secondary-btn"
                    onClick={() => setShowRecord(true)}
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
                  onClick={() => setShowRules(true)}
                >
                  How to Play
                </button>
                {careerRecord && (
                  <button
                    type="button"
                    className="btn title-secondary-btn"
                    onClick={() => setShowRecord(true)}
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
        <span>36 Cards</span>
        <span className="title-footer__dot" aria-hidden="true" />
        <span>20 Relics</span>
      </footer>

      {showRules && (
        <DetailModal
          kicker="Courtroom Briefing"
          title="How to Play"
          size="briefing"
          onClose={() => setShowRules(false)}
        >
          <div className="rules-loop" role="note" aria-label="Turn loop">
            <span className="rules-loop__kicker">Each Turn</span>
            <span>
              Spend <strong>Energy</strong> to play cards · Read the Prosecutor&apos;s next-turn{' '}
              <strong>intent</strong> · Hit <strong>End Turn</strong>
            </span>
          </div>

          <div className="rules-grid">
            <div className="rules-item rules-item--verdict">
              <div className="rules-item__head">
                <ScaleIcon size={16} />
                <strong>Jury &amp; Sweat</strong>
              </div>
              <p>
                Fill the Jury meter to win the trial before Sweat hits max.{' '}
                <strong>Block</strong> absorbs incoming enemy Sweat, and winning beats losing on a
                simultaneous hit.
              </p>
            </div>

            <div className="rules-item rules-item--stonewall">
              <div className="rules-item__head">
                <ShieldIcon size={16} />
                <strong>Witness Poise</strong>
              </div>
              <p>
                Cross-examine witnesses down to 0 Poise to <strong>CRACK</strong> them for an
                instant <strong>+10 Jury</strong> burst and halve their next Sweat attack.
              </p>
            </div>

            <div className="rules-item rules-item--gold">
              <div className="rules-item__head">
                <BoltIcon size={16} />
                <strong>GOTCHA! Combos</strong>
              </div>
              <p>
                Play <strong>Evidence-building</strong> cards to stack Evidence, then play a{' '}
                <strong>GOTCHA! payoff</strong> card to spend every stack for{' '}
                <strong>+3 bonus Jury per stack</strong> plus combo bonuses.
              </p>
            </div>

            <div className="rules-item rules-item--drama">
              <div className="rules-item__head">
                <FlameIcon size={16} />
                <strong>Drama &amp; TOTAL CIRCUS</strong>
              </div>
              <p>
                Drama boosts Showman Jury cards. At <strong>100 Drama</strong>,{' '}
                <strong>TOTAL CIRCUS</strong> amplifies all positive Jury gains and incoming enemy
                Sweat by <strong>+50%</strong>.
              </p>
            </div>

            <div className="rules-item rules-item--chaos rules-item--full">
              <div className="rules-item__head">
                <AlertIcon size={16} />
                <strong>Contempt &amp; Sanctions</strong>
              </div>
              <p>
                At <strong>100% Contempt</strong>, the Judge issues a <strong>Sanction</strong>,
                resets Contempt to 0, and puts a <strong>Contempt Fine</strong> curse in your
                discard. Spend <strong>1 Energy &amp; 2 Sweat</strong> to exhaust it (removed for
                this trial)—or leave it unplayed in hand for <strong>+3 unblocked Sweat</strong>.{' '}
                <em>Chaos Gremlin</em> decks turn Sanctions into fuel.
              </p>
            </div>
          </div>

          <div className="detail-actions">
            {savedRunLabel && onResumeRun ? (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setShowRules(false);
                    onStartSelect();
                  }}
                >
                  New Run →
                </button>
                <button
                  type="button"
                  className="btn btn--gold"
                  onClick={() => {
                    setShowRules(false);
                    onResumeRun();
                  }}
                >
                  Continue Case
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setShowRules(false);
                  onStartSelect();
                }}
              >
                Choose Your Defender →
              </button>
            )}
          </div>
        </DetailModal>
      )}

      {showRecord && careerRecord && (
        <CaseHistoryModal record={careerRecord} onClose={() => setShowRecord(false)} />
      )}
    </div>
  );
}

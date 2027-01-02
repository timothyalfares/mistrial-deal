import { memo } from 'react';
import type { AnyCardDefinition } from '../../engine/dataLoader';
import type { CardPreview } from '../../engine/preview';
import { getCardArtSrc } from '../cardArt';
import {
  formatCardEffectItems,
  formatCardUpgradeEffects,
  getCardArchetypeClass,
  getCardArchetypeLabel,
} from '../formatCard';
import { CardEmblem } from './Icons';

interface CardViewProps {
  card: AnyCardDefinition;
  effectiveCost: number;
  playable: boolean;
  gotchaReady?: boolean;
  redacted?: boolean;
  circusActionLabel?: 'CASH OUT!' | 'ENCORE!' | null;
  compact?: boolean;
  mobileClean?: boolean;
  mobileFan?: boolean;
  focused?: boolean;
  unaffordable?: boolean;
  selected?: boolean;
  preview?: CardPreview;
  upgradeFrom?: AnyCardDefinition;
  alreadyUpgraded?: boolean;
  hotkey?: string;
  playIndex?: number;
  onPlayIndex?: (index: number) => void;
  onClick?: () => void;
}

function getShortRoleLabel(card: AnyCardDefinition, isGotchaPayoff: boolean): string {
  if (card.type === 'SANCTION') return 'Curse';
  if (card.type === 'PRECEDENT') return 'Precedent';
  if (isGotchaPayoff) return 'Payoff';
  switch (card.type) {
    case 'ATTACK':
      return 'Atk';
    case 'DEFENSE':
      return 'Def';
    case 'SETUP':
      return 'Setup';
    case 'PAYOFF':
      return 'Payoff';
  }
}

function renderEffectText(text: string) {
  const match =
    /^([+\-−]\d+(?:\.\d+)?[×x]?|(?:Cool|Take|Break|Draw) \d+|Keep up to \d+|Keep all|Double|Spend Evidence:|Spend Drama:|GOTCHA:|If Blocked:|At \d+\+ Block:|At 100 Drama:|If Sanctioned:|If unplayed:|Next turn:|Each turn:|On Drama rise:|On Sanction:)\s*(.*)$/.exec(
      text,
    );
  if (!match) return <span>{text}</span>;
  return (
    <span>
      <strong className="md-fx__num">{match[1]}</strong>
      {match[2] ? ` ${match[2]}` : ''}
    </span>
  );
}

export const CardView = memo(function CardView({
  card,
  effectiveCost,
  playable,
  gotchaReady = false,
  redacted = false,
  circusActionLabel = null,
  compact = false,
  mobileClean = false,
  mobileFan = false,
  focused = false,
  unaffordable = false,
  selected = false,
  preview,
  upgradeFrom,
  alreadyUpgraded = false,
  hotkey,
  playIndex,
  onPlayIndex,
  onClick,
}: CardViewProps) {
  const isSanction = card.type === 'SANCTION';
  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const isUpgraded = card.name.endsWith('+');
  const rarity = 'rarity' in card ? card.rarity : undefined;
  const costReduced = upgradeFrom ? effectiveCost < upgradeFrom.cost : effectiveCost < card.cost;
  const costIncreased = !upgradeFrom && effectiveCost > card.cost;
  const isInteractive = Boolean(onClick || (onPlayIndex !== undefined && playIndex !== undefined));
  const isDimmed = mobileFan ? unaffordable && !focused : isInteractive && !playable;

  const classes = [
    'md-card',
    getCardArchetypeClass(card),
    card.type === 'PRECEDENT' ? 'md-card--PRECEDENT' : '',
    redacted ? 'md-card--redacted' : '',
    isUpgraded ? 'md-card--upgraded' : '',
    rarity === 'RARE' ? 'md-card--rare' : rarity === 'UNCOMMON' ? 'md-card--uncommon' : '',
    compact ? 'md-card--compact' : '',
    mobileClean ? 'md-card--mobile' : '',
    mobileFan ? 'md-card--mobile-fan' : '',
    focused ? 'md-card--focused' : '',
    selected ? 'md-card--selected' : '',
    gotchaReady ? 'md-card--gotcha-ready' : '',
    circusActionLabel ? 'md-card--circus-ready' : '',
    isInteractive ? 'md-card--interactive' : '',
    isDimmed ? 'md-card--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hasBoostedJury =
    preview !== undefined && preview.finalJury !== preview.baseJury && preview.finalJury > 0;
  const hasBoostedBlock =
    preview !== undefined && preview.finalBlock !== preview.baseBlock && preview.finalBlock > 0;
  const hasAdjustedContempt =
    preview !== undefined && preview.contemptDelta !== preview.baseContempt;
  const baseWitness = card.effects.witness ?? 0;
  const hasAdjustedWitness =
    preview !== undefined &&
    card.effects.witnessPerSanction === undefined &&
    preview.witnessDelta !== baseWitness;
  const baseDrama = card.effects.drama ?? 0;
  const hasAdjustedDrama = preview !== undefined && preview.dramaDelta !== baseDrama;
  const baseEvidence = card.effects.evidence ?? 0;
  const hasAdjustedEvidence = preview !== undefined && preview.evidenceDelta !== baseEvidence;
  const replay = preview?.repeat;
  const replayLabel = replay?.phase === 'DEFEAT' ? 'LETHAL REPLAY' : 'SAY IT AGAIN!';

  const roleLabel = redacted
    ? 'REDACTED +1E'
    : mobileFan
      ? getShortRoleLabel(card, isGotchaPayoff)
      : isSanction
        ? 'Sanction'
        : card.type === 'PRECEDENT'
          ? 'Precedent'
          : isGotchaPayoff
            ? 'Payoff'
            : card.type;

  const upgradeItems = upgradeFrom ? formatCardUpgradeEffects(upgradeFrom, card) : null;
  const effectItems = upgradeItems
    ? upgradeItems
    : formatCardEffectItems(card).filter((item) => {
        if (hasBoostedJury && item.metric === 'jury') return false;
        if (hasBoostedBlock && item.metric === 'block') return false;
        if (hasAdjustedContempt && item.metric === 'contempt') return false;
        if (hasAdjustedWitness && item.metric === 'witness') return false;
        if (hasAdjustedDrama && item.metric === 'drama') return false;
        if (hasAdjustedEvidence && item.metric === 'evidence') return false;
        if ((mobileClean || (mobileFan && !focused)) && item.metric === 'gotcha') return false;
        return true;
      });

  const costClasses = [
    'md-card__cost',
    costReduced ? 'md-card__cost--reduced' : '',
    costIncreased ? 'md-card__cost--increased' : '',
    mobileFan && unaffordable ? 'md-card__cost--unaffordable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const artSrc = getCardArtSrc(card);
  const archLabel = getCardArchetypeLabel(card);

  const content = (
    <div className="md-card__shell">
      <div className="md-card__banner">
        <span className={costClasses}>{effectiveCost}</span>
        <h3 className="md-card__name">{card.name}</h3>
        {(compact || redacted) && (
          <span className={`md-card__role ${redacted ? 'md-card__role--redacted' : ''}`}>
            {roleLabel}
          </span>
        )}
      </div>

      {!compact && (
        <div className="md-card__art">
          <img
            src={artSrc}
            alt=""
            className="md-card__art-img"
            decoding="async"
            draggable={false}
          />
          <div className="md-card__art-vignette" aria-hidden="true" />

          {rarity && rarity !== 'COMMON' && (
            <span className={`md-card__rarity md-card__rarity--${rarity.toLowerCase()}`}>
              {rarity}
            </span>
          )}

          {replay && (
            <span
              className="md-card__alert md-card__alert--sanction"
              title={`Both plays · Jury ${replay.jury} · Block ${replay.block} · Sweat ${replay.sweat} · Final Contempt ${replay.contempt}`}
            >
              {replayLabel}
            </span>
          )}
          {!replay && gotchaReady && <span className="md-card__alert md-card__alert--gotcha">GOTCHA!</span>}
          {!replay && !gotchaReady && circusActionLabel && (
            <span className="md-card__alert md-card__alert--circus">{circusActionLabel}</span>
          )}
          {!replay && !gotchaReady && !circusActionLabel && preview?.willTriggerTotalCircus && (
            <span className="md-card__alert md-card__alert--circus">→CIRCUS!</span>
          )}
          {!replay && !gotchaReady && !circusActionLabel && !preview?.willTriggerTotalCircus && preview?.willTriggerSanction && (
            <span className="md-card__alert md-card__alert--sanction">SANCTION</span>
          )}
          {!replay && !gotchaReady && !circusActionLabel && preview?.willCrackWitness && (
            <span className="md-card__alert md-card__alert--crack">CRACKS!</span>
          )}
        </div>
      )}

      <div className="md-card__body">
        <div className="md-card__effects">
          {preview && hasBoostedJury && (
            <div
              className={`md-fx md-fx--jury md-fx--boosted ${
                preview.willTriggerTotalCircus ? 'md-fx--circus' : ''
              }`}
            >
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">+{preview.finalJury}</strong> Jury
                  {preview.firstCardBonusApplied && preview.baseJury === 0 ? ' (1st)' : ''}
                </span>
                {preview.baseJury > 0 && (
                  <span className="md-fx__delta tnum">
                    {preview.baseJury}→{preview.finalJury}
                  </span>
                )}
              </span>
            </div>
          )}

          {preview && hasBoostedBlock && (
            <div className="md-fx md-fx--block md-fx--boosted">
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">+{preview.finalBlock}</strong> Block
                </span>
                {preview.baseBlock > 0 && (
                  <span className="md-fx__delta tnum">
                    {preview.baseBlock}→{preview.finalBlock}
                  </span>
                )}
              </span>
            </div>
          )}

          {preview && hasAdjustedContempt && preview.contemptDelta !== 0 && (
            <div
              className={`md-fx ${
                preview.contemptDelta > 0 ? 'md-fx--contempt' : 'md-fx--jury'
              } md-fx--boosted`}
            >
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">
                    {preview.contemptDelta > 0 ? `+${preview.contemptDelta}` : preview.contemptDelta}
                  </strong>{' '}
                  Contempt
                </span>
                {preview.baseContempt > 0 && (
                  <span className="md-fx__delta tnum">
                    {preview.baseContempt}→{preview.contemptDelta}
                  </span>
                )}
              </span>
            </div>
          )}

          {preview && hasAdjustedWitness && (
            <div className="md-fx md-fx--witness md-fx--boosted">
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">
                    {preview.witnessDelta < 0
                      ? `Break ${Math.abs(preview.witnessDelta)}`
                      : `+${preview.witnessDelta}`}
                  </strong>{' '}
                  Nerve
                </span>
                {baseWitness !== 0 && (
                  <span className="md-fx__delta tnum">
                    {Math.abs(baseWitness)}→{Math.abs(preview.witnessDelta)}
                  </span>
                )}
              </span>
            </div>
          )}

          {preview && hasAdjustedDrama && preview.dramaDelta !== 0 && (
            <div className="md-fx md-fx--drama md-fx--boosted">
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">
                    {preview.dramaDelta > 0 ? `+${preview.dramaDelta}` : preview.dramaDelta}
                  </strong>{' '}
                  Drama
                </span>
                {baseDrama !== 0 && (
                  <span className="md-fx__delta tnum">
                    {baseDrama}→{preview.dramaDelta}
                  </span>
                )}
              </span>
            </div>
          )}

          {preview && hasAdjustedEvidence && preview.evidenceDelta !== 0 && (
            <div className="md-fx md-fx--evidence md-fx--boosted">
              <span className="md-fx__dot" />
              <span className="md-fx__boost-row">
                <span>
                  <strong className="md-fx__num">
                    {preview.evidenceDelta > 0 ? `+${preview.evidenceDelta}` : preview.evidenceDelta}
                  </strong>{' '}
                  Evidence
                </span>
                {baseEvidence !== 0 && (
                  <span className="md-fx__delta tnum">
                    {baseEvidence}→{preview.evidenceDelta}
                  </span>
                )}
              </span>
            </div>
          )}

          {upgradeItems
            ? upgradeItems.map((item) => (
                <div
                  key={item.text}
                  className={`md-fx md-fx--${item.tone} ${
                    item.isChanged || item.isNew ? 'md-fx--upgraded' : ''
                  }`}
                >
                  <span className="md-fx__dot" />
                  {item.isChanged && item.beforeVal && item.afterVal ? (
                    <span>
                      {item.prefix ?? ''}
                      <span className="md-fx__before tnum">{item.beforeVal}</span>
                      <span className="md-fx__arrow">→</span>
                      <strong className="md-fx__after tnum">{item.afterVal}</strong>
                      {item.suffix ? item.suffix.startsWith(' ') ? item.suffix : ` ${item.suffix}` : ''}
                    </span>
                  ) : item.isNew ? (
                    <span className="md-fx__boost-row">
                      <strong className="md-fx__after">{item.text}</strong>
                      <span className="md-fx__new">NEW</span>
                    </span>
                  ) : (
                    renderEffectText(item.text)
                  )}
                </div>
              ))
            : effectItems.map((item) => (
                <div key={item.text} className={`md-fx md-fx--${item.tone}`}>
                  <span className="md-fx__dot" />
                  {renderEffectText(item.text)}
                </div>
              ))}
        </div>
      </div>

      <div className="md-card__footer">
        <span className="md-card__arch">{archLabel}</span>
        <div className="md-card__footer-right">
          {alreadyUpgraded && <span className="md-card__max-pill">MAX +</span>}
          {hotkey && !mobileClean && !mobileFan && (
            <span className="md-card__hotkey">{hotkey}</span>
          )}
          <span className="md-card__stamp" aria-hidden="true">
            <CardEmblem card={card} size={mobileFan ? 11 : 12} />
          </span>
        </div>
      </div>
    </div>
  );

  if (onClick || (onPlayIndex !== undefined && playIndex !== undefined)) {
    const handleClick =
      onClick ??
      (() => {
        if (onPlayIndex !== undefined && playIndex !== undefined) {
          onPlayIndex(playIndex);
        }
      });
    return (
      <button type="button" className={classes} onClick={handleClick} disabled={!playable && !mobileFan}>
        {content}
      </button>
    );
  }

  return <article className={classes}>{content}</article>;
});

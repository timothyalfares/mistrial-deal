import { memo } from 'react';
import type { AnyCardDefinition } from '../../engine/dataLoader';
import type { CardPreview } from '../../engine/preview';
import { getCardArtSrc } from '../cardArt';
import {
  formatCardEffectItems,
  getCardArchetypeClass,
  getCardArchetypeLabel,
} from '../formatCard';
import { CardEmblem } from './Icons';

interface CardViewProps {
  card: AnyCardDefinition;
  effectiveCost: number;
  playable: boolean;
  gotchaReady?: boolean;
  compact?: boolean;
  mobileClean?: boolean;
  mobileFan?: boolean;
  focused?: boolean;
  unaffordable?: boolean;
  selected?: boolean;
  preview?: CardPreview;
  hotkey?: string;
  onClick?: () => void;
}

function getShortRoleLabel(card: AnyCardDefinition, isGotchaPayoff: boolean): string {
  if (card.type === 'SANCTION') return 'Curse';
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
  const match = /^([+\-−]\d+(?:[×x]|\/[A-Za-z]+)?|Cool \d+|Draw \d+|GOTCHA:|Unplayed:)\s*(.*)$/.exec(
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
  compact = false,
  mobileClean = false,
  mobileFan = false,
  focused = false,
  unaffordable = false,
  selected = false,
  preview,
  hotkey,
  onClick,
}: CardViewProps) {
  const isSanction = card.type === 'SANCTION';
  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const isUpgraded = card.name.endsWith('+');
  const rarity = 'rarity' in card ? card.rarity : undefined;
  const costReduced = effectiveCost < card.cost;
  const isDimmed = mobileFan ? unaffordable && !focused : Boolean(onClick && !playable);

  const classes = [
    'md-card',
    getCardArchetypeClass(card),
    isUpgraded ? 'md-card--upgraded' : '',
    rarity === 'RARE' ? 'md-card--rare' : rarity === 'UNCOMMON' ? 'md-card--uncommon' : '',
    compact ? 'md-card--compact' : '',
    mobileClean ? 'md-card--mobile' : '',
    mobileFan ? 'md-card--mobile-fan' : '',
    focused ? 'md-card--focused' : '',
    selected ? 'md-card--selected' : '',
    gotchaReady ? 'md-card--gotcha-ready' : '',
    onClick ? 'md-card--interactive' : '',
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

  const roleLabel = mobileFan
    ? getShortRoleLabel(card, isGotchaPayoff)
    : isSanction
      ? 'Curse'
      : isGotchaPayoff
        ? 'Payoff'
        : card.type;

  const effectItems = formatCardEffectItems(card).filter((item) => {
    if (hasBoostedJury && item.metric === 'jury') return false;
    if (hasBoostedBlock && item.metric === 'block') return false;
    if (hasAdjustedContempt && item.metric === 'contempt') return false;
    if ((mobileClean || (mobileFan && !focused)) && item.metric === 'gotcha') return false;
    return true;
  });

  const costClasses = [
    'md-card__cost',
    costReduced ? 'md-card__cost--reduced' : '',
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
        {compact && <span className="md-card__role">{roleLabel}</span>}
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

          <span className="md-card__art-role">{roleLabel}</span>
          {rarity && rarity !== 'COMMON' && (
            <span className={`md-card__rarity md-card__rarity--${rarity.toLowerCase()}`}>
              {rarity}
            </span>
          )}

          {gotchaReady && <span className="md-card__alert md-card__alert--gotcha">GOTCHA!</span>}
          {!gotchaReady && preview?.willTriggerTotalCircus && (
            <span className="md-card__alert md-card__alert--circus">→CIRCUS!</span>
          )}
          {!gotchaReady && !preview?.willTriggerTotalCircus && preview?.willTriggerSanction && (
            <span className="md-card__alert md-card__alert--sanction">SANCTION</span>
          )}
          {!gotchaReady && preview?.willCrackWitness && (
            <span className="md-card__alert md-card__alert--crack">CRACKS!</span>
          )}
          {isSanction && !gotchaReady && (
            <span className="md-card__alert md-card__alert--curse">CURSE</span>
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

          {effectItems.map((item) => (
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

  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} disabled={!playable && !mobileFan}>
        {content}
      </button>
    );
  }

  return <article className={classes}>{content}</article>;
});

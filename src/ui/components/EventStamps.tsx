import {
  CLOSING_ARGUMENTS_START_TURN,
  CLOSING_ARGUMENTS_SWEAT_PER_TURN,
  getClosingArgumentsSweatBonus,
  type CombatEvent,
} from '../../engine/state';

export interface StampItem {
  id: string;
  label: string;
  detail: string;
  tone: 'gotcha' | 'circus' | 'sanction' | 'cracked' | 'relic' | 'sting';
}

export function extractStampsFromEvents(
  events: CombatEvent[],
  actionSeq: number,
  relicNames: Map<string, string>,
): StampItem[] {
  const stamps: StampItem[] = [];

  events.forEach((event, idx) => {
    const id = `${actionSeq}_${idx}_${event.type}`;
    switch (event.type) {
      case 'GOTCHA_TRIGGERED':
        stamps.push({
          id,
          label: 'GOTCHA!',
          detail: `-${event.consumedEvidence} Ev · +${event.bonusJury} Jury`,
          tone: 'gotcha',
        });
        break;
      case 'BOSS_PHASE_SHIFTED':
        stamps.push({
          id,
          label: 'CLOSING REBUTTAL!',
          detail: `Phase ${event.phase} — Intents Escalated`,
          tone: 'sanction',
        });
        break;
      case 'PRECEDENT_ESTABLISHED':
        stamps.push({
          id,
          label: 'RULING ENTERED',
          detail: 'Permanent for this trial',
          tone: 'relic',
        });
        break;
      case 'CARDS_REDACTED':
        stamps.push({
          id,
          label: 'REDACTED!',
          detail: `${event.count} card${event.count === 1 ? '' : 's'} +1E this turn`,
          tone: 'sting',
        });
        break;
      case 'CURSE_ADDED':
        stamps.push({
          id,
          label: event.cardId === 'snc_02' ? 'GAG NOTICE!' : 'SANCTION ADDED!',
          detail: 'Added to discard pile',
          tone: 'sanction',
        });
        break;
      case 'TOTAL_CIRCUS_TRIGGERED':
        stamps.push({
          id,
          label: 'TOTAL CIRCUS!',
          detail: '+50% Jury & Sweat (×1.5)',
          tone: 'circus',
        });
        break;
      case 'SANCTION_ISSUED':
        stamps.push({
          id,
          label: `SANCTIONED #${event.sanctionsCount}`,
          detail: '+Contempt Fine',
          tone: 'sanction',
        });
        break;
      case 'WITNESS_CRACKED':
        stamps.push({
          id,
          label: 'WITNESS CRACKED!',
          detail: `+${event.bonusJury} Jury · ½ Atk`,
          tone: 'cracked',
        });
        break;
      case 'UNPLAYED_SANCTION_STING':
        stamps.push({
          id,
          label: 'FINE STING!',
          detail: `+${event.sweatTaken} unblocked Sweat`,
          tone: 'sting',
        });
        break;
      case 'MISTRIAL_DEAL_CUT':
        stamps.push({
          id,
          label: 'MISTRIAL DEAL!',
          detail: `-${event.sweatSaved} Sweat · Target ${event.newTargetJuryScore}`,
          tone: 'sanction',
        });
        break;
      case 'JUDGE_RULE_TRIGGERED':
        stamps.push({
          id,
          label: 'BENCH RULING',
          detail: event.detail,
          tone: 'relic',
        });
        break;
      case 'JURY_PROFILE_TRIGGERED':
        stamps.push({
          id,
          label: 'JURY REACTION',
          detail: event.detail,
          tone: 'gotcha',
        });
        break;
      case 'JUROR_FLIPPED':
        stamps.push({
          id,
          label: `${event.name}!`,
          detail: event.detail,
          tone: 'gotcha',
        });
        break;
      case 'JURY_TIPPING_POINT':
        stamps.push({
          id,
          label: 'TIPPING POINT!',
          detail:
            event.sweatHealed > 0
              ? `Juror #3 won over · −${event.sweatHealed} Sweat`
              : 'Juror #3 won over · Steady nerves!',
          tone: 'gotcha',
        });
        break;
      case 'WITNESS_TRAIT_TRIGGERED':
        stamps.push({
          id,
          label: 'WITNESS QUIRK',
          detail: event.detail,
          tone: 'relic',
        });
        break;
      case 'BOSS_TWIST_TRIGGERED':
        stamps.push({
          id,
          label: `BOMBSHELL: ${event.name}`,
          detail: event.detail,
          tone: 'sanction',
        });
        break;
      case 'TURN_STARTED':
        if (event.turn === CLOSING_ARGUMENTS_START_TURN) {
          stamps.push({
            id,
            label: 'CLOSING ARGUMENTS!',
            detail: `+25% Jury · +${CLOSING_ARGUMENTS_SWEAT_PER_TURN} Sw/turn (ramps every turn)`,
            tone: 'circus',
          });
        } else if (event.turn > CLOSING_ARGUMENTS_START_TURN) {
          stamps.push({
            id,
            label: `CLOSING RAMP: +${getClosingArgumentsSweatBonus(event.turn)} SW!`,
            detail: `Turn ${event.turn} · +${CLOSING_ARGUMENTS_SWEAT_PER_TURN} Sweat added`,
            tone: 'sanction',
          });
        }
        break;
      case 'RELIC_TRIGGERED': {
        const name = relicNames.get(event.relicId) ?? event.relicId;
        stamps.push({
          id,
          label: event.relicId === 'rel_09' ? 'SAY IT AGAIN!' : name,
          detail: event.detail,
          tone: 'relic',
        });
        break;
      }
      default:
        break;
    }
  });

  return stamps;
}

interface EventStampsProps {
  stamps: StampItem[];
}

export function EventStamps({ stamps }: EventStampsProps) {
  if (stamps.length === 0) return null;

  const bigStamp = stamps.find((s) => s.tone !== 'relic');
  const toasts = stamps.filter((s) => s.id !== bigStamp?.id);
  const replayToast = toasts.find((s) => s.label === 'SAY IT AGAIN!');
  const secondaryToasts = replayToast
    ? [replayToast, ...toasts.filter((s) => s.id !== replayToast.id)].slice(0, 2)
    : toasts.slice(0, 2);

  return (
    <div className="stamps-layer" aria-live="assertive">
      {bigStamp && (
        <div key={bigStamp.id} className={`stamp-burst stamp-burst--${bigStamp.tone}`}>
          <span className="stamp-burst-label">{bigStamp.label}</span>
          <span className="stamp-burst-detail">{bigStamp.detail}</span>
        </div>
      )}

      {secondaryToasts.length > 0 && (
        <div className="stamp-queue">
          {secondaryToasts.map((stamp) => (
            <div key={stamp.id} className={`stamp-toast stamp-toast--${stamp.tone}`}>
              <span className="stamp-toast-label">{stamp.label}</span>
              <span className="stamp-toast-detail">{stamp.detail}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

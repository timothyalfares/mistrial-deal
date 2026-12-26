import { JUROR_SEAT_THRESHOLDS, type JurorSeatState, type JurorTypeId } from '../../types/trials';
import { BoltIcon, FlameIcon, GavelIcon, SearchIcon, ShieldIcon, TargetIcon } from './Icons';

export function JurorPerkBadge({
  typeId,
  size = 11,
}: {
  typeId: JurorTypeId;
  size?: number;
}) {
  switch (typeId) {
    case 'juror_energizer':
      return (
        <span className="juror-perk juror-perk--energy" aria-hidden="true">
          <BoltIcon size={size} />
          <span>+1</span>
        </span>
      );
    case 'juror_evidence':
      return (
        <span className="juror-perk juror-perk--evidence" aria-hidden="true">
          <SearchIcon size={size} />
          <span>+1</span>
        </span>
      );
    case 'juror_drama':
      return (
        <span className="juror-perk juror-perk--drama" aria-hidden="true">
          <FlameIcon size={size} />
          <span>+15</span>
        </span>
      );
    case 'juror_contempt':
      return (
        <span className="juror-perk juror-perk--contempt" aria-hidden="true">
          <GavelIcon size={size} />
          <span>−12</span>
        </span>
      );
    case 'juror_skeptic':
      return (
        <span className="juror-perk juror-perk--witness" aria-hidden="true">
          <TargetIcon size={size} />
          <span>−8</span>
        </span>
      );
    case 'juror_shield':
      return (
        <span className="juror-perk juror-perk--block" aria-hidden="true">
          <ShieldIcon size={size} />
          <span>+6</span>
        </span>
      );
  }
}

interface JuryBoxProps {
  juryScore: number;
  targetJuryScore: number;
  isTotalCircus: boolean;
  profileName?: string | null;
  profileSummary?: string | null;
  jurorSeats?: JurorSeatState[];
}

export function JuryBox({
  juryScore,
  targetJuryScore,
  isTotalCircus,
  profileName,
  profileSummary,
  jurorSeats,
}: JuryBoxProps) {
  const pct = targetJuryScore > 0 ? Math.min(100, (juryScore / targetJuryScore) * 100) : 0;
  const hasRolledSeats = jurorSeats !== undefined && jurorSeats.length > 0;

  return (
    <div
      className="jury-box"
      aria-label={`Jury mood: ${Math.round(pct)}% convinced`}
      title={profileSummary ?? undefined}
    >
      <span className="jury-box-label">
        Jury Box{profileName ? ` · ${profileName}` : ''}
      </span>
      <div className="jury-seats">
        {(hasRolledSeats
          ? jurorSeats
          : JUROR_SEAT_THRESHOLDS.map((threshold, seatIndex) => ({
              seatIndex,
              threshold,
              typeId: null as JurorTypeId | null,
              name: `Juror #${seatIndex + 1}`,
              effectSummary: '',
              flipped: pct >= threshold,
            }))
        ).map((seat) => {
          const convinced = seat.flipped || pct >= seat.threshold;
          const leaning = !convinced && pct > 0 && pct >= seat.threshold - 12;
          const moodClass = convinced
            ? 'juror--convinced'
            : isTotalCircus
              ? 'juror--shocked'
              : leaning
                ? 'juror--leaning'
                : 'juror--bored';

          const seatTitle = hasRolledSeats
            ? `${seat.name} (${seat.threshold}%): ${seat.effectSummary}${convinced ? ' [Won over!]' : ''}`
            : `${seat.name}: ${convinced ? 'Convinced!' : leaning ? 'Leaning in' : isTotalCircus ? 'Shocked by the circus!' : 'Unimpressed'}`;

          return (
            <div
              key={seat.seatIndex}
              className={`juror-seat ${hasRolledSeats ? 'juror-seat--with-perk' : ''} ${moodClass}`}
              title={seatTitle}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                <circle cx="12" cy="11" r="7" />
                {convinced ? (
                  <>
                    <path d="M9 10v0.5" />
                    <path d="M15 10v0.5" />
                    <path d="M8.5 13.5c1.5 2 5.5 2 7 0" />
                  </>
                ) : isTotalCircus ? (
                  <>
                    <circle cx="9.5" cy="10" r="0.8" fill="currentColor" />
                    <circle cx="14.5" cy="10" r="0.8" fill="currentColor" />
                    <circle cx="12" cy="14.5" r="1.5" />
                  </>
                ) : leaning ? (
                  <>
                    <path d="M9.5 10h0.5" />
                    <path d="M14 10h0.5" />
                    <path d="M9.5 14h5" />
                  </>
                ) : (
                  <>
                    <path d="M9 10h2" />
                    <path d="M13 10h2" />
                    <path d="M9.5 15c1.2-1 3.8-1 5 0" />
                  </>
                )}
              </svg>
              {seat.typeId && <JurorPerkBadge typeId={seat.typeId} size={10} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

import type { RosterData } from '../engine/dataLoader';
import { getRelicById } from '../engine/dataLoader';
import type { RunState } from '../engine/run';
import { GavelIcon, VolumeIcon, VolumeOffIcon } from './components/Icons';

interface InterActViewProps {
  runState: RunState;
  roster: RosterData;
  muted?: boolean;
  onToggleMute?: () => void;
  onPickBossRelic: (relicId: string) => void;
  onSkip: () => void;
}

export function InterActView({
  runState,
  roster,
  muted = false,
  onToggleMute,
  onPickBossRelic,
  onSkip,
}: InterActViewProps) {
  const offers = runState.act2BossRelicOffer
    .map((id) => getRelicById(roster, id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined);

  return (
    <div className="run-screen" data-act="2">
      <div className="run-container run-container--narrow">
        <header className="run-header">
          <div className="brand-lockup">
            <div className="brand-seal act2-seal">
              <GavelIcon size={20} />
            </div>
            <div>
              <h1 className="brand-title">Appeal Granted — Federal Circuit</h1>
              <p className="brand-sub">
                {runState.isPractice ? 'PRACTICE · ' : ''}
                {runState.archetype.replace('_', ' ')} · Case #{runState.seed}
              </p>
            </div>
          </div>
          {onToggleMute && (
            <div className="run-header-actions">
              <button
                type="button"
                className="btn btn--sm docket-hdr-btn"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                aria-pressed={muted}
              >
                {muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
              </button>
            </div>
          )}
        </header>

        <main className="run-main inter-act-main">
          <div className="verdict-stamp inter-act-stamp">
            <GavelIcon size={16} />
            <span>ACT II · FEDERAL APPEALS</span>
          </div>

          <div className="callout-banner inter-act-recovery">
            <div>
              <div className="callout-banner__kicker">Full Recovery</div>
              <div className="callout-banner__text">
                Sweat reset to <strong>0 / {runState.maxSweat}</strong>. Take a breath — Federal
                court hits harder.
              </div>
            </div>
          </div>

          <section className="inter-act-relics">
            <h2 className="inter-act-heading">Choose 1 of 2 Federal Boss Stash Items</h2>
            <p className="inter-act-sub">Each stash item gives a major edge — and a courtroom catch.</p>

            <div className="inter-act-grid">
              {offers.map((relic) => {
                const [upside, catchPart] = relic.effect.split(/\s*Catch:\s*/i);
                return (
                  <button
                    key={relic.id}
                    type="button"
                    className="inter-act-relic-card"
                    onClick={() => onPickBossRelic(relic.id)}
                  >
                    <span className="inter-act-relic-kicker">Federal Boss Stash</span>
                    <strong className="inter-act-relic-name">{relic.name}</strong>
                    <span className="inter-act-relic-upside">{upside}</span>
                    {catchPart && (
                      <span className="inter-act-relic-catch">Catch: {catchPart}</span>
                    )}
                    <span className="inter-act-relic-cta">Take &amp; Enter Federal Docket →</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="draft-footer">
            <button type="button" className="btn btn--ghost btn--sm" onClick={onSkip}>
              Skip Stash &amp; Enter Act II
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}

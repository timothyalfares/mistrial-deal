import { Fragment, useState } from 'react';
import { getRelicById, type RosterData } from '../engine/dataLoader';
import type { DocketNode, RunState } from '../engine/run';
import { getSelectableNodeIds, getTotalTrialCount } from '../engine/run';
import { DeckViewerModal } from './components/DeckViewerModal';
import { DetailModal } from './components/DetailModal';
import {
  FlameIcon,
  FolderIcon,
  GavelIcon,
  ScaleIcon,
  SparkIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';

interface DocketMapViewProps {
  runState: RunState;
  roster: RosterData;
  muted?: boolean;
  onToggleMute?: () => void;
  onSelectNode: (nodeId: string) => void;
  onAbandonRun: () => void;
}

const NODE_KIND_LABEL: Record<DocketNode['kind'], string> = {
  TRIAL: 'Trial',
  PLEA_BARGAIN: 'Plea Deal',
  RELIC_CACHE: 'Evidence',
  PURGE: 'Purge',
  NOTARIZE: 'Notarize',
  RECESS: 'Recess',
  COURTHOUSE_EVENT: '? Incident',
};

const ROW_RAIL_LABEL = ['01', '02', '03', '04', '05', '06', 'FINALE'] as const;

function NodeKindIcon({ kind, isBoss }: { kind: DocketNode['kind']; isBoss: boolean }) {
  if (isBoss) return <GavelIcon size={13} />;
  switch (kind) {
    case 'TRIAL':
      return <GavelIcon size={13} />;
    case 'PLEA_BARGAIN':
      return <ScaleIcon size={13} />;
    case 'RELIC_CACHE':
      return <SparkIcon size={13} />;
    case 'PURGE':
      return <FlameIcon size={13} />;
    case 'NOTARIZE':
      return <SparkIcon size={13} />;
    case 'RECESS':
      return <ScaleIcon size={13} />;
    case 'COURTHOUSE_EVENT':
      return <span style={{ fontWeight: 800, fontSize: '0.78rem', lineHeight: 1 }}>?</span>;
  }
}

function getNodeSubtitle(node: DocketNode, roster: RosterData, difficulty: RunState['difficulty']): string {
  if (node.kind === 'PLEA_BARGAIN') {
    return 'Stash (-5 Max Sweat) · Notarize · Recess';
  }
  if (node.trialId) {
    const trial = roster.trials.find((t) => t.id === node.trialId);
    if (trial) {
      const supremeMult = difficulty === 'SUPREME' ? 1.1 : 1;
      const target = Math.round(trial.targetJuryScore * (node.juryTargetMultiplier ?? 1) * supremeMult);
      return `${node.subtitle} · Target ${target} Jury`;
    }
  }
  return node.subtitle;
}

function getNodeJuryHint(node: DocketNode): string | null {
  if (node.juryProfileName && node.juryProfileSummary) {
    return `Jury: ${node.juryProfileName} — ${node.juryProfileSummary}`;
  }
  return null;
}

function getNodeWitnessHint(node: DocketNode): string | null {
  if (node.witnessTraitName && node.witnessTraitSummary) {
    return `Witness: ${node.witnessTraitName} — ${node.witnessTraitSummary}`;
  }
  return null;
}

function getNodeJudgeHint(node: DocketNode, roster: RosterData): string | null {
  if (node.judgeName && node.judgeRuleSummary) {
    return `${node.judgeName}: ${node.judgeRuleSummary}`;
  }
  if (!node.trialId) return null;
  const trial = roster.trials.find((t) => t.id === node.trialId);
  if (!trial || !trial.judgeName || !trial.judgeRuleSummary) return null;
  return `${trial.judgeName}: ${trial.judgeRuleSummary}`;
}

export function DocketMapView({
  runState,
  roster,
  muted = false,
  onToggleMute,
  onSelectNode,
  onAbandonRun,
}: DocketMapViewProps) {
  const [deckOpen, setDeckOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [activeRelicId, setActiveRelicId] = useState<string | null>(null);
  const selectableIds = new Set(getSelectableNodeIds(runState));

  const maxRow = Math.max(...runState.mapNodes.map((n) => n.row));
  const rows: DocketNode[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    rows.push(runState.mapNodes.filter((n) => n.row === r));
  }

  const activeRelic = activeRelicId ? getRelicById(roster, activeRelicId) ?? null : null;

  const turnLabel =
    runState.totalTurns === 0
      ? '0 Turns'
      : `${runState.totalTurns} ${runState.totalTurns === 1 ? 'Turn' : 'Turns'}`;

  return (
    <div className="run-screen run-screen--docket">
      <div className="run-container run-container--docket">
        <header className="run-header docket-header">
          <div className="brand-lockup">
            <div className="brand-seal">
              <GavelIcon size={20} />
            </div>
            <div>
              <h1 className="brand-title">Court Docket</h1>
              <p className="brand-sub">
                {runState.archetype.replace('_', ' ')} · Case #{runState.seed}
              </p>
            </div>
          </div>

          <div className="docket-header-actions">
            <span
              className={`docket-stat-pill docket-stat-pill--sweat tnum ${
                runState.sweat >= Math.ceil(runState.maxSweat * 0.35)
                  ? 'docket-stat-pill--warn'
                  : ''
              }`}
              title={`${runState.difficulty === 'SUPREME' ? '45%' : '60%'} of your Sweat cools off after each trial. Take a Recess at a docket stop to clear the rest.`}
            >
              <FlameIcon size={13} />
              <span>
                Sweat {runState.sweat} / {runState.maxSweat}
              </span>
            </span>

            <button type="button" className="btn btn--sm docket-hdr-btn" onClick={() => setDeckOpen(true)}>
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

            {confirmAbandon ? (
              <div className="docket-abandon-confirm">
                <button type="button" className="btn btn--sm btn--crimson" onClick={onAbandonRun}>
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => setConfirmAbandon(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn--sm docket-hdr-btn docket-hdr-btn--quiet"
                onClick={() => setConfirmAbandon(true)}
              >
                Abandon
              </button>
            )}
          </div>
        </header>

        <main className="run-main run-main--docket">
          <div className="run-intro">
            <h2 className="run-heading">Select Your Next Proceeding</h2>
            <p className="run-lead">
              Highlighted proceedings are open on the docket. Review upcoming rulings to plan your path to the Supreme Showdown.
            </p>
          </div>

          <div className="docket-track">
            {rows.map((nodes, rowIdx) => {
              const prevRow = rowIdx > 0 ? (rows[rowIdx - 1] ?? []) : [];
              const prevCount = prevRow.length || 1;
              const prevCleared =
                rowIdx > 0 && prevRow.some((n) => runState.completedNodeIds.includes(n.id));
              const connectorClass = [
                'docket-connector',
                prevCount === 1 && nodes.length > 1
                  ? 'docket-connector--fork'
                  : prevCount > 1 && nodes.length === 1
                    ? 'docket-connector--merge'
                    : '',
                prevCleared ? 'docket-connector--cleared' : '',
              ]
                .filter(Boolean)
                .join(' ');

              const railLabel =
                ROW_RAIL_LABEL[rowIdx] ?? String(rowIdx + 1).padStart(2, '0');

              return (
                <Fragment key={`row-${rowIdx}`}>
                  {rowIdx > 0 && <div className={connectorClass} aria-hidden="true" />}
                  <div className="docket-row-wrap">
                    <span className="docket-rail" aria-hidden="true">
                      {railLabel}
                    </span>
                    <div className="docket-row">
                      {nodes.map((node) => {
                        const isDone = runState.completedNodeIds.includes(node.id);
                        const isAvailable = selectableIds.has(node.id);
                        const isBoss = node.nextIds.length === 0;
                        const isSealed = !isDone && !isAvailable;

                        let displayTitle = node.label;
                        let displaySubtitle = getNodeSubtitle(node, roster, runState.difficulty);
                        let kindLabel = isBoss ? 'Final Boss' : NODE_KIND_LABEL[node.kind];

                        if (isSealed) {
                          if (isBoss) {
                            displayTitle = node.witnessName
                              ? `${node.witnessName}`
                              : 'The Supreme Showdown';
                            displaySubtitle = 'Case file sealed · Random Bombshell at 50% Jury';
                          } else if (node.kind === 'TRIAL') {
                            kindLabel = 'Sealed Trial';
                            if (node.id === 'node_m2') displayTitle = 'Misdemeanor II';
                            else if (node.id === 'node_f1') displayTitle = 'Felony · Courtroom A';
                            else if (node.id === 'node_f2') displayTitle = 'Felony · Courtroom B';
                            else if (node.id === 'node_f3') displayTitle = 'Felony II';
                            else displayTitle = 'Sealed Proceeding';
                            displaySubtitle = 'Witness, Judge & Jury unseal when reached';
                          } else {
                            kindLabel = 'Sealed Stop';
                            displayTitle = 'Docket Stop';
                            displaySubtitle = 'Unseals when this row opens';
                          }
                        }

                        const showRules = isAvailable;
                        const judgeHint = showRules ? getNodeJudgeHint(node, roster) : null;
                        const juryHint = showRules ? getNodeJuryHint(node) : null;
                        const witnessHint = showRules ? getNodeWitnessHint(node) : null;
                        const classes = [
                          'docket-node',
                          isSealed && node.kind !== 'TRIAL'
                            ? 'docket-node--sealed'
                            : `docket-node--kind-${node.kind}`,
                          isAvailable ? 'docket-node--available' : '',
                          isBoss ? 'docket-node--boss' : '',
                          isDone ? 'docket-node--done' : '',
                          isSealed ? 'docket-node--locked docket-node--sealed' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');

                        return (
                          <button
                            key={node.id}
                            type="button"
                            className={classes}
                            disabled={!isAvailable}
                            onClick={() => onSelectNode(node.id)}
                          >
                            <div className="docket-node__top">
                              <span className="docket-node__kind">
                                <NodeKindIcon kind={node.kind} isBoss={isBoss} />
                                <span>{kindLabel}</span>
                              </span>
                              <span className="docket-node__status">
                                {isDone ? (
                                  <span className="docket-stamp">Cleared</span>
                                ) : isAvailable ? (
                                  'Proceed →'
                                ) : (
                                  <span className="docket-sealed-tag">Sealed</span>
                                )}
                              </span>
                            </div>
                            <div className="docket-node__title">{displayTitle}</div>
                            <div className="docket-node__sub">{displaySubtitle}</div>
                            {judgeHint && <div className="docket-node__rule">{judgeHint}</div>}
                            {juryHint && (
                              <div className="docket-node__rule docket-node__rule--jury">
                                {juryHint}
                              </div>
                            )}
                            {witnessHint && (
                              <div className="docket-node__rule docket-node__rule--witness">
                                {witnessHint}
                              </div>
                            )}
                            {showRules && isBoss && node.bossTwistId && (
                              <div className="docket-node__rule docket-node__rule--twist">
                                {node.bossTwist2Id
                                  ? 'Supreme Double Twist: 2 Bombshells at 50% & 75% Jury'
                                  : 'Halfway Twist: Random Courtroom Bombshell at 50% Jury'}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Fragment>
              );
            })}
          </div>
        </main>

        <footer className="run-footer docket-footer">
          <div className="relic-strip">
            {runState.relicIds.map((id) => {
              const relic = getRelicById(roster, id);
              return (
                <button
                  key={id}
                  type="button"
                  className="tag tag--gold relic-chip-btn"
                  onClick={() => setActiveRelicId(id)}
                >
                  {relic?.name ?? id}
                </button>
              );
            })}
          </div>
          <span className="brand-sub tnum">
            Trials {runState.trialsWon}/{getTotalTrialCount(runState)} · {turnLabel}
          </span>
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

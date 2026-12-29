import { Fragment, useEffect, useRef, useState } from 'react';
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
  onOpenGuide?: () => void;
  onSelectNode: (nodeId: string) => void;
  onAbandonRun: () => void;
  onPlaySfx?: (sfxId: 'ui_click' | 'modal_open') => void;
}

const NODE_KIND_LABEL: Record<DocketNode['kind'], string> = {
  TRIAL: 'Trial',
  PLEA_BARGAIN: 'Plea Deal',
  RELIC_CACHE: 'Item',
  PURGE: 'Purge',
  NOTARIZE: 'Upgrade',
  RECESS: 'Recess',
  COURTHOUSE_EVENT: 'Event',
};

const STOP_SIMPLE_SUBTITLE: Partial<Record<DocketNode['kind'], string>> = {
  PLEA_BARGAIN: 'Item deal, upgrade, or heal',
  RELIC_CACHE: 'Pick a bonus item',
  PURGE: 'Remove a card',
  NOTARIZE: 'Upgrade a card',
  RECESS: 'Heal Sweat or +10 Max',
  COURTHOUSE_EVENT: 'Mystery event',
};

const ROW_RAIL_LABEL = ['01', '02', '03', '04', '05', '06', 'BOSS'] as const;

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

function LockGlyph() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function getTargetJury(
  node: DocketNode,
  roster: RosterData,
  difficulty: RunState['difficulty'],
): number | null {
  if (!node.trialId) return null;
  const trial = roster.trials.find((t) => t.id === node.trialId);
  if (!trial) return null;
  const supremeMult = difficulty === 'SUPREME' ? 1.1 : 1;
  return Math.round(trial.targetJuryScore * (node.juryTargetMultiplier ?? 1) * supremeMult);
}

function getNodeSubtitle(
  node: DocketNode,
  roster: RosterData,
  difficulty: RunState['difficulty'],
): string {
  const stopLine = STOP_SIMPLE_SUBTITLE[node.kind];
  if (stopLine) return stopLine;
  const target = getTargetJury(node, roster, difficulty);
  const cleanSub = node.subtitle.replace(/\s*·\s*Courtroom [AB]$/i, '');
  if (target !== null) return `${cleanSub} · ${target} Jury`;
  return cleanSub;
}

function getSealedPreview(node: DocketNode, isBoss: boolean): string {
  if (isBoss) return 'Boss · Twist at 50% Jury';
  if (node.kind === 'TRIAL') {
    if (node.id === 'node_m2') return 'Trial · Tougher witness';
    if (node.id === 'node_f1' || node.id === 'node_f2') return 'Pick 1 of 2 paths';
    if (node.id === 'node_f3') return 'Trial · Harder witness';
    return 'Upcoming trial';
  }
  return 'Item, upgrade, purge, or heal';
}

function getJudgeInfo(
  node: DocketNode,
  roster: RosterData,
): { name: string; summary: string } | null {
  if (node.judgeName && node.judgeRuleSummary) {
    return { name: node.judgeName, summary: node.judgeRuleSummary };
  }
  if (!node.trialId) return null;
  const trial = roster.trials.find((t) => t.id === node.trialId);
  if (!trial?.judgeName || !trial.judgeRuleSummary) return null;
  return { name: trial.judgeName, summary: trial.judgeRuleSummary };
}

function getJuryInfo(node: DocketNode): { name: string; summary: string } | null {
  if (node.juryProfileName && node.juryProfileSummary) {
    return { name: node.juryProfileName, summary: node.juryProfileSummary };
  }
  return null;
}

function getWitnessTraitInfo(node: DocketNode): { name: string; summary: string } | null {
  if (node.witnessTraitName && node.witnessTraitSummary) {
    return { name: node.witnessTraitName, summary: node.witnessTraitSummary };
  }
  return null;
}

export function DocketMapView({
  runState,
  roster,
  muted = false,
  onToggleMute,
  onOpenGuide,
  onSelectNode,
  onAbandonRun,
  onPlaySfx,
}: DocketMapViewProps) {
  const [deckOpen, setDeckOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [activeRelicId, setActiveRelicId] = useState<string | null>(null);
  const [rulesNodeId, setRulesNodeId] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const selectableIds = new Set(getSelectableNodeIds(runState));

  // Auto-scroll the next available docket node (e.g. final Boss row) into view on mobile/desktop.
  useEffect(() => {
    if (runState.completedNodeIds.length === 0) return;
    const raf = window.requestAnimationFrame(() => {
      const target = trackRef.current?.querySelector<HTMLElement>('.docket-node--available');
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [runState.completedNodeIds.length]);

  const maxRow = Math.max(...runState.mapNodes.map((n) => n.row));
  const rows: DocketNode[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    rows.push(runState.mapNodes.filter((n) => n.row === r));
  }

  const activeRelic = activeRelicId ? (getRelicById(roster, activeRelicId) ?? null) : null;
  const rulesNode = rulesNodeId
    ? (runState.mapNodes.find((n) => n.id === rulesNodeId) ?? null)
    : null;
  const rulesJudge = rulesNode ? getJudgeInfo(rulesNode, roster) : null;
  const rulesJury = rulesNode ? getJuryInfo(rulesNode) : null;
  const rulesTrait = rulesNode ? getWitnessTraitInfo(rulesNode) : null;
  const rulesTarget = rulesNode ? getTargetJury(rulesNode, roster, runState.difficulty) : null;
  const rulesIsBoss = rulesNode ? rulesNode.nextIds.length === 0 : false;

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
              <p className="brand-sub">{runState.archetype.replace('_', ' ')}</p>
            </div>
          </div>

          <div className="docket-header-actions">
            <span
              className={`docket-stat-pill docket-stat-pill--sweat tnum ${
                runState.sweat >= Math.ceil(runState.maxSweat * 0.35)
                  ? 'docket-stat-pill--warn'
                  : ''
              }`}
              title={`${runState.difficulty === 'SUPREME' ? '45%' : '60%'} of your Sweat cools off after each trial. Take a Recess to clear the rest.`}
            >
              <FlameIcon size={13} />
              <span>
                Sweat {runState.sweat} / {runState.maxSweat}
              </span>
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

            {onOpenGuide && (
              <button
                type="button"
                className="btn btn--sm docket-hdr-btn"
                onClick={onOpenGuide}
                aria-label="Quick guide"
                title="Quick guide"
              >
                <span aria-hidden="true" style={{ fontWeight: 800 }}>?</span>
              </button>
            )}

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
          <div className="docket-intro">
            <p className="docket-prompt">
              Win {getTotalTrialCount(runState)} trials to clear the case · Pick your next stop.
            </p>
          </div>

          <div ref={trackRef} className="docket-track">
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

              const railLabel = ROW_RAIL_LABEL[rowIdx] ?? String(rowIdx + 1).padStart(2, '0');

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
                        let displaySubtitle: string | null = getNodeSubtitle(
                          node,
                          roster,
                          runState.difficulty,
                        );
                        let kindLabel = isBoss ? 'Final Boss' : NODE_KIND_LABEL[node.kind];

                        if (isSealed) {
                          displaySubtitle = getSealedPreview(node, isBoss);
                          if (isBoss) {
                            displayTitle = node.witnessName || 'The Supreme Showdown';
                          } else if (node.kind === 'TRIAL') {
                            kindLabel = 'Trial';
                            if (node.id === 'node_m2') displayTitle = 'Misdemeanor II';
                            else if (node.id === 'node_f1') displayTitle = 'Felony · Courtroom A';
                            else if (node.id === 'node_f2') displayTitle = 'Felony · Courtroom B';
                            else if (node.id === 'node_f3') displayTitle = 'Felony II';
                            else displayTitle = 'Upcoming Trial';
                          } else {
                            kindLabel = 'Stop';
                            displayTitle = 'Docket Stop';
                          }
                        }

                        const isFelonySealed =
                          isSealed &&
                          (node.id === 'node_f1' || node.id === 'node_f2' || node.id === 'node_f3');

                        const judgeInfo = isAvailable ? getJudgeInfo(node, roster) : null;
                        const juryInfo = isAvailable ? getJuryInfo(node) : null;
                        const witnessTrait = isAvailable ? getWitnessTraitInfo(node) : null;
                        const hasTwist = Boolean(isAvailable && isBoss && node.bossTwistId);
                        const hasModifiers = Boolean(
                          judgeInfo || juryInfo || witnessTrait || hasTwist,
                        );

                        const classes = [
                          'docket-node',
                          isSealed && node.kind !== 'TRIAL'
                            ? 'docket-node--sealed'
                            : `docket-node--kind-${node.kind}`,
                          isAvailable ? 'docket-node--available' : '',
                          isBoss ? 'docket-node--boss' : '',
                          isFelonySealed ? 'docket-node--tier-felony' : '',
                          isDone ? 'docket-node--done' : '',
                          isSealed ? 'docket-node--locked docket-node--sealed' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');

                        return (
                          <div key={node.id} className={classes}>
                            <button
                              type="button"
                              className="docket-node__main"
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
                                    <span className="docket-enter-pill">Enter →</span>
                                  ) : (
                                    <span className="docket-lock-icon" aria-label="Locked">
                                      <LockGlyph />
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="docket-node__title">{displayTitle}</div>
                              {displaySubtitle && (
                                <div className="docket-node__sub">{displaySubtitle}</div>
                              )}
                            </button>

                            {hasModifiers && (
                              <div className="docket-node__meta">
                                <div className="docket-chip-row">
                                  {judgeInfo && (
                                    <span className="docket-mod-chip">{judgeInfo.name}</span>
                                  )}
                                  {juryInfo && (
                                    <span className="docket-mod-chip docket-mod-chip--jury">
                                      {juryInfo.name}
                                    </span>
                                  )}
                                  {witnessTrait && (
                                    <span className="docket-mod-chip docket-mod-chip--witness">
                                      {witnessTrait.name}
                                    </span>
                                  )}
                                  {hasTwist && (
                                    <span className="docket-mod-chip docket-mod-chip--twist">
                                      {node.bossTwist2Id ? 'Double Twist' : 'Boss Twist'}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="docket-rules-btn"
                                  onClick={() => {
                                    onPlaySfx?.('modal_open');
                                    setRulesNodeId(node.id);
                                  }}
                                >
                                  Rules
                                </button>
                              </div>
                            )}
                          </div>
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
          <span className="brand-sub tnum">
            Trials {runState.trialsWon}/{getTotalTrialCount(runState)} · {turnLabel} · #
            {runState.seed}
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

      {rulesNode && (
        <DetailModal
          kicker={rulesIsBoss ? 'Final Boss Rules' : 'Trial Rules'}
          title={rulesNode.label}
          onClose={() => setRulesNodeId(null)}
        >
          {rulesTarget !== null && (
            <div className="detail-section">
              <span className="detail-label">Goal</span>
              <div>Reach {rulesTarget} Jury score.</div>
            </div>
          )}
          {rulesJudge && (
            <div className="detail-section">
              <span className="detail-label">Judge · {rulesJudge.name}</span>
              <div>{rulesJudge.summary}</div>
            </div>
          )}
          {rulesJury && (
            <div className="detail-section">
              <span className="detail-label">Jury · {rulesJury.name}</span>
              <div>{rulesJury.summary}</div>
            </div>
          )}
          {rulesTrait && (
            <div className="detail-section">
              <span className="detail-label">Witness · {rulesTrait.name}</span>
              <div>{rulesTrait.summary}</div>
            </div>
          )}
          {rulesIsBoss && rulesNode.bossTwistId && (
            <div className="detail-section">
              <span className="detail-label">Twist</span>
              <div>
                {rulesNode.bossTwist2Id
                  ? 'Two courtroom bombshells trigger at 50% and 75% Jury.'
                  : 'A courtroom bombshell triggers at 50% Jury.'}
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn btn--gold btn--sm docket-modal-enter"
            onClick={() => {
              const targetId = rulesNode.id;
              setRulesNodeId(null);
              onSelectNode(targetId);
            }}
          >
            Enter Trial →
          </button>
        </DetailModal>
      )}
    </div>
  );
}

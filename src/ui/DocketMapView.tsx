import { useEffect, useMemo, useRef, useState } from 'react';
import { getRelicById, type RosterData } from '../engine/dataLoader';
import { FEATURES } from '../engine/features';
import { resolveAssetUrl } from './assetUrl';
import type { DocketNode, RunState, TrackMutatorId } from '../engine/run';
import { getSelectableNodeIds } from '../engine/run';
import { BagModal } from './components/BagModal';
import { DeckViewerModal } from './components/DeckViewerModal';
import { DetailModal } from './components/DetailModal';
import {
  BriefcaseIcon,
  FlameIcon,
  FolderIcon,
  GavelIcon,
  ScaleIcon,
  SparkIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './components/Icons';
import { getWitnessArt } from './components/WitnessPortrait';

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
  RELIC_CACHE: 'Item Vault',
  PURGE: 'Purge',
  NOTARIZE: 'Upgrade',
  RECESS: 'Recess',
  SUPPLY_DROP: 'Supply Closet',
  COURTHOUSE_EVENT: 'Incident',
};

const NODE_SHORT_LABEL: Record<DocketNode['kind'], string> = {
  TRIAL: 'Trial',
  PLEA_BARGAIN: 'Plea',
  RELIC_CACHE: 'Vault',
  PURGE: 'Purge',
  NOTARIZE: 'Upgrade',
  RECESS: 'Recess',
  SUPPLY_DROP: 'Supply',
  COURTHOUSE_EVENT: 'Incident',
};

const STOP_SIMPLE_SUBTITLE: Partial<Record<DocketNode['kind'], string>> = {
  PLEA_BARGAIN: 'Backroom stash deal (-5 Max Sweat), upgrade, or cool Sweat.',
  RELIC_CACHE: 'Choose 1 of 2 confiscated stash items (or cool Sweat / upgrade).',
  PURGE: 'Permanently shred 1 card from your deck.',
  NOTARIZE: 'Permanently upgrade (+) 1 card in your deck.',
  RECESS: 'Cool all Sweat, gain +10 Max Sweat, or upgrade a card.',
  SUPPLY_DROP: 'Grab 1 free briefcase consumable item.',
  COURTHOUSE_EVENT: 'Unexpected hallway encounter with risk/reward choices.',
};

const MUTATOR_LABEL: Record<TrackMutatorId, string> = {
  PRESS_CIRCUS: '+20 Drama',
  HIGH_BOUNTY: '+Bonus Stash',
  DOUBLE_QUIRK: '2 Quirks',
  RECOVERY: '-6 Sweat',
};

const STOP_EMBLEM_URL: Partial<Record<DocketNode['kind'], string>> = {
  RELIC_CACHE: 'assets/stop_vault.png',
  RECESS: 'assets/stop_recess.png',
  PLEA_BARGAIN: 'assets/stop_plea.png',
  PURGE: 'assets/stop_purge.png',
  NOTARIZE: 'assets/stop_upgrade.png',
  SUPPLY_DROP: 'assets/stop_supply.png',
  COURTHOUSE_EVENT: 'assets/stop_incident.png',
};

function getPinDimensions(
  node: DocketNode,
  compact: boolean,
): { w: number; h: number } {
  const isBoss = node.nextIds.length === 0;
  const isOpener = node.row === 0;
  if (compact) {
    if (isBoss) return { w: 214, h: 96 };
    if (isOpener) return { w: 206, h: 92 };
    if (node.kind === 'TRIAL') return { w: 76, h: 92 };
    if (node.isSealedStop) return { w: 72, h: 74 };
    return { w: 72, h: 74 };
  }
  if (isBoss) return { w: 256, h: 106 };
  if (isOpener) return { w: 246, h: 100 };
  if (node.kind === 'TRIAL') return { w: 112, h: 128 };
  if (node.isSealedStop) return { w: 96, h: 92 };
  return { w: 96, h: 92 };
}

function hashNode(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function shortSurname(fullName: string | undefined): string {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? fullName;
  return last === 'III' && parts.length >= 2 ? (parts[parts.length - 2] ?? last) : last;
}

function NodeKindIcon({ kind }: { kind: DocketNode['kind'] }) {
  switch (kind) {
    case 'TRIAL':
      return <GavelIcon size={12} />;
    case 'PLEA_BARGAIN':
      return <ScaleIcon size={12} />;
    case 'RELIC_CACHE':
      return <SparkIcon size={12} />;
    case 'PURGE':
      return <FlameIcon size={12} />;
    case 'NOTARIZE':
      return <SparkIcon size={12} />;
    case 'RECESS':
      return <ScaleIcon size={12} />;
    case 'SUPPLY_DROP':
      return <BriefcaseIcon size={12} />;
    case 'COURTHOUSE_EVENT':
      return <span style={{ fontWeight: 800, fontSize: '0.78rem', lineHeight: 1 }}>?</span>;
  }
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

function getHeatDelta(node: DocketNode): number {
  return node.heatDelta ?? node.trackHeatDelta ?? 0;
}

function computeReachableSet(
  startIds: string[],
  nodeById: Map<string, DocketNode>,
): Set<string> {
  const seen = new Set<string>();
  const queue = [...startIds];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = nodeById.get(id);
    if (!node) continue;
    for (const nxt of node.nextIds) {
      if (!seen.has(nxt)) queue.push(nxt);
    }
  }
  return seen;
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
  const [sweatOpen, setSweatOpen] = useState(false);
  const [heatOpen, setHeatOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [activeRelicId, setActiveRelicId] = useState<string | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [inspectNodeId, setInspectNodeId] = useState<string | null>(null);
  const [viewingAct, setViewingAct] = useState<1 | 2>(runState.act);
  const [boardWidth, setBoardWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(320, Math.min(720, window.innerWidth - 32)) : 620,
  );
  const shellInnerRef = useRef<HTMLDivElement | null>(null);

  // Measure actual inner board width so all 4 vertical lanes fit cleanly with zero horizontal scroll
  useEffect(() => {
    const el = shellInnerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(320, Math.floor(el.clientWidth));
      setBoardWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isCompact = boardWidth < 500;
  const hasAct1History =
    runState.act === 2 && (runState.act1MapNodes?.length ?? 0) > 0;
  const isViewingAct1 = hasAct1History && viewingAct === 1;
  const displayedNodes = isViewingAct1
    ? (runState.act1MapNodes ?? [])
    : runState.mapNodes;
  const displayedCompletedIds = isViewingAct1
    ? (runState.act1CompletedNodeIds ?? [])
    : runState.completedNodeIds;

  const selectableIds = useMemo(
    () => (isViewingAct1 ? new Set<string>() : new Set(getSelectableNodeIds(runState))),
    [runState, isViewingAct1],
  );
  const completedSet = useMemo(
    () => new Set(displayedCompletedIds),
    [displayedCompletedIds],
  );
  const nodeById = useMemo(
    () => new Map(displayedNodes.map((n) => [n.id, n])),
    [displayedNodes],
  );
  const witnessById = useMemo(
    () => new Map(roster.witnesses.map((w) => [w.id, w])),
    [roster.witnesses],
  );

  // Top → Bottom vertical board coordinates (zero horizontal scroll!)
  const { posById, maxRow, boardH, bossLineY } = useMemo(() => {
    const maxR = Math.max(0, ...displayedNodes.map((n) => n.row));
    const padX = isCompact ? 48 : 88;
    const padTop = isCompact ? 76 : 84;
    const padBottom = isCompact ? 72 : 78;
    const rowStep = isCompact ? 158 : 176;
    const bossExtraGap = 48;
    const colStep = (boardWidth - padX * 2) / 3;

    const grouped = new Map<number, DocketNode[]>();
    for (const n of displayedNodes) {
      const list = grouped.get(n.row) ?? [];
      list.push(n);
      grouped.set(n.row, list);
    }

    const pos = new Map<string, { x: number; y: number }>();
    let bossNode: DocketNode | undefined;
    for (const [r, list] of grouped.entries()) {
      const fallbackCount = list.length;
      list.forEach((n, idx) => {
        if (n.nextIds.length === 0) bossNode = n;
        const col =
          n.col !== undefined
            ? n.col
            : fallbackCount === 1
              ? 1.5
              : (idx / Math.max(1, fallbackCount - 1)) * 3;
        const isSpine = r === 0 || r === maxR;
        const extraY = r === maxR ? bossExtraGap : 0;
        const jitterX = !isSpine ? (hashNode(`${n.id}:jx`) - 0.5) * (isCompact ? 4 : 10) : 0;
        const jitterY = !isSpine ? (hashNode(`${n.id}:jy`) - 0.5) * (isCompact ? 6 : 10) : 0;
        pos.set(n.id, {
          x: isSpine ? boardWidth / 2 : padX + col * colStep + jitterX,
          y: padTop + r * rowStep + extraY + jitterY,
        });
      });
    }

    const bossYPos = padTop + maxR * rowStep + bossExtraGap;
    const refNode = bossNode ?? displayedNodes[0]!;
    return {
      posById: pos,
      maxRow: maxR,
      boardH: bossYPos + padBottom,
      bossLineY: bossYPos - getPinDimensions(refNode, isCompact).h / 2 - 22,
    };
  }, [displayedNodes, boardWidth, isCompact]);

  const reachableIds = useMemo(
    () => computeReachableSet(Array.from(selectableIds), nodeById),
    [selectableIds, nodeById],
  );

  // Scroll only when the next selectable stop is outside the comfortable viewport band
  // (avoids pushing the top Stop prompt underneath the sticky header on early rows)
  useEffect(() => {
    if (runState.completedNodeIds.length === 0) return;
    const raf = window.requestAnimationFrame(() => {
      const target = shellInnerRef.current?.querySelector<HTMLElement>('.wall-pin--available');
      if (!target || typeof target.scrollIntoView !== 'function') return;
      const rect = target.getBoundingClientRect();
      const topSafe = 132;
      const bottomSafe = window.innerHeight - 110;
      if (rect.top < topSafe || rect.bottom > bottomSafe) {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [runState.completedNodeIds.length, runState.currentNodeId]);

  const activeRelic = activeRelicId ? (getRelicById(roster, activeRelicId) ?? null) : null;
  const inspectNode = inspectNodeId ? (nodeById.get(inspectNodeId) ?? null) : null;
  const inspectIsDone = inspectNode ? completedSet.has(inspectNode.id) : false;
  const inspectIsAvail = inspectNode ? selectableIds.has(inspectNode.id) : false;
  const inspectIsBoss = inspectNode ? inspectNode.nextIds.length === 0 : false;
  const inspectMasked = Boolean(inspectNode && inspectNode.isSealedStop && !inspectIsAvail && !inspectIsDone);
  const inspectJudge = inspectNode && !inspectMasked ? getJudgeInfo(inspectNode, roster) : null;
  const inspectTarget =
    inspectNode && !inspectMasked ? getTargetJury(inspectNode, roster, runState.difficulty) : null;
  const inspectHeat = inspectNode ? getHeatDelta(inspectNode) : 0;
  const inspectWitnessDef =
    inspectNode?.witnessId ? witnessById.get(inspectNode.witnessId) : undefined;
  const inspectPortrait =
    inspectNode && inspectNode.kind === 'TRIAL'
      ? getWitnessArt(inspectNode.trialId ?? 'trial_01', inspectWitnessDef?.portraitPath)
      : null;

  const currentRow = useMemo(() => {
    if (runState.currentNodeId === null) return 0;
    const cur = nodeById.get(runState.currentNodeId);
    return cur ? Math.min(maxRow + 1, cur.row + 1) : 1;
  }, [runState.currentNodeId, nodeById, maxRow]);

  const turnLabel =
    runState.totalTurns === 0
      ? '0 Turns'
      : `${runState.totalTurns} ${runState.totalTurns === 1 ? 'Turn' : 'Turns'}`;

  const totalStops = maxRow + 1;

  // Vertical Top→Bottom yarn curves anchored cleanly from parent bottom edge to child top pushpin
  const edges = useMemo(() => {
    const list: Array<{
      key: string;
      d: string;
      state: 'taken' | 'available' | 'future' | 'skipped';
    }> = [];
    for (const a of displayedNodes) {
      const p1 = posById.get(a.id);
      if (!p1) continue;
      const d1 = getPinDimensions(a, isCompact);
      for (const bid of a.nextIds) {
        const b = nodeById.get(bid);
        const p2 = posById.get(bid);
        if (!b || !p2) continue;
        const d2 = getPinDimensions(b, isCompact);

        const x1 = p1.x;
        const y1 = p1.y + d1.h / 2 - 2;
        const x2 = p2.x;
        const y2 = p2.y - d2.h / 2 + 2;
        const edgeKey = `${a.id}->${b.id}`;
        const midY = (y1 + y2) / 2;
        const sway = (hashNode(edgeKey) - 0.5) * (isCompact ? 10 : 18);
        const d = `M ${x1} ${y1} C ${x1 + sway} ${midY}, ${x2 - sway} ${midY}, ${x2} ${y2}`;

        let state: 'taken' | 'available' | 'future' | 'skipped' = 'skipped';
        if (completedSet.has(a.id) && completedSet.has(b.id)) {
          state = 'taken';
        } else if (!isViewingAct1 && a.id === runState.currentNodeId && selectableIds.has(b.id)) {
          state = 'available';
        } else if (!isViewingAct1 && reachableIds.has(a.id) && reachableIds.has(b.id)) {
          state = 'future';
        }
        list.push({ key: edgeKey, d, state });
      }
    }
    const order = { skipped: 0, future: 1, taken: 2, available: 3 };
    return list.sort((x, y) => order[x.state] - order[y.state]);
  }, [displayedNodes, isViewingAct1, runState.currentNodeId, posById, nodeById, completedSet, selectableIds, reachableIds, isCompact]);

  const handlePinClick = (node: DocketNode) => {
    onPlaySfx?.('modal_open');
    setInspectNodeId(node.id);
  };

  const renderHeatChip = (heat: number) => {
    if (heat > 0) return <span className="wall-heat-chip wall-heat-chip--hot">+{heat}</span>;
    if (heat < 0) return <span className="wall-heat-chip wall-heat-chip--cold">{heat}</span>;
    return <span className="wall-heat-chip">0</span>;
  };

  const effectiveViewAct: 1 | 2 = isViewingAct1 ? 1 : runState.act;

  return (
    <div
      className={`run-screen run-screen--docket ${effectiveViewAct === 2 ? 'run-screen--docket-act2' : 'run-screen--docket-act1'}`}
      data-act={effectiveViewAct}
    >
      <div className="run-container run-container--docket run-container--docket-vert">
        <header className="run-header docket-header">
          <div className="docket-hdr-top">
            <div className="brand-lockup">
              <div className={`brand-seal ${effectiveViewAct === 2 ? 'act2-seal' : ''}`}>
                <GavelIcon size={18} />
              </div>
              <div>
                <div className="docket-title-row">
                  <h1 className="brand-title">
                    {effectiveViewAct === 2 ? 'Federal Appeals Docket' : 'Municipal Court Docket'}
                  </h1>
                  <span
                    className={`docket-act-badge ${
                      effectiveViewAct === 2 ? 'docket-act-badge--act2' : 'docket-act-badge--act1'
                    }`}
                  >
                    {effectiveViewAct === 2 ? 'ACT II' : 'ACT I'}
                  </span>
                </div>
                <p className="brand-sub">
                  {runState.isPractice && effectiveViewAct === 2 ? 'PRACTICE · ' : ''}
                  {runState.archetype.replace('_', ' ')}
                  {isViewingAct1 ? ' · Completed Record' : ''}
                </p>
              </div>
            </div>

            <div className="docket-hdr-icons">
              {onOpenGuide && (
                <button
                  type="button"
                  className="btn btn--sm docket-icon-btn"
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
                  className="btn btn--sm docket-icon-btn"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  aria-pressed={muted}
                >
                  {muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
                </button>
              )}
            </div>
          </div>

          <div className="docket-hdr-status">
            <button
              type="button"
              className={`docket-stat-pill docket-stat-pill--sweat docket-stat-pill--btn tnum ${
                runState.sweat >= Math.ceil(runState.maxSweat * 0.35)
                  ? 'docket-stat-pill--warn'
                  : ''
              }`}
              title={`${runState.difficulty === 'SUPREME' ? '35%' : '45%'} of your Sweat cools off after each trial. Lose at ${runState.maxSweat}.`}
              aria-label={`Sweat ${runState.sweat} of ${runState.maxSweat}. Tap for Sweat rules.`}
              onClick={() => {
                onPlaySfx?.('modal_open');
                setSweatOpen(true);
              }}
            >
              <FlameIcon size={12} />
              <span>
                Sweat {runState.sweat}/{runState.maxSweat}
              </span>
            </button>

            <button
              type="button"
              className="btn btn--sm docket-hdr-btn"
              onClick={() => {
                onPlaySfx?.('modal_open');
                setDeckOpen(true);
              }}
            >
              <FolderIcon size={13} />
              <span>Deck ({runState.deckCardIds.length})</span>
            </button>

            {FEATURES.caseHeat && (
              <button
                type="button"
                className={[
                  'docket-heat-pill',
                  runState.caseHeat > 0 ? 'docket-heat-pill--hot' : '',
                  runState.caseHeat < 0 ? 'docket-heat-pill--cold' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  onPlaySfx?.('modal_open');
                  setHeatOpen(true);
                }}
                aria-label={`Case Heat ${runState.caseHeat > 0 ? `+${runState.caseHeat}` : runState.caseHeat}. Tap to explain Heat effects.`}
              >
                Heat {runState.caseHeat > 0 ? `+${runState.caseHeat}` : runState.caseHeat}
              </button>
            )}
          </div>
        </header>

        <main className="run-main run-main--docket">
          {runState.act === 2 && (
            <div className="docket-act-switcher" role="tablist" aria-label="Select court act docket">
              {hasAct1History ? (
                <>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isViewingAct1}
                    className={`docket-act-tab ${isViewingAct1 ? 'docket-act-tab--active-act1' : ''}`}
                    onClick={() => {
                      onPlaySfx?.('ui_click');
                      setInspectNodeId(null);
                      setViewingAct(1);
                    }}
                  >
                    Act I · Municipal (Cleared)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isViewingAct1}
                    className={`docket-act-tab ${!isViewingAct1 ? 'docket-act-tab--active-act2' : ''}`}
                    onClick={() => {
                      onPlaySfx?.('ui_click');
                      setInspectNodeId(null);
                      setViewingAct(2);
                    }}
                  >
                    Act II · Federal Appeals
                  </button>
                </>
              ) : (
                <span className="docket-act-skipped">
                  Act I skipped (Practice Run) — Viewing Act II · Federal Appeals
                </span>
              )}
            </div>
          )}

          <div className="docket-intro">
            <p className="docket-prompt">
              {isViewingAct1 ? (
                'Completed Municipal Court record (read-only). Switch back to Act II to continue.'
              ) : (
                <>
                  Stop {Math.min(currentRow + 1, totalStops)}/{totalStops} ·{' '}
                  {runState.currentNodeId === null
                    ? 'Tap your opening case file to begin.'
                    : 'Tap a pinned stop to inspect & enter.'}
                </>
              )}
            </p>
          </div>

          <section
            className="evidence-board-shell evidence-board-shell--open"
            data-archetype={runState.archetype}
            aria-label="Evidence board docket graph"
          >
            <div ref={shellInnerRef} className="evidence-board-vertical evidence-board-vertical--open">
              <div className="evidence-board-canvas" style={{ width: '100%', height: `${boardH}px` }}>
                {/* Minimal START & BOSS markers */}
                <span className="wall-zone-tab wall-zone-tab--center" style={{ top: '10px' }}>
                  Start
                </span>

                <span
                  className="wall-zone-divider-horiz"
                  style={{ top: `${bossLineY}px` }}
                  aria-hidden="true"
                />
                <span
                  className="wall-zone-tab wall-zone-tab--boss wall-zone-tab--center"
                  style={{ top: `${bossLineY - 10}px` }}
                >
                  Boss
                </span>

                {/* Vertical yarn lines + shadows */}
                <svg
                  width={boardWidth}
                  height={boardH}
                  className="board-edges-svg"
                  aria-hidden="true"
                >
                  {edges
                    .filter((e) => e.state === 'taken' || e.state === 'available')
                    .map((edge) => (
                      <path
                        key={`sh_${edge.key}`}
                        d={edge.d}
                        transform="translate(0,2)"
                        className="board-edge board-edge--shadow"
                      />
                    ))}
                  {edges.map((edge) => (
                    <path
                      key={edge.key}
                      d={edge.d}
                      className={`board-edge board-edge--${edge.state}`}
                    />
                  ))}
                </svg>

                {/* Hand-pinned artifacts */}
                {displayedNodes.map((node) => {
                  const pt = posById.get(node.id);
                  if (!pt) return null;
                  const dims = getPinDimensions(node, isCompact);
                  const isDone = completedSet.has(node.id);
                  const isCurrent = !isViewingAct1 && node.id === runState.currentNodeId;
                  const isAvail = selectableIds.has(node.id);
                  const isBoss = node.nextIds.length === 0;
                  const isOpener = node.row === 0;
                  const isStar = Boolean(node.isElite);
                  const isMasked = Boolean(node.isSealedStop && !isAvail && !isDone);
                  const isReachable = isDone || isAvail || reachableIds.has(node.id);
                  const isUpcoming = isReachable && !isAvail && !isDone && !isCurrent;
                  const heat = FEATURES.caseHeat ? getHeatDelta(node) : 0;
                  const tilt = isOpener || isBoss ? '0' : ((hashNode(node.id) - 0.5) * 2.2).toFixed(2);
                  const witnessDef = node.witnessId ? witnessById.get(node.witnessId) : undefined;
                  const portraitUrl =
                    node.kind === 'TRIAL'
                      ? getWitnessArt(node.trialId ?? 'trial_01', witnessDef?.portraitPath)
                      : '';
                  const surname = shortSurname(node.witnessName);

                  const stateClasses = [
                    isAvail ? 'wall-pin--available' : '',
                    isCurrent ? 'wall-pin--current' : '',
                    isDone && !isCurrent ? 'wall-pin--done' : '',
                    isUpcoming ? 'wall-pin--upcoming' : '',
                    !isReachable ? 'wall-pin--skipped' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  const pinStyle = {
                    left: `${pt.x - dims.w / 2}px`,
                    top: `${pt.y - dims.h / 2}px`,
                    width: `${dims.w}px`,
                    height: `${dims.h}px`,
                    transform: `rotate(${tilt}deg)`,
                    zIndex: isCurrent || isAvail ? 5 : isBoss ? 4 : 3,
                  };

                  if (isMasked) {
                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`wall-pin wall-pin--sealed-mod ${isCompact ? 'wall-pin--compact' : ''} ${stateClasses}`}
                        style={{ ...pinStyle, transform: 'none' }}
                        aria-label="Sealed stop"
                        onClick={() => handlePinClick(node)}
                      >
                        <span className="wall-sealed-disc" aria-hidden="true">
                          <span className="wall-sealed-disc__q">?</span>
                        </span>
                        <span className="wall-stop__title">Sealed</span>
                      </button>
                    );
                  }

                  if (node.kind === 'TRIAL') {
                    // Sleek modern glass hero pill for Opening & Boss
                    if (isOpener || isBoss) {
                      return (
                        <button
                          key={node.id}
                          type="button"
                          className={`wall-pin wall-pin--hero-mod ${isBoss ? 'wall-pin--boss-mod' : ''} ${isDone ? 'wall-pin--hero-done' : ''} ${stateClasses}`}
                          style={pinStyle}
                          aria-label={`${isBoss ? 'Final Boss' : 'Opening Trial'} ${surname}${isDone ? ', cleared' : isAvail ? ', selectable' : ''}`}
                          onClick={() => handlePinClick(node)}
                        >
                          <div className="wall-hero__thumb wall-hero__thumb--mod">
                            <img
                              src={portraitUrl}
                              alt={node.witnessName ?? 'Witness'}
                              className="wall-polaroid__img"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset['fallback']) {
                                  img.dataset['fallback'] = '1';
                                  img.src = getWitnessArt('trial_03');
                                }
                              }}
                              decoding="async"
                            />
                          </div>
                          <div className="wall-hero__body">
                            {(isBoss || heat !== 0) && (
                              <div className="wall-hero__top">
                                {isBoss && (
                                  <span className="wall-hero__kicker wall-hero__kicker--boss">
                                    {runState.act === 2 && !isViewingAct1 ? 'En Banc' : 'Supreme'}
                                  </span>
                                )}
                                {heat !== 0 && renderHeatChip(heat)}
                              </div>
                            )}
                            <span className="wall-hero__title">
                              {isBoss ? 'Boss' : 'Opening'}
                            </span>
                            <span className="wall-hero__name">{surname}</span>
                          </div>
                          {isDone && (
                            <span
                              className="wall-stop__done-dot wall-stop__done-dot--hero"
                              aria-hidden="true"
                            >
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    }

                    // Clean borderless rounded portrait medallion for web Trial / Hostile stops
                    const useCompactChin = isCompact;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`wall-pin wall-pin--medallion ${isStar ? 'wall-pin--star-mod' : ''} ${useCompactChin ? 'wall-pin--compact' : ''} ${stateClasses}`}
                        style={{ ...pinStyle, transform: 'none' }}
                        aria-label={`${isStar ? 'Hostile Witness' : 'Trial'} ${surname}${isAvail ? ', selectable' : ''}`}
                        onClick={() => handlePinClick(node)}
                      >
                        {isAvail && <span className="wall-stop-glow" aria-hidden="true" />}
                        <div className="wall-medallion__frame">
                          <img
                            src={portraitUrl}
                            alt={node.witnessName ?? 'Witness'}
                            className="wall-medallion__img"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset['fallback']) {
                                img.dataset['fallback'] = '1';
                                img.src = getWitnessArt('trial_03');
                              }
                            }}
                            decoding="async"
                          />
                          {heat !== 0 && (
                            <div className="wall-medallion__heat">{renderHeatChip(heat)}</div>
                          )}
                          {isStar && <span className="wall-medallion__badge">Hostile</span>}
                        </div>
                        <span className="wall-stop__title">
                          {useCompactChin ? surname : `${isStar ? 'Hostile' : 'Trial'} · ${surname}`}
                        </span>
                        {isDone && <span className="wall-stop__done-dot" aria-hidden="true">✓</span>}
                      </button>
                    );
                  }

                  // Borderless Floating Utility Stop Icon + Label
                  const emblemRel = STOP_EMBLEM_URL[node.kind];
                  const emblemUrl = emblemRel ? resolveAssetUrl(emblemRel) : '';
                  const stopTilt = ((hashNode(node.id) - 0.5) * 3.0).toFixed(2);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className={`wall-pin wall-pin--stop wall-pin--kind-${node.kind} ${isCompact ? 'wall-pin--compact' : ''} ${stateClasses}`}
                      style={{ ...pinStyle, transform: `rotate(${stopTilt}deg)` }}
                      aria-label={`${NODE_KIND_LABEL[node.kind]}${isAvail ? ', selectable' : ''}`}
                      onClick={() => handlePinClick(node)}
                    >
                      {isAvail && <span className="wall-stop-glow" aria-hidden="true" />}
                      <div className="wall-stop__icon-wrap">
                        {emblemUrl ? (
                          <img
                            src={emblemUrl}
                            alt={NODE_KIND_LABEL[node.kind]}
                            className="wall-stop__img"
                            decoding="async"
                          />
                        ) : (
                          <NodeKindIcon kind={node.kind} />
                        )}
                        {heat !== 0 && (
                          <div className="wall-stop__heat">{renderHeatChip(heat)}</div>
                        )}
                      </div>
                      <span className="wall-stop__title">{NODE_SHORT_LABEL[node.kind]}</span>
                      {isDone && <span className="wall-stop__done-dot" aria-hidden="true">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="evidence-board-legend">
              <span className="board-legend-item">
                <i className="board-legend-swatch board-legend-swatch--taken" />
                Taken
              </span>
              <span className="board-legend-item">
                <i className="board-legend-swatch board-legend-swatch--avail" />
                Next
              </span>
              <span className="board-legend-item">
                <i className="board-legend-swatch board-legend-swatch--future" />
                Route
              </span>
              <span className="board-legend-item">
                <i className="board-legend-swatch board-legend-swatch--sealed" />
                Sealed
              </span>
            </div>
          </section>
        </main>

        <footer className="run-footer docket-footer">
          <div className="relic-strip">
            {!runState.act1Only && (
              <button
                type="button"
                className="tag bag-footer-btn"
                onClick={() => {
                  onPlaySfx?.('modal_open');
                  setBagOpen(true);
                }}
              >
                <BriefcaseIcon size={14} />
                <span>
                  Bag {runState.itemSlots.length}/{Math.max(runState.maxItemSlots, runState.itemSlots.length)}
                </span>
              </button>
            )}
            {!runState.act1Only && runState.relicIds.length > 0 && (
              <span className="docket-footer-sep" aria-hidden="true">
                Stash
              </span>
            )}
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

          <div className="docket-footer-meta">
            <span className="brand-sub tnum">
              Trials: {runState.trialsWon} · {turnLabel} · #{runState.seed}
            </span>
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
                className="docket-abandon-link"
                onClick={() => setConfirmAbandon(true)}
              >
                Abandon
              </button>
            )}
          </div>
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

      {sweatOpen && (
        <DetailModal
          kicker="Composure"
          title={`Sweat ${runState.sweat} / ${runState.maxSweat}`}
          onClose={() => setSweatOpen(false)}
        >
          <div className="detail-section">
            <span className="detail-label">Danger Limit</span>
            <span>
              Sweat is your danger meter — if it reaches <strong>{runState.maxSweat}/{runState.maxSweat}</strong>{' '}
              during a trial, you lose the run.
            </span>
          </div>
          <div className="detail-section">
            <span className="detail-label">Cooling Off</span>
            <span>
              <strong>{runState.difficulty === 'SUPREME' ? '35%' : '45%'}</strong> of your Sweat
              cools automatically after each trial win. Visit a <strong>Recess</strong> stop on the
              docket to cool off even more.
            </span>
          </div>
          <div className="guide-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSweatOpen(false)}>
              Got it
            </button>
          </div>
        </DetailModal>
      )}

      {FEATURES.caseHeat && heatOpen && (
        <DetailModal
          kicker="Final Boss Modifier"
          title={`Case Heat: ${runState.caseHeat > 0 ? `+${runState.caseHeat}` : runState.caseHeat}`}
          onClose={() => setHeatOpen(false)}
        >
          <div className="detail-section">
            <span className="detail-label">
              Current Effect on {runState.act === 2 ? 'En Banc Tribunal' : 'Supreme Showdown'}
            </span>
            <span>
              {runState.caseHeat > 0 ? (
                <>
                  The final boss starts with <strong>+{runState.caseHeat * 15} Drama</strong>{' '}
                  (+15 per Heat above 0).
                </>
              ) : runState.caseHeat < 0 ? (
                <>
                  The final boss&apos;s Jury goal increases by{' '}
                  <strong>+{Math.min(16, Math.abs(runState.caseHeat) * 8)}%</strong> (+8% per
                  negative Heat).
                </>
              ) : (
                <>
                  <strong>Balanced docket:</strong> no bonus Drama or Jury goal change on the final
                  boss.
                </>
              )}
            </span>
          </div>
          <div className="detail-section">
            <span className="detail-label">How Heat Changes (Clamped −2 to +3)</span>
            <span>
              <strong>Trials:</strong> +1 · <strong>Hostile Witness:</strong> +2 ·{' '}
              <strong>Recess, Purge &amp; Plea:</strong> −1 · <strong>Other stops:</strong> 0
            </span>
          </div>
          <div className="guide-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setHeatOpen(false)}>
              Got it
            </button>
          </div>
        </DetailModal>
      )}

      {bagOpen && (
        <BagModal
          itemSlots={runState.itemSlots}
          maxItemSlots={runState.maxItemSlots}
          roster={roster}
          act={effectiveViewAct}
          onClose={() => setBagOpen(false)}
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

      {inspectNode && (
        <DetailModal
          variant="dossier"
          kicker={
            inspectMasked
              ? 'Sealed Folder'
              : inspectIsBoss
                ? inspectNode.trialId === 'trial_06'
                  ? 'En Banc Tribunal'
                  : 'Supreme Showdown'
                : inspectNode.isElite
                  ? inspectNode.trialId === 'trial_05'
                    ? 'Federal Elite Hearing'
                    : 'Hostile Witness Hearing'
                  : inspectNode.kind === 'TRIAL'
                    ? `${
                        inspectNode.trialId === 'trial_05'
                          ? 'Appellate'
                          : inspectNode.trialId === 'trial_04'
                            ? 'Federal'
                            : inspectNode.trialId === 'trial_02'
                              ? 'Felony'
                              : 'Misdemeanor'
                      } · Stop ${inspectNode.row + 1}/${totalStops}`
                    : `Courtroom Stop · ${inspectNode.row + 1}/${totalStops}`
          }
          title={
            inspectMasked
              ? 'Classified File (?)'
              : inspectNode.kind === 'TRIAL'
                ? inspectNode.label
                : inspectNode.label || NODE_KIND_LABEL[inspectNode.kind]
          }
          onClose={() => setInspectNodeId(null)}
        >
          {inspectMasked ? (
            <div className="dossier-classified">
              <div className="dossier-classified__head">
                <span className="dossier-classified__stamp">Classified</span>
              </div>
              <div className="wall-sealed__bars" aria-hidden="true">
                <span />
                <span className="short" />
                <span className="mid" />
              </div>
              <p className="dossier-classified__note">
                Contents and Heat stay sealed until you clear a connected pin leading here.
              </p>
            </div>
          ) : inspectNode.kind === 'TRIAL' ? (
            <>
              <div className="dossier-trial-hero">
                {inspectPortrait && (
                  <div className="dossier-polaroid">
                    <img
                      src={inspectPortrait}
                      alt={inspectNode.witnessName ?? 'Witness'}
                      className="dossier-polaroid__img"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset['fallback']) {
                          img.dataset['fallback'] = '1';
                          img.src = getWitnessArt('trial_03');
                        }
                      }}
                    />
                    <span className="dossier-polaroid__name">
                      {shortSurname(inspectNode.witnessName)}
                    </span>
                  </div>
                )}
                <div className="dossier-trial-summary">
                  <div className="docket-modal-badges">
                    <span className="dossier-heat-tag">
                      Heat {inspectHeat > 0 ? `+${inspectHeat}` : inspectHeat}
                    </span>
                    {inspectNode.isElite && (
                      <span className="dossier-star-tag">Rare Draft + Item</span>
                    )}
                    {inspectNode.trackMutator && (
                      <span className="dossier-star-tag">
                        {MUTATOR_LABEL[inspectNode.trackMutator]}
                      </span>
                    )}
                  </div>
                  {inspectTarget !== null && (
                    <div className="dossier-goal">
                      Goal: Reach <strong>{inspectTarget}</strong> Jury
                    </div>
                  )}
                  {inspectNode.witnessName && (
                    <div className="dossier-subline">{inspectNode.witnessName}</div>
                  )}
                </div>
              </div>

              {inspectNode.witnessTraitName && (
                <div className="detail-section">
                  <span className="detail-label">Witness Trait</span>
                  <div>
                    {`${inspectNode.witnessTraitName}: ${inspectNode.witnessTraitSummary ?? ''}`}
                  </div>
                </div>
              )}

              {inspectJudge && (
                <div className="detail-section">
                  <span className="detail-label">Judge · {inspectJudge.name}</span>
                  <div>{inspectJudge.summary}</div>
                </div>
              )}

              {inspectNode.juryProfileName && inspectNode.juryProfileSummary && (
                <div className="detail-section">
                  <span className="detail-label">Jury · {inspectNode.juryProfileName}</span>
                  <div>{inspectNode.juryProfileSummary}</div>
                </div>
              )}

              {inspectIsBoss && inspectNode.bossTwistId && (
                <div className="detail-section">
                  <span className="detail-label">Courtroom Twist</span>
                  <div>
                    {inspectNode.bossTwist2Id
                      ? 'Two bombshells trigger at 50% and 75% Jury.'
                      : 'A bombshell triggers at 50% Jury.'}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="dossier-trial-hero">
              {STOP_EMBLEM_URL[inspectNode.kind] && (
                <div className="dossier-stop-icon">
                  <img
                    src={resolveAssetUrl(STOP_EMBLEM_URL[inspectNode.kind]!)}
                    alt={NODE_KIND_LABEL[inspectNode.kind]}
                    className="dossier-stop-icon__img"
                  />
                </div>
              )}
              <div className="dossier-trial-summary">
                <div className="docket-modal-badges">
                  <span className="dossier-heat-tag">
                    Heat {inspectHeat > 0 ? `+${inspectHeat}` : inspectHeat}
                  </span>
                </div>
                <div className="dossier-subline">
                  {STOP_SIMPLE_SUBTITLE[inspectNode.kind] ?? inspectNode.subtitle}
                </div>
              </div>
            </div>
          )}

          {inspectIsAvail && !isViewingAct1 ? (
            <button
              type="button"
              className="dossier-enter-btn"
              onClick={() => {
                const targetId = inspectNode.id;
                setInspectNodeId(null);
                onSelectNode(targetId);
              }}
            >
              {inspectNode.kind === 'TRIAL' ? 'Enter Trial →' : 'Enter Stop →'}
            </button>
          ) : (
            <div className="dossier-locked-hint">
              {isViewingAct1
                ? inspectIsDone
                  ? 'Cleared during Act I.'
                  : 'Skipped during Act I.'
                : inspectIsDone
                  ? 'Already cleared on this run.'
                  : 'Clear a connected pin to unlock this stop.'}
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}

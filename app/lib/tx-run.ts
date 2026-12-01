// Pure data derivation for the t(x) expansion illustration, built from the
// same RunChartValue schema stored in Sanity (no draft or schema changes).
// Every count, timing, maker split, quiet stretch, and grammar token traces
// strictly to the block's lanes, spans, markers, and milestones. Never throws
// on malformed input; returns null when nothing is drawable.

import { clockPercent, formatClock, parseClock } from './post-figures';
import { RUN_LIMITS, runClockLabel, runMinutes, runRangeLabel } from './run-chart';

const DAY = 24 * 60;
const TRACE_WIDTH = 600;
const READOUT_STEPS = 22;
const PHASE_MAX = 23;

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export interface TxSpanBar {
  slot: number;
  thin: boolean;
  start: number;
  end: number;
  duration: number;
  leftPct: number;
  widthPct: number;
  /** Bar width relative to longest work bar in its stage/part (34..100). */
  relPct: number;
  /** Chronological animation bucket 0..23. */
  phase: number;
}

export interface TxStage {
  key: string;
  label: string;
  agents: number;
  turns: number;
  allReview: boolean;
  bars: TxSpanBar[];
  rangeLabel: string;
  phase: number;
  makers: string[];
}

export interface TxPartRound {
  round: number;
  rivals: TxSpanBar[];
  rivalsPhase: number;
  pick: TxSpanBar | null;
  pickPhase: number;
  reviewers: TxSpanBar[];
  reviewersPhase: number;
}

export interface TxPart {
  key: string;
  label: string;
  agents: number;
  turns: number;
  rangeLabel: string;
  rounds: TxPartRound[];
  crossCompany: boolean;
  builderMakers: string[];
  reviewerMakers: string[];
  phase: number;
}

export interface TxMarker {
  time: number;
  timeLabel: string;
  pct: number;
  accent: boolean;
  label: string;
  phase: number;
}

export interface TxQuietGap {
  start: number;
  end: number;
  startLabel: string;
  endLabel: string;
  leftPct: number;
  widthPct: number;
  durationLabel: string;
  turnsDoneBeforeEnd: number;
}

export interface TxTraceBar {
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  slot: number;
  thin: boolean;
}

export interface TxTracePath {
  slot: number;
  d: string;
}

export interface TxCategorySummary {
  key: string;
  label: string;
  slot: number;
  agents: number;
  turns: number;
}

export interface TxMilestone {
  time: number;
  timeLabel: string;
  label: string;
  pct: number;
  anchor: 'start' | 'center' | 'end';
  phase: number;
}

export interface TxAxisTick {
  minutes: number;
  label: string;
  pct: number;
  minor: boolean;
  edge?: 'start' | 'end';
}

export interface TxExprToken {
  text: string;
  phase: number;
}

export interface TxRunModel {
  start: number;
  end: number;
  startLabel: string;
  endLabel: string;
  durationLabel: string;
  timeZone: string;
  agentCount: number;
  turnCount: number;
  workTurns: number;
  reviewTurns: number;
  makerCount: number;
  triggerLabel: string;
  promptTimeLabel: string;
  openStages: TxStage[];
  partsHeading: string;
  parts: TxPart[];
  partRounds: number;
  allPartsCrossCompany: boolean;
  closeStages: TxStage[];
  delivered: TxMilestone | null;
  milestones: TxMilestone[];
  later: Array<{ timeLabel: string; label: string }>;
  markers: TxMarker[];
  quietGap: TxQuietGap | null;
  traceBars: TxTraceBar[];
  tracePaths: TxTracePath[];
  traceHeight: number;
  axisTicks: TxAxisTick[];
  readout: Array<{ key: number; clock: string; done: number }>;
  categories: TxCategorySummary[];
  expression: {
    open: TxExprToken[];
    parts: TxExprToken | null;
    close: TxExprToken[];
  };
  /** True when the stored caption describes the legacy row-per-agent Gantt layout. */
  legacyCaption: boolean;
  /** First and last span/marker clock labels for summaries. */
  first: number;
  last: number;
}

type Raw = Record<string, unknown> | null | undefined;

interface CleanData {
  key: string;
  caption: string;
  timeZone: string;
  start: number;
  end: number | null;
  groups: Array<{ key: string; label: string; heading?: string }>;
  categories: Array<{ key: string; label: string }>;
  lanes: Array<{ key: string; label: string; group: string; thin: boolean }>;
  spans: Array<{ lane: string; category: string; start: number; end: number }>;
  markers: Array<{ lane: string; time: number; accent: boolean; label: string }>;
  milestones: Array<{ label: string; time: number }>;
}

function keyed<T extends { key: string }>(items: T[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item.key || seen.has(item.key)) return false;
    seen.add(item.key);
    return true;
  });
}

function clean(value: unknown): CleanData | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const start = parseClock(v.start);
  if (start === null) return null;

  const groups = keyed(
    list<Raw>(v.groups)
      .slice(0, RUN_LIMITS.groups)
      .map((g) => ({ key: text(g?.key), label: text(g?.label), heading: text(g?.heading) || undefined }))
      .filter((g) => g.label)
  );
  const categories = keyed(
    list<Raw>(v.categories)
      .slice(0, RUN_LIMITS.categories)
      .map((c) => ({ key: text(c?.key), label: text(c?.label) }))
      .filter((c) => c.label)
  );
  const groupKeys = new Set(groups.map((g) => g.key));
  const lanes = keyed(
    list<Raw>(v.lanes)
      .slice(0, RUN_LIMITS.lanes)
      .map((l) => ({ key: text(l?.key), label: text(l?.label), group: text(l?.group), thin: l?.thin === true }))
      .filter((l) => l.label && groupKeys.has(l.group))
  );
  const laneKeys = new Set(lanes.map((l) => l.key));
  const categoryKeys = new Set(categories.map((c) => c.key));
  const spans = list<Raw>(v.spans)
    .slice(0, RUN_LIMITS.spans)
    .map((s) => ({
      lane: text(s?.lane),
      category: text(s?.category),
      start: runMinutes(s?.start, start),
      end: runMinutes(s?.end, start),
    }))
    .filter(
      (s): s is CleanData['spans'][number] =>
        laneKeys.has(s.lane) && categoryKeys.has(s.category) && s.start !== null && s.end !== null && s.end > s.start
    );
  const markers = list<Raw>(v.markers)
    .slice(0, RUN_LIMITS.markers)
    .map((m) => ({ lane: text(m?.lane), time: runMinutes(m?.time, start), accent: m?.kind === 'accent', label: text(m?.label) }))
    .filter((m): m is CleanData['markers'][number] => laneKeys.has(m.lane) && m.time !== null);
  const milestones = list<Raw>(v.milestones)
    .slice(0, RUN_LIMITS.milestones)
    .map((m) => ({ label: text(m?.label), time: runMinutes(m?.time, start) }))
    .filter((m): m is CleanData['milestones'][number] => Boolean(m.label) && m.time !== null);

  return {
    key: text(v._key),
    caption: text(v.caption),
    timeZone: text(v.timeZone),
    start,
    end: runMinutes(v.end, start),
    groups,
    categories,
    lanes,
    spans,
    markers,
    milestones,
  };
}

/** Format a duration in minutes as "11h 09m", "7h 46m", or "45m". */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/** Compact clock range like "3:10–6:07" or "11:00–12:34" for tight stage and pod labels. */
export function compactRange(start: number, end: number): string {
  const a = ((start % DAY) + DAY) % DAY;
  const b = ((end % DAY) + DAY) % DAY;
  return `${formatClock(a, { meridiem: false })}–${formatClock(b, { meridiem: false })}`;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Detect legacy row-per-agent Gantt caption so the upgraded illustration can supply an accurate one. */
export function isLegacyRunCaption(key: string, caption: string): boolean {
  if (key === 'cb196379931f' && /^Each row is one agent from the plan\b/i.test(caption)) return true;
  return /^Each row is one agent from the plan\b.*top row is me/i.test(caption);
}

/**
 * Build a complete t(x) expansion + real-clock model from any RunChartValue.
 */
export function buildTxRun(value: unknown): TxRunModel | null {
  const data = clean(value);
  if (!data) return null;
  if (data.spans.length === 0 && data.markers.length === 0) return null;

  const slotOf = new Map(data.categories.map((c, i) => [c.key, i]));
  const catLabel = new Map(data.categories.map((c) => [c.key, c.label]));
  const laneByKey = new Map(data.lanes.map((l) => [l.key, l]));

  // Active groups (non-empty lanes)
  const activeGroups = data.groups
    .map((g) => {
      const lanes = data.lanes.filter((l) => l.group === g.key);
      const laneSet = new Set(lanes.map((l) => l.key));
      const spans = data.spans.filter((s) => laneSet.has(s.lane));
      const markers = data.markers.filter((m) => laneSet.has(m.lane));
      return { ...g, lanes, spans, markers };
    })
    .filter((g) => g.lanes.length > 0);

  if (activeGroups.length === 0) return null;

  // Drawn spans & markers belong to active groups
  const activeLaneSet = new Set(activeGroups.flatMap((g) => g.lanes.map((l) => l.key)));
  const drawnSpans = data.spans.filter((s) => activeLaneSet.has(s.lane));
  const drawnMarkers = data.markers.filter((m) => activeLaneSet.has(m.lane));

  const activityMoments = [...drawnSpans.flatMap((s) => [s.start, s.end]), ...drawnMarkers.map((m) => m.time)];
  const first = Math.min(...activityMoments);
  const lastActivity = Math.max(...activityMoments);
  const cutoffHour = Math.ceil(Math.max(lastActivity, data.end ?? 0, data.start) / 60) * 60;

  const sortedMilestones = [...data.milestones].sort((a, b) => a.time - b.time);
  const inRangeMilestones = sortedMilestones.filter((m) => m.time <= cutoffHour);
  const laterMilestones = sortedMilestones
    .filter((m) => m.time > cutoffHour)
    .map((m) => ({ timeLabel: runClockLabel(m.time), label: m.label }));

  const clockStart = Math.min(data.start, first);
  const lastInRangeMilestone = inRangeMilestones.length ? inRangeMilestones[inRangeMilestones.length - 1].time : lastActivity;
  const clockEnd = Math.max(lastActivity, lastInRangeMilestone, data.end ?? 0, clockStart + 1);
  const totalSpan = Math.max(1, clockEnd - clockStart);
  const scale = { from: clockStart, to: clockEnd };

  const phaseOf = (minute: number, minPhase = 1): number => {
    const ratio = Math.min(1, Math.max(0, (minute - clockStart) / totalSpan));
    return Math.min(PHASE_MAX, Math.max(minPhase, Math.ceil(ratio * PHASE_MAX)));
  };

  // Classify groups: human trigger (markers only, no spans), parallel parts, open stages, close stages.
  const triggerGroup = activeGroups.find((g) => g.spans.length === 0 && g.markers.length > 0) ?? null;
  const agentGroups = activeGroups.filter((g) => g !== triggerGroup && g.spans.length > 0);

  // Identify nested parallel parts: groups that have BOTH work (!thin) and review (thin) lanes,
  // or a contiguous run started by a group with a heading whose groups share work+review lanes.
  const isPartCandidate = (g: (typeof agentGroups)[number]) => {
    const hasWork = g.lanes.some((l) => !l.thin);
    const hasReview = g.lanes.some((l) => l.thin);
    return hasWork && hasReview;
  };

  let partIndices = new Set<number>();
  const headingIdx = agentGroups.findIndex((g) => Boolean(g.heading) && isPartCandidate(g));
  if (headingIdx >= 0) {
    for (let i = headingIdx; i < agentGroups.length && isPartCandidate(agentGroups[i]); i++) {
      partIndices.add(i);
    }
  } else {
    agentGroups.forEach((g, i) => {
      if (isPartCandidate(g)) partIndices.add(i);
    });
  }

  // Ensure parts form one contiguous block (opening before, closing after).
  const partIdxList = [...partIndices].sort((a, b) => a - b);
  const firstPartIdx = partIdxList.length ? partIdxList[0] : agentGroups.length;
  const lastPartIdx = partIdxList.length ? partIdxList[partIdxList.length - 1] : -1;
  if (partIdxList.length) {
    partIndices = new Set(partIdxList);
  }

  const toBar = (s: CleanData['spans'][number], thin: boolean, denom: number, minPhase = 1): TxSpanBar => {
    const leftPct = clockPercent(s.start, scale);
    const rightPct = clockPercent(s.end, scale);
    const duration = s.end - s.start;
    return {
      slot: slotOf.get(s.category) ?? 0,
      thin,
      start: s.start,
      end: s.end,
      duration,
      leftPct,
      widthPct: round2(Math.max(0.4, rightPct - leftPct)),
      relPct: Math.round(36 + (Math.min(duration, denom) / Math.max(1, denom)) * 64),
      phase: phaseOf(s.start, minPhase),
    };
  };

  const makeStage = (g: (typeof agentGroups)[number], minPhase: number): TxStage => {
    const sorted = [...g.spans].sort((a, b) => a.start - b.start);
    const stageMax = Math.max(1, ...sorted.map((s) => s.end - s.start), 20);
    const bars = sorted.map((s) => toBar(s, laneByKey.get(s.lane)?.thin === true, stageMax, minPhase));
    const minS = Math.min(...sorted.map((s) => s.start));
    const maxE = Math.max(...sorted.map((s) => s.end));
    const usedCats = [...new Set(sorted.map((s) => s.category))].sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0));
    return {
      key: g.key,
      label: g.label,
      agents: g.lanes.filter((l) => g.spans.some((s) => s.lane === l.key)).length || g.lanes.length,
      turns: sorted.length,
      allReview: g.lanes.every((l) => l.thin),
      bars,
      rangeLabel: compactRange(minS, maxE),
      phase: Math.min(...bars.map((b) => b.phase)),
      makers: usedCats.map((k) => catLabel.get(k) ?? k),
    };
  };

  // Opening stages (monotonically nudged by 1 bucket when stages are sequential and start within the same bucket)
  const openRaw = agentGroups.slice(0, firstPartIdx);
  const openStages: TxStage[] = [];
  let prevOpenPhase = 0;
  for (const g of openRaw) {
    const stage = makeStage(g, Math.min(PHASE_MAX - 2, prevOpenPhase + 1));
    prevOpenPhase = stage.phase;
    openStages.push(stage);
  }

  // Parallel parts
  const partsHeading =
    (firstPartIdx < agentGroups.length && agentGroups[firstPartIdx]?.heading) ||
    (partIdxList.length > 1 ? `${partIdxList.length} Parts, Built Side by Side` : 'Built Side by Side');

  const partsMinPhase = Math.min(PHASE_MAX - 4, prevOpenPhase + 1);
  const parts: TxPart[] = [];
  for (const idx of partIdxList) {
    const g = agentGroups[idx];
    const reviewLanes = g.lanes.filter((l) => l.thin);
    const pickLane = g.lanes.find((l) => !l.thin && /\bpick\b/i.test(l.label)) ?? null;
    const rivalLanes = g.lanes.filter((l) => !l.thin && l !== pickLane);

    const spansOf = (laneKey: string) =>
      g.spans.filter((s) => s.lane === laneKey).sort((a, b) => a.start - b.start);

    const roundCount = Math.max(
      1,
      ...g.lanes.map((l) => spansOf(l.key).length)
    );

    const partDurationRef = Math.max(1, ...g.spans.map((s) => s.end - s.start), 25);
    const rounds: TxPartRound[] = [];
    let lastRoundEndPhase = partsMinPhase - 1;

    for (let r = 0; r < roundCount; r++) {
      const rivalSpans = rivalLanes
        .map((l) => spansOf(l.key)[r])
        .filter((s): s is CleanData['spans'][number] => Boolean(s));
      const pickSpan = pickLane ? spansOf(pickLane.key)[r] ?? null : null;
      const revSpans = reviewLanes
        .map((l) => spansOf(l.key)[r])
        .filter((s): s is CleanData['spans'][number] => Boolean(s));

      const rawRivalsStart = rivalSpans.length ? Math.min(...rivalSpans.map((s) => s.start)) : g.spans[0].start;
      const rivalsPhase = Math.min(PHASE_MAX - 3, Math.max(partsMinPhase, lastRoundEndPhase + 1, phaseOf(rawRivalsStart, partsMinPhase)));
      const rivals = rivalSpans.map((s) => ({ ...toBar(s, false, partDurationRef, rivalsPhase), phase: rivalsPhase }));

      const rawPickPhase = pickSpan ? phaseOf(pickSpan.start, rivalsPhase) : rivalsPhase;
      const pickPhase = pickSpan ? Math.min(PHASE_MAX - 2, Math.max(rivalsPhase + 1, rawPickPhase)) : rivalsPhase;
      const pick = pickSpan ? { ...toBar(pickSpan, false, partDurationRef, pickPhase), phase: pickPhase } : null;

      const rawRevStart = revSpans.length ? Math.min(...revSpans.map((s) => s.start)) : rawRivalsStart;
      const baseAfter = pick ? pickPhase : rivalsPhase;
      const reviewersPhase = Math.min(PHASE_MAX - 1, Math.max(baseAfter + 1, phaseOf(rawRevStart, baseAfter + 1)));
      const reviewers = revSpans.map((s) => ({ ...toBar(s, true, partDurationRef, reviewersPhase), phase: reviewersPhase }));

      lastRoundEndPhase = reviewersPhase;
      rounds.push({ round: r + 1, rivals, rivalsPhase, pick, pickPhase, reviewers, reviewersPhase });
    }

    const workCats = new Set(
      g.spans.filter((s) => !laneByKey.get(s.lane)?.thin).map((s) => s.category)
    );
    const revCats = new Set(
      g.spans.filter((s) => laneByKey.get(s.lane)?.thin).map((s) => s.category)
    );
    const crossCompany = workCats.size > 0 && revCats.size > 0 && [...workCats].every((c) => !revCats.has(c));

    const minS = Math.min(...g.spans.map((s) => s.start));
    const maxE = Math.max(...g.spans.map((s) => s.end));
    parts.push({
      key: g.key,
      label: g.label,
      agents: g.lanes.filter((l) => g.spans.some((s) => s.lane === l.key)).length,
      turns: g.spans.length,
      rangeLabel: compactRange(minS, maxE),
      rounds,
      crossCompany,
      builderMakers: [...workCats].sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0)).map((c) => catLabel.get(c) ?? c),
      reviewerMakers: [...revCats].sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0)).map((c) => catLabel.get(c) ?? c),
      phase: rounds[0]?.rivalsPhase ?? partsMinPhase,
    });
  }

  // Closing stages
  const closeRaw = lastPartIdx >= 0 ? agentGroups.slice(lastPartIdx + 1) : [];
  const closeStages: TxStage[] = [];
  let prevClosePhase = parts.length ? Math.max(...parts.map((p) => p.rounds.at(-1)?.reviewersPhase ?? partsMinPhase)) : prevOpenPhase;
  for (const g of closeRaw) {
    const rawMin = Math.min(...g.spans.map((s) => s.start));
    const nextPhase = Math.min(PHASE_MAX - 1, Math.max(prevClosePhase + 1, phaseOf(rawMin, 1)));
    const stage = makeStage(g, nextPhase);
    stage.phase = nextPhase;
    stage.bars = stage.bars.map((b) => ({ ...b, phase: nextPhase }));
    prevClosePhase = nextPhase;
    closeStages.push(stage);
  }

  // Human markers & longest quiet gap during active agent work
  const sortedMarkers = [...drawnMarkers].sort((a, b) => a.time - b.time);
  const promptMarker = sortedMarkers.find((m) => m.accent) ?? sortedMarkers[0] ?? null;
  const markers: TxMarker[] = sortedMarkers.map((m) => ({
    time: m.time,
    timeLabel: runClockLabel(m.time),
    pct: clockPercent(m.time, scale),
    accent: m.accent,
    label: m.label,
    phase: m.accent ? 0 : phaseOf(m.time, 1),
  }));

  let quietGap: TxQuietGap | null = null;
  if (sortedMarkers.length >= 2) {
    let best: { start: number; end: number; dur: number } | null = null;
    for (let i = 0; i < sortedMarkers.length - 1; i++) {
      const a = sortedMarkers[i].time;
      const b = sortedMarkers[i + 1].time;
      const dur = b - a;
      if (dur >= 60 && (!best || dur > best.dur)) {
        best = { start: a, end: b, dur };
      }
    }
    if (best) {
      const turnsDoneBeforeEnd = drawnSpans.filter((s) => s.end <= best.end).length;
      const leftPct = clockPercent(best.start, scale);
      const rightPct = clockPercent(best.end, scale);
      quietGap = {
        start: best.start,
        end: best.end,
        startLabel: runClockLabel(best.start),
        endLabel: runClockLabel(best.end),
        leftPct,
        widthPct: round2(Math.max(0, rightPct - leftPct)),
        durationLabel: formatDuration(best.dur),
        turnsDoneBeforeEnd,
      };
    }
  }

  // Real 51-lane micro-trace SVG bars (one row per agent lane, zero overlap, zero duplication)
  const traceBars: TxTraceBar[] = [];
  let row = 0;
  let y = 2;
  const PITCH = 2;
  agentGroups.forEach((g, idx) => {
    if (idx === firstPartIdx && firstPartIdx > 0) y += 2;
    if (lastPartIdx >= 0 && idx === lastPartIdx + 1) y += 2;
    for (const lane of g.lanes) {
      const own = g.spans.filter((s) => s.lane === lane.key).sort((a, b) => a.start - b.start);
      if (own.length === 0) continue;
      for (const s of own) {
        const x1 = (clockPercent(s.start, scale) / 100) * TRACE_WIDTH;
        const x2 = (clockPercent(s.end, scale) / 100) * TRACE_WIDTH;
        const h = lane.thin ? 0.95 : 1.45;
        const yOff = (PITCH - h) / 2;
        traceBars.push({
          row,
          x: round2(x1),
          y: round2(y + yOff),
          w: round2(Math.max(2.4, x2 - x1)),
          h,
          slot: slotOf.get(s.category) ?? 0,
          thin: lane.thin,
        });
      }
      row++;
      y += PITCH;
    }
  });
  const traceHeight = Math.max(16, Math.ceil(y + 2));

  // Group trace bars into one compact SVG path per maker slot (cuts 85 rect DOM nodes to <=5 paths)
  const pathBySlot = new Map<number, string[]>();
  for (const b of traceBars) {
    const cmds = pathBySlot.get(b.slot) ?? [];
    cmds.push(`M${b.x} ${b.y}h${b.w}v${b.h}H${b.x}Z`);
    pathBySlot.set(b.slot, cmds);
  }
  const tracePaths: TxTracePath[] = [...pathBySlot.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([slot, cmds]) => ({ slot, d: cmds.join('') }));

  // Milestones
  const milestones: TxMilestone[] = inRangeMilestones.map((m) => {
    const pct = clockPercent(m.time, scale);
    return {
      time: m.time,
      timeLabel: runClockLabel(m.time),
      label: m.label,
      pct,
      anchor: pct < 15 ? 'start' : pct > 72 ? 'end' : 'center',
      phase: m.time <= clockStart ? 0 : phaseOf(m.time, 1),
    };
  });
  const delivered =
    milestones.length > 0 && milestones[milestones.length - 1].time > clockStart
      ? milestones[milestones.length - 1]
      : null;

  // Clean clock axis ticks: exact start, even interior hours (skipping too-close hours), exact end
  const axisTicks: TxAxisTick[] = [
    { minutes: clockStart, label: runClockLabel(clockStart), pct: 0, minor: false, edge: 'start' },
  ];
  const hourSpan = totalSpan / 60;
  const hourStep = hourSpan <= 6 ? 1 : hourSpan <= 14 ? 2 : hourSpan <= 24 ? 4 : 6;
  const firstWholeHour = Math.ceil(clockStart / 60) * 60;
  // Align interior ticks on clean even hours when hourStep === 2
  const firstAligned =
    hourStep === 2 && Math.floor(firstWholeHour / 60) % 2 === 1 ? firstWholeHour + 60 : firstWholeHour;
  let interiorIndex = 0;
  for (let m = firstAligned; m < clockEnd; m += hourStep * 60) {
    const pct = clockPercent(m, scale);
    if (pct < 14 || pct > 86) continue;
    // Keep narrow-screen major ticks well clear of the edge clocks (1:49 AM / 12:58 PM).
    const nearEdge = pct < 26 || pct > 76;
    axisTicks.push({
      minutes: m,
      label: runClockLabel(m, true),
      pct,
      minor: nearEdge || interiorIndex % 2 === 0,
    });
    interiorIndex++;
  }
  axisTicks.push({ minutes: clockEnd, label: runClockLabel(clockEnd), pct: 100, minor: false, edge: 'end' });

  // Stepped odometer readout: 12 equal-interval steps from exact start to exact end
  const readout: Array<{ key: number; clock: string; done: number }> = [];
  for (let i = 0; i <= READOUT_STEPS; i++) {
    const minute = i === READOUT_STEPS ? clockEnd : Math.round(clockStart + (totalSpan * i) / READOUT_STEPS);
    const done = i === READOUT_STEPS ? drawnSpans.length : drawnSpans.filter((s) => s.end <= minute).length;
    readout.push({ key: i, clock: runClockLabel(minute), done });
  }

  // Maker summaries (exact agent counts & turn counts)
  const agentCountByCat = new Map<string, number>();
  const turnCountByCat = new Map<string, number>();
  for (const g of agentGroups) {
    for (const lane of g.lanes) {
      const own = g.spans.filter((s) => s.lane === lane.key);
      if (own.length === 0) continue;
      const primary = own[0].category;
      agentCountByCat.set(primary, (agentCountByCat.get(primary) ?? 0) + 1);
      for (const s of own) {
        turnCountByCat.set(s.category, (turnCountByCat.get(s.category) ?? 0) + 1);
      }
    }
  }
  const categories: TxCategorySummary[] = data.categories
    .map((c, slot) => ({
      key: c.key,
      label: c.label,
      slot,
      agents: agentCountByCat.get(c.key) ?? 0,
      turns: turnCountByCat.get(c.key) ?? 0,
    }))
    .filter((c) => c.turns > 0);

  // Abstracted Turning grammar expression (strictly derived, never copy-pastable)
  const stageToken = (s: TxStage): TxExprToken => ({
    text: s.agents > 1 ? `p(${s.agents} ${s.label.toLowerCase()})` : s.label.toLowerCase(),
    phase: s.phase,
  });

  const openTokens = openStages.map(stageToken);
  const closeTokens = closeStages.map(stageToken);

  let partsToken: TxExprToken | null = null;
  const partRounds = parts.length ? Math.max(...parts.map((p) => p.rounds.length)) : 0;
  if (parts.length > 0) {
    const rivalCounts = parts.map((p) => p.rounds[0]?.rivals.length ?? 0).filter((n) => n > 0);
    const minR = rivalCounts.length ? Math.min(...rivalCounts) : 0;
    const maxR = rivalCounts.length ? Math.max(...rivalCounts) : 0;
    const rivalStr = minR === maxR ? (minR > 1 ? `p(${minR} rivals)` : 'build') : `p(${minR}–${maxR} rivals)`;
    const hasPick = parts.some((p) => p.rounds.some((r) => Boolean(r.pick)));
    const revCounts = parts.map((p) => p.rounds[0]?.reviewers.length ?? 0).filter((n) => n > 0);
    const minRev = revCounts.length ? Math.min(...revCounts) : 0;
    const revStr = minRev > 1 ? `p(${minRev} review)` : minRev === 1 ? 'review' : '';
    const inner = [partRounds > 1 ? String(partRounds) : '', rivalStr, hasPick ? 'pick' : '', revStr]
      .filter(Boolean)
      .join(', ');
    const exprText = parts.length > 1 ? `p(${parts.length} parts × t(${inner}))` : `t(${inner})`;
    partsToken = { text: exprText, phase: Math.min(...parts.map((p) => p.phase)) };
  }

  const workTurns = drawnSpans.filter((s) => !laneByKey.get(s.lane)?.thin).length;
  const reviewTurns = drawnSpans.length - workTurns;

  return {
    start: clockStart,
    end: clockEnd,
    startLabel: runClockLabel(clockStart),
    endLabel: runClockLabel(clockEnd),
    durationLabel: formatDuration(clockEnd - clockStart),
    timeZone: data.timeZone,
    agentCount: row,
    turnCount: drawnSpans.length,
    workTurns,
    reviewTurns,
    makerCount: categories.length,
    triggerLabel: triggerGroup?.label || 'Prompt',
    promptTimeLabel: promptMarker ? runClockLabel(promptMarker.time) : runClockLabel(clockStart),
    openStages,
    partsHeading,
    parts,
    partRounds,
    allPartsCrossCompany: parts.length > 0 && parts.every((p) => p.crossCompany),
    closeStages,
    delivered,
    milestones,
    later: laterMilestones,
    markers,
    quietGap,
    traceBars,
    tracePaths,
    traceHeight,
    axisTicks,
    readout,
    categories,
    expression: {
      open: openTokens,
      parts: partsToken,
      close: closeTokens,
    },
    legacyCaption: isLegacyRunCaption(data.key, data.caption),
    first,
    last: lastActivity,
  };
}

export { runRangeLabel, maxSafeTraceWidth };
const maxSafeTraceWidth = TRACE_WIDTH;

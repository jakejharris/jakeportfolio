// Pure layout and validation for the run chart block: rows of timed bars on
// one clock, grouped, colored by category. The component draws what
// buildRunChart returns, and Studio validates with checkRunChart, so the
// editor refuses data the page could not draw. Nothing here throws on bad
// data: the page drops what it cannot place.

import type {
  TxDiagramData,
  TxMarkerTrackData,
  TxPartData,
  TxPipTuple,
  TxRoundRowData,
  TxStagePodData,
} from '@/app/types/run-figures';
import { clockPercent, evenSteps, formatClock, parseClock, type Check } from './post-figures';

export const RUN_LIMITS = {
  groups: 24,
  categories: 6,
  lanes: 80,
  spans: 400,
  markers: 60,
  milestones: 8,
} as const;

const DAY = 24 * 60;
const TICK_STEPS = [1, 2, 3, 4, 6, 12];

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// ---------------------------------------------------------------- clock

/**
 * Minutes after midnight of the run's first day for a "HH:MM" clock time.
 * A time earlier than the run's start is the next day, so a run can cross
 * midnight. Null when either is not a clock time.
 */
export function runMinutes(clock: unknown, start: number | null): number | null {
  const minutes = parseClock(clock);
  if (minutes === null || start === null) return null;
  return minutes < start ? minutes + DAY : minutes;
}

/** "2 AM" style label for a run minute, wrapping past midnight. */
export function runClockLabel(minutes: number, short = false) {
  return formatClock(((minutes % DAY) + DAY) % DAY, { short });
}

/** "3:10 to 3:38 AM", or "11:50 PM to 12:10 AM" across halves of the day. */
export function runRangeLabel(start: number, end: number) {
  const a = ((start % DAY) + DAY) % DAY;
  const b = ((end % DAY) + DAY) % DAY;
  const sameHalf = Math.floor(start / 720) === Math.floor(end / 720);
  return `${formatClock(a, { meridiem: !sameHalf })} to ${formatClock(b)}`;
}

// ------------------------------------------------------------- the axis

export interface RunTick {
  minutes: number;
  label: string;
  /** Hidden on narrow charts, which show every other tick. */
  minor: boolean;
  /** Keeps its AM or PM on the narrowest charts: the ends, and where the half of the day changes. */
  meridiem: boolean;
}

export interface RunWindow {
  /** Run minutes at the left edge, on a whole hour. */
  from: number;
  /** Run minutes at the right edge, on a whole hour. */
  to: number;
  /** Hours between ticks. */
  step: number;
  ticks: RunTick[];
}

/**
 * The clock axis: from the hour the run starts in to the hour after its last
 * moment (or `end`, when that is later), in a tick step that keeps the wide
 * axis to `maxTicks` labels. The step count is even past one, so the narrow
 * axis (every other tick) still ends on a tick.
 */
export function runWindow(start: number, last: number, end?: number | null, maxTicks = 13): RunWindow {
  const from = Math.floor(start / 60) * 60;
  let to = Math.ceil(Math.max(last, end ?? 0, start) / 60) * 60;
  if (to <= from) to = from + 60;
  const hours = (to - from) / 60;
  const even = (step: number) => evenSteps(hours, step);
  const step = TICK_STEPS.find((s) => even(s) + 1 <= maxTicks) ?? 24;
  const steps = even(step);
  to = from + steps * step * 60;
  const ticks: RunTick[] = [];
  const half = (minutes: number) => Math.floor((((minutes % DAY) + DAY) % DAY) / 720);
  let lastMajorHalf = -1;
  for (let i = 0; i <= steps; i++) {
    const minutes = from + i * step * 60;
    const minor = steps > 1 && i % 2 === 1;
    const meridiem = i === 0 || i === steps || (!minor && half(minutes) !== lastMajorHalf);
    if (!minor) lastMajorHalf = half(minutes);
    ticks.push({ minutes, label: runClockLabel(minutes, true), minor, meridiem });
  }
  return { from, to, step, ticks };
}

/** Percent along the axis, clamped, to two decimals (the timeline's own helper). */
export const runPercent: (minutes: number, window: Pick<RunWindow, 'from' | 'to'>) => number = clockPercent;

// ------------------------------------------------------------ the model

export interface RunBar {
  row: number;
  left: number;
  width: number;
  /** Palette slot, the category's place in the legend. */
  slot: number;
  thin: boolean;
}

export interface RunDot {
  row: number;
  left: number;
  accent: boolean;
}

export interface RunLaneSummary {
  label: string;
  thin: boolean;
  /** Category names of this row's spans, in legend order, without repeats. */
  categories: string[];
  spans: string[];
  markers: string[];
}

export interface RunGroupModel {
  key: string;
  label: string;
  heading?: string;
  rows: number;
  bars: RunBar[];
  dots: RunDot[];
  lanes: RunLaneSummary[];
}

export interface RunMilestoneModel {
  label: string;
  time: string;
  left: number;
  /** Labels in the right part of the chart end at their line. */
  anchor: 'start' | 'end';
}

export interface RunChartModel {
  window: RunWindow;
  groups: RunGroupModel[];
  categories: Array<{ label: string; slot: number }>;
  milestones: RunMilestoneModel[];
  /** Milestones after the axis ends, listed rather than drawn. */
  later: Array<{ label: string; time: string }>;
  /** One step per axis hour: its minute (unique even when a run passes a day and labels repeat), the clock and how many spans had ended by then. */
  readout: Array<{ minutes: number; label: string; done: number }>;
  total: number;
  hasThin: boolean;
  /** Run time of the first and last moments, for the summary. */
  first: number;
  last: number;
}

interface CleanData {
  start: number;
  groups: Array<{ key: string; label: string; heading?: string }>;
  categories: Array<{ key: string; label: string }>;
  lanes: Array<{ key: string; label: string; group: string; thin: boolean }>;
  spans: Array<{ lane: string; category: string; start: number; end: number }>;
  markers: Array<{ lane: string; time: number; accent: boolean; label: string }>;
  milestones: Array<{ label: string; time: number }>;
  end: number | null;
}

type Raw = Record<string, unknown> | null | undefined;

/** Unique keyed items with a label; later duplicates and blanks are dropped. */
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
  return { start, groups, categories, lanes, spans, markers, milestones, end: runMinutes(v.end, start) };
}

/**
 * Everything the chart draws, in percent of the axis, from block data of any
 * quality. Rows without a known group, spans without a known row or
 * category, and times that are not clock times are dropped. Null when
 * nothing is left to draw.
 */
export function buildRunChart(value: unknown, maxTicks = 13): RunChartModel | null {
  const data = clean(value);
  if (!data) return null;
  const { spans, markers } = data;
  if (spans.length === 0 && markers.length === 0) return null;

  const moments = [...spans.flatMap((s) => [s.start, s.end]), ...markers.map((m) => m.time)];
  const first = Math.min(...moments);
  const last = Math.max(...moments);
  const window = runWindow(data.start, last, data.end, maxTicks);
  const slotOf = new Map(data.categories.map((c, i) => [c.key, i]));
  const categoryLabel = new Map(data.categories.map((c) => [c.key, c.label]));

  const groups: RunGroupModel[] = [];
  for (const group of data.groups) {
    const lanes = data.lanes.filter((l) => l.group === group.key);
    if (lanes.length === 0) continue;
    const model: RunGroupModel = { ...group, rows: lanes.length, bars: [], dots: [], lanes: [] };
    lanes.forEach((lane, row) => {
      const own = spans.filter((s) => s.lane === lane.key).sort((a, b) => a.start - b.start);
      const dots = markers.filter((m) => m.lane === lane.key).sort((a, b) => a.time - b.time);
      for (const span of own) {
        const left = runPercent(span.start, window);
        model.bars.push({
          row,
          left,
          width: Math.round((runPercent(span.end, window) - left) * 100) / 100,
          slot: slotOf.get(span.category) ?? 0,
          thin: lane.thin,
        });
      }
      for (const dot of dots) model.dots.push({ row, left: runPercent(dot.time, window), accent: dot.accent });
      const used = [...new Set(own.map((s) => s.category))].sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0));
      model.lanes.push({
        label: lane.label,
        thin: lane.thin,
        categories: used.map((key) => categoryLabel.get(key) ?? key),
        spans: own.map((s) => runRangeLabel(s.start, s.end)),
        markers: dots.map((d) => (d.label ? `${runClockLabel(d.time)} (${d.label})` : runClockLabel(d.time))),
      });
    });
    groups.push(model);
  }
  if (groups.length === 0) return null;

  const milestones: RunMilestoneModel[] = [];
  const later: RunChartModel['later'] = [];
  for (const m of [...data.milestones].sort((a, b) => a.time - b.time)) {
    if (m.time > window.to) {
      later.push({ label: m.label, time: runClockLabel(m.time) });
      continue;
    }
    const left = runPercent(m.time, window);
    milestones.push({ label: m.label, time: runClockLabel(m.time), left, anchor: left > 60 ? 'end' : 'start' });
  }

  const drawn = groups.reduce((n, g) => n + g.bars.length, 0);
  const shownLanes = new Set(data.lanes.filter((l) => groups.some((g) => g.key === l.group)).map((l) => l.key));
  const ends = spans.filter((s) => shownLanes.has(s.lane)).map((s) => s.end);
  const readout = [];
  for (let m = window.from; m <= window.to; m += 60) {
    readout.push({ minutes: m, label: runClockLabel(m, true), done: ends.filter((end) => end <= m).length });
  }

  return {
    window,
    groups,
    categories: data.categories.map((c, slot) => ({ label: c.label, slot })),
    milestones,
    later,
    readout,
    total: drawn,
    hasThin: groups.some((g) => g.lanes.some((l) => l.thin)),
    first,
    last,
  };
}

// ------------------------------------------------------ t(x) flow topology

export const SUNDAY_RUN_BLOCK_KEY = 'cb196379931f';

export const TX_WAVE_STEPS = 12;

export const LEGACY_RUN_CHART_CAPTIONS: readonly string[] = [
  'Each row is one agent from the plan, and each bar is one of its turns, drawn at its real start and finish and colored by the company that made the model. Inside each part, builders and reviewers are different colors, and review turns are drawn thin. The top row is me: the large dot is the prompt, and the small dots are every other message I sent before delivery.',
  'Each row is one agent from the plan, and each bar is one of its turns, drawn at its real start and finish and colored by the company that made the model. Inside each part, builders and reviewers are different colors. The top row is me: the gold dot is the prompt, and the white dots are every other message I sent before delivery.',
];

export const TX_SUNDAY_CAPTION =
  'One written Turning plan unfolded into 51 agents and 85 turns across four companies and an open model at home. Six parts built side by side ran two rounds of blind rivals, one pick and cross-company reviews before assembly, six final reviews and fixes.';

/** Tested single source of truth for Sunday-only prose facts not carried as schema fields. */
export const TX_SUNDAY_FACTS = {
  planOrigin: 'about a page',
  grammarHint: 't() in order · p() in parallel',
  finalBadge: 'All 6: Ship (24 Fix Orders)',
  finalShortBadge: '24 Fix Orders',
  outcomeTitle: '12:58 PM · USpassage Handed Over, Working and Tested',
  outcomeMeta: '869 unit + 164 browser tests',
  srOrigin:
    'Started from one written Turning plan (about a page) sent at 1:49 AM across four companies and an open model at home.',
  srVerdict:
    'All six final reviewers returned ship after fixes, producing 24 ordered fix rulings.',
  srOutcome:
    'Delivered USpassage at 12:58 PM, working and tested, with 869 unit and 164 browser tests passing.',
} as const;

export interface TxTurn {
  slot: number;
  category: string;
  phase: number;
  start: number;
  end: number;
  range: string;
}

export interface TxLane {
  key: string;
  label: string;
  thin: boolean;
  turns: TxTurn[];
  categories: string[];
  markers: string[];
}

export interface TxStageGroup {
  key: string;
  label: string;
  heading?: string;
  agents: number;
  turns: number;
  rounds: number;
  phase: number;
  start: number;
  end: number;
  rangeLabel: string;
  builders: TxLane[];
  pick: TxLane | null;
  reviewers: TxLane[];
  lanes: TxLane[];
  markers: string[];
  crossCompany: boolean;
}

export interface TxQuietGap {
  startMinute: number;
  endMinute: number;
  left: number;
  width: number;
  durationLabel: string;
  rangeLabel: string;
  doneByEnd: number;
  endLabel: string;
}

export interface TxHumanTrack {
  label: string;
  dots: Array<{ minute: number; left: number; accent: boolean; timeLabel: string; label?: string }>;
  quiet: TxQuietGap | null;
}

export interface TxCategoryCount {
  key: string;
  label: string;
  slot: number;
  agents: number;
  turns: number;
}

export interface TxReadoutStep {
  step: number;
  minutes: number;
  label: string;
  done: number;
}

export interface TxFlowModel {
  isSundayRun: boolean;
  caption: string;
  agents: number;
  total: number;
  hasThin: boolean;
  first: number;
  last: number;
  deliveredMinutes: number;
  deliveredLabel: string;
  durationLabel: string;
  human: TxHumanTrack | null;
  tracks: TxHumanTrack[];
  preStages: TxStageGroup[];
  crucibleHeading?: string;
  parts: TxStageGroup[];
  postStages: TxStageGroup[];
  categories: TxCategoryCount[];
  milestones: RunMilestoneModel[];
  later: Array<{ label: string; time: string }>;
  steps: TxReadoutStep[];
  outcomeWave: number;
}

function formatDuration(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function compactClockRange(start: number, end: number, keepMeridiem = true): string {
  const a = ((start % DAY) + DAY) % DAY;
  const b = ((end % DAY) + DAY) % DAY;
  const fmt = (m: number, mer: boolean) => {
    const h24 = Math.floor(m / 60) % 24;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = String(m % 60).padStart(2, '0');
    return mer ? `${h12}:${mm} ${h24 < 12 ? 'AM' : 'PM'}` : `${h12}:${mm}`;
  };
  const sameHalf = Math.floor(start / 720) === Math.floor(end / 720);
  return `${fmt(a, keepMeridiem && !sameHalf)}–${fmt(b, keepMeridiem)}`;
}

/**
 * Build 12 monotonic clock checkpoints in `(first .. endMoment]` from stage
 * ends, quiet-window end, and parallel-part completion quantiles so every
 * step's `done` count equals `count(span.end <= step.minutes) === count(span.phase < step)`.
 */
function buildCheckpoints(
  first: number,
  lastSpanEnd: number,
  endMoment: number,
  preStages: TxStageGroup[],
  parts: TxStageGroup[],
  postStages: TxStageGroup[],
  quietEnd: number | null
): number[] {
  const totalWaves = TX_WAVE_STEPS;
  const hasSeparateDelivery = endMoment > lastSpanEnd;
  const spanSlots = hasSeparateDelivery ? totalWaves - 1 : totalWaves;

  // Gather natural structural completion anchors strictly within (first .. lastSpanEnd].
  const anchors: number[] = [];
  let prevPre = first;
  for (let i = 0; i < preStages.length; i++) {
    const g = preStages[i];
    const next = preStages[i + 1];
    // Merge adjacent pre-stages that finish within 20 minutes into the later gate (e.g. Design + Pick -> 03:01).
    if (next && next.end - g.end <= 20) continue;
    if (g.end > prevPre && g.end <= lastSpanEnd) {
      anchors.push(g.end);
      prevPre = g.end;
    }
  }
  if (quietEnd !== null && quietEnd > first && quietEnd <= lastSpanEnd) {
    anchors.push(quietEnd);
  }
  for (const g of postStages) {
    if (g.end > first && g.end <= lastSpanEnd) anchors.push(g.end);
  }
  anchors.push(lastSpanEnd);

  const uniqueAnchors = [...new Set(anchors)].sort((a, b) => a - b).slice(-spanSlots);
  const needed = Math.max(0, spanSlots - uniqueAnchors.length);

  if (needed > 0) {
    const partEnds = parts
      .flatMap((p) => p.lanes.flatMap((l) => l.turns.map((t) => t.end)))
      .filter((e) => e > first && (quietEnd === null || e < quietEnd))
      .sort((a, b) => a - b);

    const extras: number[] = [];
    if (partEnds.length >= needed) {
      for (let i = 0; i < needed; i++) {
        const idx = Math.min(partEnds.length - 1, Math.floor(((i + 1) * partEnds.length) / (needed + 1)));
        extras.push(partEnds[idx]);
      }
    } else {
      const span = Math.max(1, lastSpanEnd - first);
      for (let i = 0; i < needed; i++) {
        extras.push(Math.round(first + ((i + 1) * span) / (needed + 1)));
      }
    }
    const merged = [...uniqueAnchors, ...extras].sort((a, b) => a - b);
    while (merged.length < spanSlots) merged.push(lastSpanEnd);
    const result = merged.slice(0, spanSlots);
    if (hasSeparateDelivery) result.push(endMoment);
    return result;
  }

  const result = uniqueAnchors.slice(0, spanSlots);
  while (result.length < spanSlots) result.push(lastSpanEnd);
  if (hasSeparateDelivery) result.push(endMoment);
  return result;
}

/**
 * Staged expansion-tournament-convergence topology from a `runChart` block.
 * Every agent, turn, maker slot, quiet-stretch turn count, and wave phase
 * comes directly from the block's validated lanes, spans, markers, and milestones.
 */
export function buildTxFlow(value: unknown): TxFlowModel | null {
  const data = clean(value);
  const base = buildRunChart(value);
  if (!data || !base) return null;

  const rawObj = value as Record<string, unknown>;
  const rawCaption = text(rawObj.caption);
  const isSundayRun = text(rawObj._key) === SUNDAY_RUN_BLOCK_KEY;
  const slotOf = new Map(data.categories.map((c, i) => [c.key, i]));
  const categoryLabel = new Map(data.categories.map((c) => [c.key, c.label]));

  const inWindowMilestones = data.milestones.filter((m) => m.time <= base.window.to);
  const deliveredMilestone = inWindowMilestones.at(-1) ?? null;
  const endMoment = Math.max(base.last, deliveredMilestone?.time ?? base.last);
  const validLaneSet = new Set(data.lanes.map((l) => l.key));
  const validSpans = data.spans.filter((s) => validLaneSet.has(s.lane));
  const lastSpanEnd = validSpans.length > 0 ? Math.max(...validSpans.map((s) => s.end)) : endMoment;

  const tracks: TxHumanTrack[] = [];
  const activeGroups: TxStageGroup[] = [];
  const agentCounts = new Map<string, number>();
  const turnCounts = new Map<string, number>();

  for (const group of data.groups) {
    const groupLanes = data.lanes.filter((l) => l.group === group.key);
    if (groupLanes.length === 0) continue;
    const groupSpans = data.spans.filter((s) => groupLanes.some((l) => l.key === s.lane));
    const groupDots = data.markers
      .filter((m) => groupLanes.some((l) => l.key === m.lane))
      .sort((a, b) => a.time - b.time);

    if (groupSpans.length === 0 && groupDots.length > 0) {
      const dots = groupDots.map((d) => ({
        minute: d.time,
        left: runPercent(d.time, { from: base.first, to: endMoment }),
        accent: d.accent,
        timeLabel: runClockLabel(d.time),
        label: d.label || undefined,
      }));
      let quiet: TxQuietGap | null = null;
      let widest = 0;
      for (let i = 0; i < groupDots.length - 1; i++) {
        const gap = groupDots[i + 1].time - groupDots[i].time;
        if (gap > widest && gap >= 120) {
          widest = gap;
          const a = groupDots[i].time;
          const b = groupDots[i + 1].time;
          const left = runPercent(a, { from: base.first, to: endMoment });
          const right = runPercent(b, { from: base.first, to: endMoment });
          const doneByEnd = validSpans.filter((s) => s.end <= b).length;
          quiet = {
            startMinute: a,
            endMinute: b,
            left,
            width: Math.round((right - left) * 100) / 100,
            durationLabel: formatDuration(b - a),
            rangeLabel: runRangeLabel(a, b),
            doneByEnd,
            endLabel: runClockLabel(b),
          };
        }
      }
      tracks.push({ label: group.label, dots, quiet });
      continue;
    }

    if (groupSpans.length === 0) continue;

    const txLanes: TxLane[] = [];
    const stageMarkers: string[] = [];
    for (const lane of groupLanes) {
      const laneDots = data.markers
        .filter((m) => m.lane === lane.key)
        .sort((a, b) => a.time - b.time)
        .map((d) => (d.label ? `${runClockLabel(d.time)} (${d.label})` : runClockLabel(d.time)));
      stageMarkers.push(...laneDots);

      const own = data.spans.filter((s) => s.lane === lane.key).sort((a, b) => a.start - b.start);
      if (own.length === 0) continue;
      const turns: TxTurn[] = own.map((s) => {
        turnCounts.set(s.category, (turnCounts.get(s.category) ?? 0) + 1);
        return {
          slot: slotOf.get(s.category) ?? 0,
          category: categoryLabel.get(s.category) ?? s.category,
          phase: 0, // populated from unified end-based checkpoints below
          start: s.start,
          end: s.end,
          range: runRangeLabel(s.start, s.end),
        };
      });
      const usedKeys = [...new Set(own.map((s) => s.category))].sort(
        (a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0)
      );
      for (const ck of usedKeys) {
        agentCounts.set(ck, (agentCounts.get(ck) ?? 0) + 1);
      }
      txLanes.push({
        key: lane.key,
        label: lane.label,
        thin: lane.thin,
        turns,
        categories: usedKeys.map((ck) => categoryLabel.get(ck) ?? ck),
        markers: laneDots,
      });
    }
    if (txLanes.length === 0) continue;

    const reviewers = txLanes.filter((l) => l.thin);
    const nonThin = txLanes.filter((l) => !l.thin);
    const pickIdx = txLanes.length > 1 ? nonThin.findIndex((l) => l.label.toLowerCase() === 'pick') : -1;
    const pick = pickIdx >= 0 ? nonThin[pickIdx] : null;
    const builders = nonThin.filter((_, idx) => idx !== pickIdx);
    const rounds = Math.max(...txLanes.map((l) => l.turns.length));
    const allTurns = txLanes.flatMap((l) => l.turns);
    const start = Math.min(...allTurns.map((t) => t.start));
    const end = Math.max(...allTurns.map((t) => t.end));

    const builderSlots = new Set(builders.flatMap((b) => b.turns.map((t) => t.slot)));
    const reviewerSlots = new Set(reviewers.flatMap((r) => r.turns.map((t) => t.slot)));
    const crossCompany =
      builders.length > 0 &&
      reviewers.length > 0 &&
      [...reviewerSlots].every((slot) => !builderSlots.has(slot));

    activeGroups.push({
      key: group.key,
      label: group.label,
      heading: group.heading,
      agents: txLanes.length,
      turns: allTurns.length,
      rounds,
      phase: 0,
      start,
      end,
      rangeLabel: runRangeLabel(start, end),
      builders,
      pick,
      reviewers,
      lanes: txLanes,
      markers: stageMarkers,
      crossCompany,
    });
  }

  const human = tracks[0] ?? null;
  if (activeGroups.length === 0 && tracks.length === 0) return null;

  const headIdx = activeGroups.findIndex((g) => Boolean(g.heading));
  let preStages: TxStageGroup[] = [];
  let parts: TxStageGroup[] = [];
  let postStages: TxStageGroup[] = [];
  let crucibleHeading: string | undefined;

  if (headIdx < 0) {
    preStages = activeGroups;
  } else {
    preStages = activeGroups.slice(0, headIdx);
    crucibleHeading = activeGroups[headIdx].heading;
    const firstHead = activeGroups[headIdx];
    const isTournament = (g: TxStageGroup) =>
      g.rounds > 1 || (g.builders.length > 0 && g.reviewers.length > 0);
    if (isTournament(firstHead)) {
      let idx = headIdx;
      while (idx < activeGroups.length && isTournament(activeGroups[idx])) {
        parts.push(activeGroups[idx]);
        idx++;
      }
      postStages = activeGroups.slice(idx);
    } else {
      parts = activeGroups.slice(headIdx);
    }
  }

  // Assign every turn's wave phase from unified completion checkpoints so lit pips === ended turns at every step.
  const checkpoints = buildCheckpoints(
    base.first,
    lastSpanEnd,
    endMoment,
    preStages,
    parts,
    postStages,
    human?.quiet?.endMinute ?? null
  );
  const allTurns = activeGroups.flatMap((g) => g.lanes.flatMap((l) => l.turns));
  for (const turn of allTurns) {
    const idx = checkpoints.findIndex((m) => m >= turn.end);
    turn.phase = idx >= 0 ? idx : checkpoints.length - 1;
  }
  for (const group of activeGroups) {
    const gTurns = group.lanes.flatMap((l) => l.turns);
    group.phase = Math.max(...gTurns.map((t) => t.phase));
  }

  const steps: TxReadoutStep[] = [
    {
      step: 0,
      minutes: base.first,
      label: runClockLabel(base.first),
      done: allTurns.filter((t) => t.end <= base.first).length,
    },
    ...checkpoints.map((minute, i) => ({
      step: i + 1,
      minutes: minute,
      label: runClockLabel(minute),
      done: allTurns.filter((t) => t.end <= minute).length,
    })),
  ];

  const caption =
    isSundayRun && LEGACY_RUN_CHART_CAPTIONS.includes(rawCaption)
      ? TX_SUNDAY_CAPTION
      : rawCaption;

  const agents = activeGroups.reduce((sum, g) => sum + g.agents, 0);
  const outcomeWave = checkpoints.length - 1;

  return {
    isSundayRun,
    caption,
    agents,
    total: base.total,
    hasThin: base.hasThin,
    first: base.first,
    last: base.last,
    deliveredMinutes: endMoment,
    deliveredLabel: deliveredMilestone
      ? `${runClockLabel(deliveredMilestone.time)} · ${deliveredMilestone.label}`
      : runClockLabel(endMoment),
    durationLabel: formatDuration(endMoment - base.first),
    human,
    tracks,
    preStages,
    crucibleHeading,
    parts,
    postStages,
    categories: data.categories.map((c, slot) => ({
      key: c.key,
      label: c.label,
      slot,
      agents: agentCounts.get(c.key) ?? 0,
      turns: turnCounts.get(c.key) ?? 0,
    })),
    milestones: base.milestones,
    later: base.later,
    steps,
    outcomeWave,
  };
}

function pipTuple(turn: TxTurn, review: boolean): TxPipTuple {
  return [turn.slot, turn.phase, review ? 1 : 0];
}

/**
 * Pack a `TxFlowModel` into a compact (~1.3 KB) serializable structure for the
 * client `TxDiagram` leaf so React Flight avoids duplicating 400+ DOM elements.
 */
export function toTxDiagramData(
  flow: TxFlowModel,
  opts: {
    countLabel?: string;
    fullLabel?: string;
    thinLabel?: string;
    legendTitle?: string;
    timeZone?: string;
  } = {}
): TxDiagramData {
  const countLabel = opts.countLabel || 'Turns Done';
  const fullLabel = opts.fullLabel || 'Work';
  const thinLabel = opts.thinLabel || 'Review';
  const firstCode = flow.milestones.find((m) => /first code/i.test(m.label));
  const previewMark = flow.milestones.find((m) => /preview/i.test(m.label));

  const tracks: TxMarkerTrackData[] = flow.tracks.map((tr) => ({
    label: tr.label,
    dots: tr.dots.map((d) => {
      let wave: number | undefined;
      if (d.accent) wave = 0;
      else {
        const idx = flow.steps.findIndex((s) => s.minutes >= d.minute);
        wave = idx > 0 ? idx - 1 : 0;
      }
      return {
        left: d.left,
        accent: d.accent || undefined,
        wave,
        text: d.label ? `${d.timeLabel} (${d.label})` : d.timeLabel,
      };
    }),
    quiet: tr.quiet
      ? {
          left: tr.quiet.left,
          width: tr.quiet.width,
          label: `${tr.quiet.durationLabel} quiet · ${tr.quiet.doneByEnd}/${flow.total}`,
        }
      : undefined,
  }));

  const toPod = (stage: TxStageGroup, isPost: boolean): TxStagePodData => {
    const pips: TxPipTuple[] = stage.lanes.flatMap((l) =>
      l.turns.map((t) => pipTuple(t, l.thin))
    );
    let foot = compactClockRange(stage.start, stage.end, true);
    let shortFoot = compactClockRange(stage.start, stage.end, false);
    let footWave: number | undefined;
    if (!isPost && stage.key === 'pick' && firstCode) {
      foot = `${firstCode.time} ${firstCode.label}`;
      shortFoot = `${firstCode.time.replace(/\s*[AP]M$/i, '')} ${firstCode.label}`;
      footWave = stage.phase;
    } else if (isPost && stage.key === 'assemble' && previewMark) {
      foot = `${previewMark.time} Preview`;
      shortFoot = `${previewMark.time.replace(/\s*[AP]M$/i, '')} Preview`;
      footWave = stage.phase;
    } else if (isPost && stage.key === 'final' && flow.isSundayRun) {
      foot = TX_SUNDAY_FACTS.finalBadge;
      shortFoot = TX_SUNDAY_FACTS.finalShortBadge;
      footWave = stage.phase;
    }
    return {
      key: stage.key,
      label: stage.label,
      shortLabel: stage.label === 'Final Reviews' ? '6 Reviews' : undefined,
      countTag:
        stage.agents > 1
          ? flow.isSundayRun
            ? `p(${stage.agents})`
            : String(stage.agents)
          : undefined,
      pips,
      foot,
      shortFoot,
      footWave,
      marks: stage.markers.length > 0 ? stage.markers : undefined,
    };
  };

  const parts: TxPartData[] = flow.parts.map((part) => {
    const tournament = part.builders.length > 0 && (part.pick !== null || part.reviewers.length > 0);
    const rows: TxRoundRowData[] = [];
    if (tournament) {
      for (let r = 0; r < part.rounds; r++) {
        rows.push({
          round: r + 1,
          builders: part.builders
            .map((l) => l.turns[r])
            .filter((t): t is TxTurn => Boolean(t))
            .map((t) => pipTuple(t, false)),
          pick: part.pick?.turns[r] ? pipTuple(part.pick.turns[r], false) : null,
          reviewers: part.reviewers
            .map((l) => l.turns[r])
            .filter((t): t is TxTurn => Boolean(t))
            .map((t) => pipTuple(t, true)),
        });
      }
    }
    return {
      key: part.key,
      label: part.label,
      turns: part.turns,
      rounds: part.rounds,
      range: compactClockRange(part.start, part.end, true),
      crossCompany: part.crossCompany,
      rows,
      flat: tournament
        ? undefined
        : part.lanes.flatMap((l) => l.turns.map((t) => pipTuple(t, l.thin))),
      marks: part.markers.length > 0 ? part.markers : undefined,
    };
  });

  // Build accurate Crucible sub-caption strictly from what holds in `flow.parts`.
  let crucibleSub: string | undefined;
  if (flow.parts.some((p) => p.builders.length > 0 && (p.pick !== null || p.reviewers.length > 0))) {
    const hasPick = flow.parts.some((p) => p.pick !== null);
    const allCross = flow.parts.every((p) => p.crossCompany);
    const multiRound = flow.parts.some((p) => p.rounds > 1);
    const leftWord = flow.isSundayRun ? 'Rivals' : fullLabel;
    const reviewWord = allCross ? `Cross-Co ${thinLabel}s` : `${thinLabel}s`;
    const chain = [leftWord, ...(hasPick ? ['Pick'] : []), reviewWord].join(' ▸ ');
    crucibleSub = multiRound ? `R1 → R2 · ${chain}` : chain;
  }

  const crucibleTotals =
    flow.parts.length > 0
      ? `${flow.parts.reduce((s, p) => s + p.agents, 0)} agents · ${flow.parts.reduce((s, p) => s + p.turns, 0)} turns`
      : undefined;

  const marks = [
    ...flow.milestones.map((m) => `${m.time} ${m.label}`),
    ...flow.later.map((m) => `${m.time} ${m.label}`),
  ];
  const srSummary: string[] = [
    `${flow.agents} agents and ${flow.total} turns, from ${runClockLabel(flow.first)} to ${runClockLabel(flow.deliveredMinutes)} (${flow.durationLabel})${opts.timeZone ? `, ${opts.timeZone}` : ''}.`,
  ];
  if (flow.isSundayRun) {
    srSummary.push(TX_SUNDAY_FACTS.srOrigin);
  }
  if (marks.length > 0) {
    srSummary.push(`Milestones: ${marks.join('; ')}.`);
  }
  for (const tr of flow.tracks) {
    const dotList = tr.dots
      .map((d) => (d.label ? `${d.timeLabel} (${d.label})` : d.timeLabel))
      .join(', ');
    const quietText = tr.quiet
      ? `. Quiet from ${tr.quiet.rangeLabel} (${tr.quiet.durationLabel}), with ${tr.quiet.doneByEnd} of ${flow.total} turns finished by ${tr.quiet.endLabel}.`
      : '.';
    srSummary.push(`${tr.label}: ${dotList}${quietText}`);
  }
  if (flow.categories.length > 0) {
    srSummary.push(
      `Categories: ${flow.categories.map((c) => `${c.label} (${c.agents} agents, ${c.turns} turns)`).join('; ')}.`
    );
  }
  if (flow.isSundayRun) {
    srSummary.push(`${TX_SUNDAY_FACTS.srVerdict} ${TX_SUNDAY_FACTS.srOutcome}`);
  }

  const srStages = [...flow.preStages, ...flow.parts, ...flow.postStages].map((g) => {
    const makers = [...new Set(g.lanes.flatMap((l) => l.categories))].join(', ');
    const markNote = g.markers.length > 0 ? `; marks at ${g.markers.join(', ')}` : '';
    const detail =
      g.builders.length > 0 && g.reviewers.length > 0
        ? `${g.builders.length} ${flow.isSundayRun ? 'rival builders' : 'builders'}, ${g.pick ? '1 pick, ' : ''}${g.reviewers.length} ${thinLabel.toLowerCase()}s${g.crossCompany ? ' from different companies' : ''}${g.rounds > 1 ? `, ${g.rounds} rounds` : ''}`
        : `${g.agents} ${g.agents === 1 ? 'agent' : 'agents'}, ${g.turns} ${g.turns === 1 ? 'turn' : 'turns'}`;
    return `${g.heading ? `${g.heading}. ` : ''}${g.label}: ${detail} (${makers}; ${g.rangeLabel}${markNote}).`;
  });

  return {
    sunday: flow.isSundayRun,
    agents: flow.agents,
    total: flow.total,
    duration: flow.durationLabel,
    countLabel,
    fullLabel,
    thinLabel,
    legendTitle: opts.legendTitle || undefined,
    timeZone: opts.timeZone || undefined,
    steps: flow.steps.map((s) => [s.label, s.done]),
    playheadStops: flow.isSundayRun || undefined,
    tracks,
    pre: flow.preStages.map((s) => toPod(s, false)),
    crucibleHeading: flow.crucibleHeading,
    crucibleSub,
    crucibleTotals,
    parts,
    post: flow.postStages.map((s) => toPod(s, true)),
    outcomeTitle: flow.isSundayRun ? TX_SUNDAY_FACTS.outcomeTitle : flow.deliveredLabel,
    outcomeWave: flow.outcomeWave,
    outcomeMeta: flow.isSundayRun ? TX_SUNDAY_FACTS.outcomeMeta : undefined,
    later: flow.later.map((m) => [m.time, m.label]),
    categories: flow.categories.map((c) => ({
      label: c.label,
      shortLabel: /open model/i.test(c.label) ? 'Open (at home)' : undefined,
      slot: c.slot,
      agents: c.agents,
    })),
    hasThin: flow.hasThin,
    srSummary,
    srStages,
  };
}

// ----------------------------------------------------------- validation

/**
 * The first problem in a run chart's data, or true. Studio shows the
 * message on the block; the page draws what it can either way.
 */
export function checkRunChart(value: unknown): Check {
  if (!value || typeof value !== 'object') return true;
  const v = value as Record<string, unknown>;
  const start = parseClock(v.start);
  if (start === null) return 'Start must be a 24-hour time like 01:49.';

  // Required names can still be only spaces in Studio; the page drops those items, so refuse them here.
  const keys = (name: string, items: Raw[]) => {
    const seen = new Set<string>();
    for (const [i, item] of items.entries()) {
      const key = text(item?.key);
      if (!key) return `${name} ${i + 1} needs a key.`;
      if (seen.has(key)) return `${name} key "${key}" is used twice.`;
      if (!text(item?.label)) return `${name} "${key}" needs a name.`;
      seen.add(key);
    }
    return seen;
  };
  const groups = keys('Group', list<Raw>(v.groups));
  if (typeof groups === 'string') return groups;
  const categories = keys('Category', list<Raw>(v.categories));
  if (typeof categories === 'string') return categories;
  const lanes = keys('Row', list<Raw>(v.lanes));
  if (typeof lanes === 'string') return lanes;

  for (const lane of list<Raw>(v.lanes)) {
    if (!groups.has(text(lane?.group))) return `Row "${text(lane?.key)}" names group "${text(lane?.group)}", which is not in Groups.`;
  }
  for (const group of groups) {
    if (!list<Raw>(v.lanes).some((lane) => text(lane?.group) === group)) return `Group "${group}" has no rows.`;
  }

  const endAxis = v.end ? runMinutes(v.end, start) : null;
  if (v.end && endAxis === null) return 'End must be a 24-hour time like 13:30, or empty.';
  const timeProblem = (what: string, minutes: number | null) => {
    if (minutes === null) return `${what}: use a 24-hour time like 07:30.`;
    if (endAxis !== null && minutes > endAxis) return `${what} is after the chart's end.`;
    return null;
  };

  for (const [i, span] of list<Raw>(v.spans).entries()) {
    const name = `Span ${i + 1}`;
    if (!lanes.has(text(span?.lane))) return `${name} names row "${text(span?.lane)}", which is not in Rows.`;
    if (!categories.has(text(span?.category))) return `${name} names category "${text(span?.category)}", which is not in Categories.`;
    const a = runMinutes(span?.start, start);
    const b = runMinutes(span?.end, start);
    const problem = timeProblem(`${name} start`, a) ?? timeProblem(`${name} end`, b);
    if (problem) return problem;
    if (b! <= a!) return `${name} must end after it starts. Times before the run's start count as the next day.`;
  }
  for (const [i, marker] of list<Raw>(v.markers).entries()) {
    const name = `Marker ${i + 1}`;
    if (!lanes.has(text(marker?.lane))) return `${name} names row "${text(marker?.lane)}", which is not in Rows.`;
    const problem = timeProblem(name, runMinutes(marker?.time, start));
    if (problem) return problem;
  }
  for (const [i, milestone] of list<Raw>(v.milestones).entries()) {
    if (!text(milestone?.label)) return `Milestone ${i + 1} needs a name.`;
    if (runMinutes(milestone?.time, start) === null) return `Milestone ${i + 1}: use a 24-hour time like 07:30.`;
  }
  if (list(v.spans).length === 0 && list(v.markers).length === 0) return 'Add at least one span or marker.';
  return true;
}

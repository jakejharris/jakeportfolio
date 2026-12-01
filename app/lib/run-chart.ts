// Pure layout and validation for the run chart block: rows of timed bars on
// one clock, grouped, colored by category. The component draws what
// buildRunChart returns, and Studio validates with checkRunChart, so the
// editor refuses data the page could not draw. Nothing here throws on bad
// data: the page drops what it cannot place.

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

export const TX_WAVE_STEPS = 15;

export const LEGACY_RUN_CHART_CAPTION_PREFIX =
  'Each row is one agent from the plan, and each bar is one of its turns';

export const TX_SUNDAY_CAPTION =
  "One Turning plan expanding into 51 agents and 85 turns across five model makers, drawn from the run's real timestamps. Inside each of the six parts, blind rival builders converge on one pick before two reviewers from other companies check the work across two rounds, then assemble for six final reviews and fixes.";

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
  crossCompany: boolean;
}

export interface TxQuietGap {
  left: number;
  width: number;
  rangeLabel: string;
  doneByEnd: number;
  endLabel: string;
}

export interface TxHumanTrack {
  label: string;
  dots: Array<{ left: number; accent: boolean; timeLabel: string; label?: string }>;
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
  preStages: TxStageGroup[];
  crucibleHeading?: string;
  parts: TxStageGroup[];
  postStages: TxStageGroup[];
  categories: TxCategoryCount[];
  milestones: RunMilestoneModel[];
  later: Array<{ label: string; time: string }>;
  steps: TxReadoutStep[];
}

function formatDuration(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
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
  const slotOf = new Map(data.categories.map((c, i) => [c.key, i]));
  const categoryLabel = new Map(data.categories.map((c) => [c.key, c.label]));

  const inWindowMilestones = data.milestones.filter((m) => m.time <= base.window.to);
  const deliveredMilestone = inWindowMilestones.at(-1) ?? null;
  const endMoment = Math.max(base.last, deliveredMilestone?.time ?? base.last);
  const spanWindow = Math.max(1, endMoment - base.first);

  const phaseOf = (minute: number) => {
    const ratio = Math.min(1, Math.max(0, (minute - base.first) / spanWindow));
    return Math.min(TX_WAVE_STEPS - 2, Math.floor(Math.pow(ratio, 0.72) * (TX_WAVE_STEPS - 1)));
  };

  // Human / marker-only track (e.g. "Me")
  let human: TxHumanTrack | null = null;
  const activeGroups: TxStageGroup[] = [];
  const agentCounts = new Map<string, number>();
  const turnCounts = new Map<string, number>();
  const drawnEnds: number[] = [];

  for (const group of data.groups) {
    const groupLanes = data.lanes.filter((l) => l.group === group.key);
    if (groupLanes.length === 0) continue;
    const groupSpans = data.spans.filter((s) => groupLanes.some((l) => l.key === s.lane));
    const groupDots = data.markers
      .filter((m) => groupLanes.some((l) => l.key === m.lane))
      .sort((a, b) => a.time - b.time);

    if (groupSpans.length === 0 && groupDots.length > 0 && !human) {
      const dots = groupDots.map((d) => ({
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
          const validLanes = new Set(data.lanes.map((l) => l.key));
          const doneByEnd = data.spans.filter((s) => validLanes.has(s.lane) && s.end <= b).length;
          quiet = {
            left,
            width: Math.round((right - left) * 100) / 100,
            rangeLabel: runRangeLabel(a, b),
            doneByEnd,
            endLabel: runClockLabel(b),
          };
        }
      }
      human = { label: group.label, dots, quiet };
      continue;
    }

    if (groupSpans.length === 0) continue;

    const txLanes: TxLane[] = [];
    for (const lane of groupLanes) {
      const own = data.spans.filter((s) => s.lane === lane.key).sort((a, b) => a.start - b.start);
      if (own.length === 0) continue;
      const turns: TxTurn[] = own.map((s) => {
        turnCounts.set(s.category, (turnCounts.get(s.category) ?? 0) + 1);
        drawnEnds.push(s.end);
        return {
          slot: slotOf.get(s.category) ?? 0,
          category: categoryLabel.get(s.category) ?? s.category,
          phase: phaseOf(s.start),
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
    const phase = Math.min(...allTurns.map((t) => t.phase));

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
      phase,
      start,
      end,
      rangeLabel: runRangeLabel(start, end),
      builders,
      pick,
      reviewers,
      lanes: txLanes,
      crossCompany,
    });
  }

  // If the run had markers only (no spans), still allow rendering the human track.
  if (activeGroups.length === 0 && !human) return null;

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

  const groupKeys = activeGroups.map((g) => g.key);
  const isSundayRun =
    text(rawObj._key) === 'cb196379931f' ||
    (parts.length === 6 &&
      groupKeys[0] === 'scouts' &&
      groupKeys.includes('assemble') &&
      groupKeys.includes('final') &&
      groupKeys.includes('fix'));

  const caption =
    isSundayRun && rawCaption.startsWith(LEGACY_RUN_CHART_CAPTION_PREFIX)
      ? TX_SUNDAY_CAPTION
      : rawCaption;

  const agents = activeGroups.reduce((sum, g) => sum + g.agents, 0);
  const allTurnPhases = activeGroups.flatMap((g) => g.lanes.flatMap((l) => l.turns));

  // Build 16 odometer steps: step 0 = run start (0 done), steps 1..14 = after waves w0..w13, step 15 = delivered.
  const steps: TxReadoutStep[] = [
    { step: 0, minutes: base.first, label: runClockLabel(base.first), done: 0 },
  ];
  for (let w = 0; w < TX_WAVE_STEPS - 1; w++) {
    const ratio = Math.pow((w + 1) / (TX_WAVE_STEPS - 1), 1 / 0.72);
    const minuteAtWave = Math.round(base.first + ratio * spanWindow);
    const doneAtWave = allTurnPhases.filter((t) => t.phase <= w).length;
    steps.push({
      step: w + 1,
      minutes: minuteAtWave,
      label: runClockLabel(minuteAtWave),
      done: doneAtWave,
    });
  }
  steps.push({
    step: TX_WAVE_STEPS,
    minutes: endMoment,
    label: runClockLabel(endMoment),
    done: base.total,
  });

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
      ? `${deliveredMilestone.time ? runClockLabel(deliveredMilestone.time) : runClockLabel(endMoment)} · ${deliveredMilestone.label}`
      : runClockLabel(endMoment),
    durationLabel: formatDuration(endMoment - base.first),
    human,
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

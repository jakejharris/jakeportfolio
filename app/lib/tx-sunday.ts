// Data builder and Sunday-specific copy for the t(x) expansion illustration.
// Strictly gated on the stored block key (`cb196379931f`) so any
// other runChart block (including lookalikes) falls back to the generic chart
// without losing markers or inheriting this Sunday's prose.
//
// Server-only module: never imported by client components (only its types in
// app/types/tx-sunday.ts cross the client boundary).

import type {
  TxDotTuple,
  TxMakerTuple,
  TxPartTuple,
  TxPipTuple,
  TxRoundTuple,
  TxStageTuple,
  TxStepTuple,
  TxSundayPayload,
} from '@/app/types/tx-sunday';

import { formatClock, parseClock } from './post-figures';
import { RUN_LIMITS, runClockLabel, runMinutes, runPercent, runRangeLabel } from './run-chart';

const DAY = 24 * 60;
export const TX_STEP_COUNT = 17;

/** Exact Sanity `_key` of the stored RUN block in "The Future of Work". */
export const SUNDAY_RUN_KEY = 'cb196379931f';

/**
 * All literals specific to the Sunday Nov 8 USpassage run, checked against
 * v2/FACTS.md and v3/FACTS.md and gated solely on SUNDAY_RUN_KEY.
 */
export const SUNDAY_COPY = {
  legacyCaption:
    'Each row is one agent from the plan, and each bar is one of its turns, drawn at its real start and finish and colored by the company that made the model. Inside each part, builders and reviewers are different colors, and review turns are drawn thin. The top row is me: the large dot is the prompt, and the small dots are every other message I sent before delivery.',
  replacementCaption:
    'One written t(x) plan unfolded into 51 plan agents and 85 turns across four companies and an open model at home: six parts built side by side over two rounds of blind rivals and cross-company reviews, then assembled, checked six ways, and fixed. Seventy-seven of 85 turns finished during the quiet stretch from 1:55 to 9:41 AM before the next message.',
  planLength: 'about a page',
  grammarKey: 't() in order · p() in parallel',
  finalVerdictWide: 'All 6: Ship After Fixes · 24 ordered',
  finalVerdictNarrow: '6/6: 24 fixes',
  outcomeTitle: 'USpassage handed over, working and tested',
  outcomeTests: '869 unit + 164 browser tests',
} as const;

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** True only for the exact stored Sunday Nov 8 block key. */
export function isSundayRunBlock(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && text((value as Record<string, unknown>)._key) === SUNDAY_RUN_KEY);
}

/**
 * Resolve the caption for the Sunday block: replaces ONLY the exact stored
 * legacy Gantt caption so any Studio edit always wins.
 */
export function resolveSundayCaption(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const raw = text((value as Record<string, unknown>).caption);
  if (isSundayRunBlock(value) && raw === SUNDAY_COPY.legacyCaption) {
    return SUNDAY_COPY.replacementCaption;
  }
  return raw;
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function shortClockRange(start: number, end: number): string {
  const a = ((start % DAY) + DAY) % DAY;
  const b = ((end % DAY) + DAY) % DAY;
  return `${formatClock(a, { meridiem: false })}–${formatClock(b, { meridiem: false })}`;
}

function shortMakerLabel(label: string): string {
  return /open model/i.test(label) ? 'Open (at home)' : label;
}

type Raw = Record<string, unknown> | null | undefined;

/**
 * Build the compact, end-based 17-step payload for the Sunday t(x) expansion
 * illustration. Returns null if the block is not SUNDAY_RUN_KEY or lacks
 * drawable data. Never throws.
 */
export function buildSundayPayload(value: unknown): TxSundayPayload | null {
  if (!isSundayRunBlock(value)) return null;
  const v = value as Record<string, unknown>;
  const start = parseClock(v.start);
  if (start === null) return null;

  const uniqueKeyed = <T extends { key: string }>(items: T[]) => {
    const seen = new Set<string>();
    return items.filter((item) => {
      if (!item.key || seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
  };

  const groups = uniqueKeyed(
    list<Raw>(v.groups)
      .slice(0, RUN_LIMITS.groups)
      .map((g) => ({ key: text(g?.key), label: text(g?.label), heading: text(g?.heading) || undefined }))
      .filter((g) => g.label)
  );
  const categories = uniqueKeyed(
    list<Raw>(v.categories)
      .slice(0, RUN_LIMITS.categories)
      .map((c) => ({ key: text(c?.key), label: text(c?.label) }))
      .filter((c) => c.label)
  );
  const groupKeys = new Set(groups.map((g) => g.key));
  const lanes = uniqueKeyed(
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
      (s): s is { lane: string; category: string; start: number; end: number } =>
        laneKeys.has(s.lane) && categoryKeys.has(s.category) && s.start !== null && s.end !== null && s.end > s.start
    );

  const markers = list<Raw>(v.markers)
    .slice(0, RUN_LIMITS.markers)
    .map((m) => ({
      lane: text(m?.lane),
      time: runMinutes(m?.time, start),
      accent: m?.kind === 'accent',
      label: text(m?.label),
    }))
    .filter((m): m is { lane: string; time: number; accent: boolean; label: string } => laneKeys.has(m.lane) && m.time !== null);

  const milestones = list<Raw>(v.milestones)
    .slice(0, RUN_LIMITS.milestones)
    .map((m) => ({ label: text(m?.label), time: runMinutes(m?.time, start) }))
    .filter((m): m is { label: string; time: number } => Boolean(m.label) && m.time !== null)
    .sort((a, b) => a.time - b.time);

  if (spans.length === 0) return null;

  const slotOf = new Map(categories.map((c, i) => [c.key, i]));
  const catLabel = new Map(categories.map((c) => [c.key, c.label]));
  const laneByKey = new Map(lanes.map((l) => [l.key, l]));

  const moments = [...spans.flatMap((s) => [s.start, s.end]), ...markers.map((m) => m.time)];
  const first = Math.min(start, ...moments);
  const lastActivity = Math.max(...moments);
  const cutoffHour = Math.ceil(Math.max(lastActivity, start) / 60) * 60;
  const inRangeMilestones = milestones.filter((m) => m.time <= cutoffHour);
  const laterMilestones = milestones.filter((m) => m.time > cutoffHour);
  const deliveredMilestone = inRangeMilestones.at(-1) ?? null;
  const endMoment = Math.max(lastActivity, deliveredMilestone?.time ?? lastActivity);
  const clockSpan = Math.max(1, endMoment - first);

  // Uniform 17-step linear schedule: step 12 lands on 9:41 AM (77/85),
  // step 13 on 10:21 AM (Preview), step 14 on 11:00 AM (Final Reviews done),
  // step 17 on 12:58 PM (Delivered, 85/85). Every count is strictly end <= minute.
  const stepMinutes: number[] = [];
  const steps: TxStepTuple[] = [];
  for (let k = 0; k <= TX_STEP_COUNT; k++) {
    const m = k === TX_STEP_COUNT ? endMoment : Math.round(first + (clockSpan * k) / TX_STEP_COUNT);
    stepMinutes.push(m);
    const ended = spans.filter((s) => s.end <= m);
    const done = ended.length;
    const agentsDone = new Set(ended.map((s) => s.lane)).size;
    steps.push([runClockLabel(m), done, agentsDone]);
  }

  /** First step k in 1..TX_STEP_COUNT where `minute <= stepMinutes[k]`. */
  const waveForEnd = (minute: number): number => {
    for (let k = 1; k <= TX_STEP_COUNT; k++) {
      if (minute <= stepMinutes[k]) return k;
    }
    return TX_STEP_COUNT;
  };

  // Group partitioning
  const activeGroups = groups
    .map((g) => {
      const gLanes = lanes.filter((l) => l.group === g.key);
      const set = new Set(gLanes.map((l) => l.key));
      return {
        ...g,
        lanes: gLanes,
        spans: spans.filter((s) => set.has(s.lane)),
        markers: markers.filter((m) => set.has(m.lane)).sort((a, b) => a.time - b.time),
      };
    })
    .filter((g) => g.lanes.length > 0);

  const humanGroup = activeGroups.find((g) => g.spans.length === 0 && g.markers.length > 0) ?? null;
  const agentGroups = activeGroups.filter((g) => g !== humanGroup && g.spans.length > 0);
  const isPartGroup = (g: (typeof agentGroups)[number]) =>
    g.lanes.some((l) => !l.thin) && g.lanes.some((l) => l.thin);

  const headIdx = agentGroups.findIndex((g) => Boolean(g.heading) && isPartGroup(g));
  const partIndices: number[] = [];
  if (headIdx >= 0) {
    for (let i = headIdx; i < agentGroups.length && isPartGroup(agentGroups[i]); i++) {
      partIndices.push(i);
    }
  }
  const firstPart = partIndices.length ? partIndices[0] : agentGroups.length;
  const lastPart = partIndices.length ? partIndices[partIndices.length - 1] : -1;

  const firstCodeMark = inRangeMilestones.find((m) => /first code/i.test(m.label)) ?? null;
  const previewMark = inRangeMilestones.find((m) => /preview/i.test(m.label)) ?? null;
  const milestoneText = (m: { time: number; label: string }) => `${m.label} at ${runClockLabel(m.time)}`;

  const buildStageTuple = (
    g: (typeof agentGroups)[number],
    badge?: string,
    badgeShort?: string,
    badgeWave?: number
  ): TxStageTuple => {
    const orderedSpans = g.lanes.flatMap((l) =>
      g.spans
        .filter((s) => s.lane === l.key)
        .sort((a, b) => a.start - b.start)
    );
    const pips: TxPipTuple[] = orderedSpans.map((s) => [slotOf.get(s.category) ?? 0, waveForEnd(s.end)]);
    const minS = Math.min(...orderedSpans.map((s) => s.start));
    const maxE = Math.max(...orderedSpans.map((s) => s.end));
    const agents = g.lanes.filter((l) => g.spans.some((s) => s.lane === l.key)).length;
    return [
      g.key,
      g.label,
      agents,
      g.lanes.every((l) => l.thin),
      pips,
      shortClockRange(minS, maxE),
      badge,
      badgeShort,
      badgeWave,
    ];
  };

  const pre: TxStageTuple[] = agentGroups.slice(0, firstPart).map((g) => {
    if (g.key === 'pick' && firstCodeMark) {
      const endMax = Math.max(...g.spans.map((s) => s.end));
      const t = firstCodeMark.time;
      const hm = formatClock(((t % DAY) + DAY) % DAY, { meridiem: false });
      return buildStageTuple(g, `${hm} ${firstCodeMark.label}`, `${hm} Code`, waveForEnd(endMax));
    }
    return buildStageTuple(g);
  });

  const crucibleHeading =
    (firstPart < agentGroups.length && agentGroups[firstPart]?.heading) || 'Six Parts, Built Side by Side';

  let crucibleAgents = 0;
  let crucibleTurns = 0;
  const parts: TxPartTuple[] = [];
  const srStages: string[] = [];

  for (const g of agentGroups.slice(0, firstPart)) {
    const makers = [...new Set(g.spans.map((s) => s.category))]
      .sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0))
      .map((c) => catLabel.get(c) ?? c);
    const minS = Math.min(...g.spans.map((s) => s.start));
    const maxE = Math.max(...g.spans.map((s) => s.end));
    const markBit = g.key === 'pick' && firstCodeMark ? `; ${milestoneText(firstCodeMark)}` : '';
    srStages.push(
      `${g.label}: ${g.lanes.length} ${g.lanes.length === 1 ? 'agent' : 'agents'}, ${g.spans.length} ${g.spans.length === 1 ? 'turn' : 'turns'} (${makers.join(', ')}; ${runRangeLabel(minS, maxE)}${markBit}).`
    );
  }

  for (const idx of partIndices) {
    const g = agentGroups[idx];
    const revLanes = g.lanes.filter((l) => l.thin);
    const pickLane = g.lanes.find((l) => !l.thin && /\bpick\b/i.test(l.label)) ?? null;
    const rivalLanes = g.lanes.filter((l) => !l.thin && l !== pickLane);
    const spansOf = (key: string) => g.spans.filter((s) => s.lane === key).sort((a, b) => a.start - b.start);
    const roundCount = Math.max(1, ...g.lanes.map((l) => spansOf(l.key).length));

    const rounds: TxRoundTuple[] = [];
    for (let r = 0; r < roundCount; r++) {
      const rivals: TxPipTuple[] = rivalLanes
        .map((l) => spansOf(l.key)[r])
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => [slotOf.get(s.category) ?? 0, waveForEnd(s.end)]);
      const pkSpan = pickLane ? spansOf(pickLane.key)[r] ?? null : null;
      const pick: TxPipTuple | null = pkSpan ? [slotOf.get(pkSpan.category) ?? 0, waveForEnd(pkSpan.end)] : null;
      const revs: TxPipTuple[] = revLanes
        .map((l) => spansOf(l.key)[r])
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => [slotOf.get(s.category) ?? 0, waveForEnd(s.end)]);
      rounds.push([r + 1, rivals, pick, revs]);
    }

    const minS = Math.min(...g.spans.map((s) => s.start));
    const maxE = Math.max(...g.spans.map((s) => s.end));
    const activeAgents = g.lanes.filter((l) => g.spans.some((s) => s.lane === l.key)).length;
    crucibleAgents += activeAgents;
    crucibleTurns += g.spans.length;

    parts.push([g.key, g.label, g.spans.length, runRangeLabel(minS, maxE).replace(' to ', '–'), rounds]);

    const bMakers = [...new Set(g.spans.filter((s) => !laneByKey.get(s.lane)?.thin).map((s) => s.category))]
      .sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0))
      .map((c) => catLabel.get(c) ?? c);
    const rMakers = [...new Set(g.spans.filter((s) => laneByKey.get(s.lane)?.thin).map((s) => s.category))]
      .sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0))
      .map((c) => catLabel.get(c) ?? c);
    srStages.push(
      `${g.label}: ${rivalLanes.length} blind rival builders and 1 pick (${bMakers.join(', ')}) checked by ${revLanes.length} other-company reviewers (${rMakers.join(', ')}) over ${roundCount} rounds (${g.spans.length} turns; ${runRangeLabel(minS, maxE)}).`
    );
  }

  const postGroups = lastPart >= 0 ? agentGroups.slice(lastPart + 1) : [];
  const post: TxStageTuple[] = postGroups.map((g) => {
    const maxE = Math.max(...g.spans.map((s) => s.end));
    if (g.key === 'assemble' && previewMark) {
      const hm = formatClock(((previewMark.time % DAY) + DAY) % DAY, { meridiem: false });
      return buildStageTuple(g, `${hm} Preview`, `${hm} Preview`, waveForEnd(previewMark.time));
    }
    if (g.key === 'final') {
      return buildStageTuple(g, SUNDAY_COPY.finalVerdictWide, SUNDAY_COPY.finalVerdictNarrow, waveForEnd(maxE));
    }
    return buildStageTuple(g);
  });

  for (const g of postGroups) {
    const makers = [...new Set(g.spans.map((s) => s.category))]
      .sort((a, b) => (slotOf.get(a) ?? 0) - (slotOf.get(b) ?? 0))
      .map((c) => catLabel.get(c) ?? c);
    const minS = Math.min(...g.spans.map((s) => s.start));
    const maxE = Math.max(...g.spans.map((s) => s.end));
    const verdictBit = g.key === 'final' ? '; all 6 returned ship after fixes with 24 ordered fixes' : '';
    const markBit = g.key === 'assemble' && previewMark ? `; ${milestoneText(previewMark)}` : '';
    srStages.push(
      `${g.label}: ${g.lanes.length} ${g.lanes.length === 1 ? 'agent' : 'agents'}, ${g.spans.length} ${g.spans.length === 1 ? 'turn' : 'turns'} (${makers.join(', ')}; ${runRangeLabel(minS, maxE)}${markBit}${verdictBit}).`
    );
  }

  // Human track + quiet stretch
  const scale = { from: first, to: endMoment };
  const hMarkers = humanGroup?.markers ?? [];
  const dots: TxDotTuple[] = hMarkers.map((m) => [
    runPercent(m.time, scale),
    m.accent,
    runClockLabel(m.time),
    m.label || undefined,
  ]);
  let quiet: TxSundayPayload['quiet'] = null;
  let widest = 0;
  for (let i = 0; i < hMarkers.length - 1; i++) {
    const a = hMarkers[i].time;
    const b = hMarkers[i + 1].time;
    const gap = b - a;
    if (gap > widest && gap >= 60) {
      widest = gap;
      const left = runPercent(a, scale);
      const right = runPercent(b, scale);
      quiet = {
        left,
        width: Math.round((right - left) * 100) / 100,
        range: runRangeLabel(a, b).replace(' to ', '–'),
        shortRange: formatDuration(gap),
        done: spans.filter((s) => s.end <= b).length,
        endLabel: runClockLabel(b),
      };
    }
  }

  // Maker summaries
  const agentCountByCat = new Map<string, number>();
  const turnCountByCat = new Map<string, number>();
  let totalAgents = 0;
  for (const g of agentGroups) {
    for (const lane of g.lanes) {
      const own = g.spans.filter((s) => s.lane === lane.key);
      if (own.length === 0) continue;
      totalAgents++;
      const primary = own[0].category;
      agentCountByCat.set(primary, (agentCountByCat.get(primary) ?? 0) + 1);
      for (const s of own) {
        turnCountByCat.set(s.category, (turnCountByCat.get(s.category) ?? 0) + 1);
      }
    }
  }
  const makers: TxMakerTuple[] = categories
    .map((c, slot): TxMakerTuple => [
      slot,
      c.label,
      shortMakerLabel(c.label),
      agentCountByCat.get(c.key) ?? 0,
      turnCountByCat.get(c.key) ?? 0,
    ])
    .filter((m) => m[4] > 0);

  const workTurns = spans.filter((s) => !laneByKey.get(s.lane)?.thin).length;
  const reviewTurns = spans.length - workTurns;
  const promptMarker = hMarkers.find((m) => m.accent) ?? hMarkers[0] ?? null;
  const promptTime = promptMarker ? runClockLabel(promptMarker.time) : runClockLabel(first);
  const deliveredTime = runClockLabel(endMoment);
  const durationLabel = formatDuration(endMoment - first);
  const timeZone = text(v.timeZone);
  const later: Array<readonly [string, string]> = laterMilestones.map((m) => [runClockLabel(m.time), m.label]);

  const srSummary: TxSundayPayload['srSummary'] = {
    overview: `One written t(x) plan (${SUNDAY_COPY.planLength}) sent at ${promptTime}${timeZone ? ` ${timeZone}` : ''} expanded into ${totalAgents} plan agents and ${spans.length} turns (${workTurns} work, ${reviewTurns} review) over ${durationLabel}, ending at ${deliveredTime}.`,
    human: humanGroup
      ? `${humanGroup.label}: messages at ${hMarkers.map((m) => (m.label ? `${runClockLabel(m.time)} (${m.label})` : runClockLabel(m.time))).join(', ')}${quiet ? `. Quiet from ${quiet.range} (${quiet.shortRange}), during which ${quiet.done} of ${spans.length} turns finished before ${quiet.endLabel}.` : '.'}`
      : '',
    makers: `Four companies and an open model at home: ${makers.map((m) => `${m[1]} (${m[3]} agents, ${m[4]} turns)`).join('; ')}.`,
    stages: srStages,
    outcome: `${deliveredTime}: ${SUNDAY_COPY.outcomeTitle} (${SUNDAY_COPY.outcomeTests}).${later.length ? ` Later: ${later.map(([t, l]) => `${t} ${l}`).join('; ')}.` : ''}`,
  };

  return {
    agents: totalAgents,
    turns: spans.length,
    workTurns,
    reviewTurns,
    durationLabel,
    timeZone,
    countLabel: text(v.countLabel) || 'Turns Done',
    fullLabel: text(v.fullLabel) || 'Work',
    thinLabel: text(v.thinLabel) || 'Review',
    legendTitle: text(v.legendTitle),
    promptTime,
    planLength: SUNDAY_COPY.planLength,
    grammarKey: SUNDAY_COPY.grammarKey,
    humanLabel: humanGroup?.label || 'Me',
    dots,
    quiet,
    steps,
    pre,
    crucibleHeading,
    crucibleAgents,
    crucibleTurns,
    parts,
    post,
    deliveredTime,
    outcomeTitle: SUNDAY_COPY.outcomeTitle,
    outcomeTests: SUNDAY_COPY.outcomeTests,
    later,
    makers,
    srSummary,
  };
}

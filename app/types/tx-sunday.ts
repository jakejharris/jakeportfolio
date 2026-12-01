// Compact serializable view model passed from Server Component RunChart to
// stateless Client Component TxSundayDiagram. Keeping this payload flat and
// compact prevents Next.js App Router from duplicating all 85 rendered pip
// JSX nodes into the inline RSC Flight stream while preserving full SSR HTML
// for no-JavaScript and reduced-motion readers.

/** [makerSlot, endWave] tuple for one real turn pip. */
export type TxPipTuple = readonly [slot: number, wave: number];

/** [roundNum, rivals[], pick | null, reviewers[]] for one round inside a part. */
export type TxRoundTuple = readonly [
  round: number,
  rivals: readonly TxPipTuple[],
  pick: TxPipTuple | null,
  reviewers: readonly TxPipTuple[],
];

/** [key, label, turns, rangeLabel, rounds[]] for one parallel part card. */
export type TxPartTuple = readonly [
  key: string,
  label: string,
  turns: number,
  rangeLabel: string,
  rounds: readonly TxRoundTuple[],
];

/** [key, label, agents, reviewOnly, pips[], rangeLabel, badge?, badgeShort?, badgeWave?] */
export type TxStageTuple = readonly [
  key: string,
  label: string,
  agents: number,
  reviewOnly: boolean,
  pips: readonly TxPipTuple[],
  rangeLabel: string,
  badge?: string,
  badgeShort?: string,
  badgeWave?: number,
];

/** [leftPct, isAccent, timeLabel, label?] for a human message dot on the Me strip. */
export type TxDotTuple = readonly [
  left: number,
  accent: boolean,
  timeLabel: string,
  label?: string,
];

/** [clockLabel, turnsDone, agentsDone] for one uniform linear clock step. */
export type TxStepTuple = readonly [
  clock: string,
  turnsDone: number,
  agentsDone: number,
];

/** [slot, label, shortLabel, agents, turns] for a maker legend entry. */
export type TxMakerTuple = readonly [
  slot: number,
  label: string,
  shortLabel: string,
  agents: number,
  turns: number,
];

export interface TxSundayPayload {
  /** Total plan agents (51) and plan turns (85). */
  agents: number;
  turns: number;
  workTurns: number;
  reviewTurns: number;
  durationLabel: string;
  timeZone: string;
  countLabel: string;
  fullLabel: string;
  thinLabel: string;
  legendTitle: string;
  /** Origin plan metadata (from SUNDAY_COPY constant). */
  promptTime: string;
  planLength: string;
  grammarKey: string;
  /** Human track + quiet stretch. */
  humanLabel: string;
  dots: readonly TxDotTuple[];
  quiet: {
    left: number;
    width: number;
    range: string;
    shortRange: string;
    done: number;
    endLabel: string;
  } | null;
  /** 18 uniform linear steps (0..17), strictly end-based. */
  steps: readonly TxStepTuple[];
  /** Opening 3-up stages (Scouts, Design, Pick). */
  pre: readonly TxStageTuple[];
  /** Crucible heading + 6 parallel parts. */
  crucibleHeading: string;
  crucibleAgents: number;
  crucibleTurns: number;
  parts: readonly TxPartTuple[];
  /** Closing 3-up stages (Assemble, Final Reviews, Fix). */
  post: readonly TxStageTuple[];
  /** Delivery capstone. */
  deliveredTime: string;
  outcomeTitle: string;
  outcomeTests: string;
  later: readonly (readonly [time: string, label: string])[];
  /** Legend makers. */
  makers: readonly TxMakerTuple[];
  /** Pre-composed concise screen-reader summary facts. */
  srSummary: {
    overview: string;
    human: string;
    makers: string;
    stages: readonly string[];
    outcome: string;
  };
}

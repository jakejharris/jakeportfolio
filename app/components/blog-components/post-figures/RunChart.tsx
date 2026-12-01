import type { CSSProperties } from 'react';

import type { RunChartValue } from '@/app/types/run-figures';
import {
  buildTxFlow,
  runClockLabel,
  type TxLane,
  type TxStageGroup,
  type TxTurn,
} from '@/app/lib/run-chart';

import { FigureFrame } from './Frame';

/**
 * Staged expansion-tournament-convergence diagram for a `runChart` block.
 * Server rendered as a single DOM layer (zero duplicated layers), so it reads
 * in full without JavaScript and keeps page payload light. While in view, CSS
 * compositor keyframes (`transform` and `opacity` only, gated by MotionGate)
 * replay the run from the initial prompt through parallel rival/review rounds
 * to assembly, final review, and delivery.
 */
type Vars = CSSProperties & Record<`--${string}`, string | number>;
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function compactRange(start: number, end: number): string {
  const DAY = 24 * 60;
  const a = ((start % DAY) + DAY) % DAY;
  const b = ((end % DAY) + DAY) % DAY;
  const fmt = (m: number, mer: boolean) => {
    const h24 = Math.floor(m / 60) % 24;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = String(m % 60).padStart(2, '0');
    return mer ? `${h12}:${mm} ${h24 < 12 ? 'AM' : 'PM'}` : `${h12}:${mm}`;
  };
  const sameHalf = Math.floor(start / 720) === Math.floor(end / 720);
  return `${fmt(a, !sameHalf)}–${fmt(b, true)}`;
}

function TurnPip({ turn, review }: { turn: TxTurn; review?: boolean }) {
  return (
    <span
      className={`pf-tx-pip pf-run-c${turn.slot} pf-tx-w${turn.phase}${review ? ' is-review' : ''}`}
    />
  );
}

function LanePair({ lane, role }: { lane: TxLane; role: 'builder' | 'pick' | 'review' }) {
  return (
    <span className={`pf-tx-pair is-${role}`}>
      {lane.turns.map((turn, idx) => (
        <TurnPip key={idx} turn={turn} review={role === 'review' || lane.thin} />
      ))}
    </span>
  );
}

/** Inline vector harness inside each parallel part: rivals -> pick -> reviews, plus round loop. */
function PartSchematicSvg({ builders, reviewers, rounds }: { builders: number; reviewers: number; rounds: number }) {
  const bYs = builders === 3 ? [11, 27, 43] : builders === 2 ? [17, 37] : [27];
  const rYs = reviewers >= 2 ? [17, 37] : [27];
  const wireD = [
    ...bYs.map((y) => `M42 ${y}C58 ${y} 58 27 72 27`),
    ...rYs.map((y) => `M88 27C102 27 102 ${y} 118 ${y}`),
  ].join('');
  return (
    <svg className="pf-tx-wires" viewBox="0 0 160 56" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={wireD} className="pf-tx-wire" />
      {rounds > 1 && <path d="M134 45C134 53 26 53 26 45" className="pf-tx-wire is-loop" />}
    </svg>
  );
}

function PartCard({ part }: { part: TxStageGroup }) {
  const tournament = part.builders.length > 0 && (part.pick !== null || part.reviewers.length > 0);
  return (
    <div className="pf-tx-part">
      <div className="pf-tx-part-head">
        <span className="pf-tx-part-name">{part.label}</span>
        <span className="pf-tx-part-meta tabular">
          {part.rounds > 1 ? `×${part.rounds} · ` : ''}
          {part.turns}t
        </span>
      </div>

      {tournament ? (
        <div className="pf-tx-schematic">
          <PartSchematicSvg
            builders={part.builders.length}
            reviewers={part.reviewers.length}
            rounds={part.rounds}
          />
          <div className="pf-tx-col is-builders">
            {part.builders.map((lane) => (
              <LanePair key={lane.key} lane={lane} role="builder" />
            ))}
          </div>
          <div className="pf-tx-col is-pick">
            {part.pick ? (
              <LanePair lane={part.pick} role="pick" />
            ) : (
              <span className="pf-tx-hub-dot" />
            )}
          </div>
          <div className="pf-tx-col is-reviews">
            {part.reviewers.map((lane) => (
              <LanePair key={lane.key} lane={lane} role="review" />
            ))}
          </div>
        </div>
      ) : (
        <div className="pf-tx-flat">
          {part.lanes.map((lane) => (
            <LanePair key={lane.key} lane={lane} role={lane.thin ? 'review' : 'builder'} />
          ))}
        </div>
      )}

      <div className="pf-tx-part-foot tabular">
        <span>{compactRange(part.start, part.end)}</span>
      </div>
    </div>
  );
}

function StagePod({
  stage,
  badge,
}: {
  stage: TxStageGroup;
  badge?: string;
}) {
  const allTurns = stage.lanes.flatMap((lane) =>
    lane.turns.map((turn) => ({ turn, thin: lane.thin }))
  );
  return (
    <div className="pf-tx-pod">
      <div className="pf-tx-pod-head">
        <span className="pf-tx-pod-name">{stage.label}</span>
        {stage.agents > 1 && (
          <span className="pf-tx-pod-count tabular">p({stage.agents})</span>
        )}
      </div>
      <div className="pf-tx-pod-pips">
        {allTurns.map(({ turn, thin }, idx) => (
          <TurnPip key={idx} turn={turn} review={thin} />
        ))}
      </div>
      <div className="pf-tx-pod-foot tabular">
        {badge ? <b>{badge}</b> : compactRange(stage.start, stage.end)}
      </div>
    </div>
  );
}

export default function RunChart({ value }: { value: RunChartValue }) {
  const flow = buildTxFlow(value);
  if (!flow) return null;

  const countLabel = str(value.countLabel) || 'Turns Done';
  const thinLabel = str(value.thinLabel) || 'Review';
  const fullLabel = str(value.fullLabel) || 'Work';
  const timeZone = str(value.timeZone);
  const legendTitle = str(value.legendTitle);
  const firstCode = flow.milestones.find((m) => /first code/i.test(m.label));
  const previewMark = flow.milestones.find((m) => /preview/i.test(m.label));
  const marks = [
    ...flow.milestones.map((m) => `${m.time} ${m.label}`),
    ...flow.later.map((m) => `${m.time} ${m.label}`),
  ];

  const hasPre = flow.preStages.length > 0;
  const hasParts = flow.parts.length > 0;
  const hasPost = flow.postStages.length > 0;
  const multiRound = flow.parts.some((p) => p.rounds > 1);

  return (
    <FigureFrame
      kind="runChart"
      title={str(value.title)}
      label={str(value.label)}
      caption={flow.caption}
      motion
    >
      <div
        className="pf-tx"
        style={{ '--pf-tx-steps': flow.steps.length - 1 } as Vars}
      >
        {/* Top bar: run leverage summary on the left, stepped clock and turn count on the right. */}
        <div className="pf-tx-headbar tabular" aria-hidden="true">
          <span className="pf-tx-summary">
            {flow.agents > 0 && (
              <>
                <b>{flow.agents}</b> Agents
                <span className="pf-tx-faint"> · </span>
              </>
            )}
            <b>{flow.total}</b> Turns
            <span className="pf-tx-faint"> · </span>
            {flow.durationLabel}
          </span>

          <p className="pf-tx-readout">
            <span className="pf-tx-odo">
              <span className="pf-tx-odo-track">
                {flow.steps.map((s) => (
                  <span key={`t${s.step}-${s.minutes}`}>{s.label}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-faint"> · </span>
            <span className="pf-tx-odo is-count">
              <span className="pf-tx-odo-track">
                {flow.steps.map((s) => (
                  <span key={`c${s.step}-${s.minutes}`}>{s.done}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-faint">
              {' '}
              of {flow.total} {countLabel}
            </span>
          </p>
        </div>

        {/* Origin: structural t(x) grammar (abstracted, not copy-pastable) + human message strip. */}
        <div className="pf-tx-origin" aria-hidden="true">
          {flow.isSundayRun && (
            <div className="pf-tx-expr">
              <div className="pf-tx-expr-head">
                <span>
                  <b>1:49 AM</b> · One Written Plan <span className="pf-tx-faint pf-tx-nowrap">(2,031 B)</span>
                </span>
                <span className="pf-tx-faint pf-tx-expr-tag">Plan Grammar</span>
              </div>
              <div className="pf-tx-code">
                <div className="pf-tx-clause">
                  <span className="pf-tx-cl-bg is-cl0" />
                  <span className="pf-tx-line">
                    <i className="pf-tx-fn">t</i>(goal,
                  </span>
                  <span className="pf-tx-line">
                    {'  '}
                    <i className="pf-tx-fn">p</i>(<b>6</b> scouts), <i className="pf-tx-fn">p</i>(<b>2</b> design), pick,
                  </span>
                </div>
                <div className="pf-tx-clause">
                  <span className="pf-tx-cl-bg is-cl1" />
                  <span className="pf-tx-line">
                    {'  '}
                    <i className="pf-tx-fn">p</i>(<b>6</b> parts × <i className="pf-tx-fn">t</i>(<b>2</b> rounds,
                  </span>
                  <span className="pf-tx-line">
                    {'    '}
                    <i className="pf-tx-fn">p</i>(rivals), pick, <i className="pf-tx-fn">p</i>(<b>2</b> reviews))),
                  </span>
                </div>
                <div className="pf-tx-clause">
                  <span className="pf-tx-cl-bg is-cl2" />
                  <span className="pf-tx-line">
                    {'  '}assemble, <i className="pf-tx-fn">p</i>(<b>6</b> final reviews), fix)
                  </span>
                </div>
              </div>
            </div>
          )}

          {flow.human && (
            <div className="pf-tx-human">
              <span className="pf-tx-human-label">{flow.human.label}</span>
              <div className="pf-tx-human-track">
                {flow.human.quiet && (
                  <span
                    className="pf-tx-quiet"
                    style={{ left: `${flow.human.quiet.left}%`, width: `${flow.human.quiet.width}%` }}
                  >
                    <span className="pf-tx-quiet-pill tabular">
                      {flow.human.quiet.rangeLabel.replace(' to ', '–')} · {flow.human.quiet.doneByEnd}/{flow.total}
                    </span>
                  </span>
                )}
                {flow.human.dots.map((dot, idx) => (
                  <span
                    key={idx}
                    className={dot.accent ? 'pf-tx-dot is-accent pf-tx-w0' : 'pf-tx-dot'}
                    style={{ left: `${dot.left}%` }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Band 1: Pre-crucible stages (Scouts -> Design -> Pick). */}
        {hasPre && (
          <div className="pf-tx-band" aria-hidden="true">
            <svg className="pf-tx-bus is-pre" viewBox="0 0 600 20" preserveAspectRatio="none" focusable="false">
              <path d="M 300 0 L 300 10 M 110 20 C 110 10, 300 10, 300 10 C 300 10, 490 10, 490 20" className="pf-tx-bus-line" />
              <path d="M 300 0 L 300 10 M 110 20 C 110 10, 300 10, 300 10 C 300 10, 490 10, 490 20" className="pf-tx-bus-pulse is-p1" />
            </svg>
            <div className="pf-tx-stage-row" data-count={flow.preStages.length}>
              {flow.preStages.map((stage, idx) => {
                const isBlueprintPick =
                  stage.key === 'pick' && firstCode ? `${firstCode.time} ${firstCode.label}` : undefined;
                return (
                  <div key={stage.key} className="pf-tx-stage-step">
                    {idx > 0 && <span className="pf-tx-arrow">▸</span>}
                    <StagePod stage={stage} badge={isBlueprintPick} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Band 2: Parallel Crucible (6 parts built and cross-checked side by side). */}
        {hasParts && (
          <div className="pf-tx-band" aria-hidden="true">
            {(hasPre || flow.isSundayRun) && (
              <svg className="pf-tx-bus is-fan" viewBox="0 0 600 28" preserveAspectRatio="none" focusable="false">
                <path
                  d={[50, 150, 250, 350, 450, 550].map((x) => `M300 0C300 14 ${x} 12 ${x} 28`).join('')}
                  className="pf-tx-bus-line"
                />
                <path
                  d={[50, 150, 250, 350, 450, 550].map((x) => `M300 0C300 14 ${x} 12 ${x} 28`).join('')}
                  className="pf-tx-bus-pulse is-p2"
                />
              </svg>
            )}

            <div className="pf-tx-crucible">
              {flow.crucibleHeading && (
                <div className="pf-tx-crucible-head">
                  <div className="pf-tx-crucible-title">
                    <span>{flow.crucibleHeading}</span>
                    <span className="pf-tx-faint tabular">
                      {flow.parts.reduce((s, p) => s + p.agents, 0)} agents ·{' '}
                      {flow.parts.reduce((s, p) => s + p.turns, 0)} turns
                    </span>
                  </div>
                  {flow.parts.some((p) => p.builders.length > 0 && p.reviewers.length > 0) && (
                    <p className="pf-tx-crucible-key">
                      Blind Rivals ▸ Pick ▸ Other-Company Reviews
                      {multiRound ? ' · 2 Rounds Each' : ''}
                    </p>
                  )}
                </div>
              )}

              <div className="pf-tx-parts" data-count={flow.parts.length}>
                {flow.parts.map((part) => (
                  <PartCard key={part.key} part={part} />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Band 3: Convergence (Assemble -> Final Reviews -> Fix). */}
        {hasPost && (
          <div className="pf-tx-band" aria-hidden="true">
            {hasParts && (
              <svg className="pf-tx-bus is-converge" viewBox="0 0 600 26" preserveAspectRatio="none" focusable="false">
                <path
                  d={[50, 150, 250, 350, 450, 550].map((x) => `M${x} 0C${x} 14 300 12 300 26`).join('')}
                  className="pf-tx-bus-line"
                />
                <path
                  d={[50, 150, 250, 350, 450, 550].map((x) => `M${x} 0C${x} 14 300 12 300 26`).join('')}
                  className="pf-tx-bus-pulse is-p3"
                />
              </svg>
            )}

            <div className="pf-tx-stage-row is-post" data-count={flow.postStages.length}>
              {flow.postStages.map((stage, idx) => {
                let badge: string | undefined;
                if (stage.key === 'assemble' && previewMark) {
                  badge = `${previewMark.time} Preview`;
                } else if (stage.key === 'final' && flow.isSundayRun) {
                  badge = 'All 6: Ship After Fixes (24)';
                }
                return (
                  <div key={stage.key} className="pf-tx-stage-step">
                    {idx > 0 && <span className="pf-tx-arrow">▸</span>}
                    <StagePod stage={stage} badge={badge} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Outcome seal: lights at the end of the sweep and holds in the settled frame. */}
        <div className="pf-tx-outcome pf-tx-w14" aria-hidden="true">
          <div className="pf-tx-outcome-main">
            <span className="pf-tx-seal" />
            <span className="pf-tx-outcome-title">
              {flow.isSundayRun ? (
                <>
                  <b>12:58 PM</b> · USpassage Handed Over, Working and Tested
                </>
              ) : (
                <b>{flow.deliveredLabel}</b>
              )}
            </span>
          </div>
          <div className="pf-tx-outcome-meta tabular">
            {flow.isSundayRun && (
              <span>869 unit + 164 browser tests · 5 makers</span>
            )}
            {flow.later.map((mark) => (
              <span key={`${mark.time}${mark.label}`} className="pf-tx-later">
                <b>{mark.time}</b> {mark.label} <span className="pf-tx-faint">→</span>
              </span>
            ))}
          </div>
        </div>

        {/* Maker & role legend. */}
        <div className="pf-tx-legend" aria-hidden="true">
          <div className="pf-tx-legend-top">
            {legendTitle && <span className="pf-tx-legend-title">{legendTitle}</span>}
            {timeZone && <span className="pf-tx-zone">{timeZone}</span>}
          </div>
          <ul>
            {flow.categories.map((cat) => (
              <li key={cat.slot}>
                <span className={`pf-tx-swatch pf-run-c${cat.slot}`} />
                <span>
                  {cat.label}
                  {cat.agents > 0 && <i className="pf-tx-swatch-n tabular"> {cat.agents}</i>}
                </span>
              </li>
            ))}
          </ul>
          {flow.hasThin && (
            <ul className="pf-tx-role-key">
              <li>
                <span className="pf-tx-swatch is-work" />
                {fullLabel}
              </li>
              <li>
                <span className="pf-tx-swatch is-review" />
                {thinLabel}
              </li>
              {multiRound && (
                <li>
                  <span className="pf-tx-round-sample">
                    <i />
                    <i />
                  </span>
                  Round 1 / Round 2
                </li>
              )}
            </ul>
          )}
        </div>

        {/* Screen-reader alternative: complete structured summary without 52 redundant timestamp lists. */}
        <div className="sr-only">
          <p>
            {flow.agents} agents and {flow.total} turns, from {runClockLabel(flow.first)} to{' '}
            {runClockLabel(flow.deliveredMinutes)} ({flow.durationLabel})
            {timeZone ? `, ${timeZone}` : ''}.
          </p>
          {marks.length > 0 && <p>Milestones: {marks.join('; ')}.</p>}
          {flow.human && (
            <p>
              {flow.human.label}:{' '}
              {flow.human.dots
                .map((d) => (d.label ? `${d.timeLabel} (${d.label})` : d.timeLabel))
                .join(', ')}
              {flow.human.quiet
                ? `. Quiet from ${flow.human.quiet.rangeLabel}, with ${flow.human.quiet.doneByEnd} of ${flow.total} turns finished by ${flow.human.quiet.endLabel}.`
                : '.'}
            </p>
          )}
          <p>
            Makers:{' '}
            {flow.categories
              .map((c) => `${c.label} (${c.agents} agents, ${c.turns} turns)`)
              .join('; ')}
            .
          </p>
          <ul>
            {[...flow.preStages, ...flow.parts, ...flow.postStages].map((g) => {
              const makers = [...new Set(g.lanes.flatMap((l) => l.categories))].join(', ');
              const detail =
                g.builders.length > 0 && g.reviewers.length > 0
                  ? `${g.builders.length} rival builders, ${g.pick ? '1 pick, ' : ''}${g.reviewers.length} ${thinLabel.toLowerCase()}s${g.crossCompany ? ' from different companies' : ''}${g.rounds > 1 ? `, ${g.rounds} rounds` : ''}`
                  : `${g.agents} ${g.agents === 1 ? 'agent' : 'agents'}, ${g.turns} ${g.turns === 1 ? 'turn' : 'turns'}`;
              return (
                <li key={g.key}>
                  {g.heading ? `${g.heading}. ` : ''}
                  {g.label}: {detail} ({makers}; {g.rangeLabel}).
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </FigureFrame>
  );
}

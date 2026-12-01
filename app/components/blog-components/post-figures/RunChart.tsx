import { Fragment, type CSSProperties } from 'react';

import type { RunChartValue } from '@/app/types/run-figures';
import {
  buildTxRun,
  maxSafeTraceWidth,
  type TxPart,
  type TxRunModel,
  type TxStage,
} from '@/app/lib/tx-run';

import { FigureFrame } from './Frame';

/**
 * The t(x) expansion illustration: turns any stored `runChart` block into an
 * architectural diagram of how one written plan expands into parallel stages,
 * blind rival builders, cross-company reviewers, and a convergence back to one
 * delivered result — anchored by a single-layer micro-trace of every real turn
 * on the run's clock.
 *
 * Server rendered as plain HTML + one SVG (zero client JS, zero duplicated bar
 * layers). CSS animations in run-figures.css touch only transform and opacity,
 * start and end on the settled frame, and run only under MotionGate while in
 * view and unpaused.
 */
type Vars = CSSProperties & Record<`--${string}`, string | number>;
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function derivedCaption(model: TxRunModel): string {
  const partsBit =
    model.parts.length > 0
      ? ` ${model.parts.length} parts built side by side over ${model.partRounds} round${model.partRounds === 1 ? '' : 's'} of blind rivals${model.allPartsCrossCompany ? ' and cross-company reviews' : ''}, then assembled, checked, and fixed.`
      : '';
  const quietBit = model.quietGap
    ? ` Below, all ${model.turnCount} turns on the real clock — ${model.quietGap.turnsDoneBeforeEnd} finished during the ${model.quietGap.durationLabel} quiet stretch before my next message.`
    : ` Below, all ${model.turnCount} turns on the real clock.`;
  return `One written t(x) plan unfolded into ${model.agentCount} agents and ${model.turnCount} turns across four companies and an open model at home:${partsBit}${quietBit}`;
}

function StageCard({
  stage,
  milestoneNote,
}: {
  stage: TxStage;
  milestoneNote?: string;
}) {
  const wideName = stage.label.length > 9;
  return (
    <div className={wideName ? 'pf-tx-stage is-wide-stage' : 'pf-tx-stage'}>
      <span className="pf-tx-rail pf-tx-grow" data-tx-p={stage.phase} aria-hidden="true" />
      <div className="pf-tx-stage-head">
        <span className="pf-tx-stage-name">{stage.label}</span>
        <span className="pf-tx-stage-count tabular">{stage.agents}</span>
      </div>
      <div className="pf-tx-stage-bars pf-tx-grow" data-tx-p={stage.phase}>
        {stage.bars.map((bar, idx) => (
          <i
            key={idx}
            className={`c${bar.slot}${bar.thin ? ' t' : ''}`}
            style={{ width: `${bar.relPct}%` }}
          />
        ))}
      </div>
      <div className="pf-tx-stage-foot tabular pf-tx-fade" data-tx-p={stage.phase}>
        {milestoneNote ? (
          <>
            <span className="pf-tx-stage-mark is-wide">{milestoneNote}</span>
            <span className="is-narrow">{stage.rangeLabel}</span>
          </>
        ) : (
          stage.rangeLabel
        )}
      </div>
    </div>
  );
}

function PartPod({ part }: { part: TxPart }) {
  return (
    <div className="pf-tx-pod">
      <span className="pf-tx-rail pf-tx-grow" data-tx-p={part.phase} aria-hidden="true" />
      <div className="pf-tx-pod-head">
        <span className="pf-tx-pod-name">{part.label}</span>
        <span className="pf-tx-pod-meta tabular">
          <span className="is-wide">{part.rangeLabel}</span>
          <span className="is-narrow">{part.turns}t</span>
        </span>
      </div>
      <div className="pf-tx-rounds">
        {part.rounds.map((r) => (
          <div key={r.round} className="pf-tx-round">
            <span className="pf-tx-rtag tabular">R{r.round}</span>
            <div className="pf-tx-stack pf-tx-grow" data-tx-p={r.rivalsPhase}>
              {r.rivals.map((bar, i) => (
                <i key={i} className={`c${bar.slot}`} style={{ width: `${bar.relPct}%` }} />
              ))}
            </div>
            <div className="pf-tx-pick pf-tx-pop" data-tx-p={r.pickPhase}>
              {r.pick && <i className={`c${r.pick.slot}`} />}
            </div>
            <div className="pf-tx-stack is-rev pf-tx-grow" data-tx-p={r.reviewersPhase}>
              {r.reviewers.map((bar, i) => (
                <i key={i} className={`c${bar.slot} t`} style={{ width: `${Math.max(46, bar.relPct)}%` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RunChart({ value }: { value: RunChartValue }) {
  const model = buildTxRun(value);
  if (!model) return null;

  const rawCaption = str(value.caption);
  const caption = model.legacyCaption ? derivedCaption(model) : rawCaption;
  const countLabel = str(value.countLabel) || 'Turns';
  const fullLabel = str(value.fullLabel) || 'Work';
  const thinLabel = str(value.thinLabel) || 'Review';

  // Pick out key interior milestones for crisp stage annotations
  const interiorMilestones = model.milestones.filter(
    (m) => m.time > model.start && (!model.delivered || m.time < model.delivered.time)
  );
  const firstCodeMark = interiorMilestones[0] ?? null;
  const previewMark = interiorMilestones[1] ?? null;

  const hasParts = model.parts.length > 0;
  const hasClose = model.closeStages.length > 0;
  const partStartPhase = model.parts.length ? Math.min(...model.parts.map((p) => p.phase)) : 1;
  const closeStartPhase = hasClose ? model.closeStages[0].phase : 22;

  return (
    <FigureFrame
      kind="runChart"
      title={str(value.title)}
      label={str(value.label)}
      caption={caption || undefined}
      motion
    >
      <div
        className="pf-tx"
        style={{ '--pf-tx-steps': Math.max(1, model.readout.length - 1) } as Vars}
      >
        {/* Live clock + turn odometer and headline leverage equation */}
        <div className="pf-tx-top tabular" aria-hidden="true">
          <div className="pf-tx-readout">
            <span className="pf-tx-pulse" />
            <span className="pf-tx-odo is-clock">
              <span className="pf-tx-odo-track">
                {model.readout.map((step) => (
                  <span key={step.key}>{step.clock}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-sep">·</span>
            <span className="pf-tx-odo is-count">
              <span className="pf-tx-odo-track">
                {model.readout.map((step) => (
                  <span key={step.key}>{step.done}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-faint">
              /{model.turnCount} {countLabel}
            </span>
          </div>
          <div className="pf-tx-kpi">
            <span>
              <b>1</b> <span className="pf-tx-faint">Prompt</span>
            </span>
            <span className="pf-tx-sep">→</span>
            <span>
              <b>{model.agentCount}</b> <span className="pf-tx-faint">Agents</span>
            </span>
            <span className="pf-tx-sep">·</span>
            <b>{model.durationLabel}</b>
          </div>
        </div>

        {/* Zone 1: The Seed — abstracted Turning expression (teaches grammar, never copy-pastable) */}
        <div className="pf-tx-seed" aria-hidden="true">
          <span className="pf-tx-seed-rail" />
          <div className="pf-tx-seed-head">
            <span className="pf-tx-seed-who">
              <span className="pf-tx-accent-dot is-seed" />
              <b className="tabular">{model.promptTimeLabel}</b>
              <span className="pf-tx-faint">· {model.triggerLabel} · One Written Plan</span>
            </span>
            <span className="pf-tx-grammar is-wide">t() in order · p() blind in parallel</span>
          </div>
          <div className="pf-tx-code">
            <div className="pf-tx-code-line">
              <span className="pf-tx-kw">t</span>
              <span className="pf-tx-punc">(</span>
              <span className="pf-tx-redact">one-page goal</span>
              <span className="pf-tx-punc">,</span>
            </div>
            {model.expression.open.length > 0 && (
              <div className="pf-tx-code-line is-indent">
                {model.expression.open.map((tok, i) => (
                  <Fragment key={tok.text}>
                    <span className="pf-tx-tok pf-tx-fade" data-tx-p={tok.phase}>{tok.text}</span>
                    {(i < model.expression.open.length - 1 || hasParts || hasClose) && (
                      <span className="pf-tx-punc">, </span>
                    )}
                  </Fragment>
                ))}
              </div>
            )}
            {model.expression.parts && (
              <div className="pf-tx-code-line is-indent">
                <span className="pf-tx-tok is-parts pf-tx-fade" data-tx-p={model.expression.parts.phase}>
                  {model.expression.parts.text}
                </span>
                {hasClose && <span className="pf-tx-punc">,</span>}
              </div>
            )}
            {model.expression.close.length > 0 && (
              <div className="pf-tx-code-line is-indent">
                {model.expression.close.map((tok, i) => (
                  <Fragment key={tok.text}>
                    <span className="pf-tx-tok pf-tx-fade" data-tx-p={tok.phase}>{tok.text}</span>
                    {i < model.expression.close.length - 1 && <span className="pf-tx-punc">, </span>}
                  </Fragment>
                ))}
                <span className="pf-tx-punc">)</span>
              </div>
            )}
            {!hasClose && <span className="pf-tx-punc">)</span>}
          </div>
          <p className="pf-tx-grammar is-narrow">t() in order · p() blind in parallel</p>
        </div>

        {/* Stem from Seed to Opening Wave */}
        {model.openStages.length > 0 && (
          <>
            <div className="pf-tx-stem pf-tx-fade" data-tx-p={1} aria-hidden="true" />
            <div
              className="pf-tx-stage-row"
              style={{ '--cols': model.openStages.length } as Vars}
              aria-hidden="true"
            >
              {model.openStages.map((stage, i) => (
                <Fragment key={stage.key}>
                  {i > 0 && <span className="pf-tx-flow-arrow pf-tx-fade" data-tx-p={stage.phase}>→</span>}
                  <StageCard
                    stage={stage}
                    milestoneNote={
                      i === model.openStages.length - 1 && firstCodeMark
                        ? `${firstCodeMark.timeLabel.replace(/ [AP]M$/, '')} ${firstCodeMark.label}`
                        : undefined
                    }
                  />
                </Fragment>
              ))}
            </div>
          </>
        )}

        {/* Zone 2: Fan-Out into the Parallel Multi-Round Parts */}
        {hasParts && (
          <>
            <div className="pf-tx-bus is-fan pf-tx-fade" data-tx-p={partStartPhase} aria-hidden="true">
              <span className="pf-tx-bus-stem" />
              <span className="pf-tx-bus-rail">
                <span className="pf-tx-bus-drop is-l" />
                <span className="pf-tx-bus-drop is-m" />
                <span className="pf-tx-bus-drop is-r" />
              </span>
            </div>

            <div className="pf-tx-parts-wrap" aria-hidden="true">
              <div className="pf-tx-parts-head">
                <span className="pf-tx-parts-title">{model.partsHeading}</span>
                <span className="pf-tx-parts-key">
                  {model.partRounds > 1 ? `${model.partRounds} Rounds · ` : ''}
                  Rivals › Pick ┆ {model.allPartsCrossCompany ? 'Cross-Review' : 'Review'}
                </span>
              </div>
              <div className="pf-tx-parts">
                {model.parts.map((part) => (
                  <PartPod key={part.key} part={part} />
                ))}
              </div>
            </div>
          </>
        )}

        {/* Zone 3: Convergence into Assembly, Final Reviews, Fix, and Delivery */}
        {hasClose && (
          <>
            {hasParts ? (
              <div className="pf-tx-bus is-conv pf-tx-fade" data-tx-p={closeStartPhase} aria-hidden="true">
                <span className="pf-tx-bus-rail">
                  <span className="pf-tx-bus-drop is-l" />
                  <span className="pf-tx-bus-drop is-m" />
                  <span className="pf-tx-bus-drop is-r" />
                </span>
                <span className="pf-tx-bus-stem" />
              </div>
            ) : (
              <div className="pf-tx-stem pf-tx-fade" data-tx-p={closeStartPhase} aria-hidden="true" />
            )}

            <div
              className="pf-tx-stage-row is-close"
              style={{ '--cols': model.closeStages.length } as Vars}
              aria-hidden="true"
            >
              {model.closeStages.map((stage, i) => (
                <Fragment key={stage.key}>
                  {i > 0 && <span className="pf-tx-flow-arrow pf-tx-fade" data-tx-p={stage.phase}>→</span>}
                  <StageCard
                    stage={stage}
                    milestoneNote={
                      i === 0 && previewMark
                        ? `${previewMark.timeLabel.replace(/ [AP]M$/, '')} Preview`
                        : undefined
                    }
                  />
                </Fragment>
              ))}
            </div>
          </>
        )}

        {/* Convergence Endpoint: Delivered */}
        {model.delivered && (
          <>
            <div className="pf-tx-stem is-short pf-tx-fade" data-tx-p={model.delivered.phase} aria-hidden="true" />
            <div className="pf-tx-delivered pf-tx-pop" data-tx-p={model.delivered.phase} aria-hidden="true">
              <span className="pf-tx-accent-dot" />
              <b className="tabular">{model.delivered.timeLabel}</b>
              <span className="pf-tx-delivered-label">{model.delivered.label}</span>
              <span className="pf-tx-sep">·</span>
              <span className="pf-tx-delivered-meta tabular">
                {model.workTurns} {fullLabel.toLowerCase()} · {model.reviewTurns} {thinLabel.toLowerCase()}
              </span>
            </div>
          </>
        )}

        {/* Zone 4: Real Run Clock — all turns on one true time axis + quiet stretch */}
        <div className="pf-tx-clock" aria-hidden="true">
          <div className="pf-tx-clock-head">
            <span className="pf-tx-clock-title">
              Real Run Clock
              {model.timeZone ? <span className="pf-tx-faint"> · {model.timeZone}</span> : null}
            </span>
            {model.quietGap && (
              <span className="pf-tx-quiet-stat tabular">
                <b>{model.quietGap.durationLabel}</b> quiet · <b>{model.quietGap.turnsDoneBeforeEnd}/{model.turnCount}</b> done
              </span>
            )}
          </div>

          <div className="pf-tx-plot">
            {/* Human message row aligned 1:1 with the real turn trace below */}
            {model.markers.length > 0 && (
              <div className="pf-tx-me">
                {model.quietGap && (
                  <span
                    className="pf-tx-quiet-band"
                    style={{ left: `${model.quietGap.leftPct}%`, width: `${model.quietGap.widthPct}%` }}
                  >
                    <span className="pf-tx-quiet-tag tabular">
                      <span className="is-wide">
                        {model.triggerLabel}: {model.quietGap.startLabel.replace(/ AM$/, '')}–{model.quietGap.endLabel} quiet · {model.quietGap.turnsDoneBeforeEnd}/{model.turnCount} turns
                      </span>
                      <span className="is-narrow">
                        {model.triggerLabel}: {model.quietGap.durationLabel} quiet · {model.quietGap.turnsDoneBeforeEnd}/{model.turnCount}
                      </span>
                    </span>
                  </span>
                )}
                {model.markers.map((m, i) => (
                  <span
                    key={i}
                    className={m.accent ? 'pf-tx-dot is-accent' : 'pf-tx-dot'}
                    style={{ left: `${m.pct}%` }}
                  />
                ))}
              </div>
            )}

            {/* Single-layer SVG micro-trace grouped into <=5 paths by maker (zero duplicated bars) */}
            <div className="pf-tx-trace">
              {interiorMilestones.map((m) => (
                <span key={m.label} className="pf-tx-guide" style={{ left: `${m.pct}%` }} />
              ))}
              <svg
                className="pf-tx-trace-svg"
                viewBox={`0 0 ${maxSafeTraceWidth} ${model.traceHeight}`}
                preserveAspectRatio="none"
                focusable="false"
              >
                {model.tracePaths.map((p) => (
                  <path key={p.slot} d={p.d} className={`c${p.slot}`} />
                ))}
              </svg>
            </div>

            {/* One translucent sweep veil with accent playhead — replaces 200+ duplicate bar nodes */}
            <div className="pf-tx-veil-clip">
              <span className="pf-tx-veil" />
            </div>
          </div>

          {/* Clock axis */}
          <div className="pf-tx-axis tabular">
            {model.axisTicks.map((tick) => (
              <span
                key={tick.minutes}
                data-minor={tick.minor ? '' : undefined}
                data-edge={tick.edge}
                style={{ left: `${tick.pct}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>

          {/* Milestones summary strip */}
          {(interiorMilestones.length > 0 || model.later.length > 0) && (
            <div className="pf-tx-milestones tabular">
              {interiorMilestones.map((m) => (
                <span key={m.label}>
                  <b>{m.timeLabel}</b> {m.label}
                </span>
              ))}
              {model.later.map((m) => (
                <span key={m.label} className="is-later">
                  <b>{m.timeLabel}</b> {m.label} →
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Zone 5: Compact Legend with real agent counts */}
        <div className="pf-tx-legend" aria-hidden="true">
          <ul>
            {model.categories.map((cat) => (
              <li key={cat.key}>
                <span className={`pf-run-key pf-run-c${cat.slot}`} />
                {cat.label}
                <span className="pf-tx-faint tabular">({cat.agents})</span>
              </li>
            ))}
          </ul>
          {model.reviewTurns > 0 && (
            <ul className="is-roles">
              <li>
                <span className="pf-run-key is-full" />
                {fullLabel}
                <span className="pf-tx-faint tabular">({model.workTurns})</span>
              </li>
              <li>
                <span className="pf-run-key is-thin" />
                {thinLabel}
                <span className="pf-tx-faint tabular">({model.reviewTurns})</span>
              </li>
            </ul>
          )}
        </div>

        {/* Concise, complete text alternative for screen readers */}
        <div className="sr-only">
          <p>
            One written t(x) plan sent at {model.promptTimeLabel}
            {model.timeZone ? ` ${model.timeZone}` : ''} expanded into {model.agentCount} agents and{' '}
            {model.turnCount} turns ({model.workTurns} {fullLabel.toLowerCase()}, {model.reviewTurns}{' '}
            {thinLabel.toLowerCase()}) over {model.durationLabel}, ending at {model.endLabel}.
          </p>
          <p>
            Model makers:{' '}
            {model.categories.map((c) => `${c.label} ${c.agents} agents (${c.turns} turns)`).join('; ')}.
          </p>
          {model.quietGap && (
            <p>
              Quiet stretch: no messages from {model.triggerLabel} between {model.quietGap.startLabel} and{' '}
              {model.quietGap.endLabel} ({model.quietGap.durationLabel}), during which{' '}
              {model.quietGap.turnsDoneBeforeEnd} of {model.turnCount} turns finished.
            </p>
          )}
          <ul>
            {model.openStages.map((s) => (
              <li key={s.key}>
                {s.label}: {s.agents} agent{s.agents === 1 ? '' : 's'}, {s.turns} turn{s.turns === 1 ? '' : 's'} (
                {s.makers.join(', ')}), {s.rangeLabel}.
              </li>
            ))}
            {model.parts.map((p) => (
              <li key={p.key}>
                {p.label}: {p.agents} agents, {p.turns} turns across {p.rounds.length} round
                {p.rounds.length === 1 ? '' : 's'} ({p.rangeLabel}); built by {p.builderMakers.join(', ')},
                reviewed by {p.reviewerMakers.join(', ')}
                {p.crossCompany ? ' (cross-company)' : ''}.
              </li>
            ))}
            {model.closeStages.map((s) => (
              <li key={s.key}>
                {s.label}: {s.agents} agent{s.agents === 1 ? '' : 's'}, {s.turns} turn{s.turns === 1 ? '' : 's'} (
                {s.makers.join(', ')}), {s.rangeLabel}.
              </li>
            ))}
          </ul>
          {(model.milestones.length > 0 || model.later.length > 0) && (
            <p>
              Milestones:{' '}
              {[
                ...model.milestones.map((m) => `${m.timeLabel} ${m.label}`),
                ...model.later.map((m) => `${m.timeLabel} ${m.label}`),
              ].join('; ')}
              .
            </p>
          )}
        </div>
      </div>
    </FigureFrame>
  );
}

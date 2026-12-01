'use client';

import { Fragment, type CSSProperties } from 'react';

import type {
  TxPartTuple,
  TxPipTuple,
  TxStageTuple,
  TxSundayPayload,
} from '@/app/types/tx-sunday';

type Vars = CSSProperties & Record<`--${string}`, string | number>;

function Pip({ pip, review }: { pip: TxPipTuple; review?: boolean }) {
  return (
    <span
      className={`pf-tx-pip pf-run-c${pip[0]} pf-tx-w${pip[1]}${review ? ' is-review' : ''}`}
    />
  );
}

function StagePod({ stage }: { stage: TxStageTuple }) {
  const [, label, agents, reviewOnly, pips, rangeLabel, badge, badgeShort, badgeWave] = stage;
  const firstWave = pips.length > 0 ? Math.min(...pips.map((p) => p[1])) : 1;
  return (
    <div className="pf-tx-pod">
      <div className={`pf-tx-pod-head pf-tx-soft pf-tx-w${firstWave}`}>
        <span className="pf-tx-pod-name">{label}</span>
        <span className="pf-tx-pod-count tabular">{agents}</span>
      </div>
      <div className="pf-tx-pod-pips">
        {pips.map((pip, idx) => (
          <Pip key={idx} pip={pip} review={reviewOnly} />
        ))}
      </div>
      <div className="pf-tx-pod-foot tabular">
        {badge ? (
          <b className={`pf-tx-badge pf-tx-soft pf-tx-w${badgeWave ?? firstWave}`}>
            {badgeShort && badgeShort !== badge ? (
              <>
                <span className="pf-tx-wide">{badge}</span>
                <span className="pf-tx-narrow">{badgeShort}</span>
              </>
            ) : (
              badge
            )}
          </b>
        ) : (
          <span className={`pf-tx-soft pf-tx-w${firstWave}`}>{rangeLabel}</span>
        )}
      </div>
    </div>
  );
}

function PartCard({ part }: { part: TxPartTuple }) {
  const [, label, turns, rangeLabel, rounds] = part;
  const partWaves = rounds.flatMap((r) => [
    ...r[1].map((p) => p[1]),
    ...(r[2] ? [r[2][1]] : []),
    ...r[3].map((p) => p[1]),
  ]);
  const firstWave = partWaves.length > 0 ? Math.min(...partWaves) : 3;

  return (
    <div className="pf-tx-part">
      <div className={`pf-tx-part-head pf-tx-soft pf-tx-w${firstWave}`}>
        <span className="pf-tx-part-name">{label}</span>
        <span className="pf-tx-part-meta tabular">{`${turns}t`}</span>
      </div>

      <div className="pf-tx-rounds">
        {rounds.map(([roundNum, rivals, pick, reviewers]) => (
          <div key={roundNum} className="pf-tx-round">
            <span className="pf-tx-rtag tabular">{`R${roundNum}`}</span>
            <span className="pf-tx-rivals">
              {rivals.map((pip, idx) => (
                <Pip key={idx} pip={pip} />
              ))}
            </span>
            <span className="pf-tx-micro">▸</span>
            {pick && (
              <span className="pf-tx-pick">
                <Pip pip={pick} />
              </span>
            )}
            <span className="pf-tx-wall" />
            <span className="pf-tx-revs">
              {reviewers.map((pip, idx) => (
                <Pip key={idx} pip={pip} review />
              ))}
            </span>
          </div>
        ))}
      </div>

      <div className="pf-tx-part-foot tabular">{rangeLabel}</div>
    </div>
  );
}

/**
 * Stateless presentation component for the Sunday t(x) expansion diagram.
 * Receives a compact tuple payload from Server Component RunChart so Next.js
 * renders full SSR HTML (for no-JS and reduced-motion readers) while sending
 * only the compact payload — zero duplicated pip JSX — in RSC Flight.
 */
export function TxSundayDiagram({ data }: { data: TxSundayPayload }) {
  const stepCount = Math.max(1, data.steps.length - 1);
  const turnsTail = ` of ${data.turns} ${data.countLabel}`;
  const subline = data.timeZone ? `${data.durationLabel} · ${data.timeZone}` : data.durationLabel;

  return (
    <div className="pf-tx" style={{ '--pf-tx-steps': stepCount } as Vars}>
      {/* Hero leverage band: display-scale 1 Plan -> 51 Agents odometer + true end-based clock & turns. */}
      <div className="pf-tx-hero tabular" aria-hidden="true">
        <div className="pf-tx-ratio">
          <span>1 Plan</span>
          <span className="pf-tx-ratio-arrow">→</span>
          <span className="pf-tx-odo is-hero">
            <span className="pf-tx-odo-track">
              {data.steps.map((s, idx) => (
                <span key={idx}>{s[2]}</span>
              ))}
            </span>
          </span>
          <span className="pf-tx-ratio-unit">Agents</span>
        </div>

        <div className="pf-tx-status">
          <p className="pf-tx-readout">
            <span className="pf-tx-odo is-clock">
              <span className="pf-tx-odo-track">
                {data.steps.map((s, idx) => (
                  <span key={idx}>{s[0]}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-faint"> · </span>
            <span className="pf-tx-odo is-count">
              <span className="pf-tx-odo-track">
                {data.steps.map((s, idx) => (
                  <span key={idx}>{s[1]}</span>
                ))}
              </span>
            </span>
            <span className="pf-tx-faint">{turnsTail}</span>
            <span className="pf-tx-narrow pf-tx-dur pf-tx-faint">{` · ${data.durationLabel}`}</span>
          </p>
          <p className="pf-tx-subline">{subline}</p>
        </div>
      </div>

      {/* Origin card: abstracted t(x) plan (always bright for the opening hero beat) + live Me clock strip. */}
      <div className="pf-tx-origin" aria-hidden="true">
        <div className="pf-tx-expr">
          <div className="pf-tx-expr-head">
            <span>
              <b>{data.promptTime}</b>
              <span className="pf-tx-wide"> · One Written Plan </span>
              <span className="pf-tx-narrow"> · One Plan </span>
              <span className="pf-tx-faint pf-tx-nowrap">{`(${data.planLength})`}</span>
            </span>
            <span className="pf-tx-faint pf-tx-gkey">{data.grammarKey}</span>
          </div>
          <div className="pf-tx-code">
            <div className="pf-tx-clause">
              <span className="pf-tx-cl-bg is-cl0" />
              <span className="pf-tx-line">
                <i className="pf-tx-fn">t</i>(goal,
              </span>
              <span className="pf-tx-line is-in1">
                <i className="pf-tx-fn">p</i>(<b>6</b> scouts), <i className="pf-tx-fn">p</i>(<b>2</b> design), pick,
              </span>
            </div>
            <div className="pf-tx-clause">
              <span className="pf-tx-cl-bg is-cl1" />
              <span className="pf-tx-line is-in1">
                <i className="pf-tx-fn">p</i>(<b>6</b> parts × <i className="pf-tx-fn">t</i>(<b>2</b> rounds,
              </span>
              <span className="pf-tx-line is-in2">
                <i className="pf-tx-fn">p</i>(<b>2–3</b> rivals), pick, <i className="pf-tx-fn">p</i>(<b>2</b> reviews))),
              </span>
            </div>
            <div className="pf-tx-clause">
              <span className="pf-tx-cl-bg is-cl2" />
              <span className="pf-tx-line is-in1">
                assemble, <i className="pf-tx-fn">p</i>(<b>6</b> final reviews), fix)
              </span>
            </div>
          </div>
        </div>

        <div className="pf-tx-human">
          <span className="pf-tx-human-label">{data.humanLabel}</span>
          <div className="pf-tx-human-track">
            {data.quiet && (
              <span
                className="pf-tx-quiet"
                style={{ left: `${data.quiet.left}%`, width: `${data.quiet.width}%` }}
              >
                <span className="pf-tx-quiet-pill tabular">
                  <span className="pf-tx-wide">{`${data.quiet.range} quiet · ${data.quiet.done}/${data.turns}`}</span>
                  <span className="pf-tx-narrow">
                    <span className="pf-tx-qword">{`${data.quiet.shortRange} quiet · ${data.quiet.done}/${data.turns}`}</span>
                    <span className="pf-tx-qshort">{`${data.quiet.shortRange} · ${data.quiet.done}/${data.turns}`}</span>
                  </span>
                </span>
              </span>
            )}
            {data.dots.map((dot, idx) => (
              <span
                key={idx}
                className={dot[1] ? 'pf-tx-dot is-accent' : 'pf-tx-dot'}
                style={{ left: `${dot[0]}%` }}
              />
            ))}
            <span className="pf-tx-playhead-wrap">
              <span className="pf-tx-playhead" />
            </span>
          </div>
        </div>
      </div>

      <div className="pf-tx-stem is-in" aria-hidden="true" />

      <div className="pf-tx-stages" aria-hidden="true">
        {data.pre.map((stage, idx) => (
          <Fragment key={stage[0]}>
            {idx > 0 && <span className="pf-tx-arrow">▸</span>}
            <StagePod stage={stage} />
          </Fragment>
        ))}
      </div>

      <div className="pf-tx-bus is-fan" aria-hidden="true">
        <i className="pf-tx-bus-stem" />
        <i className="pf-tx-bus-bar" />
        <i className="pf-tx-bus-mid" />
      </div>

      <div className="pf-tx-crucible" aria-hidden="true">
        <div className="pf-tx-crucible-head">
          <div className="pf-tx-crucible-title">
            <span>
              <span className="pf-tx-wide">{data.crucibleHeading}</span>
              <span className="pf-tx-narrow">Six Parts Side by Side</span>
            </span>
            <span className="pf-tx-faint tabular">
              <span className="pf-tx-wide">{`${data.crucibleAgents} agents · ${data.crucibleTurns} turns`}</span>
              <span className="pf-tx-narrow">{`${data.crucibleAgents}a · ${data.crucibleTurns}t`}</span>
            </span>
          </div>
          <p className="pf-tx-crucible-key">
            <span className="pf-tx-wide">R1 &amp; R2: Blind Rivals ▸ Pick ┆ Other-Company Reviews</span>
            <span className="pf-tx-narrow">R1 &amp; R2: Rivals ▸ Pick ┆ Cross-Review</span>
          </p>
        </div>

        <div className="pf-tx-parts">
          {data.parts.map((part) => (
            <PartCard key={part[0]} part={part} />
          ))}
        </div>
      </div>

      <div className="pf-tx-bus is-converge" aria-hidden="true">
        <i className="pf-tx-bus-bar" />
        <i className="pf-tx-bus-mid" />
        <i className="pf-tx-bus-stem" />
      </div>

      <div className="pf-tx-stages is-post" aria-hidden="true">
        {data.post.map((stage, idx) => (
          <Fragment key={stage[0]}>
            {idx > 0 && <span className="pf-tx-arrow">▸</span>}
            <StagePod stage={stage} />
          </Fragment>
        ))}
      </div>

      <div className="pf-tx-stem is-out" aria-hidden="true" />

      <div className="pf-tx-outcome pf-tx-w17" aria-hidden="true">
        <div className="pf-tx-outcome-main">
          <span className="pf-tx-seal" />
          <span className="pf-tx-outcome-title">
            <b className="pf-tx-outcome-time tabular">{data.deliveredTime}</b>
            <span className="pf-tx-faint"> · </span>
            {data.outcomeTitle}
          </span>
        </div>
        <div className="pf-tx-outcome-meta tabular">
          <span>{data.outcomeTests}</span>
          {data.later.map(([time, label]) => (
            <span key={`${time}${label}`} className="pf-tx-later">
              <span className="pf-tx-wide pf-tx-faint">· </span>
              <b>{time}</b>
              {` ${label} `}
              <span className="pf-tx-faint">→</span>
            </span>
          ))}
        </div>
      </div>

      <div className="pf-tx-legend" aria-hidden="true">
        <ul className="pf-tx-makers">
          {data.makers.map(([slot, label, shortLabel, agents]) => (
            <li key={slot}>
              <span className={`pf-tx-swatch pf-run-c${slot}`} />
              <span>
                {shortLabel !== label ? (
                  <>
                    <span className="pf-tx-wide">{label}</span>
                    <span className="pf-tx-narrow">{shortLabel}</span>
                  </>
                ) : (
                  label
                )}
                <i className="pf-tx-swatch-n tabular">{` ${agents}`}</i>
              </span>
            </li>
          ))}
        </ul>
        <ul className="pf-tx-role-key">
          <li>
            <span className="pf-tx-swatch is-work" />
            {`${data.fullLabel} (${data.workTurns})`}
          </li>
          <li>
            <span className="pf-tx-swatch is-review" />
            {`${data.thinLabel} (${data.reviewTurns})`}
          </li>
          <li>
            <span className="pf-tx-wall is-key" />
            <span className="pf-tx-wide">Different company</span>
            <span className="pf-tx-narrow">Other company</span>
          </li>
        </ul>
      </div>

      <div className="sr-only">
        <p>{data.srSummary.overview}</p>
        {data.srSummary.human && <p>{data.srSummary.human}</p>}
        <p>{data.srSummary.makers}</p>
        <ul>
          {data.srSummary.stages.map((line, idx) => (
            <li key={idx}>{line}</li>
          ))}
        </ul>
        <p>{data.srSummary.outcome}</p>
      </div>
    </div>
  );
}

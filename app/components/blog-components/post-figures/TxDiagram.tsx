'use client';

import type { CSSProperties } from 'react';

import type { TxDiagramData, TxPartData, TxPipTuple, TxStagePodData } from '@/app/types/run-figures';

/**
 * Stateless client leaf for the `t(x)` execution manifold. Server-rendered to
 * complete static HTML (so no-JS and crawlers get every pip and label), while
 * Next.js Flight serializes only the compact `TxDiagramData` tuple payload
 * instead of duplicating 400+ virtual-DOM nodes in the inline RSC script.
 */
type Vars = CSSProperties & Record<`--${string}`, string | number>;

function Pip({ tuple, pick }: { tuple: TxPipTuple; pick?: boolean }) {
  const [slot, wave, review] = tuple;
  return (
    <span
      className={`pf-tx-pip pf-run-c${slot} pf-tx-w${wave}${review ? ' is-review' : ''}${pick ? ' is-pick' : ''}`}
    />
  );
}

function StagePod({ pod }: { pod: TxStagePodData }) {
  const footCls = pod.footWave !== undefined ? `pf-tx-pod-foot tabular pf-tx-w${pod.footWave}` : 'pf-tx-pod-foot tabular';
  return (
    <div className="pf-tx-pod">
      <div className="pf-tx-pod-head">
        <span className="pf-tx-pod-name">
          {pod.shortLabel ? (
            <>
              <span className="pf-tx-wide">{pod.label}</span>
              <span className="pf-tx-narrow">{pod.shortLabel}</span>
            </>
          ) : (
            pod.label
          )}
        </span>
        {pod.countTag && <span className="pf-tx-pod-count tabular">{pod.countTag}</span>}
      </div>
      <div className="pf-tx-pod-pips">
        {pod.pips.map((t, idx) => (
          <Pip key={idx} tuple={t} />
        ))}
      </div>
      <div className={footCls}>
        {pod.shortFoot && pod.shortFoot !== pod.foot ? (
          <>
            <span className="pf-tx-wide">{pod.foot}</span>
            <span className="pf-tx-narrow">{pod.shortFoot}</span>
          </>
        ) : (
          pod.foot
        )}
      </div>
      {pod.marks && <div className="pf-tx-pod-marks tabular">{pod.marks.join(', ')}</div>}
    </div>
  );
}

function PartCard({ part }: { part: TxPartData }) {
  return (
    <div className="pf-tx-part">
      <div className="pf-tx-part-head">
        <span className="pf-tx-part-name">{part.label}</span>
        <span className="pf-tx-part-meta tabular">{part.turns}t</span>
      </div>

      {part.rows.length > 0 ? (
        <div className="pf-tx-rounds">
          {part.rows.map((row) => (
            <div key={row.round} className="pf-tx-round-row">
              {part.rounds > 1 && <span className="pf-tx-rtag tabular">R{row.round}</span>}
              <span className="pf-tx-rgroup">
                {row.builders.map((t, idx) => (
                  <Pip key={idx} tuple={t} />
                ))}
              </span>
              {(row.pick || row.reviewers.length > 0) && <span className="pf-tx-rarrow">▸</span>}
              {row.pick && <Pip tuple={row.pick} pick />}
              {row.reviewers.length > 0 && (
                <>
                  <span className={part.crossCompany ? 'pf-tx-wall' : 'pf-tx-rsep'} />
                  <span className="pf-tx-rgroup is-rev">
                    {row.reviewers.map((t, idx) => (
                      <Pip key={idx} tuple={t} />
                    ))}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="pf-tx-flat">
          {part.flat?.map((t, idx) => (
            <Pip key={idx} tuple={t} />
          ))}
        </div>
      )}

      <div className="pf-tx-part-foot tabular">{part.range}</div>
      {part.marks && <div className="pf-tx-pod-marks tabular">{part.marks.join(', ')}</div>}
    </div>
  );
}

export default function TxDiagram({ data }: { data: TxDiagramData }) {
  const hasPre = data.pre.length > 0;
  const hasParts = data.parts.length > 0;
  const hasPost = data.post.length > 0;
  const anyCross = data.parts.some((p) => p.crossCompany);

  return (
    <div className="pf-tx" style={{ '--pf-tx-steps': Math.max(1, data.steps.length - 1) } as Vars}>
      {/* Display-scale leverage headline + synchronized end-based turn odometer. */}
      <div className="pf-tx-headbar tabular" aria-hidden="true">
        <p className="pf-tx-hero">
          {data.sunday && (
            <>
              <span className="pf-tx-nowrap">
                <strong className="pf-tx-hero-num">1</strong> Plan
              </span>
              <span className="pf-tx-faint"> → </span>
            </>
          )}
          {data.agents > 0 && (
            <>
              <span className="pf-tx-nowrap">
                <strong className="pf-tx-hero-num">{data.agents}</strong> Agents
              </span>
              <span className="pf-tx-faint"> · </span>
            </>
          )}
          <span className="pf-tx-nowrap">
            <strong className="pf-tx-hero-num">{data.total}</strong> Turns
          </span>
          <span className="pf-tx-faint"> · </span>
          <span className="pf-tx-nowrap">
            <strong className="pf-tx-hero-num">{data.duration}</strong>
          </span>
        </p>

        <p className="pf-tx-readout">
          <span className="pf-tx-odo">
            <span className="pf-tx-odo-track">
              {data.steps.map(([label], idx) => (
                <span key={`t${idx}`}>{label}</span>
              ))}
            </span>
          </span>
          <span className="pf-tx-faint"> · </span>
          <span className="pf-tx-odo is-count">
            <span className="pf-tx-odo-track">
              {data.steps.map(([, done], idx) => (
                <span key={`c${idx}`}>{done}</span>
              ))}
            </span>
          </span>
          <span className="pf-tx-faint">
            {' '}
            of {data.total} {data.countLabel}
          </span>
        </p>
      </div>

      {/* Origin: structural t(x) plan (on Sunday block) + human/marker tracks with live playhead. */}
      {(data.sunday || data.tracks.length > 0) && (
        <div className="pf-tx-origin" aria-hidden="true">
          {data.sunday && (
            <div className="pf-tx-expr">
              <div className="pf-tx-expr-head">
                <span>
                  <b>1:49 AM</b> · One Written Plan <span className="pf-tx-faint pf-tx-nowrap">(about a page)</span>
                </span>
                <span className="pf-tx-faint pf-tx-expr-tag">t() in order · p() in parallel</span>
              </div>
              <div className="pf-tx-code">
                <div className="pf-tx-clause">
                  <span className="pf-tx-cl-bg is-cl0" />
                  <span className="pf-tx-line">
                    <i className="pf-tx-fn">t</i>(goal, <i className="pf-tx-fn">p</i>(<b>6</b> scouts), <i className="pf-tx-fn">p</i>(<b>2</b> design), pick,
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
                    <i className="pf-tx-fn">p</i>(<b>2-3</b> rivals), pick, <i className="pf-tx-fn">p</i>(<b>2</b> reviews))),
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

          {data.tracks.map((tr, tIdx) => (
            <div key={tr.label + tIdx} className="pf-tx-human">
              <span className="pf-tx-human-label">{tr.label}</span>
              <div className="pf-tx-human-track">
                {tr.quiet && (
                  <span
                    className="pf-tx-quiet"
                    style={{ left: `${tr.quiet.left}%`, width: `${tr.quiet.width}%` }}
                  >
                    <span className="pf-tx-quiet-pill tabular">{tr.quiet.label}</span>
                  </span>
                )}
                {tIdx === 0 && (
                  <span
                    className={
                      data.playheadStops ? 'pf-tx-playhead is-sunday' : 'pf-tx-playhead is-linear'
                    }
                  />
                )}
                {tr.dots.map((dot, dIdx) => (
                  <span
                    key={dIdx}
                    className={
                      dot.accent
                        ? `pf-tx-dot is-accent${dot.wave !== undefined ? ` pf-tx-w${dot.wave}` : ''}`
                        : 'pf-tx-dot'
                    }
                    style={{ left: `${dot.left}%` }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Band 1: Origin -> Scouts (left entry), then 3-up Scouts -> Design -> Pick. */}
      {hasPre && (
        <div className="pf-tx-band" aria-hidden="true">
          {(data.sunday || data.tracks.length > 0) && (
            <svg className="pf-tx-bus is-pre" viewBox="0 0 600 12" preserveAspectRatio="none" focusable="false">
              <path d="M300 0V6H98V12" className="pf-tx-bus-line" />
              <path d="M300 0V6H98V12" className="pf-tx-bus-pulse is-p1" />
            </svg>
          )}
          <div className="pf-tx-stage-row" data-count={data.pre.length}>
            {data.pre.map((pod, idx) => (
              <div key={pod.key} className="pf-tx-stage-step">
                {idx > 0 && <span className="pf-tx-arrow">▸</span>}
                <StagePod pod={pod} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Band 2: Pick (right) -> Parallel Crucible manifold + 6-part R1/R2 grid. */}
      {hasParts && (
        <div className="pf-tx-band" aria-hidden="true">
          {(hasPre || data.sunday) && (
            <svg className="pf-tx-bus is-fan" viewBox="0 0 600 16" preserveAspectRatio="none" focusable="false">
              <g className="pf-tx-wide">
                <path d="M500 0V16M100 7H500M100 7V16M300 7V16" className="pf-tx-bus-line" />
                <path d="M500 0V16M100 7H500M100 7V16M300 7V16" className="pf-tx-bus-pulse is-p2" />
              </g>
              <g className="pf-tx-narrow">
                <path d="M500 0V7H150M150 7V16M450 7V16" className="pf-tx-bus-line" />
                <path d="M500 0V7H150M150 7V16M450 7V16" className="pf-tx-bus-pulse is-p2" />
              </g>
            </svg>
          )}

          <div className="pf-tx-crucible">
            {data.crucibleHeading && (
              <div className="pf-tx-crucible-head">
                <div className="pf-tx-crucible-title">
                  <span>{data.crucibleHeading}</span>
                  {data.crucibleTotals && (
                    <span className="pf-tx-faint tabular">{data.crucibleTotals}</span>
                  )}
                </div>
                {data.crucibleSub && <p className="pf-tx-crucible-key">{data.crucibleSub}</p>}
              </div>
            )}

            <div className="pf-tx-parts" data-count={data.parts.length}>
              {data.parts.map((part) => (
                <PartCard key={part.key} part={part} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Band 3: Crucible -> Assemble (left entry), then 3-up Assemble -> Final Reviews -> Fix. */}
      {hasPost && (
        <div className="pf-tx-band" aria-hidden="true">
          {hasParts && (
            <svg className="pf-tx-bus is-converge" viewBox="0 0 600 16" preserveAspectRatio="none" focusable="false">
              <g className="pf-tx-wide">
                <path d="M100 0V16M300 0V8M500 0V8M100 8H500" className="pf-tx-bus-line" />
                <path d="M100 0V16M300 0V8M500 0V8M100 8H500" className="pf-tx-bus-pulse is-p3" />
              </g>
              <g className="pf-tx-narrow">
                <path d="M150 0V8M450 0V8M98 8H450M98 8V16" className="pf-tx-bus-line" />
                <path d="M150 0V8M450 0V8M98 8H450M98 8V16" className="pf-tx-bus-pulse is-p3" />
              </g>
            </svg>
          )}

          <div className="pf-tx-stage-row is-post" data-count={data.post.length}>
            {data.post.map((pod, idx) => (
              <div key={pod.key} className="pf-tx-stage-step">
                {idx > 0 && <span className="pf-tx-arrow">▸</span>}
                <StagePod pod={pod} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outcome capstone: set in Geist Sans, aligned strictly to the final wave step. */}
      <div className={`pf-tx-outcome pf-tx-w${data.outcomeWave}`} aria-hidden="true">
        <div className="pf-tx-outcome-main">
          <span className="pf-tx-seal" />
          <span className="pf-tx-outcome-title">{data.outcomeTitle}</span>
        </div>
        {(data.outcomeMeta || data.later.length > 0) && (
          <div className="pf-tx-outcome-meta tabular">
            {data.outcomeMeta && <span>{data.outcomeMeta}</span>}
            {data.later.map(([time, label]) => (
              <span key={`${time}${label}`} className="pf-tx-later">
                <b>{time}</b> {label} <span className="pf-tx-faint">→</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Compact 2-row legend. */}
      <div className="pf-tx-legend" aria-hidden="true">
        <ul>
          {data.legendTitle && <li className="pf-tx-legend-lead">{data.legendTitle}:</li>}
          {data.categories.map((cat) => (
            <li key={cat.slot}>
              <span className={`pf-tx-swatch pf-run-c${cat.slot}`} />
              <span>
                {cat.shortLabel ? (
                  <>
                    <span className="pf-tx-wide">{cat.label}</span>
                    <span className="pf-tx-narrow">{cat.shortLabel}</span>
                  </>
                ) : (
                  cat.label
                )}
                {cat.agents > 0 && <i className="pf-tx-swatch-n tabular"> {cat.agents}</i>}
              </span>
            </li>
          ))}
        </ul>
        <div className="pf-tx-legend-sub">
          {data.hasThin && (
            <ul className="pf-tx-role-key">
              <li>
                <span className="pf-tx-swatch is-work" />
                {data.fullLabel}
              </li>
              <li>
                <span className="pf-tx-swatch is-review" />
                {data.thinLabel}
              </li>
              {anyCross && (
                <li>
                  <span className="pf-tx-wall is-key" />
                  <span className="pf-tx-wide">Other-Company Wall</span>
                  <span className="pf-tx-narrow">Company Wall</span>
                </li>
              )}
            </ul>
          )}
          {data.timeZone && <span className="pf-tx-zone">{data.timeZone}</span>}
        </div>
      </div>

      {/* Complete accessible summary (includes origin, milestones, human gap, final verdict, and test counts). */}
      <div className="sr-only">
        {data.srSummary.map((line, idx) => (
          <p key={idx}>{line}</p>
        ))}
        {data.srStages.length > 0 && (
          <ul>
            {data.srStages.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

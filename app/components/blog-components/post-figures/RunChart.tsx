import { Fragment, type CSSProperties } from 'react';

import type { RunChartValue } from '@/app/types/run-figures';
import {
  buildRunChart,
  runClockLabel,
  runPercent,
  type RunGroupModel,
  type RunTick,
} from '@/app/lib/run-chart';
import {
  buildSundayPayload,
  isSundayRunBlock,
  resolveSundayCaption,
} from '@/app/lib/tx-sunday';

import { FigureFrame } from './Frame';
import { TxSundayDiagram } from './TxSundayDiagram';

/**
 * Renders a `runChart` Sanity block.
 * - For the exact Sunday Nov 8 block (`cb196379931f`), builds a compact
 *   17-step end-based payload on the server and renders `TxSundayDiagram`
 *   (full SSR HTML + compact tuple prop in RSC Flight, zero duplicated pip JSX).
 * - For any other `runChart` block, preserves the complete generic Gantt chart
 *   semantics (every group, lane, span, marker, and milestone) in a single DOM
 *   layer without leaking any Sunday-specific copy.
 */
type Vars = CSSProperties & Record<`--${string}`, string | number>;
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function GenericLayer({ groups }: { groups: RunGroupModel[] }) {
  return (
    <div className="pf-run-layer">
      {groups.map((group) => (
        <Fragment key={group.key}>
          {group.heading && <div className="pf-run-heading" />}
          <div className="pf-run-g" style={{ '--rows': group.rows } as Vars}>
            {group.bars.map((bar, i) => (
              <span
                key={`b${i}`}
                className={`pf-run-bar pf-run-c${bar.slot}${bar.thin ? ' is-thin' : ''}`}
                style={{ '--r': bar.row, left: `${bar.left}%`, width: `${bar.width}%` } as Vars}
              />
            ))}
            {group.dots.map((dot, i) => (
              <span
                key={`d${i}`}
                className={dot.accent ? 'pf-run-dot is-accent' : 'pf-run-dot'}
                style={{ '--r': dot.row, left: `${dot.left}%` } as Vars}
              />
            ))}
          </div>
        </Fragment>
      ))}
    </div>
  );
}

function Axis({ ticks, bottom }: { ticks: RunTick[]; bottom?: boolean }) {
  const from = ticks[0]?.minutes ?? 0;
  const span = (ticks.at(-1)?.minutes ?? from + 60) - from || 60;
  return (
    <div className={bottom ? 'pf-run-axis is-bottom tabular' : 'pf-run-axis tabular'}>
      {ticks.map((tick) => {
        const [hour, meridiem] = tick.label.split(' ');
        return (
          <span
            key={tick.minutes}
            data-minor={tick.minor ? '' : undefined}
            style={{ left: `${runPercent(tick.minutes, { from, to: from + span })}%` }}
          >
            {hour}
            <i data-keep={tick.meridiem ? '' : undefined}> {meridiem}</i>
          </span>
        );
      })}
    </div>
  );
}

export default function RunChart({ value }: { value: RunChartValue }) {
  if (isSundayRunBlock(value)) {
    const payload = buildSundayPayload(value);
    if (!payload) return null;
    return (
      <FigureFrame
        kind="runChart"
        title={str(value.title)}
        label={str(value.label)}
        caption={resolveSundayCaption(value)}
        motion
      >
        <TxSundayDiagram data={payload} />
      </FigureFrame>
    );
  }

  const model = buildRunChart(value);
  if (!model) return null;
  const { window, groups, readout, total } = model;
  const hours = (window.to - window.from) / 60;
  const longest = Math.min(24, Math.max(2, ...groups.map((g) => g.label.length)));
  const countLabel = str(value.countLabel) || 'Turns Done';
  const thinLabel = str(value.thinLabel);
  const fullLabel = str(value.fullLabel);
  const timeZone = str(value.timeZone);
  const legendTitle = str(value.legendTitle);
  const rows = groups.reduce((n, g) => n + g.rows, 0);
  const marks = [
    ...model.milestones.map((m) => `${m.time} ${m.label}`),
    ...model.later.map((m) => `${m.time} ${m.label}`),
  ];

  return (
    <FigureFrame
      kind="runChart"
      title={str(value.title)}
      label={str(value.label)}
      caption={str(value.caption)}
      motion
    >
      <div
        className="pf-run"
        style={
          {
            '--pf-run-hours': hours,
            '--pf-run-steps': readout.length - 1,
            '--pf-run-side-ch': longest,
          } as Vars
        }
      >
        <p className="pf-run-readout tabular" aria-hidden="true">
          <span className="pf-run-odo">
            <span className="pf-run-odo-track">
              {readout.map((step) => (
                <span key={step.minutes}>{step.label}</span>
              ))}
            </span>
          </span>
          <span className="pf-run-faint"> · </span>
          <span className="pf-run-odo is-count">
            <span className="pf-run-odo-track">
              {readout.map((step) => (
                <span key={step.minutes}>{step.done}</span>
              ))}
            </span>
          </span>
          <span className="pf-run-faint">
            {' '}
            of {total} {countLabel}
          </span>
        </p>

        <div className="pf-run-top" aria-hidden="true">
          {model.milestones.map((mark) => (
            <div
              key={`${mark.time}${mark.label}`}
              className="pf-run-mark"
              data-anchor={mark.anchor}
              style={{ '--x': `${mark.left}%` } as Vars}
            >
              <span>
                <b>{mark.time}</b> {mark.label}
              </span>
            </div>
          ))}
          {model.later.map((mark) => (
            <div key={`${mark.time}${mark.label}`} className="pf-run-mark is-later">
              <span>
                <b>{mark.time}</b> {mark.label} <span className="pf-run-faint">→</span>
              </span>
            </div>
          ))}
          <Axis ticks={window.ticks} />
        </div>

        <div className="pf-run-chart" aria-hidden="true">
          <div className="pf-run-side">
            {groups.map((group) => (
              <Fragment key={group.key}>
                {group.heading && (
                  <div className="pf-run-heading">
                    <span>{group.heading}</span>
                  </div>
                )}
                <div className="pf-run-g" style={{ '--rows': group.rows } as Vars}>
                  <span className="pf-run-g-label">{group.label}</span>
                </div>
              </Fragment>
            ))}
          </div>
          <div className="pf-run-plot">
            {model.milestones.map((mark) => (
              <span
                key={`${mark.time}${mark.label}`}
                className="pf-run-guide"
                style={{ left: `${mark.left}%` }}
              />
            ))}
            <GenericLayer groups={groups} />
            <div className="pf-run-veil-wrap">
              <span className="pf-run-veil" />
            </div>
          </div>
        </div>

        <div className="pf-run-bottom" aria-hidden="true">
          <Axis ticks={window.ticks} bottom />
          {timeZone && <p className="pf-run-zone">{timeZone}</p>}
        </div>

        <div className="pf-run-legend" aria-hidden="true">
          {legendTitle && <span className="pf-run-legend-title">{legendTitle}</span>}
          <ul>
            {model.categories.map((category) => (
              <li key={category.slot}>
                <span className={`pf-run-key pf-run-c${category.slot}`} aria-hidden="true" />
                {category.label}
              </li>
            ))}
          </ul>
          {model.hasThin && fullLabel && thinLabel && (
            <ul>
              <li>
                <span className="pf-run-key is-full" aria-hidden="true" />
                {fullLabel}
              </li>
              <li>
                <span className="pf-run-key is-thin" aria-hidden="true" />
                {thinLabel}
              </li>
            </ul>
          )}
        </div>

        <div className="sr-only">
          <p>
            {rows} rows and {total} bars, from {runClockLabel(model.first)} to{' '}
            {runClockLabel(model.last)}
            {timeZone ? `, ${timeZone}` : ''}.
          </p>
          {marks.length > 0 && <p>Milestones: {marks.join('; ')}.</p>}
          <ul>
            {groups.map((group) => {
              const lines = group.lanes.map((lane) => {
                const parts = [
                  lane.categories.join(' and '),
                  lane.thin && thinLabel ? thinLabel : '',
                ].filter(Boolean);
                const name = parts.length ? `${lane.label}, ${parts.join(', ')}` : lane.label;
                const times = [
                  ...lane.spans,
                  ...(lane.markers.length ? [`marks at ${lane.markers.join(', ')}`] : []),
                ];
                return `${name}: ${times.join('; ') || 'nothing'}.`;
              });
              const single = group.lanes.length === 1 && group.lanes[0].label === group.label;
              return (
                <li key={group.key}>
                  {group.heading ? `${group.heading}. ` : ''}
                  {single ? (
                    lines[0]
                  ) : (
                    <>
                      {group.label}:
                      <ul>
                        {lines.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </FigureFrame>
  );
}

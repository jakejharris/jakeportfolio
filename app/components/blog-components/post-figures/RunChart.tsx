import type { RunChartValue } from '@/app/types/run-figures';
import { buildTxFlow, toTxDiagramData } from '@/app/lib/run-chart';

import { FigureFrame } from './Frame';
import TxDiagram from './TxDiagram';

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Server wrapper for the `runChart` figure block: validates and compiles the
 * block on the server into a compact tuple model (`TxDiagramData`), then hands
 * rendering to the stateless `TxDiagram` leaf so SSR outputs full HTML while
 * Next.js Flight carries only the compact data instead of a second DOM tree.
 */
export default function RunChart({ value }: { value: RunChartValue }) {
  const flow = buildTxFlow(value);
  if (!flow) return null;

  const data = toTxDiagramData(flow, {
    countLabel: str(value.countLabel) || undefined,
    fullLabel: str(value.fullLabel) || undefined,
    thinLabel: str(value.thinLabel) || undefined,
    legendTitle: str(value.legendTitle) || undefined,
    timeZone: str(value.timeZone) || undefined,
  });

  return (
    <FigureFrame
      kind="runChart"
      title={str(value.title)}
      label={str(value.label)}
      caption={flow.caption}
      motion
    >
      <TxDiagram data={data} />
    </FigureFrame>
  );
}

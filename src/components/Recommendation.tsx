import { coordinate } from '../engine/coordinates';
import type { WorkerResult } from '../engine/balanced';
import type { summarizeShots } from '../state/shotSummary';

interface Props {
  result?: WorkerResult;
  summary: ReturnType<typeof summarizeShots>;
  pending: boolean;
  size: number;
  shots: number;
  misses: number;
  drafting: boolean;
  onSelect: (cell: number) => void;
}

export function Recommendation({result, summary, pending, size, shots, misses, drafting, onSelect}: Props) {
  const target = result?.recommendation;
  const complete = result?.status === 'complete';
  const label = complete ? 'Fleet cleared' : drafting ? 'Editing ship' : 'Suggested';
  const name = target == null ? undefined : coordinate(target, size);
  const method = pending ? 'Checking fleet…' : result?.status === 'impossible' ? 'Conflicting evidence'
    : result?.status === 'unresolved' ? 'Budget reached' : result?.opening ? 'Hit search' : result?.balanced ? 'Balanced search' : result?.method ?? 'Unavailable';
  return <div className="recommendation" aria-live="polite" aria-atomic="true">
    <div className="aim">
      <p className="eyebrow">{label}</p>
      <button className="next-coordinate" disabled={!name || drafting}
        aria-label={name && !drafting ? `Select suggested square ${name}` : undefined}
        onClick={() => { if (target != null) onSelect(target); }}>
        {drafting ? '—' : pending ? '···' : complete ? 'Done.' : name ?? '—'}
      </button>
    </div>
    <div className="recommendation-context">
      {drafting ? <strong>Check every segment</strong> : complete ? <>
        <strong>{shots} {shots === 1 ? 'shot' : 'shots'} recorded</strong>
        <span>{misses} {misses === 1 ? 'miss' : 'misses'}</span>
      </> : <>
        <strong className="method">{method}</strong>
        {summary && <>
          {summary.chance ? <span>{summary.forced && 'Forced hit · '}{summary.chance} hit chance</span>
            : !result?.balanced && !result?.opening && <span>{result?.strategyRequested === 'information' ? 'Information unavailable' : 'Placement ranking'}</span>}
          {summary.detail && <span>{summary.detail}</span>}
        </>}
      </>}
    </div>
  </div>;
}

export function HeatmapKey({result}: {result?: WorkerResult}) {
  if (result?.status !== 'ready') return <p className="heatmap-legend">No current heatmap. Waiting for a valid recommendation.</p>;
  const units = result.method === 'Heuristic' ? 'relative placement score'
    : result.strategyUsed === 'information' ? 'expected information in bits' : 'exact hit probability';
  return <p className="heatmap-legend">
    More contrast means higher {units}, scaled to this board’s maximum. Dots mark exclusions.{' '}
    {result.balanced ? 'The outline shows the fleet-based suggestion. Shading shows placement scores only.'
      : result.method === 'Heuristic'
      ? 'Scores give no odds. Only the recommended square is certified to fit a complete fleet.'
      : 'All positive-scoring cells occur in legal complete fleets.'}
  </p>;
}

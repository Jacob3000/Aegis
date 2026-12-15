import { Card, CardTitle, EmptyNote } from '@/components/ui';
import { formatPercent, type TimelinePointView } from '../_lib/scenario';

export default function SessionTimeline({ points }: { points: TimelinePointView[] }) {
  const plotted = points.filter((point) => typeof point.estimatedDegradation === 'number');

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Estimated degradation trace</CardTitle>
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Evidence-derived · simulated
        </span>
      </div>

      {plotted.length < 2 ? (
        <div className="mt-4">
          <EmptyNote>
            At least two assessment days are required to plot a degradation trace.
          </EmptyNote>
        </div>
      ) : (
        <>
          <div className="mt-4 border border-zinc-200 bg-white/30 p-3">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="h-40 w-full"
              role="img"
              aria-label={`Estimated degradation over ${plotted.length} days, ending at ${formatPercent(
                plotted[plotted.length - 1].estimatedDegradation,
                1
              )}`}
            >
              {[25, 50, 75].map((line) => (
                <line
                  key={line}
                  x1="0"
                  x2="100"
                  y1={line}
                  y2={line}
                  stroke="#1a2836"
                  strokeWidth="0.4"
                />
              ))}
              <polyline
                fill="none"
                stroke="#38c7f0"
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
                points={plotted
                  .map((point, index) => {
                    const x = (index / (plotted.length - 1)) * 100;
                    const y = 100 - Math.max(0, Math.min(1, point.estimatedDegradation as number)) * 100;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            </svg>
            <div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <span>Day {plotted[0].day}</span>
              <span>Day {plotted[plotted.length - 1].day}</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {points.slice(-12).map((point) => (
              <div key={point.day} className="border border-zinc-200 bg-white/40 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                  Day {point.day}
                </p>
                <p className="mt-2 text-sm font-medium text-zinc-900">{point.estimatedCondition}</p>
                <p className="mt-1 font-mono text-[10px] text-zinc-600">
                  {formatPercent(point.estimatedDegradation, 1)} · {point.confidence}
                </p>
                <p className="mt-1 font-mono text-[10px] text-zinc-500">
                  {point.evidenceCount} signals
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

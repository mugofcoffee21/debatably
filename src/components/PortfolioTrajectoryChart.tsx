import { useState } from 'react';
import {
  PORTFOLIO_CATEGORIES,
  type PortfolioStats,
  type TrajectoryPoint,
} from '../utils/portfolioLogic';

interface PortfolioTrajectoryChartProps {
  points: TrajectoryPoint[];
  stats: PortfolioStats;
}

export function PortfolioTrajectoryChart({ points, stats }: PortfolioTrajectoryChartProps) {
  const [chartMode, setChartMode] = useState<'cumulative' | 'weighted'>('cumulative');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padLeft = 42;
  const padRight = 22;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = points.map((p) =>
    chartMode === 'cumulative' ? p.cumulativeEntries : p.cumulativeWeighted
  );
  const maxVal = Math.max(4, ...values, 1);
  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  const getX = (idx: number) =>
    points.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const linePath =
    points.length === 0
      ? ''
      : points
          .map((p, i) => {
            const val = chartMode === 'cumulative' ? p.cumulativeEntries : p.cumulativeWeighted;
            return `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(val).toFixed(1)}`;
          })
          .join(' ');

  const areaPath =
    points.length === 0
      ? ''
      : `${linePath} L ${getX(points.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const activePoint = activeIndex !== null ? points[activeIndex] : points[points.length - 1] || null;
  const strokeColor = chartMode === 'cumulative' ? '#2D72D2' : '#835FD6';

  return (
    <section className="paper-card-strong rounded-[22px] p-6 flex flex-col justify-between h-full shadow-[0_10px_28px_rgba(17,16,24,0.05)]">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#181622] leading-tight">
            Growth trajectory
          </h2>
          <p className="text-sm text-[#3B3552] mt-0.5">
            {chartMode === 'cumulative'
              ? 'Cumulative milestones logged across conferences over time.'
              : 'Weighted milestone momentum (Awards 4, Mentions & Papers 3, Appreciations 2, Links & Leads 1).'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Growth trajectory metric"
          className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[#F3F1F7] border border-[#181622]/10 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={chartMode === 'cumulative'}
            onClick={() => setChartMode('cumulative')}
            className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              chartMode === 'cumulative'
                ? 'bg-[#111018] text-white'
                : 'text-[#3B3552] hover:bg-white'
            }`}
          >
            Total count
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartMode === 'weighted'}
            onClick={() => setChartMode('weighted')}
            className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              chartMode === 'weighted'
                ? 'bg-[#111018] text-white'
                : 'text-[#3B3552] hover:bg-white'
            }`}
          >
            Milestone score
          </button>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex-1 min-h-[210px] rounded-[16px] border border-dashed border-[#181622]/18 bg-white/55 flex flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-[15.5px] font-semibold text-[#181622]">
            Your trajectory starts with your first entry
          </p>
          <p className="text-sm text-[#3B3552] mt-1 max-w-md">
            Log an award, verbal mention, best position paper, chair appreciation, link, or debate lead to see your progression curve build month by month.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-3">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Growth trajectory chart showing ${stats.totalEntries} total milestones`}
              className="w-full h-auto min-w-[320px] select-none"
            >
              <defs>
                <linearGradient id="portfolioAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="rgba(24,22,34,0.09)"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#514B6B"
                      className="font-mono tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {points.length > 1 && (
                <>
                  <path d={areaPath} fill="url(#portfolioAreaGrad)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}

              {points.map((pt, i) => {
                const val = chartMode === 'cumulative' ? pt.cumulativeEntries : pt.cumulativeWeighted;
                const cx = getX(i);
                const cy = getY(val);
                const isSelected = activeIndex === i || (activeIndex === null && i === points.length - 1);
                return (
                  <g
                    key={pt.monthKey}
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.label}: ${val} ${chartMode === 'cumulative' ? 'total milestones' : 'weighted points'}`}
                    onMouseEnter={() => setActiveIndex(i)}
                    onFocus={() => setActiveIndex(i)}
                    onMouseLeave={() => setActiveIndex(null)}
                    className="focus:outline-none cursor-pointer"
                  >
                    <circle cx={cx} cy={cy} r="14" fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : 4.25}
                      fill={isSelected ? strokeColor : '#FFFFFF'}
                      stroke={strokeColor}
                      strokeWidth="2.5"
                    />
                    <text
                      x={cx}
                      y={height - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fill={isSelected ? '#111018' : '#514B6B'}
                      fontWeight={isSelected ? '700' : '500'}
                      className="font-mono tabular-nums"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#181622]/10 text-sm">
              <div className="text-[#181622] font-semibold">
                <span>{activePoint.label}</span>
                <span className="text-[#8C86A4] mx-1.5" aria-hidden="true">·</span>
                <span className="tabular-nums font-mono">
                  {chartMode === 'cumulative'
                    ? `${activePoint.cumulativeEntries} total (${activePoint.monthCount} added)`
                    : `${activePoint.cumulativeWeighted} milestone pts`}
                </span>
              </div>
              <span className="text-[#3B3552] truncate max-w-xs">
                Latest: {activePoint.latestTitle}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Subtle legend mapping the 6 milestone colors */}
      <div className="mt-4 pt-3 border-t border-[#181622]/10 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#3B3552]">
        {PORTFOLIO_CATEGORIES.map((cat) => (
          <span key={cat.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#181622]/10"
              style={{ backgroundColor: cat.hex }}
              aria-hidden="true"
            />
            <span>{cat.shortLabel}</span>
            <span className="font-mono tabular-nums font-semibold text-[#181622]">
              {stats.byCategory[cat.id]}
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}

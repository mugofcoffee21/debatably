import { useMemo, useState } from 'react';
import { BarChart3, CheckSquare, Square, Loader2, AlertCircle, Crown } from 'lucide-react';
import { buildAnalyticsSeries, type ConferenceSummary } from '../utils/munLogic';
import { fetchWithTimeout } from '../utils/securityAndBackup';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import { PremiumBadge } from './PremiumGate';

interface AnalyticsViewProps {
  conferences: ConferenceSummary[];
  isPremium?: boolean;
  onRequireUpgrade?: (featureName: string) => void;
  onGoToWorkspace: () => void;
  onReturnHome?: () => void;
}

interface AiAnalysisResult {
  headline: string;
  summary: string;
  readinessScore: number;
  strengths: string[];
  nextActions: string[];
}

const PIE_COLORS = ['#2D72D2', '#111018', '#64748B'];

export function AnalyticsView({
  conferences,
  isPremium = false,
  onRequireUpgrade,
  onGoToWorkspace,
  onReturnHome,
}: AnalyticsViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    isPremium ? conferences.map((c) => c.id) : conferences.slice(0, 1).map((c) => c.id)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);

  const effectiveSelected = useMemo(() => {
    const valid = selectedIds.filter((id) => conferences.some((c) => c.id === id));
    if (!isPremium) {
      return valid.length > 0 ? [valid[0]] : conferences.slice(0, 1).map((c) => c.id);
    }
    return valid.length > 0 ? valid : conferences.map((c) => c.id);
  }, [selectedIds, conferences, isPremium]);

  const selectedConfs = useMemo(
    () => conferences.filter((c) => effectiveSelected.includes(c.id)),
    [conferences, effectiveSelected]
  );

  const { roleDistribution, timeline } = useMemo(
    () => buildAnalyticsSeries(selectedConfs),
    [selectedConfs]
  );

  const toggleConf = (id: string) => {
    if (!isPremium) {
      setSelectedIds([id]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAnalyze = async () => {
    if (selectedConfs.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithTimeout('/api/ai/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conferences: selectedConfs }),
      }, 35_000);
      const data = (await res.json().catch(() => ({}))) as { analysis?: AiAnalysisResult; error?: string };
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || 'Could not generate AI analysis right now.');
      }
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analytics request failed.');
    } finally {
      setLoading(false);
    }
  };

  // Build SVG line chart coordinates
  const linePoints = useMemo(() => {
    if (timeline.length === 0) return '';
    const w = 520;
    const h = 190;
    const padX = 40;
    const padY = 24;
    return timeline
      .map((pt, idx) => {
        const x =
          timeline.length === 1
            ? w / 2
            : padX + (idx / (timeline.length - 1)) * (w - padX * 2);
        const y = h - padY - ((pt.readiness - 30) / 70) * (h - padY * 2);
        return `${x},${Math.max(padY, Math.min(h - padY, y))}`;
      })
      .join(' ');
  }, [timeline]);

  // Build SVG donut arcs
  const totalRoles = roleDistribution.reduce((acc, r) => acc + r.count, 0) || 1;
  let runningAngle = 0;
  const pieSegments = roleDistribution.map((seg, idx) => {
    const angle = (seg.count / totalRoles) * 360;
    const start = runningAngle;
    runningAngle += angle;
    return {
      ...seg,
      color: PIE_COLORS[idx % PIE_COLORS.length],
      startAngle: start,
      endAngle: runningAngle,
      pct: Math.round((seg.count / totalRoles) * 100),
    };
  });

  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
    if (endAngle - startAngle >= 359.9) {
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
    }
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="debatably-wordmark text-[3.1rem] sm:text-[4.2rem] text-[#111018] leading-[1.03]">
            Conference Analytics
          </h1>
          <p className="mt-1.5 text-[17px] text-[#3B3552]">
            Pick one, two, or any combination of your conferences to track readiness trends and get an AI briefing.
          </p>
        </div>
        {conferences.length > 0 && (
          <button
            type="button"
            disabled={loading || selectedConfs.length === 0}
            onClick={handleAnalyze}
            className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-6 py-3 text-[16px] hover:bg-[#1E5BB8] disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap self-start"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <BarChart3 className="w-5 h-5" />}
            <span>{loading ? 'Analyzing…' : `Run AI analysis (${selectedConfs.length})`}</span>
          </button>
        )}
      </div>

      {conferences.length === 0 ? (
        <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-10 text-center space-y-4">
          <h2 className="text-2xl font-bold text-[#231F35]">No conferences to analyze yet</h2>
          <p className="text-[16px] text-[#514B6B] max-w-md mx-auto">
            Create at least one conference in your Workspace, then return here to compare progress across rooms.
          </p>
          <button
            type="button"
            onClick={onGoToWorkspace}
            className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-3 text-[16px]"
          >
            Go to Workspace
          </button>
        </div>
      ) : (
        <>
          {/* Conference Selector */}
          <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#231F35]">
                  {isPremium ? 'Select conferences to compare' : 'Select 1 conference to analyze'}
                </h2>
                {!isPremium && (
                  <p className="text-sm text-[#514B6B] mt-0.5">
                    Free plan analyzes 1 MUN performance at a time. Upgrade to Premium to compare multiple conferences together.
                  </p>
                )}
              </div>
              {!isPremium && (
                <button
                  type="button"
                  onClick={() => onRequireUpgrade?.('Multi-Conference Analytics')}
                  className="cta-lift rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white font-semibold px-4 py-2 text-xs inline-flex items-center gap-1.5 self-start whitespace-nowrap"
                >
                  <Crown className="w-3.5 h-3.5 text-[#F6C86E]" />
                  <span>Unlock Multi-Conference</span>
                </button>
              )}
            </div>
            {isPremium && (
              <div className="inline-flex items-center gap-2">
                <PremiumBadge label="Multi-Conference Unlocked" compact />
              </div>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {conferences.map((conf, idx) => {
                const checked = effectiveSelected.includes(conf.id);
                return (
                  <button
                    key={conf.id}
                    type="button"
                    data-selected={checked ? 'true' : 'false'}
                    style={{ animationDelay: `${Math.min(idx, 8) * 50}ms` }}
                    onClick={() => toggleConf(conf.id)}
                    aria-pressed={checked}
                    className={`conference-card-enter conference-card-interactive rounded-[14px] border p-3.5 text-left flex items-start gap-3 ${
                      checked ? 'bg-white border-[#2D72D2]' : 'bg-white/70 border-[#E1E5EC] hover:bg-white'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="conference-card-accent"
                      style={{ backgroundColor: conf.accentColor || '#2D72D2' }}
                    />
                    {checked ? (
                      <CheckSquare className="w-5 h-5 text-[#2D72D2] shrink-0 mt-0.5 transition-transform duration-200" />
                    ) : (
                      <Square className="w-5 h-5 text-[#64748B] shrink-0 mt-0.5 transition-transform duration-200" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[#231F35] truncate">{conf.name}</div>
                      <div className="text-sm text-[#514B6B] capitalize">
                        {conf.role === 'oc' ? 'OC Member' : conf.role}
                        {conf.committeeName ? ` · ${conf.committeeName}` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Line & Pie Charts */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-[#231F35]">Readiness Trajectory</h2>
                  <p className="text-sm text-[#514B6B]">Estimated preparation curve across selected conferences</p>
                </div>
                <span className="text-sm font-semibold text-[#2D72D2] tabular-nums">
                  {timeline.length} conferences
                </span>
              </div>

              <div className="rounded-[14px] bg-white border border-[#E1E5EC] p-4">
                <svg viewBox="0 0 520 210" className="w-full h-52" role="img" aria-label="Line chart of conference readiness">
                  <line x1="40" y1="30" x2="480" y2="30" stroke="#F3EEF8" strokeWidth="1" />
                  <line x1="40" y1="95" x2="480" y2="95" stroke="#F3EEF8" strokeWidth="1" />
                  <line x1="40" y1="166" x2="480" y2="166" stroke="#D4CCE2" strokeWidth="1" />
                  {timeline.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#2D72D2"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={linePoints}
                    />
                  )}
                  {timeline.map((pt, idx) => {
                    const x =
                      timeline.length === 1
                        ? 260
                        : 40 + (idx / (timeline.length - 1)) * 440;
                    const y = Math.max(24, Math.min(166, 190 - 24 - ((pt.readiness - 30) / 70) * 142));
                    return (
                      <g key={`${pt.label}-${idx}`}>
                        <circle cx={x} cy={y} r="6" fill="#2D72D2" stroke="#FFFFFF" strokeWidth="2" />
                        <text x={x} y={y - 12} textAnchor="middle" fontSize="11" fontWeight="600" fill="#231F35">
                          {pt.readiness}%
                        </text>
                        <text x={x} y="192" textAnchor="middle" fontSize="11" fill="#514B6B">
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6">
              <h2 className="text-xl font-bold text-[#231F35]">Role Distribution</h2>
              <p className="text-sm text-[#514B6B] mb-4">Seats held across selected conferences</p>

              <div className="rounded-[14px] bg-white border border-[#E1E5EC] p-5 flex flex-col sm:flex-row items-center gap-6">
                <svg viewBox="0 0 160 160" className="w-40 h-40 shrink-0" role="img" aria-label="Pie chart of role distribution">
                  {pieSegments.map((seg) => (
                    <path
                      key={seg.role}
                      d={describeArc(80, 80, 70, seg.startAngle, seg.endAngle)}
                      fill={seg.color}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                  ))}
                  <circle cx="80" cy="80" r="34" fill="#FFFFFF" />
                  <text x="80" y="85" textAnchor="middle" fontSize="16" fontWeight="700" fill="#231F35">
                    {selectedConfs.length}
                  </text>
                </svg>

                <ul className="space-y-3 flex-1 w-full">
                  {pieSegments.map((seg) => (
                    <li key={seg.role} className="flex items-center justify-between text-[15px]">
                      <div className="flex items-center gap-2.5">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                        <span className="font-medium text-[#231F35]">{seg.role}</span>
                      </div>
                      <span className="font-semibold text-[#514B6B] tabular-nums">
                        {seg.count} ({seg.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-[16px] bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-center gap-3 text-[#991B1B]">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="text-[15px]">{error}</p>
            </div>
          )}

          {analysis && (
            <div className="rounded-[20px] bg-white border border-[#DDD6E8] p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F3EEF8] pb-4">
                <div>
                  <p className="text-sm font-semibold text-[#2D72D2]">AI Portfolio Assessment</p>
                  <h2 className="text-2xl font-bold text-[#231F35] mt-1">{analysis.headline}</h2>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-sm text-[#514B6B]">Readiness Index</div>
                  <div className="text-3xl font-extrabold text-[#2D72D2] tabular-nums">{analysis.readinessScore}/100</div>
                </div>
              </div>

              <p className="text-[16px] text-[#344054] leading-relaxed">{analysis.summary}</p>

              <div className="grid md:grid-cols-2 gap-6 pt-2">
                <div>
                  <h3 className="text-lg font-bold text-[#231F35] mb-2">Where you’re strong</h3>
                  <ul className="space-y-2 text-[16px] text-[#514B6B]">
                    {analysis.strengths.map((s) => (
                      <li key={s} className="flex items-start gap-2">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#2D72D2] shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#231F35] mb-2">Recommended next moves</h3>
                  <ul className="space-y-2 text-[16px] text-[#514B6B]">
                    {analysis.nextActions.map((a) => (
                      <li key={a} className="flex items-start gap-2">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#231F35] shrink-0" />
                        <span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

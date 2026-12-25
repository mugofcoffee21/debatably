import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  ExternalLink,
  FileText,
  Heart,
  LayoutList,
  Link2,
  Loader2,
  MessageSquareQuote,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserCheck,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { formatDateDDMMYYYY, sanitizeExternalUrl } from '../utils/munLogic';
import {
  buildGrowthTrajectory,
  CATEGORY_MAP,
  computePortfolioStats,
  extractPortfolioYears,
  filterAndSortPortfolioEntries,
  groupEntriesForResume,
  LEAD_STATUS_LABELS,
  PORTFOLIO_CATEGORIES,
  ROLE_LABELS,
  validatePortfolioDraft,
  type LeadStatus,
  type PortfolioCategory,
  type PortfolioDraft,
  type PortfolioEntry,
  type PortfolioRole,
} from '../utils/portfolioLogic';
import { exportPortfolioResumePdf } from '../utils/portfolioPdf';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import { PortfolioTrajectoryChart } from './PortfolioTrajectoryChart';

interface PortfolioViewProps {
  userUid: string | null;
  userDisplayName: string;
  onRequireAuth: () => void;
  onReturnHome: () => void;
}

const CATEGORY_ICON: Record<PortfolioCategory, typeof Trophy> = {
  award: Trophy,
  verbal_mention: MessageSquareQuote,
  position_paper: FileText,
  appreciation: Heart,
  link: Link2,
  lead: UserCheck,
};

function makeEmptyDraft(): PortfolioDraft {
  return {
    title: '',
    category: 'award',
    conferenceName: '',
    dateIso: new Date().toISOString().slice(0, 10),
    committee: '',
    role: 'delegate',
    summary: '',
    externalUrl: '',
    leadContact: '',
    leadStatus: 'open',
  };
}

export function PortfolioView({
  userUid,
  userDisplayName,
  onRequireAuth,
  onReturnHome,
}: PortfolioViewProps) {
  const [entries, setEntries] = useState<PortfolioEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & view mode
  const [viewMode, setViewMode] = useState<'tracker' | 'resume'>('tracker');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PortfolioCategory | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<PortfolioRole | 'all'>('all');
  const [yearFilter, setYearFilter] = useState<string | 'all'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  // Add / edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PortfolioDraft>(makeEmptyDraft);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!userUid) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const q = query(
      collection(db, 'portfolioEntries'),
      where('ownerUid', '==', userUid),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: PortfolioEntry[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toDate ? data.createdAt.toDate() : null;
            return {
              id: d.id,
              ownerUid: String(data.ownerUid || userUid),
              title: String(data.title || ''),
              category: (data.category as PortfolioCategory) || 'award',
              conferenceName: String(data.conferenceName || ''),
              dateIso: String(data.dateIso || ''),
              committee: data.committee ? String(data.committee) : undefined,
              role: (data.role as PortfolioRole) || 'delegate',
              summary: data.summary ? String(data.summary) : undefined,
              externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
              leadContact: data.leadContact ? String(data.leadContact) : undefined,
              leadStatus: data.leadStatus ? (data.leadStatus as LeadStatus) : undefined,
              createdAtMs: ts ? ts.getTime() : 0,
            };
          })
          .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
        setEntries(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        logFirestoreError(err, OperationType.LIST, 'portfolioEntries');
        setError('Could not load your portfolio entries right now.');
      }
    );
    return unsub;
  }, [userUid]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const stats = useMemo(() => computePortfolioStats(entries), [entries]);
  const trajectory = useMemo(() => buildGrowthTrajectory(entries), [entries]);
  const years = useMemo(() => extractPortfolioYears(entries), [entries]);

  const visibleEntries = useMemo(
    () =>
      filterAndSortPortfolioEntries(entries, {
        query: searchQuery,
        category: categoryFilter,
        role: roleFilter,
        year: yearFilter,
        sortBy,
      }),
    [entries, searchQuery, categoryFilter, roleFilter, yearFilter, sortBy]
  );

  const resumeGroups = useMemo(() => groupEntriesForResume(visibleEntries), [visibleEntries]);

  const openAddModal = (defaultCategory: PortfolioCategory = 'award') => {
    if (!userUid) {
      onRequireAuth();
      return;
    }
    setEditingId(null);
    setDraft({ ...makeEmptyDraft(), category: defaultCategory });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: PortfolioEntry) => {
    setEditingId(entry.id);
    setDraft({
      title: entry.title,
      category: entry.category,
      conferenceName: entry.conferenceName,
      dateIso: entry.dateIso,
      committee: entry.committee || '',
      role: entry.role,
      summary: entry.summary || '',
      externalUrl: entry.externalUrl || '',
      leadContact: entry.leadContact || '',
      leadStatus: entry.leadStatus || 'open',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }
    const validationErr = validatePortfolioDraft(draft);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSaving(true);
    setFormError(null);
    setNotice(null);

    const safeUrl = sanitizeExternalUrl(draft.externalUrl);
    const payload: Record<string, unknown> = {
      ownerUid: userUid,
      title: draft.title.trim().slice(0, 120),
      category: draft.category,
      conferenceName: draft.conferenceName.trim().slice(0, 120),
      dateIso: draft.dateIso.trim(),
      role: draft.role,
      ...(draft.committee.trim() ? { committee: draft.committee.trim().slice(0, 100) } : {}),
      ...(draft.summary.trim() ? { summary: draft.summary.trim().slice(0, 1000) } : {}),
      ...(safeUrl ? { externalUrl: safeUrl.slice(0, 300) } : {}),
      ...(draft.leadContact.trim() ? { leadContact: draft.leadContact.trim().slice(0, 160) } : {}),
      ...(draft.category === 'lead' ? { leadStatus: draft.leadStatus } : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, 'portfolioEntries', editingId), payload);
        setNotice('Updated portfolio entry.');
      } else {
        await addDoc(collection(db, 'portfolioEntries'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setNotice('Added entry to your portfolio tracker.');
      }
      setModalOpen(false);
    } catch (err) {
      logFirestoreError(
        err,
        editingId ? OperationType.UPDATE : OperationType.CREATE,
        editingId ? `portfolioEntries/${editingId}` : 'portfolioEntries'
      );
      setFormError('Could not save this entry right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!userUid) return;
    setDeletingId(id);
    setError(null);
    setNotice(null);
    try {
      await deleteDoc(doc(db, 'portfolioEntries', id));
      if (editingId === id) {
        setModalOpen(false);
        setEditingId(null);
      }
      setNotice('Deleted entry from your portfolio.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `portfolioEntries/${id}`);
      setError('Could not delete that entry right now. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportPdf = () => {
    try {
      const filename = exportPortfolioResumePdf({
        displayName: userDisplayName || 'Debatably Portfolio',
        entries: visibleEntries.length > 0 ? visibleEntries : entries,
      });
      setNotice(`Exported ${filename}.`);
    } catch {
      setError('Could not export the resume PDF right now.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div>
        <ReturnToHomeArrow onClick={onReturnHome} />
      </div>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.05em] text-[#111018] mb-2">
            <Award className="w-4 h-4 text-[#EAB308] shrink-0" />
            <span>Portfolio &amp; resume desk</span>
          </div>
          <h1
            className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]"
            style={{ textWrap: 'balance' }}
          >
            Portfolio
          </h1>
          <p className="mt-2 text-[16.5px] text-[#3B3552] leading-relaxed">
            Track every award, verbal mention, best position paper, chair appreciation, link, and lead—built as a short resume tracker with your growth trajectory.
          </p>
        </div>

        {userUid && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={entries.length === 0}
              className="cta-lift rounded-full border border-[#181622]/25 bg-white hover:bg-[#111018] hover:text-white hover:border-[#111018] text-[#181622] px-5 py-2.5 text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export resume PDF</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('award')}
              className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-6 py-2.5 text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shadow-[0_8px_20px_rgba(45,114,210,0.22)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add entry</span>
            </button>
          </div>
        )}
      </div>

      {!userUid ? (
        <section className="paper-card-strong rounded-[24px] p-8 sm:p-12 text-center space-y-4 shadow-[0_14px_36px_rgba(17,16,24,0.06)]">
          <div className="w-14 h-14 rounded-[16px] bg-[#FEF08A]/70 text-[#854D0E] flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#181622]">
            Your private debate &amp; MUN resume dashboard
          </h2>
          <p className="text-[16px] text-[#3B3552] max-w-xl mx-auto leading-relaxed">
            Sign in with Google or email to save awards, verbal mentions, best position papers, appreciations, artifact links, and networking leads—synced privately across devices with one-click PDF resume export.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-7 py-3 text-[16px] cursor-pointer"
          >
            Sign in to open Portfolio
          </button>
        </section>
      ) : (
        <>
          {notice && (
            <div className="rounded-[14px] bg-white border border-[#2FA87C] px-4 py-3 text-sm font-medium text-[#181622] flex items-center justify-between gap-3">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="text-[#514B6B] hover:text-[#111018]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-[14px] bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-center gap-3 text-[#991B1B]">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          {/* Full-width 5-column KPI Summary Strip */}
          <section
            aria-label="Portfolio summary metrics"
            className="paper-card-strong rounded-[22px] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#181622]/10 overflow-hidden shadow-[0_10px_28px_rgba(17,16,24,0.05)]"
          >
            <div className="p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-[#514B6B]">
                Total milestones
              </div>
              <div className="mt-1.5 text-3xl font-bold text-[#111018] font-mono tabular-nums">
                {stats.totalEntries}
              </div>
              <div className="text-xs text-[#514B6B] mt-1">All logged entries</div>
            </div>
            <div className="p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-[#854D0E]">
                Awards &amp; mentions
              </div>
              <div className="mt-1.5 text-3xl font-bold text-[#111018] font-mono tabular-nums">
                {stats.awardsAndMentions}
              </div>
              <div className="text-xs text-[#514B6B] mt-1 tabular-nums">
                {stats.awardsCount} awards · {stats.mentionsCount} verbal
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-[#4E2F9A]">
                Papers &amp; praise
              </div>
              <div className="mt-1.5 text-3xl font-bold text-[#111018] font-mono tabular-nums">
                {stats.papersAndAppreciations}
              </div>
              <div className="text-xs text-[#514B6B] mt-1 tabular-nums">
                {stats.papersCount} papers · {stats.appreciationsCount} notes
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-[#1A6A4E]">
                Links &amp; leads
              </div>
              <div className="mt-1.5 text-3xl font-bold text-[#111018] font-mono tabular-nums">
                {stats.linksAndLeads}
              </div>
              <div className="text-xs text-[#514B6B] mt-1 tabular-nums">
                {stats.linksCount} links · {stats.leadsCount} leads
              </div>
            </div>
            <div className="p-5 sm:p-6 col-span-2 lg:col-span-1">
              <div className="text-xs font-bold uppercase tracking-[0.05em] text-[#2E5078]">
                Conferences
              </div>
              <div className="mt-1.5 text-3xl font-bold text-[#111018] font-mono tabular-nums">
                {stats.conferencesCount}
              </div>
              <div className="text-xs text-[#514B6B] mt-1">Unique events tracked</div>
            </div>
          </section>

          {/* Upper Dashboard Band: Trajectory + Category Breakdown */}
          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8">
              <PortfolioTrajectoryChart points={trajectory} stats={stats} />
            </div>

            <section className="lg:col-span-4 paper-card-strong rounded-[22px] p-6 flex flex-col justify-between shadow-[0_10px_28px_rgba(17,16,24,0.05)]">
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#181622]">Category breakdown</h2>
                  <p className="text-sm text-[#3B3552] mt-0.5">
                    Click any row to filter or add quickly.
                  </p>
                </div>

                <div className="space-y-3">
                  {PORTFOLIO_CATEGORIES.map((cat) => {
                    const count = stats.byCategory[cat.id];
                    const pct = stats.totalEntries > 0 ? Math.round((count / stats.totalEntries) * 100) : 0;
                    const Icon = CATEGORY_ICON[cat.id];
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter((prev) => (prev === cat.id ? 'all' : cat.id))}
                        className="w-full text-left group cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-sm mb-1">
                          <span className="inline-flex items-center gap-2 font-semibold text-[#181622] group-hover:underline">
                            <Icon className="w-4 h-4 shrink-0" style={{ color: cat.textHex }} />
                            <span>{cat.label}</span>
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#3B3552]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#F1EFF6] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: cat.hex }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#181622]/10 flex items-center justify-between text-xs text-[#3B3552]">
                <span className="tabular-nums">
                  Leads: <strong className="text-[#181622]">{stats.openLeadsCount}</strong> open ·{' '}
                  <strong className="text-[#181622]">{stats.connectedLeadsCount}</strong> connected
                </span>
                <button
                  type="button"
                  onClick={() => openAddModal('lead')}
                  className="font-semibold text-[#1A6A4E] hover:underline whitespace-nowrap cursor-pointer"
                >
                  + Add lead
                </button>
              </div>
            </section>
          </div>

          {/* Lower Band: Filter Toolbar + Tracker Ledger / Resume Sheet */}
          <section className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-[1.9rem] font-bold text-[#181622] leading-tight">
                  Document &amp; achievement tracker
                </h2>
                <p className="text-sm text-[#3B3552] mt-0.5 tabular-nums">
                  Showing {visibleEntries.length} of {entries.length} saved entries
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Portfolio view mode"
                className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-white border border-[#181622]/15 self-start md:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'tracker'}
                  onClick={() => setViewMode('tracker')}
                  className={`px-3.5 py-2 rounded-[8px] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'tracker'
                      ? 'bg-[#111018] text-white'
                      : 'text-[#3B3552] hover:bg-[#F3F1F7]'
                  }`}
                >
                  <LayoutList className="w-4 h-4" />
                  <span>Tracker</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'resume'}
                  onClick={() => setViewMode('resume')}
                  className={`px-3.5 py-2 rounded-[8px] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'resume'
                      ? 'bg-[#111018] text-white'
                      : 'text-[#3B3552] hover:bg-[#F3F1F7]'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Resume sheet</span>
                </button>
              </div>
            </div>

            {/* Category filter tabs — 6 colors with white-on-black hover */}
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter portfolio by category">
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'all'}
                onClick={() => setCategoryFilter('all')}
                className={`rounded-[12px] px-3.5 py-2 text-sm font-semibold border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#111018] text-white border-[#111018]'
                    : 'bg-white text-[#181622] border-[#181622]/20 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
                }`}
              >
                All ({entries.length})
              </button>
              {PORTFOLIO_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICON[cat.id];
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`rounded-[12px] px-3.5 py-2 text-sm font-semibold border inline-flex items-center gap-2 transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                      active ? cat.activeClass : cat.idleClass
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Search + Selects */}
            <div className="paper-card-strong rounded-[18px] p-4 grid sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6 relative">
                <Search className="w-4 h-4 text-[#514B6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Search portfolio entries"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search award, conference, committee, note, or contact…"
                  className="w-full rounded-[12px] border border-[#181622]/16 bg-white pl-10 pr-3.5 py-2 text-[15px]"
                />
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as PortfolioRole | 'all')}
                  className="w-full rounded-[12px] border border-[#181622]/16 bg-white px-3 py-2 text-[14.5px]"
                >
                  <option value="all">All roles</option>
                  <option value="delegate">Delegate</option>
                  <option value="oc">OC Member</option>
                  <option value="chair">Chair</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="w-full rounded-[12px] border border-[#181622]/16 bg-white px-3 py-2 text-[14.5px]"
                >
                  <option value="all">All years</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label="Sort portfolio entries"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
                  className="w-full rounded-[12px] border border-[#181622]/16 bg-white px-3 py-2 text-[14.5px]"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>
            </div>

            {/* Data States */}
            {loading ? (
              <div className="paper-card-strong rounded-[20px] p-6 space-y-3">
                <div className="h-12 rounded-[10px] bg-[#F1EFF6] animate-pulse" />
                <div className="h-12 rounded-[10px] bg-[#F1EFF6] animate-pulse" />
                <div className="h-12 rounded-[10px] bg-[#F1EFF6] animate-pulse" />
              </div>
            ) : visibleEntries.length === 0 ? (
              <div className="paper-card-strong rounded-[22px] p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-[14px] bg-[#FEF08A]/65 text-[#854D0E] flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-[#181622]">
                  {entries.length === 0
                    ? 'No milestones logged yet'
                    : 'No entries match your current filters'}
                </h3>
                <p className="text-[15.5px] text-[#3B3552] max-w-lg mx-auto">
                  {entries.length === 0
                    ? 'Start building your honest debate resume by logging your first award, verbal mention, best position paper, appreciation note, link, or lead.'
                    : 'Try clearing a filter or search term to see all your saved entries.'}
                </p>
                {entries.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => openAddModal('award')}
                    className="mt-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[15px] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Log first entry</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                      setRoleFilter('all');
                      setYearFilter('all');
                    }}
                    className="mt-1 rounded-full border border-[#181622]/25 bg-white hover:bg-[#111018] hover:text-white font-semibold px-5 py-2 text-sm transition-colors cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : viewMode === 'tracker' ? (
              <div className="paper-card-strong rounded-[20px] overflow-hidden shadow-[0_10px_28px_rgba(17,16,24,0.05)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-[#181622]/12 bg-[#FAFAFC] text-xs font-bold uppercase tracking-[0.05em] text-[#514B6B]">
                        <th className="py-3 px-4">Milestone</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Conference &amp; role</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Link / contact</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#181622]/10 text-[14.5px]">
                      {visibleEntries.map((item) => {
                        const cat = CATEGORY_MAP[item.category];
                        const safeUrl = sanitizeExternalUrl(item.externalUrl);
                        return (
                          <tr key={item.id} className="hover:bg-[#FAFAFC]/80 transition-colors align-top">
                            <td className="py-3.5 px-4 max-w-[300px]">
                              <div className="font-bold text-[#181622]">{item.title}</div>
                              {item.summary && (
                                <p className="text-[13px] text-[#3B3552] mt-0.5 line-clamp-2">
                                  {item.summary}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-semibold" style={{ color: cat.textHex }}>
                              {cat.shortLabel}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-medium text-[#181622]">{item.conferenceName}</div>
                              <div className="text-xs text-[#514B6B] mt-0.5">
                                {ROLE_LABELS[item.role]}
                                {item.committee ? ` · ${item.committee}` : ''}
                                {item.category === 'lead' && item.leadStatus
                                  ? ` · ${LEAD_STATUS_LABELS[item.leadStatus]}`
                                  : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs font-semibold text-[#181622] tabular-nums">
                              {formatDateDDMMYYYY(item.dateIso)}
                            </td>
                            <td className="py-3.5 px-4 max-w-[200px] text-xs space-y-1">
                              {item.leadContact && (
                                <div className="text-[#181622] font-medium truncate">
                                  {item.leadContact}
                                </div>
                              )}
                              {safeUrl ? (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#184488] font-semibold hover:underline"
                                >
                                  <span>Open link</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              ) : !item.leadContact ? (
                                <span className="text-[#8C86A4]">—</span>
                              ) : null}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  aria-label={`Edit ${item.title}`}
                                  className="rounded-full border border-[#181622]/18 bg-white p-2 text-[#181622] hover:bg-[#111018] hover:text-white transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === item.id}
                                  onClick={() => handleDeleteEntry(item.id)}
                                  aria-label={`Delete ${item.title}`}
                                  className="rounded-full border border-[#E65B94]/40 bg-white p-2 text-[#9B1F52] hover:bg-[#FFE9F2] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Resume Sheet Mode */
              <article className="bg-white rounded-[22px] border border-[#181622]/14 p-7 sm:p-11 shadow-[0_14px_38px_rgba(17,16,24,0.06)] max-w-[920px] space-y-7">
                <header className="border-b border-[#181622]/15 pb-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h3 className="text-3xl font-bold text-[#111018]">
                      {userDisplayName || 'Debater'}
                    </h3>
                    <p className="text-sm text-[#3B3552] mt-1 tabular-nums">
                      Debate &amp; MUN Resume · {stats.totalEntries} milestones · {stats.conferencesCount} conferences · {stats.awardsCount} awards
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white text-sm font-semibold px-5 py-2 inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </button>
                </header>

                <div className="space-y-6">
                  {resumeGroups.map((group) => (
                    <section key={group.category.id} className="space-y-3">
                      <h4
                        className="text-sm font-bold uppercase tracking-[0.06em] pb-1.5 border-b border-[#181622]/12"
                        style={{ color: group.category.textHex }}
                      >
                        {group.category.label} ({group.items.length})
                      </h4>
                      <ul className="space-y-3.5">
                        {group.items.map((item) => {
                          const safeUrl = sanitizeExternalUrl(item.externalUrl);
                          return (
                            <li key={item.id} className="space-y-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="font-bold text-[16px] text-[#111018]">
                                  {item.title}
                                </span>
                                <span className="font-mono text-xs font-semibold text-[#514B6B] tabular-nums">
                                  {formatDateDDMMYYYY(item.dateIso)}
                                </span>
                              </div>
                              <div className="text-sm text-[#3B3552]">
                                {item.conferenceName}
                                {item.committee ? ` · ${item.committee}` : ''}
                                {` · ${ROLE_LABELS[item.role]}`}
                                {item.category === 'lead' && item.leadStatus
                                  ? ` · ${LEAD_STATUS_LABELS[item.leadStatus]}`
                                  : ''}
                              </div>
                              {item.summary && (
                                <p className="text-[14.5px] text-[#2B283A] leading-relaxed">
                                  {item.summary}
                                </p>
                              )}
                              {(item.leadContact || safeUrl) && (
                                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold pt-0.5">
                                  {item.leadContact && (
                                    <span className="text-[#1A6A4E]">
                                      Contact: {item.leadContact}
                                    </span>
                                  )}
                                  {safeUrl && (
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[#184488] hover:underline"
                                    >
                                      <span>{safeUrl}</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              </article>
            )}
          </section>
        </>
      )}

      {/* Add / Edit Entry Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111018]/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-modal-title"
        >
          <form
            onSubmit={handleSaveEntry}
            className="w-full max-w-xl rounded-[22px] bg-white border border-[#181622]/15 p-6 sm:p-7 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="portfolio-modal-title" className="text-2xl font-bold text-[#111018]">
                {editingId ? 'Edit portfolio entry' : 'Add portfolio entry'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close entry form"
                className="w-9 h-9 rounded-full border border-[#181622]/18 flex items-center justify-center text-[#181622] hover:bg-[#111018] hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-sm text-[#991B1B]">
                {formError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="pf-title" className="block text-sm font-semibold text-[#181622] mb-1">
                  Title
                </label>
                <input
                  id="pf-title"
                  required
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="e.g., Best Delegate, Verbal Mention, Chair Note, or Lead"
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div>
                <label htmlFor="pf-cat" className="block text-sm font-semibold text-[#181622] mb-1">
                  Category
                </label>
                <select
                  id="pf-cat"
                  value={draft.category}
                  onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value as PortfolioCategory }))}
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                >
                  {PORTFOLIO_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pf-date" className="block text-sm font-semibold text-[#181622] mb-1">
                  Date
                </label>
                <input
                  id="pf-date"
                  type="date"
                  required
                  value={draft.dateIso}
                  onChange={(e) => setDraft((d) => ({ ...d, dateIso: e.target.value }))}
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div>
                <label htmlFor="pf-conf" className="block text-sm font-semibold text-[#181622] mb-1">
                  Conference / Event
                </label>
                <input
                  id="pf-conf"
                  required
                  value={draft.conferenceName}
                  onChange={(e) => setDraft((d) => ({ ...d, conferenceName: e.target.value }))}
                  placeholder="e.g., DSMUN 2026"
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div>
                <label htmlFor="pf-role" className="block text-sm font-semibold text-[#181622] mb-1">
                  Seat / Role
                </label>
                <select
                  id="pf-role"
                  value={draft.role}
                  onChange={(e) => setDraft((d) => ({ ...d, role: e.target.value as PortfolioRole }))}
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                >
                  <option value="delegate">Delegate</option>
                  <option value="oc">OC Member</option>
                  <option value="chair">Chair</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pf-com" className="block text-sm font-semibold text-[#181622] mb-1">
                  Committee / Country (optional)
                </label>
                <input
                  id="pf-com"
                  value={draft.committee}
                  onChange={(e) => setDraft((d) => ({ ...d, committee: e.target.value }))}
                  placeholder="e.g., UNSC · France"
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pf-summary" className="block text-sm font-semibold text-[#181622] mb-1">
                  Resume bullet / note / quote (optional)
                </label>
                <textarea
                  id="pf-summary"
                  rows={3}
                  value={draft.summary}
                  onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
                  placeholder="Short context for your resume sheet or appreciation quote…"
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pf-url" className="block text-sm font-semibold text-[#181622] mb-1">
                  Certificate, article, or recording link (optional)
                </label>
                <input
                  id="pf-url"
                  type="url"
                  value={draft.externalUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, externalUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              <div className={draft.category === 'lead' ? '' : 'sm:col-span-2'}>
                <label htmlFor="pf-contact" className="block text-sm font-semibold text-[#181622] mb-1">
                  Lead / contact name (optional)
                </label>
                <input
                  id="pf-contact"
                  value={draft.leadContact}
                  onChange={(e) => setDraft((d) => ({ ...d, leadContact: e.target.value }))}
                  placeholder="e.g., Mentor, Secretariat, or club lead"
                  className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                />
              </div>

              {draft.category === 'lead' && (
                <div>
                  <label htmlFor="pf-status" className="block text-sm font-semibold text-[#181622] mb-1">
                    Follow-up status
                  </label>
                  <select
                    id="pf-status"
                    value={draft.leadStatus}
                    onChange={(e) => setDraft((d) => ({ ...d, leadStatus: e.target.value as LeadStatus }))}
                    className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[15px]"
                  >
                    <option value="open">Open lead</option>
                    <option value="following_up">Following up</option>
                    <option value="connected">Connected</option>
                  </select>
                </div>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              {editingId ? (
                <button
                  type="button"
                  disabled={deletingId === editingId}
                  onClick={() => handleDeleteEntry(editingId)}
                  className="rounded-full border border-[#E65B94]/45 bg-[#FFE9F2] text-[#9B1F52] hover:bg-[#FFD6E7] px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete entry</span>
                </button>
              ) : (
                <span className="text-xs text-[#514B6B]">
                  Saved privately to your account.
                </span>
              )}

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-full border border-[#181622]/20 bg-white px-5 py-2 text-sm font-semibold text-[#181622] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-6 py-2 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingId ? 'Save changes' : 'Save entry'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

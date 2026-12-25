import React, { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ROSTER_STATUSES,
  STARTER_ROSTER_COUNTRIES,
  computeRosterSummary,
  filterRosterEntries,
  getRosterSubtitle,
  type MunRole,
  type RosterEntryItem,
  type RosterStatus,
} from '../utils/munLogic';

interface CommitteeRosterPanelProps {
  role: MunRole;
  committeeName?: string;
  myCountry?: string;
  myDelegateName?: string;
  entries: RosterEntryItem[];
  loading: boolean;
  setupCountries?: string[];
  density?: 'comfortable' | 'compact';
  onAddEntry: (input: {
    country: string;
    delegateName?: string;
    bloc?: string;
    status: RosterStatus;
  }) => Promise<void>;
  onUpdateEntry: (
    id: string,
    updates: Partial<Pick<RosterEntryItem, 'country' | 'delegateName' | 'bloc' | 'status'>>
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onImportCountries: (
    items: Array<{ country: string; delegateName?: string; bloc?: string; status: RosterStatus }>
  ) => Promise<void>;
}

const STATUS_DOT_CLASS: Record<RosterStatus, string> = {
  'Present & Voting': 'bg-[#2D72D2]',
  Present: 'bg-[#0F766E]',
  Absent: 'bg-[#94A3B8]',
};

const STATUS_BADGE_CLASS: Record<RosterStatus, string> = {
  'Present & Voting': 'bg-[#EEF4FF] text-[#1E5BB8] border-[#C7D7FE]',
  Present: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  Absent: 'bg-[#F1F5F9] text-[#514B6B] border-[#D4CCE2]',
};

export function CommitteeRosterPanel({
  role,
  committeeName,
  myCountry,
  myDelegateName,
  entries,
  loading,
  setupCountries = [],
  density = 'comfortable',
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportCountries,
}: CommitteeRosterPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RosterStatus | 'All'>('All');

  const [newCountry, setNewCountry] = useState('');
  const [newDelegate, setNewDelegate] = useState('');
  const [newBloc, setNewBloc] = useState('');
  const [newStatus, setNewStatus] = useState<RosterStatus>('Present & Voting');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCountry, setEditCountry] = useState('');
  const [editDelegate, setEditDelegate] = useState('');
  const [editBloc, setEditBloc] = useState('');

  const summary = useMemo(() => computeRosterSummary(entries), [entries]);
  const filteredEntries = useMemo(
    () => filterRosterEntries(entries, searchQuery, statusFilter),
    [entries, searchQuery, statusFilter]
  );

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCountry = newCountry.trim();
    if (!cleanCountry) {
      setFormError('Enter an attendee country or delegation name.');
      return;
    }
    if (cleanCountry.length > 120) {
      setFormError('Country name must be 120 characters or fewer.');
      return;
    }
    if (entries.some((item) => item.country.trim().toLowerCase() === cleanCountry.toLowerCase())) {
      setFormError(`"${cleanCountry}" is already on the committee roster.`);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddEntry({
        country: cleanCountry,
        delegateName: newDelegate.trim() || undefined,
        bloc: newBloc.trim() || undefined,
        status: newStatus,
      });
      setNewCountry('');
      setNewDelegate('');
      setNewBloc('');
      setNewStatus('Present & Voting');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add country right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (entry: RosterEntryItem) => {
    setEditingId(entry.id);
    setEditCountry(entry.country);
    setEditDelegate(entry.delegateName || '');
    setEditBloc(entry.bloc || '');
    setFormError(null);
  };

  const handleSaveEdit = async (entry: RosterEntryItem) => {
    const cleanCountry = editCountry.trim();
    if (!cleanCountry) {
      setFormError('Country name cannot be empty.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await onUpdateEntry(entry.id, {
        country: cleanCountry.slice(0, 120),
        delegateName: editDelegate.trim().slice(0, 100),
        bloc: editBloc.trim().slice(0, 80),
      });
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save roster changes right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportSetupOrStarter = async () => {
    setFormError(null);
    setSubmitting(true);
    try {
      const existingNames = new Set(entries.map((e) => e.country.trim().toLowerCase()));
      if (role === 'chair' && setupCountries.length > 0) {
        const toImport = setupCountries
          .map((c) => c.trim())
          .filter((c) => c && !existingNames.has(c.toLowerCase()))
          .map((country) => ({
            country,
            status: 'Present & Voting' as RosterStatus,
          }));
        if (toImport.length > 0) {
          await onImportCountries(toImport);
        }
      } else {
        const combined: Array<{ country: string; delegateName?: string; bloc?: string; status: RosterStatus }> = [];
        if (myCountry?.trim() && !existingNames.has(myCountry.trim().toLowerCase())) {
          combined.push({
            country: myCountry.trim(),
            delegateName: myDelegateName?.trim() || undefined,
            status: 'Present & Voting',
          });
          existingNames.add(myCountry.trim().toLowerCase());
        }
        for (const item of STARTER_ROSTER_COUNTRIES) {
          if (!existingNames.has(item.country.toLowerCase())) {
            combined.push(item);
            existingNames.add(item.country.toLowerCase());
          }
        }
        if (combined.length > 0) {
          await onImportCountries(combined);
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to load starter countries right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCompact = density === 'compact';

  return (
    <div
      className={`rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] ${
        isCompact ? 'p-5 space-y-4' : 'p-6 space-y-5'
      }`}
      data-testid="committee-roster-panel"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#2D72D2] shrink-0" aria-hidden="true" />
            <h2 className="text-xl font-bold text-[#231F35]">
              Committee Roster{committeeName ? ` · ${committeeName}` : ''}
            </h2>
          </div>
          <p className="text-sm text-[#514B6B] mt-1">
            {getRosterSubtitle(role)}
          </p>
        </div>

        {entries.length === 0 && !loading && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleImportSetupOrStarter}
            className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-sm font-semibold text-[#231F35] hover:border-[#2D72D2] hover:text-[#2D72D2] disabled:opacity-50 whitespace-nowrap self-start"
          >
            {setupCountries.length > 0
              ? `Load ${setupCountries.length} setup countries`
              : 'Load starter roster'}
          </button>
        )}
      </div>

      {/* Quorum & Roll-Call KPI Strip */}
      <div
        className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
        aria-label="Committee attendance and majority summary"
      >
        <div className="rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5">
          <div className="text-xs font-medium text-[#514B6B]">Seated / Total</div>
          <div className="text-lg font-bold text-[#231F35] tabular-nums mt-0.5" data-testid="roster-seated-count">
            {summary.inRoom} / {summary.total}
          </div>
        </div>
        <div className="rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5">
          <div className="text-xs font-medium text-[#514B6B]">Present &amp; Voting</div>
          <div className="text-lg font-bold text-[#1E5BB8] tabular-nums mt-0.5" data-testid="roster-pv-count">
            {summary.presentAndVoting}
          </div>
        </div>
        <div className="rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5">
          <div className="text-xs font-medium text-[#514B6B]">Present</div>
          <div className="text-lg font-bold text-[#0F766E] tabular-nums mt-0.5" data-testid="roster-present-count">
            {summary.present}
          </div>
        </div>
        <div className="rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5">
          <div className="text-xs font-medium text-[#514B6B]">Absent</div>
          <div className="text-lg font-bold text-[#514B6B] tabular-nums mt-0.5" data-testid="roster-absent-count">
            {summary.absent}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5">
          <div className="text-xs font-medium text-[#514B6B]">Majority (1/2 · 2/3)</div>
          <div className="text-lg font-bold text-[#231F35] tabular-nums mt-0.5" data-testid="roster-majority-counts">
            {summary.simpleMajority} · {summary.twoThirdsMajority}
          </div>
        </div>
      </div>

      {/* Add Country Form */}
      <form onSubmit={handleAddSubmit} className="grid sm:grid-cols-2 md:grid-cols-12 gap-2.5">
        <div className="sm:col-span-2 md:col-span-3">
          <label htmlFor="roster-country-input" className="sr-only">
            Attendee country
          </label>
          <input
            id="roster-country-input"
            type="text"
            maxLength={120}
            value={newCountry}
            onChange={(e) => {
              setNewCountry(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="Add country (e.g., Republic of Korea)"
            className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[15px] text-[#231F35]"
          />
        </div>
        <div className="md:col-span-3">
          <label htmlFor="roster-delegate-input" className="sr-only">
            Delegate name (optional)
          </label>
          <input
            id="roster-delegate-input"
            type="text"
            maxLength={100}
            value={newDelegate}
            onChange={(e) => setNewDelegate(e.target.value)}
            placeholder="Delegate name (optional)"
            className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[15px] text-[#231F35]"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="roster-bloc-input" className="sr-only">
            Bloc (optional)
          </label>
          <input
            id="roster-bloc-input"
            type="text"
            maxLength={80}
            value={newBloc}
            onChange={(e) => setNewBloc(e.target.value)}
            placeholder="Bloc (optional)"
            className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[15px] text-[#231F35]"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="roster-status-select" className="sr-only">
            Initial attendance status
          </label>
          <select
            id="roster-status-select"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as RosterStatus)}
            className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3 py-2 text-[15px] text-[#231F35]"
          >
            {ROSTER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2 md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            aria-label="Add country to roster"
            className="w-full h-full min-h-[40px] rounded-full bg-[#231F35] text-white px-4 py-2 text-sm font-semibold hover:bg-[#36304F] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add country</span>
          </button>
        </div>
      </form>

      {formError && (
        <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-sm text-[#991B1B]">
          {formError}
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search roster by country, delegate, or bloc"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by country, delegate, or bloc…"
            className="w-full rounded-full border border-[#D4CCE2] bg-white pl-9 pr-4 py-1.5 text-sm text-[#231F35]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter roster by attendance status">
          {(['All', ...ROSTER_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(status)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#231F35] text-white border-[#231F35]'
                    : 'bg-white text-[#514B6B] border-[#D4CCE2] hover:border-[#231F35] hover:text-[#231F35]'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </div>

      {/* Roster Table / Empty / Loading States */}
      {loading ? (
        <div className="space-y-2" aria-label="Loading committee roster">
          <div className="h-11 rounded-[12px] bg-[#E1E5EC] animate-pulse" />
          <div className="h-11 rounded-[12px] bg-[#E1E5EC] animate-pulse" />
          <div className="h-11 rounded-[12px] bg-[#E1E5EC] animate-pulse" />
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-[14px] bg-white border border-[#E1E5EC] p-6 text-center space-y-2">
          <p className="text-[16px] font-semibold text-[#231F35]">No attendee countries in this roster yet</p>
          <p className="text-sm text-[#514B6B] max-w-md mx-auto">
            Add delegations above or load a starter committee list to begin tracking roll-call attendance and voting majorities.
          </p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-[14px] bg-white border border-[#E1E5EC] p-6 text-center space-y-3">
          <p className="text-[15px] font-medium text-[#231F35]">
            No attendee countries match your current search or status filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('All');
            }}
            className="rounded-full border border-[#D4CCE2] bg-white px-4 py-1.5 text-sm font-semibold text-[#231F35] hover:bg-[#FAF7FC]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Mobile stacked roster cards */}
          <ul className="sm:hidden space-y-2.5" aria-label="Committee roster mobile list">
            {filteredEntries.map((entry) => {
              const isEditing = editingId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="rounded-[14px] bg-white border border-[#E1E5EC] p-3.5 space-y-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        aria-label={`Edit country name for ${entry.country} (mobile)`}
                        value={editCountry}
                        onChange={(e) => setEditCountry(e.target.value)}
                        className="w-full rounded-lg border border-[#2D72D2] px-2.5 py-1.5 text-sm font-medium"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          aria-label={`Edit delegate name for ${entry.country} (mobile)`}
                          value={editDelegate}
                          onChange={(e) => setEditDelegate(e.target.value)}
                          placeholder="Delegate"
                          className="w-full rounded-lg border border-[#D4CCE2] px-2.5 py-1.5 text-sm"
                        />
                        <input
                          type="text"
                          aria-label={`Edit bloc for ${entry.country} (mobile)`}
                          value={editBloc}
                          onChange={(e) => setEditBloc(e.target.value)}
                          placeholder="Bloc"
                          className="w-full rounded-lg border border-[#D4CCE2] px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-full border border-[#D4CCE2] px-3 py-1 text-xs font-semibold text-[#514B6B]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(entry)}
                          className="rounded-full bg-[#2D72D2] px-3 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[15px] text-[#231F35] truncate">{entry.country}</div>
                          <div className="text-xs text-[#514B6B] mt-0.5">
                            {entry.delegateName || 'Unassigned delegate'}
                            {entry.bloc ? ` · ${entry.bloc}` : ''}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Edit ${entry.country} (mobile)`}
                            onClick={() => startEditing(entry)}
                            className="p-1.5 rounded-lg text-[#514B6B] hover:text-[#231F35] hover:bg-[#F1F5F9]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${entry.country} (mobile)`}
                            onClick={() => {
                              void onDeleteEntry(entry.id).catch((err) => {
                                setFormError(err instanceof Error ? err.message : 'Unable to remove country.');
                              });
                            }}
                            className="p-1.5 rounded-lg text-[#514B6B] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT_CLASS[entry.status]}`}
                          aria-hidden="true"
                        />
                        <select
                          aria-label={`Mobile attendance status for ${entry.country}`}
                          value={entry.status}
                          onChange={(e) => {
                            void onUpdateEntry(entry.id, { status: e.target.value as RosterStatus }).catch((err) => {
                              setFormError(err instanceof Error ? err.message : 'Unable to update status.');
                            });
                          }}
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${STATUS_BADGE_CLASS[entry.status]}`}
                        >
                          {ROSTER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Desktop & Tablet roster table */}
          <div className="hidden sm:block rounded-[14px] bg-white border border-[#E1E5EC] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E1E5EC] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#514B6B]">
                  <th className="py-2.5 px-4">Country / Delegation</th>
                  <th className="py-2.5 px-3">Delegate</th>
                  <th className="py-2.5 px-3">Bloc</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEF8] text-sm">
                {filteredEntries.map((entry) => {
                  const isEditing = editingId === entry.id;
                  return (
                    <tr key={entry.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-[#231F35]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit country name for ${entry.country}`}
                            value={editCountry}
                            onChange={(e) => setEditCountry(e.target.value)}
                            className="w-full min-w-[140px] rounded-lg border border-[#2D72D2] px-2.5 py-1 text-sm font-medium"
                          />
                        ) : (
                          entry.country
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-[#514B6B]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit delegate name for ${entry.country}`}
                            value={editDelegate}
                            onChange={(e) => setEditDelegate(e.target.value)}
                            placeholder="Delegate name"
                            className="w-full min-w-[120px] rounded-lg border border-[#D4CCE2] px-2.5 py-1 text-sm"
                          />
                        ) : (
                          entry.delegateName || '—'
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-[#514B6B]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit bloc for ${entry.country}`}
                            value={editBloc}
                            onChange={(e) => setEditBloc(e.target.value)}
                            placeholder="Bloc"
                            className="w-full min-w-[110px] rounded-lg border border-[#D4CCE2] px-2.5 py-1 text-sm"
                          />
                        ) : (
                          entry.bloc || '—'
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT_CLASS[entry.status]}`}
                            aria-hidden="true"
                          />
                          <select
                            aria-label={`Attendance status for ${entry.country}`}
                            value={entry.status}
                            onChange={(e) => {
                              void onUpdateEntry(entry.id, { status: e.target.value as RosterStatus }).catch((err) => {
                                setFormError(err instanceof Error ? err.message : 'Unable to update status.');
                              });
                            }}
                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${STATUS_BADGE_CLASS[entry.status]}`}
                          >
                            {ROSTER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Save changes for ${entry.country}`}
                              onClick={() => handleSaveEdit(entry)}
                              className="p-1.5 rounded-lg text-[#2D72D2] hover:bg-[#EEF4FF]"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Cancel editing ${entry.country}`}
                              onClick={() => setEditingId(null)}
                              className="p-1.5 rounded-lg text-[#514B6B] hover:bg-[#F1F5F9]"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Edit ${entry.country}`}
                              onClick={() => startEditing(entry)}
                              className="p-1.5 rounded-lg text-[#514B6B] hover:text-[#231F35] hover:bg-[#F1F5F9]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${entry.country}`}
                              onClick={() => {
                                void onDeleteEntry(entry.id).catch((err) => {
                                  setFormError(err instanceof Error ? err.message : 'Unable to remove country.');
                                });
                              }}
                              className="p-1.5 rounded-lg text-[#514B6B] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

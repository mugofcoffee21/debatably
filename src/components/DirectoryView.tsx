import { useEffect, useMemo, useState } from 'react';
import { Globe, Plus, ExternalLink, Loader2, AlertCircle, Trash2, SlidersHorizontal, ArrowDownCircle, Crown } from 'lucide-react';
import {
  collection,
  query,
  where,
  limit,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { SEED_DIRECTORY_CONFERENCES } from '../data/seedData';
import {
  formatDateDDMMYYYY,
  sanitizeExternalUrl,
  sortDirectoryConferences,
  type ConferenceSummary,
  type DirectoryItem,
} from '../utils/munLogic';
import { fetchWithTimeout } from '../utils/securityAndBackup';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface OwnedDirectoryItem extends DirectoryItem {
  submitterUid?: string;
}

interface DirectoryViewProps {
  userUid: string | null;
  userConferences?: ConferenceSummary[];
  isPremium?: boolean;
  onRequireUpgrade?: (featureName: string) => void;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

export function DirectoryView({
  userUid,
  userConferences = [],
  isPremium = false,
  onRequireUpgrade,
  onRequireAuth,
  onReturnHome,
}: DirectoryViewProps) {
  const [communityConfs, setCommunityConfs] = useState<OwnedDirectoryItem[]>([]);
  const [googleConfs, setGoogleConfs] = useState<DirectoryItem[]>(SEED_DIRECTORY_CONFERENCES);
  const [citations, setCitations] = useState<Array<{ url: string; title?: string }>>([]);

  const [sortBy, setSortBy] = useState<'date' | 'locality' | 'committee'>('date');
  const [localityFilter, setLocalityFilter] = useState('');
  const [committeeFilter, setCommitteeFilter] = useState('');
  const [personalized, setPersonalized] = useState(false);

  const [searchingGoogle, setSearchingGoogle] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadBatch, setLoadBatch] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [lastMode, setLastMode] = useState<'google' | 'catalog' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Submit form state
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [locality, setLocality] = useState('');
  const [dateIso, setDateIso] = useState('2027-02-14');
  const [committee, setCommittee] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [description, setDescription] = useState('');
  const [consentPublic, setConsentPublic] = useState(false);

  useEffect(() => {
    let active = true;
    getDocs(query(collection(db, 'directoryConferences'), where('isPublic', '==', true), limit(50)))
      .then((snap) => {
        if (!active) return;
        setCommunityConfs(
          snap.docs.map((d) => ({
            id: d.id,
            submitterUid: String(d.data().submitterUid || ''),
            name: String(d.data().name || ''),
            locality: String(d.data().locality || ''),
            dateIso: String(d.data().dateIso || ''),
            committee: String(d.data().committee || ''),
            websiteUrl: d.data().websiteUrl ? String(d.data().websiteUrl) : undefined,
            description: d.data().description ? String(d.data().description) : undefined,
            source: 'community',
          }))
        );
      })
      .catch((err) => {
        logFirestoreError(err, OperationType.LIST, 'directoryConferences');
      });
    return () => {
      active = false;
    };
  }, []);

  const preferredCommittees = useMemo(() => {
    const set = new Set<string>();
    for (const c of userConferences) {
      if (c.committeeName) {
        c.committeeName.split(/[\/,&]+/).forEach((t) => {
          const clean = t.trim();
          if (clean.length >= 2) set.add(clean);
        });
      }
    }
    return Array.from(set);
  }, [userConferences]);

  const preferredLocalities = useMemo(() => {
    const set = new Set<string>(['India']);
    for (const c of userConferences) {
      const m = `${c.name} ${c.committeeName || ''}`.match(
        /delhi|mumbai|bengaluru|bangalore|hyderabad|chennai|pune|kolkata|jaipur|chandigarh|ahmedabad|kochi|indore|lucknow|dehradun/gi
      );
      m?.forEach((hit) => set.add(hit));
    }
    return Array.from(set);
  }, [userConferences]);

  const effectivePersonalized = isPremium && personalized;

  const combinedList = useMemo(
    () =>
      sortDirectoryConferences(
        [...communityConfs, ...googleConfs],
        sortBy,
        localityFilter,
        committeeFilter,
        {
          indiaFirst: true,
          personalized: effectivePersonalized,
          preferredCommittees,
          preferredLocalities,
        }
      ),
    [
      communityConfs,
      googleConfs,
      sortBy,
      localityFilter,
      committeeFilter,
      effectivePersonalized,
      preferredCommittees,
      preferredLocalities,
    ]
  );

  const normalizeConfName = (raw: string) =>
    raw
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\b20\d{2}\b/g, ' ')
      .replace(/\b(model united nations|mun)\b/g, 'mun')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const fetchBatch = async (append: boolean) => {
    if (append) setLoadingMore(true);
    else setSearchingGoogle(true);
    setSearchError(null);
    setStatusNotice(null);

    const nextBatch = append ? loadBatch + 1 : 0;

    try {
      const existingList = [...communityConfs, ...googleConfs];
      const excludeNames = append ? existingList.map((c) => c.name).filter(Boolean).slice(-150) : [];
      const excludeUrls = append
        ? existingList.map((c) => c.websiteUrl || '').filter(Boolean).slice(-150)
        : [];
      const res = await fetchWithTimeout(
        '/api/conferences/discover',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            locality: localityFilter,
            committee: committeeFilter,
            personalized: effectivePersonalized,
            batch: nextBatch,
            excludeNames,
            excludeUrls,
            limit: append ? 8 : 10,
          }),
        },
        50_000
      );
      const data = (await res.json().catch(() => ({}))) as {
        conferences?: Array<Omit<DirectoryItem, 'id'> & { source?: 'google' | 'catalog' }>;
        citations?: Array<{ url: string; title?: string }>;
        mode?: 'google' | 'catalog';
        liveCount?: number;
        catalogCount?: number;
        hasMore?: boolean;
        notice?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not pull conferences from Google right now.');
      }
      const incoming = Array.isArray(data.conferences) ? data.conferences : [];
      if (incoming.length > 0) {
        const mapped: DirectoryItem[] = incoming.map((c, idx) => ({
          ...c,
          id: `disc-${Date.now()}-${idx}-${c.name.slice(0, 8).replace(/\s+/g, '')}`,
          source: c.source === 'catalog' || data.mode === 'catalog' ? 'catalog' : 'google',
        }));
        if (append) {
          const seenRaw = new Set(googleConfs.map((p) => p.name.trim().toLowerCase()));
          const seenNorm = new Set(googleConfs.map((p) => normalizeConfName(p.name)).filter(Boolean));
          const uniqueNew = mapped.filter((m) => {
            const rawKey = m.name.trim().toLowerCase();
            const normKey = normalizeConfName(m.name);
            if (seenRaw.has(rawKey)) return false;
            if (normKey && seenNorm.has(normKey)) return false;
            seenRaw.add(rawKey);
            if (normKey) seenNorm.add(normKey);
            return true;
          });
          setGoogleConfs((prev) => {
            const prevRaw = new Set(prev.map((p) => p.name.trim().toLowerCase()));
            const prevNorm = new Set(prev.map((p) => normalizeConfName(p.name)).filter(Boolean));
            const toAdd = uniqueNew.filter((m) => {
              const rawKey = m.name.trim().toLowerCase();
              const normKey = normalizeConfName(m.name);
              if (prevRaw.has(rawKey)) return false;
              if (normKey && prevNorm.has(normKey)) return false;
              return true;
            });
            return [...prev, ...toAdd];
          });
          if (data.notice) {
            setStatusNotice(data.notice);
          } else if (uniqueNew.length > 0) {
            setStatusNotice(
              data.mode === 'google'
                ? `Added ${uniqueNew.length} new conference${uniqueNew.length === 1 ? '' : 's'} live from Google Search.`
                : `Added ${uniqueNew.length} conference${uniqueNew.length === 1 ? '' : 's'} from the curated catalog.`
            );
          }
        } else {
          setGoogleConfs((prev) => {
            const seenNorm = new Set(mapped.map((m) => normalizeConfName(m.name)).filter(Boolean));
            const keepPrev = prev.filter((p) => !seenNorm.has(normalizeConfName(p.name)));
            return [...mapped, ...keepPrev];
          });
          if (data.notice) setStatusNotice(data.notice);
        }
      } else if (data.notice) {
        setStatusNotice(data.notice);
      }

      if (Array.isArray(data.citations) && data.citations.length > 0) {
        setCitations((prev) => {
          const merged = append ? [...prev] : [];
          const seen = new Set(merged.map((c) => c.url.toLowerCase()));
          for (const cite of data.citations!) {
            if (cite.url && !seen.has(cite.url.toLowerCase())) {
              seen.add(cite.url.toLowerCase());
              merged.push(cite);
            }
          }
          return merged.slice(0, 18);
        });
      }
      if (data.mode) setLastMode(data.mode);
      setLoadBatch(nextBatch);
      if (typeof data.hasMore === 'boolean') setHasMore(data.hasMore);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Conference search failed. Please try again.');
    } finally {
      setSearchingGoogle(false);
      setLoadingMore(false);
    }
  };

  const handleSubmitConference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }
    if (!name.trim() || !locality.trim() || !committee.trim()) return;
    if (!consentPublic) {
      setSearchError('Please confirm you consent to publishing this conference listing publicly.');
      return;
    }

    setSubmitting(true);
    setSubmitStatus(null);
    setSearchError(null);
    try {
      const docRef = await addDoc(collection(db, 'directoryConferences'), {
        submitterUid: userUid,
        name: name.trim().slice(0, 140),
        locality: locality.trim().slice(0, 120),
        dateIso: dateIso.trim() || '2027-03-01',
        committee: committee.trim().slice(0, 120),
        ...(websiteUrl.trim() ? { websiteUrl: websiteUrl.trim().slice(0, 300) } : {}),
        ...(description.trim() ? { description: description.trim().slice(0, 600) } : {}),
        isPublic: true,
        createdAt: serverTimestamp(),
      });
      setCommunityConfs((prev) => [
        {
          id: docRef.id,
          submitterUid: userUid,
          name: name.trim(),
          locality: locality.trim(),
          dateIso: dateIso.trim() || '2027-03-01',
          committee: committee.trim(),
          websiteUrl: websiteUrl.trim() || undefined,
          description: description.trim() || undefined,
          source: 'community',
        },
        ...prev,
      ]);
      setName('');
      setLocality('');
      setCommittee('');
      setWebsiteUrl('');
      setDescription('');
      setConsentPublic(false);
      setShowSubmitForm(false);
      setSubmitStatus('Your conference has been added to the directory.');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'directoryConferences');
      setSearchError('Could not publish that conference right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConference = async (id: string) => {
    if (!userUid) return;
    try {
      await deleteDoc(doc(db, 'directoryConferences', id));
      setCommunityConfs((prev) => prev.filter((item) => item.id !== id));
      setSubmitStatus('Deleted your submitted conference listing.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `directoryConferences/${id}`);
      setSearchError('Could not delete that conference listing right now.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]">
            Conferences Directory
          </h1>
          <p className="mt-1.5 text-[17px] text-[#3B3552]">
            India-first Model UN listings—including school, college, and city circuits—plus major international conferences. Dates shown in <span className="font-semibold tabular-nums text-[#111018]">DD-MM-YYYY</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            aria-pressed={effectivePersonalized}
            onClick={() => {
              if (!isPremium) {
                onRequireUpgrade?.('Personalized Directory Sorting');
                return;
              }
              setPersonalized((prev) => !prev);
            }}
            className={`cta-lift rounded-full px-5 py-2.5 text-[15px] font-semibold border inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              effectivePersonalized
                ? 'bg-[#111018] text-white border-[#111018]'
                : 'bg-white text-[#181622] border-[#181622]/25 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
            }`}
          >
            <SlidersHorizontal className={`w-4 h-4 ${effectivePersonalized ? 'text-[#C4B5FD]' : 'text-[#835FD6]'}`} />
            <span>Personalized{effectivePersonalized ? ' On' : ''}</span>
            {!isPremium && <Crown className="w-3.5 h-3.5 text-[#C98A1A]" />}
          </button>
          <button
            type="button"
            disabled={searchingGoogle}
            onClick={() => fetchBatch(false)}
            className="group cta-lift rounded-full border border-[#181622]/25 bg-white px-5 py-2.5 text-[15px] font-semibold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            {searchingGoogle ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#2FA87C]" />
            ) : (
              <Globe className="w-4 h-4 text-[#2FA87C] group-hover:text-[#6EE7B7]" />
            )}
            <span>{searchingGoogle ? 'Refreshing…' : 'Refresh from Google'}</span>
          </button>
          <button
            type="button"
            onClick={() => (userUid ? setShowSubmitForm((p) => !p) : onRequireAuth())}
            className="cta-lift rounded-full bg-[#2D72D2] text-white px-5 py-2.5 text-[15px] font-semibold hover:bg-[#1E5BB8] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Submit conference</span>
          </button>
        </div>
      </div>

      {effectivePersonalized && (
        <div className="rounded-[14px] bg-white border border-[#111018] px-4 py-3 text-[14.5px] text-[#181622]">
          <span className="font-bold">Personalized sorting active:</span>{' '}
          prioritizing India circuits
          {preferredCommittees.length > 0
            ? ` and committees matching your workspace (${preferredCommittees.slice(0, 4).join(', ')})`
            : ' plus beginner-friendly school & Lok Sabha/AIPPM tracks'}
          .
        </div>
      )}

      {submitStatus && (
        <div className="rounded-[14px] bg-white border border-[#2D72D2] px-4 py-3 text-[15px] font-medium text-[#181622]">
          {submitStatus}
        </div>
      )}

      {searchError && (
        <div role="alert" className="rounded-[14px] bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-center gap-3 text-[#991B1B]">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p className="text-[15px]">{searchError}</p>
        </div>
      )}

      {showSubmitForm && (
        <form
          onSubmit={handleSubmitConference}
          className="rounded-[20px] bg-white/95 border border-[#181622]/15 p-6 space-y-4 shadow-[0_12px_28px_rgba(17,16,24,0.06)]"
        >
          <h2 className="text-xl font-bold text-[#181622]">Share an upcoming conference</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="dir-name" className="block text-sm font-semibold mb-1 text-[#181622]">Conference name</label>
              <input
                id="dir-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Pune City MUN"
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="dir-loc" className="block text-sm font-semibold mb-1 text-[#181622]">Locality (City, Country)</label>
              <input
                id="dir-loc"
                required
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="e.g., Bengaluru, India"
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="dir-date" className="block text-sm font-semibold mb-1 text-[#181622]">Start date</label>
              <input
                id="dir-date"
                type="date"
                required
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="dir-com" className="block text-sm font-semibold mb-1 text-[#181622]">Featured committees</label>
              <input
                id="dir-com"
                required
                value={committee}
                onChange={(e) => setCommittee(e.target.value)}
                placeholder="e.g., UNSC, AIPPM, DISEC"
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dir-url" className="block text-sm font-semibold mb-1 text-[#181622]">Website URL (optional)</label>
              <input
                id="dir-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="dir-desc" className="block text-sm font-semibold mb-1 text-[#181622]">Short description</label>
              <input
                id="dir-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Who it's for, rules style, or delegate capacity"
                className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
          </div>
          <label className="flex items-start gap-2 text-xs text-[#3B3552] cursor-pointer">
            <input
              type="checkbox"
              checked={consentPublic}
              onChange={(e) => setConsentPublic(e.target.checked)}
              className="mt-0.5 rounded accent-[#2D72D2]"
            />
            <span>I confirm these conference details are accurate and consent to listing them publicly without personal contact details.</span>
          </label>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-6 py-2.5 text-[15px] font-semibold inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Publish to directory</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitForm(false)}
              className="rounded-full border border-[#181622]/20 bg-white px-5 py-2.5 text-[15px] font-semibold text-[#181622]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Sort & Filter Toolbar */}
      <div className="rounded-[20px] bg-white/92 border border-[#181622]/14 p-5 grid sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="filter-locality" className="block text-sm font-semibold text-[#181622] mb-1">
            Filter by city or country
          </label>
          <input
            id="filter-locality"
            type="text"
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
            placeholder="e.g., Delhi, Mumbai, India, Boston"
            className="w-full rounded-[12px] border border-[#181622]/18 bg-white px-3.5 py-2 text-[15px]"
          />
        </div>
        <div>
          <label htmlFor="filter-committee" className="block text-sm font-semibold text-[#181622] mb-1">
            Filter by committee
          </label>
          <input
            id="filter-committee"
            type="text"
            value={committeeFilter}
            onChange={(e) => setCommitteeFilter(e.target.value)}
            placeholder="e.g., UNSC, AIPPM, Lok Sabha, Crisis"
            className="w-full rounded-[12px] border border-[#181622]/18 bg-white px-3.5 py-2 text-[15px]"
          />
        </div>
        <div>
          <label htmlFor="sort-directory" className="block text-sm font-semibold text-[#181622] mb-1">
            Sort by
          </label>
          <select
            id="sort-directory"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'locality' | 'committee')}
            className="w-full rounded-[12px] border border-[#181622]/18 bg-white px-3.5 py-2 text-[15px]"
          >
            <option value="date">Date (India-first, soonest)</option>
            <option value="locality">Locality (A–Z)</option>
            <option value="committee">Committee (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Results meta line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#3B3552]">
        <span className="font-semibold text-[#181622] tabular-nums">
          Showing {combinedList.length} conferences
        </span>
        {(statusNotice || lastMode) && (
          <span>
            {statusNotice ||
              (lastMode === 'google'
                ? 'Updated with live Google Search listings'
                : 'Loaded from verified India-first MUN catalog')}
          </span>
        )}
      </div>

      {/* Results List */}
      {combinedList.length === 0 ? (
        <div className="rounded-[20px] bg-white/90 border border-[#181622]/15 p-8 text-center space-y-3">
          <p className="text-[17px] font-semibold text-[#181622]">No conferences match those filters yet.</p>
          <p className="text-[15px] text-[#3B3552]">Try clearing a filter or clicking “Refresh from Google” to search more conferences.</p>
          <button
            type="button"
            onClick={() => fetchBatch(false)}
            className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-5 py-2 text-sm"
          >
            Search directory
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {combinedList.map((item, idx) => {
            const safeUrl = sanitizeExternalUrl(item.websiteUrl);
            const displayDate = formatDateDDMMYYYY(item.dateIso);
            return (
              <article
                key={item.id}
                style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
                className="group conference-card-enter conference-card-interactive rounded-[20px] bg-white/95 border border-[#181622]/14 hover:border-[#2D72D2]/55 p-6 flex flex-col justify-between space-y-4"
              >
                <div
                  aria-hidden="true"
                  className={`conference-card-accent ${
                    item.source === 'community' ? 'bg-[#835FD6]' : 'bg-[#2D72D2]'
                  }`}
                />
                <div>
                  <div className="text-sm text-[#3B3552] flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-bold ${
                        item.source === 'community'
                          ? 'text-[#4E2F9A]'
                          : item.source === 'google'
                            ? 'text-[#1E7A58]'
                            : 'text-[#184488]'
                      }`}
                    >
                      {item.source === 'community'
                        ? 'Community shared'
                        : item.source === 'google'
                          ? 'Google Search'
                          : 'Directory listing'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className="font-mono font-bold text-[#111018] tabular-nums"
                      data-testid="conference-date-ddmmyy"
                    >
                      {displayDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.locality}</span>
                  </div>
                  <h2 className="text-2xl font-bold text-[#181622] mt-1.5 transition-colors group-hover:text-[#111018]">
                    {item.name}
                  </h2>
                  <p className="text-sm font-semibold text-[#181622] mt-1">Committees: {item.committee}</p>
                  {item.description && (
                    <p className="text-[15.5px] text-[#3B3552] mt-2.5 leading-relaxed">{item.description}</p>
                  )}
                </div>

                {(safeUrl || (userUid && (item as OwnedDirectoryItem).submitterUid === userUid)) && (
                  <div className="pt-3 border-t border-[#181622]/10 flex items-center justify-between gap-3">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#184488] hover:text-[#111018] hover:underline"
                      >
                        <span>Visit conference site</span>
                        <ExternalLink className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </a>
                    ) : (
                      <span />
                    )}
                    {userUid && (item as OwnedDirectoryItem).submitterUid === userUid && (
                      <button
                        type="button"
                        onClick={() => handleDeleteConference(item.id)}
                        aria-label={`Delete listing ${item.name}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#882D54] hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Endless Load More from Google */}
      <div className="flex flex-col items-center justify-center gap-2 pt-2">
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => fetchBatch(true)}
          className="cta-lift rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white font-semibold px-7 py-3 text-[15.5px] inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loadingMore ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowDownCircle className="w-4 h-4" />
          )}
          <span>
            {loadingMore
              ? 'Searching Google for more conferences…'
              : hasMore
                ? 'Load more from Google'
                : 'Search Google for more conferences'}
          </span>
        </button>
        {statusNotice && (
          <p className="text-xs text-[#3B3552] text-center max-w-[520px]">{statusNotice}</p>
        )}
      </div>

      {citations.length > 0 && (
        <div className="rounded-[16px] bg-white border border-[#181622]/15 p-5">
          <h3 className="text-sm font-bold text-[#181622] mb-2">Google Search sources</h3>
          <ul className="flex flex-wrap gap-4 text-sm">
            {citations.slice(0, 12).map((c) => {
              const safeUrl = sanitizeExternalUrl(c.url);
              if (!safeUrl) return null;
              return (
                <li key={safeUrl}>
                  <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-[#184488] hover:underline">
                    {c.title || safeUrl}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

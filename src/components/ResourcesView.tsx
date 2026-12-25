import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Library,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/munLogic';
import {
  countResourcesByCategory,
  filterPublicResources,
  getResourceDomainLabel,
  parseSavedResourceIds,
  RESOURCE_CATEGORIES,
  RESOURCE_CATEGORY_MAP,
  type PublicResource,
  type ResourceCategory,
} from '../utils/resourcesLogic';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface ResourcesViewProps {
  onReturnHome: () => void;
}

const SAVED_STORAGE_KEY = 'debatably_saved_resources_v1';

export function ResourcesView({ onReturnHome }: ResourcesViewProps) {
  const [catalogResources, setCatalogResources] = useState<PublicResource[]>([]);
  const [liveResources, setLiveResources] = useState<PublicResource[]>([]);
  const [citations, setCitations] = useState<Array<{ url: string; title?: string }>>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<'all' | ResourceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [searchingLive, setSearchingLive] = useState(false);
  const [liveSearchNotice, setLiveSearchNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseSavedResourceIds(window.localStorage.getItem(SAVED_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage errors in private sandboxes
    }
  }, [savedIds]);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoadingCatalog(true);
      setCatalogError(null);
      try {
        const res = await fetch('/api/resources');
        if (!res.ok) {
          throw new Error('Could not load the public resource library.');
        }
        const data = (await res.json()) as { resources?: PublicResource[] };
        if (active) {
          setCatalogResources(Array.isArray(data.resources) ? data.resources : []);
        }
      } catch {
        if (active) {
          setCatalogError('Could not reach the resources server right now. Refresh to try again.');
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const combinedResources = useMemo(() => {
    const seen = new Set<string>();
    const merged: PublicResource[] = [];
    for (const item of [...liveResources, ...catalogResources]) {
      const key = item.url.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return merged;
  }, [liveResources, catalogResources]);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);

  const categoryCounts = useMemo(
    () => countResourcesByCategory(combinedResources),
    [combinedResources]
  );

  const filteredResources = useMemo(
    () =>
      filterPublicResources(combinedResources, {
        category: activeCategory,
        query: searchQuery,
        savedOnly,
        savedIds: savedIdSet,
      }),
    [combinedResources, activeCategory, searchQuery, savedOnly, savedIdSet]
  );

  const toggleSaved = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]
    );
  };

  const handleCopyLink = async (id: string, url: string) => {
    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) return;
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLiveSearch = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setLiveSearchNotice('Enter a topic, resolution code, country, or survey name first (for example: "A/RES/70/1", "AI governance UN", or "Economic Survey India").');
      return;
    }

    setSearchingLive(true);
    setLiveSearchNotice(null);
    setCitations([]);
    try {
      const res = await fetch('/api/resources/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: trimmed,
          category: activeCategory,
          limit: 8,
        }),
      });
      if (!res.ok) {
        throw new Error('Live search unavailable right now.');
      }
      const data = (await res.json()) as {
        resources?: PublicResource[];
        citations?: Array<{ url: string; title?: string }>;
        mode?: 'google' | 'catalog';
      };
      const found = Array.isArray(data.resources) ? data.resources : [];
      const foundCitations = Array.isArray(data.citations) ? data.citations : [];

      if (data.mode === 'google' && found.length > 0) {
        setLiveResources(found);
        setCitations(foundCitations);
        setSavedOnly(false);
        setLiveSearchNotice(`Pulled ${found.length} live public result${found.length === 1 ? '' : 's'} matching "${trimmed}". Always verify document codes on the linked official source.`);
      } else {
        setCitations(foundCitations);
        setLiveSearchNotice(`Showing matching curated official library links for "${trimmed}".`);
      }
    } catch {
      setLiveSearchNotice('Live web lookup is temporarily busy—showing curated official archives below.');
    } finally {
      setSearchingLive(false);
    }
  };

  const handleReset = () => {
    setSearchQuery('');
    setActiveCategory('all');
    setSavedOnly(false);
    setLiveResources([]);
    setCitations([]);
    setLiveSearchNotice(null);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-7">
      <ReturnToHomeArrow onClick={onReturnHome} />

      {/* Header */}
      <header className="space-y-3 max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#111018] inline-flex items-center gap-2">
          <Library className="w-4 h-4 text-[#2D72D2]" />
          <span>Public research &amp; UN library desk</span>
        </p>
        <h1 className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]">
          Resources
        </h1>
        <p className="text-[16.5px] text-[#3B3552] leading-relaxed">
          Publicly available United Nations Digital Library archives, passed UNGA &amp; UNSC resolutions, economic surveys, agency reports, position paper guides, and debate forums—all in one clean reading room.
        </p>
      </header>

      {/* Search & live pull toolbar */}
      <section className="paper-card-strong rounded-[22px] p-5 sm:p-6 shadow-[0_12px_30px_rgba(35,31,53,0.06)] space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#514B6B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLiveSearch();
                }
              }}
              aria-label="Search public UN documents, resolutions, economic surveys, or debate guides"
              placeholder="Search UN resolutions, A/RES codes, Economic Survey, position papers, or topics..."
              className="w-full rounded-full border border-[#181622]/20 bg-white pl-11 pr-4 py-2.5 text-[15px] text-[#181622] placeholder:text-[#6E6887] focus:border-[#2D72D2]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleLiveSearch()}
              disabled={searchingLive}
              className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] disabled:opacity-65 text-white font-semibold px-5 py-2.5 text-[14.5px] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {searchingLive ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Pulling public docs…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Pull live documents</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSavedOnly((prev) => !prev)}
              aria-pressed={savedOnly}
              className={`rounded-full border px-4 py-2.5 text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                savedOnly
                  ? 'bg-[#111018] text-white border-[#111018]'
                  : 'bg-white text-[#181622] border-[#181622]/22 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              <span className="tabular-nums">Saved ({savedIds.length})</span>
            </button>

            {(searchQuery || activeCategory !== 'all' || savedOnly || liveResources.length > 0) && (
              <button
                type="button"
                onClick={handleReset}
                className="rounded-full border border-[#181622]/22 bg-white text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] px-4 py-2.5 text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* 6-color Category Filter Tabs — white-on-black hover on idle tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1" role="tablist" aria-label="Resource categories">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setActiveCategory('all')}
            className={`rounded-full border px-4 py-1.5 text-[13.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
              activeCategory === 'all'
                ? 'bg-[#111018] text-white border-[#111018]'
                : 'bg-white text-[#181622] border-[#181622]/18 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
            }`}
          >
            All ({combinedResources.length})
          </button>

          {RESOURCE_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.key;
            const count = categoryCounts[cat.key];
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.key)}
                className={`rounded-full border px-4 py-1.5 text-[13.5px] font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-2 cursor-pointer tabular-nums ${
                  active
                    ? cat.activeClass
                    : 'bg-white text-[#181622] border-[#181622]/18 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
                }`}
              >
                {!active && (
                  <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} aria-hidden="true" />
                )}
                <span>
                  {cat.shortLabel} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Status / live search feedback */}
        {liveSearchNotice && (
          <div className="rounded-[14px] bg-[#E6F0FA] border border-[#4B76A8]/30 px-4 py-2.5 text-[13.5px] text-[#1D3557] flex items-center gap-2">
            <Globe className="w-4 h-4 shrink-0 text-[#2D72D2]" />
            <span>{liveSearchNotice}</span>
          </div>
        )}

        {/* Grounded live citations */}
        {citations.length > 0 && (
          <div className="pt-2 border-t border-[#181622]/10 space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#3B3552]">
              Verified web sources returned by search
            </p>
            <div className="flex flex-wrap gap-2">
              {citations.map((cit, idx) => {
                const safeUrl = sanitizeExternalUrl(cit.url);
                if (!safeUrl) return null;
                return (
                  <a
                    key={`${safeUrl}-${idx}`}
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#181622]/16 px-3 py-1 text-xs font-semibold text-[#2E5078] hover:bg-[#111018] hover:text-white hover:border-[#111018] transition-colors max-w-[280px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {cit.title || getResourceDomainLabel(safeUrl) || 'Public link'}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Results count */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm font-semibold text-[#3B3552] tabular-nums">
          Showing {filteredResources.length} public resource{filteredResources.length === 1 ? '' : 's'}
          {savedOnly ? ' in your saved list' : ''}
        </p>
        <p className="text-xs text-[#514B6B]">
          Links open official public portals, UN libraries, and open debate forums in a new tab.
        </p>
      </div>

      {/* Resource Cards */}
      {loadingCatalog ? (
        <div className="grid md:grid-cols-2 gap-5" aria-label="Loading public resources">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="paper-card-strong rounded-[20px] p-6 space-y-3 animate-pulse"
            >
              <div className="h-4 w-32 rounded bg-[#E9E4F4]" />
              <div className="h-6 w-3/4 rounded bg-[#E9E4F4]" />
              <div className="h-4 w-full rounded bg-[#F1EEF8]" />
              <div className="h-4 w-2/3 rounded bg-[#F1EEF8]" />
            </div>
          ))}
        </div>
      ) : catalogError ? (
        <div className="paper-card-strong rounded-[22px] p-10 text-center space-y-3">
          <BookOpen className="w-9 h-9 text-[#E65B94] mx-auto" />
          <h2 className="text-xl font-bold text-[#181622]">Resources temporarily unavailable</h2>
          <p className="text-[15px] text-[#514B6B] max-w-md mx-auto">{catalogError}</p>
        </div>
      ) : filteredResources.length === 0 ? (
        <div className="paper-card-strong rounded-[22px] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-[14px] bg-[#E3F9F0] text-[#1A6A4E] flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#181622]">
            {savedOnly ? 'No saved resources yet' : 'No matching catalog resources found'}
          </h2>
          <p className="text-[15px] text-[#514B6B] max-w-md mx-auto">
            {savedOnly
              ? 'Click the bookmark icon on any UN resolution, survey, or guide to save it to your reading list.'
              : 'Click "Pull live documents" above to search the public web and United Nations archives for this topic.'}
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filteredResources.map((item) => {
            const cat = RESOURCE_CATEGORY_MAP[item.category];
            const safeUrl = sanitizeExternalUrl(item.url);
            const isSaved = savedIdSet.has(item.id);
            const isCopied = copiedId === item.id;
            const domain = getResourceDomainLabel(item.url);

            return (
              <article
                key={item.id}
                className="paper-card-strong rounded-[20px] p-6 flex flex-col justify-between gap-4 border border-[#181622]/12 hover:border-[#181622]/28 transition-colors shadow-[0_8px_24px_rgba(35,31,53,0.04)]"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.04em] text-[#181622]">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} aria-hidden="true" />
                      <span style={{ color: cat.textHex }}>{item.sourceName}</span>
                    </span>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#514B6B] tabular-nums">
                      {item.isLiveResult && (
                        <span className="rounded bg-[#E6F0FA] px-1.5 py-0.5 text-[11px] font-bold text-[#2E5078]">
                          Live web
                        </span>
                      )}
                      {item.referenceCode && <span>{item.referenceCode}</span>}
                      {item.yearLabel && <span>· {item.yearLabel}</span>}
                    </div>
                  </div>

                  <h2 className="text-[1.28rem] font-bold leading-snug text-[#111018]">
                    {item.title}
                  </h2>

                  <p className="text-[14.5px] leading-relaxed text-[#46415E]">
                    {item.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#181622]/10 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-mono text-[#5E587A] truncate max-w-[180px]">
                    {domain}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSaved(item.id)}
                      aria-pressed={isSaved}
                      title={isSaved ? 'Remove from saved reading list' : 'Save to reading list'}
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[#111018] text-white border-[#111018]'
                          : 'bg-white text-[#181622] border-[#181622]/18 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
                      }`}
                    >
                      {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyLink(item.id, item.url)}
                      title="Copy public document link"
                      className="w-9 h-9 rounded-full border border-[#181622]/18 bg-white text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {isCopied ? <Check className="w-4 h-4 text-[#2FA87C]" /> : <Copy className="w-4 h-4" />}
                    </button>

                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white px-4 py-2 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <span>Open source</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

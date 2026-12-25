import { useEffect, useState } from 'react';
import { Download, FileText, X, Check } from 'lucide-react';
import type { ChatMessageItem, MunRole, RosterEntryItem } from '../utils/munLogic';
import { exportCommitteePdf } from '../utils/pdfExporter';

interface ExportPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  conferenceName: string;
  committeeName?: string;
  role: MunRole;
  defaultDelegation?: string;
  defaultPreparedBy?: string;
  assistantDrafts: ChatMessageItem[];
  roster: RosterEntryItem[];
  initialDraft?: ChatMessageItem | null;
}

const DOC_TYPES = [
  'Position Paper',
  'Draft Resolution',
  'Working Paper',
  'Opening Speech',
  'Committee Dossier',
  'Chair Briefing',
  'Reprimand Paper',
  'Crisis Note',
  'Committee Roster Sheet',
];

export function ExportPdfModal({
  isOpen,
  onClose,
  conferenceName,
  committeeName,
  role,
  defaultDelegation,
  defaultPreparedBy,
  assistantDrafts,
  roster,
  initialDraft,
}: ExportPdfModalProps) {
  const [sourceMode, setSourceMode] = useState<'single' | 'all' | 'custom'>('single');
  const [selectedDraftId, setSelectedDraftId] = useState<string>('');
  const [docType, setDocType] = useState<string>('Position Paper');
  const [title, setTitle] = useState<string>('');
  const [delegation, setDelegation] = useState<string>('');
  const [preparedBy, setPreparedBy] = useState<string>('');
  const [bodyText, setBodyText] = useState<string>('');
  const [includeRoster, setIncludeRoster] = useState<boolean>(false);
  const [exportedName, setExportedName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExportedName(null);
    setErrorMsg(null);
    setDelegation(defaultDelegation || (role === 'chair' ? 'Committee Dais' : ''));
    setPreparedBy(defaultPreparedBy || '');

    const targetDraft = initialDraft || assistantDrafts[assistantDrafts.length - 1] || null;
    if (targetDraft) {
      setSourceMode('single');
      setSelectedDraftId(targetDraft.id);
      const inferredType = targetDraft.docType || (role === 'chair' ? 'Chair Briefing' : 'Position Paper');
      setDocType(inferredType);
      setTitle(
        defaultDelegation
          ? `${defaultDelegation} — ${inferredType}`
          : `${committeeName || conferenceName} ${inferredType}`
      );
      setBodyText(targetDraft.text);
      setIncludeRoster(role === 'chair' && roster.length > 0);
    } else {
      setSourceMode('custom');
      setSelectedDraftId('');
      const fallbackType = role === 'chair' ? 'Committee Roster Sheet' : 'Position Paper';
      setDocType(fallbackType);
      setTitle(
        defaultDelegation
          ? `${defaultDelegation} — ${fallbackType}`
          : `${conferenceName} — ${fallbackType}`
      );
      setBodyText(
        role === 'chair' && roster.length > 0
          ? '## Dais Notes\nCommittee attendance and voting thresholds are summarized in the attached roster sheet.'
          : '# Topic Overview\nIntroduce the committee topic, historical context, and key multilateral frameworks.\n\n# Country Policy\nState your delegation position clearly and cite relevant treaties or past UN resolutions.\n\n# Proposed Solutions\n1. Calls upon Member States to collaborate on practical, verifiable mechanisms;\n2. Encourages regional capacity building and transparent reporting.'
      );
      setIncludeRoster(roster.length > 0);
    }
  }, [isOpen, initialDraft, assistantDrafts, conferenceName, committeeName, role, defaultDelegation, defaultPreparedBy, roster.length]);

  if (!isOpen) return null;

  const handleSelectSource = (mode: 'single' | 'all' | 'custom') => {
    setSourceMode(mode);
    setExportedName(null);
    setErrorMsg(null);
    if (mode === 'all' && assistantDrafts.length > 0) {
      setDocType('Committee Dossier');
      setTitle(`${conferenceName} — Committee Dossier`);
      setBodyText(
        assistantDrafts
          .map((d, i) => `## ${i + 1}. ${d.docType || 'Draft Document'}\n\n${d.text}`)
          .join('\n\n---\n\n')
      );
    } else if (mode === 'single') {
      const target = assistantDrafts.find((d) => d.id === selectedDraftId) || assistantDrafts[assistantDrafts.length - 1];
      if (target) {
        setSelectedDraftId(target.id);
        const type = target.docType || 'Position Paper';
        setDocType(type);
        setTitle(defaultDelegation ? `${defaultDelegation} — ${type}` : `${conferenceName} — ${type}`);
        setBodyText(target.text);
      }
    }
  };

  const handleSelectDraft = (id: string) => {
    setSelectedDraftId(id);
    const target = assistantDrafts.find((d) => d.id === id);
    if (target) {
      const type = target.docType || 'Position Paper';
      setDocType(type);
      setTitle(defaultDelegation ? `${defaultDelegation} — ${type}` : `${conferenceName} — ${type}`);
      setBodyText(target.text);
      setExportedName(null);
    }
  };

  const handleDownload = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Give your document a title before exporting.');
      return;
    }
    if (!bodyText.trim() && !(includeRoster && roster.length > 0)) {
      setErrorMsg('Add document text or enable the committee roster sheet to export a PDF.');
      return;
    }

    try {
      const filename = exportCommitteePdf({
        title: title.trim(),
        docType,
        conferenceName,
        committeeName,
        delegation: delegation.trim() || undefined,
        preparedBy: preparedBy.trim() || undefined,
        role,
        bodyText: bodyText.trim(),
        includeRoster,
        roster,
      });
      setExportedName(filename);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate the PDF right now.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-pdf-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1D2230]/45 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-[22px] bg-[#FAF7FC] border border-[#DDD6E8] shadow-[0_24px_60px_rgba(29,34,48,0.22)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E1E5EC] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F0FA] text-[#2D72D2] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="export-pdf-title" className="text-xl font-bold text-[#231F35] truncate">
                Export PDF Document
              </h2>
              <p className="text-xs sm:text-sm text-[#514B6B] truncate">
                Cleanly formatted, print-ready PDF for committee &amp; submissions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF export modal"
            className="w-9 h-9 rounded-full border border-[#D4CCE2] bg-white text-[#514B6B] hover:text-[#231F35] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleDownload} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Source Switcher */}
          {assistantDrafts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSelectSource('single')}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border transition-colors ${
                  sourceMode === 'single'
                    ? 'bg-[#2D72D2] border-[#2D72D2] text-white'
                    : 'bg-white border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8]'
                }`}
              >
                Single draft
              </button>
              {assistantDrafts.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleSelectSource('all')}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border transition-colors ${
                    sourceMode === 'all'
                      ? 'bg-[#2D72D2] border-[#2D72D2] text-white'
                      : 'bg-white border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8]'
                  }`}
                >
                  All drafts ({assistantDrafts.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSelectSource('custom')}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border transition-colors ${
                  sourceMode === 'custom'
                    ? 'bg-[#2D72D2] border-[#2D72D2] text-white'
                    : 'bg-white border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8]'
                }`}
              >
                Custom / Paste
              </button>
            </div>
          )}

          {sourceMode === 'single' && assistantDrafts.length > 1 && (
            <div>
              <label htmlFor="pdf-draft-pick" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
                Pick draft from assistant
              </label>
              <select
                id="pdf-draft-pick"
                value={selectedDraftId}
                onChange={(e) => handleSelectDraft(e.target.value)}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              >
                {assistantDrafts.map((d, idx) => (
                  <option key={d.id} value={d.id}>
                    #{idx + 1} · {d.docType || 'Assistant Draft'} — {d.text.slice(0, 48).replace(/\s+/g, ' ')}…
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pdf-title-input" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
                Document title
              </label>
              <input
                id="pdf-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Norway — Position Paper"
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              />
            </div>

            <div>
              <label htmlFor="pdf-type-select" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
                Document type
              </label>
              <select
                id="pdf-type-select"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pdf-delegation-input" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
                {role === 'delegate' ? 'Country / Delegation' : role === 'chair' ? 'Dais / Committee Role' : 'OC Team'}
              </label>
              <input
                id="pdf-delegation-input"
                type="text"
                value={delegation}
                onChange={(e) => setDelegation(e.target.value)}
                placeholder={role === 'delegate' ? 'e.g., Norway' : 'e.g., Committee Dais'}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              />
            </div>

            <div>
              <label htmlFor="pdf-author-input" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
                Prepared by
              </label>
              <input
                id="pdf-author-input"
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pdf-body-textarea" className="block text-xs font-bold uppercase tracking-wide text-[#514B6B] mb-1">
              Document content (editable — supports # headings, bullets, numbered clauses &amp; **bold**)
            </label>
            <textarea
              id="pdf-body-textarea"
              rows={8}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Paste or edit your position paper, working paper, or committee resolution here…"
              className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[14.5px] leading-relaxed text-[#231F35] font-sans"
            />
          </div>

          {roster.length > 0 && (
            <label className="flex items-center gap-2.5 rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRoster}
                onChange={(e) => setIncludeRoster(e.target.checked)}
                className="w-4 h-4 accent-[#2D72D2]"
              />
              <span className="text-sm font-medium text-[#231F35]">
                Attach committee roster &amp; quorum table ({roster.length} {roster.length === 1 ? 'country' : 'countries'})
              </span>
            </label>
          )}

          {errorMsg && (
            <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-sm text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          {exportedName && (
            <div className="rounded-[12px] bg-[#E7F4EE] border border-[#4E937A]/35 px-3.5 py-2.5 text-sm text-[#2A604D] flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>Downloaded <strong>{exportedName}</strong></span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E1E5EC]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#D4CCE2] bg-white px-5 py-2.5 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8]"
            >
              Close
            </button>
            <button
              type="submit"
              data-testid="confirm-export-pdf-btn"
              className="cta-lift rounded-full bg-[#2D72D2] text-white px-6 py-2.5 text-sm font-semibold hover:bg-[#1E5BB8] inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

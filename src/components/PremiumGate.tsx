import { useEffect, useState } from 'react';
import { Crown, Lock, Check, Loader2, X, Send, ShieldCheck } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { ADMIN_EMAIL, PREMIUM_FEATURES } from '../utils/tierAccess';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface PremiumBadgeProps {
  label?: string;
  compact?: boolean;
}

export function PremiumBadge({ label = 'Premium', compact = false }: PremiumBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-[#111018] text-white font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      <Crown className={compact ? 'w-2.5 h-2.5 text-[#F6C86E]' : 'w-3 h-3 text-[#F6C86E]'} />
      <span>{label}</span>
    </span>
  );
}

interface PremiumRequestFormProps {
  userUid: string | null;
  userEmail: string | null;
  userDisplayName: string | null;
  featureName?: string;
  onRequireAuth: () => void;
  onSubmitted?: () => void;
}

function PremiumRequestForm({
  userUid,
  userEmail,
  userDisplayName,
  featureName,
  onRequireAuth,
  onSubmitted,
}: PremiumRequestFormProps) {
  const [note, setNote] = useState(
    featureName ? `Requesting Premium access for ${featureName}.` : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!userUid) {
    return (
      <div className="space-y-3">
        <p className="text-[14.5px] text-[#3B3552]">
          Sign in first to request Premium access. No card or automatic billing is required—access is approved directly by the admin.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[15px]"
        >
          Sign in to request Premium
        </button>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="rounded-[14px] bg-[#E3F9F0] border border-[#2FA87C]/35 p-4 text-[14.5px] text-[#174F3B] flex items-start gap-2.5">
        <Check className="w-5 h-5 shrink-0 mt-0.5 text-[#2FA87C]" />
        <div>
          <p className="font-bold">Request received</p>
          <p className="mt-0.5">
            Your Premium access request has been sent to the admin (<span className="font-mono text-[13px]">{ADMIN_EMAIL}</span>). Once approved, all Premium pages and toggles unlock automatically.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await addDoc(collection(db, 'premiumRequests'), {
        requesterUid: userUid,
        ...(userEmail ? { requesterEmail: userEmail.slice(0, 200) } : {}),
        requesterName: (userDisplayName || userEmail?.split('@')[0] || 'Debater').slice(0, 100),
        ...(note.trim() ? { note: note.trim().slice(0, 600) } : {}),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'premiumRequests');
      setError('Could not send your request right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-left">
      <label htmlFor="premium-req-note" className="block text-sm font-semibold text-[#181622]">
        Note or reference for the admin (optional)
      </label>
      <textarea
        id="premium-req-note"
        rows={2}
        maxLength={600}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="School/club name, payment reference, or why you need Premium…"
        className="w-full rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2.5 text-[14.5px] text-[#181622]"
      />
      {error && (
        <p role="alert" className="text-sm text-[#991B1B] font-medium">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#514B6B] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2FA87C]" />
          <span>Manual admin approval · zero card billing stored on-site</span>
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="cta-lift rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white font-semibold px-6 py-2.5 text-[14.5px] inline-flex items-center gap-2 disabled:opacity-60"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>{submitting ? 'Sending…' : 'Request Premium access'}</span>
        </button>
      </div>
    </form>
  );
}

interface PremiumLockCardProps {
  featureName: string;
  description: string;
  userUid: string | null;
  userEmail: string | null;
  userDisplayName: string | null;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

export function PremiumLockCard({
  featureName,
  description,
  userUid,
  userEmail,
  userDisplayName,
  onRequireAuth,
  onReturnHome,
}: PremiumLockCardProps) {
  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      {onReturnHome && <ReturnToHomeArrow onClick={onReturnHome} />}

      <div className="rounded-[24px] bg-white/95 border border-[#181622]/14 p-7 sm:p-10 shadow-[0_18px_40px_rgba(17,16,24,0.06)] space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2">
              <PremiumBadge label="Premium Tier" />
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#514B6B]">
                <Lock className="w-3.5 h-3.5" />
                <span>Locked on Free plan</span>
              </span>
            </div>
            <h1 className="debatably-wordmark text-[2.6rem] sm:text-[3.4rem] text-[#111018] leading-[1.06]">
              {featureName}
            </h1>
            <p className="text-[16.5px] text-[#3B3552] leading-relaxed">{description}</p>
          </div>
          <div className="w-14 h-14 rounded-[18px] bg-[#111018] text-[#F6C86E] flex items-center justify-center shrink-0">
            <Crown className="w-7 h-7" />
          </div>
        </div>

        <div className="border-t border-[#181622]/10 pt-6">
          <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#514B6B] mb-3.5">
            Included in Debatably Premium
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {PREMIUM_FEATURES.map((item) => (
              <div
                key={item.id}
                className="rounded-[14px] bg-[#FAF7FC] border border-[#DDD6E8] p-3.5 flex items-start gap-2.5"
              >
                <Check className="w-4 h-4 text-[#2D72D2] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[14.5px] font-bold text-[#181622]">{item.title}</div>
                  <div className="text-[13px] text-[#514B6B] mt-0.5 leading-snug">{item.summary}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-[#181622]/10 pt-6">
          <PremiumRequestForm
            userUid={userUid}
            userEmail={userEmail}
            userDisplayName={userDisplayName}
            featureName={featureName}
            onRequireAuth={onRequireAuth}
          />
        </div>
      </div>
    </div>
  );
}

interface PremiumUpgradeModalProps {
  isOpen: boolean;
  featureName?: string | null;
  userUid: string | null;
  userEmail: string | null;
  userDisplayName: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
}

export function PremiumUpgradeModal({
  isOpen,
  featureName,
  userUid,
  userEmail,
  userDisplayName,
  onClose,
  onRequireAuth,
}: PremiumUpgradeModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111018]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="premium-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[24px] bg-white border border-[#181622]/15 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <PremiumBadge label="Premium Feature" />
            <h2 id="premium-modal-title" className="text-2xl sm:text-3xl font-bold text-[#111018]">
              {featureName ? `Unlock ${featureName}` : 'Upgrade to Debatably Premium'}
            </h2>
            <p className="text-[15px] text-[#3B3552]">
              The free plan covers your core workspace and single-conference analysis. Request Premium below to unlock all advanced tools—only approved accounts and the admin get Premium access.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Premium modal"
            className="w-9 h-9 rounded-full border border-[#181622]/20 flex items-center justify-center text-[#181622] hover:bg-[#111018] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="grid sm:grid-cols-2 gap-2.5 text-[13.5px]">
          {PREMIUM_FEATURES.map((item) => (
            <li
              key={item.id}
              className="rounded-[12px] bg-[#FAF7FC] border border-[#DDD6E8] px-3 py-2.5 flex items-start gap-2"
            >
              <Check className="w-4 h-4 text-[#2D72D2] shrink-0 mt-0.5" />
              <span>
                <span className="font-bold text-[#181622]">{item.title}:</span>{' '}
                <span className="text-[#514B6B]">{item.area}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="pt-2 border-t border-[#181622]/10">
          <PremiumRequestForm
            userUid={userUid}
            userEmail={userEmail}
            userDisplayName={userDisplayName}
            featureName={featureName || undefined}
            onRequireAuth={() => {
              onClose();
              onRequireAuth();
            }}
          />
        </div>
      </div>
    </div>
  );
}

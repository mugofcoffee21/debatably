import { useEffect, useState } from 'react';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Loader2,
  Send,
  Star,
  Trash2,
  AlertCircle,
  MessageSquareHeart,
} from 'lucide-react';
import { db, logFirestoreError, OperationType } from '../firebase';
import {
  FEEDBACK_CATEGORIES,
  validateFeedbackDraft,
  type FeedbackCategory,
} from '../utils/munLogic';

import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface FeedbackViewProps {
  userUid: string | null;
  userDisplayName: string;
  isEmailVerified: boolean;
  onRequireAuth: () => void;
  onOpenLegal: () => void;
  onReturnHome?: () => void;
}

interface FeedbackItem {
  id: string;
  category: FeedbackCategory;
  rating: number;
  pageArea?: string;
  subject: string;
  message: string;
  status: string;
  createdAtLabel: string;
}

const CATEGORY_STYLE: Record<FeedbackCategory, { idle: string; active: string; badge: string }> = {
  'Bug report': {
    idle: 'bg-[#FFE9F2] text-[#9B1F52] border border-[#E65B94]/40 hover:bg-[#FFD6E7]',
    active: 'bg-[#FFD6E7] text-[#7D133E] border-2 border-[#E65B94]',
    badge: 'bg-[#FFE9F2] text-[#9B1F52]',
  },
  'Feature idea': {
    idle: 'bg-[#E6F0FA] text-[#2E5078] border border-[#4B76A8]/40 hover:bg-[#D5E6F6]',
    active: 'bg-[#D5E6F6] text-[#1D3557] border-2 border-[#4B76A8]',
    badge: 'bg-[#E6F0FA] text-[#2E5078]',
  },
  'Design & feel': {
    idle: 'bg-[#F1EBFF] text-[#4E2F9A] border border-[#835FD6]/40 hover:bg-[#E5DBFF]',
    active: 'bg-[#E5DBFF] text-[#3B1F7A] border-2 border-[#835FD6]',
    badge: 'bg-[#F1EBFF] text-[#4E2F9A]',
  },
  'AI quality': {
    idle: 'bg-[#E3F9F0] text-[#1A6A4E] border border-[#2FA87C]/40 hover:bg-[#C8F4E2]',
    active: 'bg-[#C8F4E2] text-[#11503A] border-2 border-[#2FA87C]',
    badge: 'bg-[#E3F9F0] text-[#1A6A4E]',
  },
  Other: {
    idle: 'bg-[#FFF0E3] text-[#9C4510] border border-[#EC7F35]/45 hover:bg-[#FFE0C4]',
    active: 'bg-[#FFE0C4] text-[#7A3208] border-2 border-[#EC7F35]',
    badge: 'bg-[#FFF0E3] text-[#9C4510]',
  },
};

const PAGE_AREAS = [
  'Homepage',
  'Workspace & Assistant',
  'Committee Roster',
  'Directory',
  'The Floor',
  'Community',
  'Analytics',
  'Invites',
  'Login & Verification',
  'Other',
];

const RATING_LABELS = ['Needs work', 'Fair', 'Pretty good', 'Really nice', 'Love it'];

export function FeedbackView({
  userUid,
  userDisplayName,
  isEmailVerified,
  onRequireAuth,
  onOpenLegal,
  onReturnHome,
}: FeedbackViewProps) {
  const [category, setCategory] = useState<FeedbackCategory | ''>('');
  const [rating, setRating] = useState<number>(0);
  const [pageArea, setPageArea] = useState<string>('Homepage');
  const [subject, setSubject] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [consentSave, setConsentSave] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [history, setHistory] = useState<FeedbackItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (!userUid) {
      setHistory([]);
      return;
    }
    setLoadingHistory(true);
    const q = query(
      collection(db, 'feedback'),
      where('authorUid', '==', userUid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: FeedbackItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toDate ? data.createdAt.toDate() : null;
            return {
              id: d.id,
              category: (data.category as FeedbackCategory) || 'Other',
              rating: Number(data.rating || 0),
              pageArea: data.pageArea ? String(data.pageArea) : undefined,
              subject: String(data.subject || ''),
              message: String(data.message || ''),
              status: String(data.status || 'received'),
              createdAtLabel: ts
                ? ts.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                : 'Just now',
              _sortMs: ts ? ts.getTime() : Date.now(),
            };
          })
          .sort((a, b) => b._sortMs - a._sortMs)
          .map(({ _sortMs, ...rest }) => rest);
        setHistory(items);
        setLoadingHistory(false);
      },
      (err) => {
        setLoadingHistory(false);
        logFirestoreError(err, OperationType.LIST, 'feedback');
        setError('Could not load your feedback history right now.');
      }
    );
    return unsub;
  }, [userUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!userUid) {
      onRequireAuth();
      return;
    }

    if (!isEmailVerified) {
      setError('Please verify your email address before submitting feedback.');
      return;
    }

    const validationError = validateFeedbackDraft({
      category,
      rating,
      pageArea,
      subject,
      message,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    if (!consentSave) {
      setError('Please tick the confirmation box to save this feedback note under your account.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'feedback'), {
        authorUid: userUid,
        authorName: userDisplayName.trim().slice(0, 100) || 'Debater',
        category,
        rating,
        ...(pageArea.trim() ? { pageArea: pageArea.trim().slice(0, 60) } : {}),
        subject: subject.trim().slice(0, 120),
        message: message.trim().slice(0, 2000),
        status: 'received',
        createdAt: serverTimestamp(),
      });
      setCategory('');
      setRating(0);
      setSubject('');
      setMessage('');
      setConsentSave(false);
      setSuccessMsg('Thanks for sharing! Your note is saved under your feedback history.');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'feedback');
      setError('Could not save feedback right now. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!userUid) return;
    try {
      await deleteDoc(doc(db, 'feedback', id));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `feedback/${id}`);
      setError('Could not delete that feedback note right now.');
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.05em] text-[#111018] mb-2">
            <MessageSquareHeart className="w-4 h-4 text-[#E65B94] shrink-0" />
            <span>Student feedback desk</span>
          </div>
          <h1
            className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]"
            style={{ textWrap: 'balance' }}
          >
            Help shape Debatably
          </h1>
          <p className="mt-2.5 text-[16px] sm:text-[17px] text-[#3B3552] leading-relaxed">
            Spotted a quirky layout, want a new MUN template, or have honest thoughts on the vibe? Drop a quick note below—it goes straight to your saved log.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLegal}
          className="self-start md:self-auto text-sm font-semibold text-[#184488] hover:underline whitespace-nowrap"
        >
          Read Terms &amp; Privacy
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Feedback Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 paper-card-strong rounded-[22px] p-6 sm:p-8 space-y-5 shadow-[0_12px_32px_rgba(35,31,53,0.06)]"
        >
          <div>
            <span className="block text-sm font-semibold text-[#231F35] mb-2.5">
              What’s this about?
            </span>
            <div className="flex flex-wrap gap-2">
              {FEEDBACK_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(cat)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active ? CATEGORY_STYLE[cat].active : CATEGORY_STYLE[cat].idle
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <div>
              <span className="block text-sm font-semibold text-[#231F35] mb-2">
                How does it feel so far?
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => {
                  const filled = value <= rating;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-label={`Rate ${value} out of 5: ${RATING_LABELS[value - 1]}`}
                      aria-pressed={rating === value}
                      className={`w-10 h-10 rounded-[12px] border flex items-center justify-center transition-colors ${
                        filled
                          ? 'bg-[#FEF08A]/75 border-[#EAB308]/85 text-[#92400E]'
                          : 'bg-white border-[#181622]/20 text-[#3B3552] hover:border-[#EAB308]/80'
                      }`}
                    >
                      <Star className={`w-5 h-5 ${filled ? 'fill-[#FACC15] text-[#D97706]' : ''}`} />
                    </button>
                  );
                })}
                <span className="ml-2 text-sm font-medium text-[#514B6B] whitespace-nowrap">
                  {rating > 0 ? RATING_LABELS[rating - 1] : 'Select a rating'}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="feedback-page-area" className="block text-sm font-semibold text-[#231F35] mb-2">
                Which part of the site?
              </label>
              <select
                id="feedback-page-area"
                value={pageArea}
                onChange={(e) => setPageArea(e.target.value)}
                className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-3.5 py-2.5 text-[15px] text-[#231F35]"
              >
                {PAGE_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="feedback-subject" className="block text-sm font-semibold text-[#231F35] mb-1.5">
              Short headline
            </label>
            <input
              id="feedback-subject"
              type="text"
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Add a printable roll-call sheet for chairs"
              className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-4 py-2.5 text-[15px] text-[#231F35] placeholder:text-[#8C86A4]"
            />
          </div>

          <div>
            <label htmlFor="feedback-message" className="block text-sm font-semibold text-[#231F35] mb-1.5">
              Tell us more
            </label>
            <textarea
              id="feedback-message"
              rows={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What worked nicely, what felt confusing, or what would make committee week way calmer?"
              className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-4 py-3 text-[15px] text-[#231F35] placeholder:text-[#8C86A4] resize-y"
            />
            <div className="mt-1 flex justify-end text-xs text-[#6B6585] tabular-nums">
              {message.length} / 2000
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[14px] bg-[#FCEBF2] border border-[#D8729D]/45 px-4 py-3 flex items-start gap-2.5 text-[#882D54] text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-[14px] bg-[#E7F4EE] border border-[#4E937A]/40 px-4 py-3 flex items-start gap-2.5 text-[#2A604D] text-sm"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs text-[#514B6B] cursor-pointer">
            <input
              type="checkbox"
              checked={consentSave}
              onChange={(e) => setConsentSave(e.target.checked)}
              className="mt-0.5 rounded accent-[#2D72D2]"
            />
            <span>I consent to saving this feedback note privately under my account (I can delete it anytime on the right).</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-[#6B6585]">
              {userUid
                ? isEmailVerified
                  ? 'Only you can view your submitted feedback entries.'
                  : 'Verify your email first to submit feedback.'
                : 'Sign in with a verified account to save feedback.'}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[15px] inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{userUid ? 'Send feedback' : 'Sign in to send'}</span>
            </button>
          </div>
        </form>

        {/* Your Feedback History */}
        <aside className="lg:col-span-5 paper-card rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#231F35]/10 pb-3">
            <h2 className="text-2xl font-bold text-[#231F35]">Your notes</h2>
            <span className="text-xs font-semibold text-[#514B6B] tabular-nums">
              {history.length} saved
            </span>
          </div>

          {!userUid ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-[15px] text-[#514B6B]">
                Sign in to track the ideas and bug notes you send us.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-full bg-[#231F35] text-white px-5 py-2 text-sm font-semibold hover:bg-[#36304F]"
              >
                Log in or sign up
              </button>
            </div>
          ) : loadingHistory ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#514B6B] text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading your feedback…</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <p className="text-[15px] font-semibold text-[#231F35]">Nothing sent yet</p>
              <p className="text-sm text-[#514B6B]">
                Once you send a note, it will appear right here with its review status.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-[16px] bg-white border border-[#181622]/12 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#3B3552]">
                        <span className={`font-bold px-2.5 py-0.5 rounded-full ${CATEGORY_STYLE[item.category]?.badge ?? 'bg-[#F1ECFB] text-[#543E91]'}`}>
                          {item.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-semibold text-[#B45309]">{item.rating}/5</span>
                        {item.pageArea && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.pageArea}</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Delete feedback "${item.subject}"`}
                        className="text-[#8C86A4] hover:text-[#B43D6A] transition-colors shrink-0 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <h3 className="text-[16px] font-bold text-[#231F35] leading-snug">
                      {item.subject}
                    </h3>
                    <p className="text-sm text-[#514B6B] leading-relaxed">{item.message}</p>
                    <div className="pt-1 flex items-center justify-between text-xs text-[#6B6585]">
                      <span className="capitalize font-semibold text-[#184488]">
                        Status: {item.status}
                      </span>
                      <span>{item.createdAtLabel}</span>
                    </div>
                  </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

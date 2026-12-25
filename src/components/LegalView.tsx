import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Lock,
  Sparkles,
  ReceiptText,
  Cookie,
  Trash2,
  Loader2,
} from 'lucide-react';

export type LegalTab =
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'cookies'
  | 'ai'
  | 'security';

import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface LegalViewProps {
  initialTab?: LegalTab;
  userUid?: string | null;
  onOpenFeedback: () => void;
  onOpenCookieSettings: () => void;
  onDeleteAccountProfile?: () => Promise<void>;
  onReturnHome?: () => void;
}

const TABS: Array<{ id: LegalTab; label: string; icon: typeof FileText; idle: string; active: string }> = [
  {
    id: 'terms',
    label: 'Terms & Conditions',
    icon: FileText,
    idle: 'bg-white text-[#2E5078] border-[#4B76A8]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#4B76A8] text-white border-[#4B76A8]',
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    icon: ShieldCheck,
    idle: 'bg-white text-[#1A6A4E] border-[#2FA87C]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#2FA87C] text-white border-[#2FA87C]',
  },
  {
    id: 'refund',
    label: 'Refund Policy',
    icon: ReceiptText,
    idle: 'bg-white text-[#9C4510] border-[#EC7F35]/40 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#EC7F35] text-white border-[#EC7F35]',
  },
  {
    id: 'cookies',
    label: 'Cookie Policy',
    icon: Cookie,
    idle: 'bg-white text-[#9B1F52] border-[#E65B94]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#E65B94] text-white border-[#E65B94]',
  },
  {
    id: 'ai',
    label: 'AI & Data',
    icon: Sparkles,
    idle: 'bg-white text-[#4E2F9A] border-[#835FD6]/35 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#835FD6] text-white border-[#835FD6]',
  },
  {
    id: 'security',
    label: 'Security & Keys',
    icon: Lock,
    idle: 'bg-white text-[#854D0E] border-[#EAB308]/60 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white',
    active: 'bg-[#FACC15] text-[#111018] border-[#EAB308]',
  },
];

export function LegalView({
  initialTab = 'terms',
  userUid,
  onOpenFeedback,
  onOpenCookieSettings,
  onDeleteAccountProfile,
  onReturnHome,
}: LegalViewProps) {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = TABS[nextIdx];
      setActiveTab(target.id);
      const btn = document.getElementById(`legal-tab-${target.id}`);
      btn?.focus();
    }
  };

  const handleDeleteAccount = async () => {
    if (!onDeleteAccountProfile) return;
    setDeletingAccount(true);
    setAccountStatus(null);
    try {
      await onDeleteAccountProfile();
      setAccountStatus('Your account profile document has been deleted and you have been signed out.');
    } catch {
      setAccountStatus('Could not delete your account profile right now. Please try again or contact us via Feedback.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="max-w-2xl">
        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.05em] text-[#111018] mb-2">
          <ShieldCheck className="w-4 h-4 text-[#2FA87C] shrink-0" />
          <span>Plain-language policies · Updated December 2026</span>
        </div>
        <h1
          className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]"
          style={{ textWrap: 'balance' }}
        >
          Terms, privacy &amp; compliance
        </h1>
        <p className="mt-2.5 text-[16px] sm:text-[17px] text-[#3B3552] leading-relaxed">
          Clear policies for students, faculty advisors, and organizing committees—including refund terms, cookie choices, AI &amp; data handling, and data deletion.
        </p>
      </div>

      {/* Tab Navigation with Arrow-Key Support — colored active/hover styles */}
      <div
        role="tablist"
        aria-label="Policy sections"
        className="flex flex-wrap gap-2 p-1.5 paper-card rounded-[16px]"
      >
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`legal-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`legal-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`rounded-[12px] px-3.5 py-2 text-sm font-semibold inline-flex items-center gap-2 transition-colors duration-150 whitespace-nowrap border cursor-pointer ${
                active ? tab.active : tab.idle
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <article
        id={`legal-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`legal-tab-${activeTab}`}
        className="paper-card-strong rounded-[22px] p-6 sm:p-10 space-y-6 text-[#36304F] shadow-[0_12px_32px_rgba(35,31,53,0.05)]"
      >
        {activeTab === 'terms' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">Terms &amp; Conditions</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                By creating an account or using Debatably, you agree to use the platform respectfully for educational three-way debate, Model United Nations preparation, and conference coordination.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Accounts &amp; verified sign-in</h3>
                <p>
                  Email accounts must complete email verification before posting feedback or using verified account actions. Google accounts are verified automatically through Google Sign-In. Keep your login credentials private and do not impersonate another school, delegate, or committee chair.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Acceptable conduct</h3>
                <p>
                  Be diplomatic in shared spaces including The Floor, Community profiles, and committee workspaces. Harassment, spam, malicious uploads, or attempts to access another conference’s private data will result in removal of access.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Academic &amp; conference integrity</h3>
                <p>
                  Debatably helps students brainstorm, organize logistics, and review clause structure. Always check your specific conference’s rules on research and drafting tools, and review every citation and operative clause before submitting it on the floor.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">4. Ownership &amp; deletion of your work</h3>
                <p>
                  You retain ownership of the conference notes, rosters, task lists, and forum articles you create inside Debatably. Delete buttons are provided wherever you can submit data—including conferences, files, messages, tasks, roster rows, directory listings, forum posts, comments, community profiles, invitations, chair logs, and feedback notes.
                </p>
              </section>
            </div>
          </>
        )}

        {activeTab === 'privacy' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">Privacy Policy</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                We collect only what is needed to run your workspaces and keep student information separated and private.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Data minimization (what we store)</h3>
                <p>
                  We store only your basic account profile (name, email, verification status), the conferences you create or join, committee rosters, task checklists, uploaded file text summaries, public forum posts/listings you explicitly consent to publish, and feedback submissions you choose to send.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Private vs. public spaces</h3>
                <p>
                  Your account profile, private conferences, rosters, files, invitations, and feedback notes are locked to you and invited conference members only. Public Community cards, Directory listings, and posts on The Floor intentionally exclude personal emails, phone numbers, and street addresses.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Third-party services audit</h3>
                <p>
                  Debatably integrates only: (a) Firebase Authentication &amp; Cloud Firestore for sign-in and persistence, (b) server-side Gemini API requests for drafting, discovery, and analytics, (c) optional SMTP mail delivery for invitations you initiate, and (d) Google Fonts for typography. No advertising networks, session-replay SDKs, or third-party data brokers are loaded.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">4. Deleting your data &amp; account profile</h3>
                <p>
                  You can delete individual items right inside every view, export a JSON backup of your conferences from the Workspace sidebar, or delete your account profile record below.
                </p>
                {userUid && onDeleteAccountProfile && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className="rounded-full border border-[#D8729D]/55 bg-[#FCEBF2] hover:bg-[#F8DAE7] text-[#882D54] px-5 py-2 text-sm font-semibold inline-flex items-center gap-2"
                    >
                      {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      <span>Delete my account profile &amp; sign out</span>
                    </button>
                  </div>
                )}
                {accountStatus && (
                  <p className="mt-2 text-sm font-medium text-[#231F35]">{accountStatus}</p>
                )}
              </section>
            </div>
          </>
        )}

        {activeTab === 'refund' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">Refund Policy</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                No hidden fees, no surprise subscriptions, and no payment processor is active in this build.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Currently free to use</h3>
                <p>
                  Debatably currently charges $0. There are no hidden fees, credit card prompts, recurring auto-renewals, or in-app purchases in the application.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Future paid plans &amp; duplicate-charge protection</h3>
                <p>
                  If paid institutional or conference plans are introduced in the future, all pricing will be disclosed clearly before checkout, duplicate submissions/charges will be blocked via idempotency keys, and unused subscription charges will be eligible for full refund requests within 14 days of billing.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Billing questions</h3>
                <p>
                  For any billing or refund inquiries once commercial plans launch, contact the operator via the Feedback page or the business contact listed under Business, Licenses &amp; Emails.
                </p>
              </section>
            </div>
          </>
        )}

        {activeTab === 'cookies' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">Cookie Policy</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                We keep browser storage minimal, transparent, and strictly under your control.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Essential storage</h3>
                <p>
                  Used by Firebase Authentication to maintain your signed-in session and by Debatably (`debatably_cookie_consent_v1`) to remember the choice you selected in the cookie banner.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Optional workspace preference storage</h3>
                <p>
                  Stores local chair speech timer logs (`debatably_chair_log_*`) and your LinkedIn email unsubscribe preference (`debatably_email_prefs_v1`). Disabling preference storage keeps the app working using in-memory session state.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Advertising cookies</h3>
                <p>
                  Debatably sets zero advertising cookies and zero cross-site tracking pixels.
                </p>
              </section>
              <button
                type="button"
                onClick={onOpenCookieSettings}
                className="rounded-full bg-[#231F35] hover:bg-[#36304F] text-white px-5 py-2 text-sm font-semibold"
              >
                Update cookie preferences
              </button>
            </div>
          </>
        )}

        {activeTab === 'ai' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">AI &amp; Data Transparency</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                Here is how drafting, dual-pass review, and document summaries work when you use the assistant.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Server-side requests only</h3>
                <p>
                  When you request a draft, analytics summary, or conference search, your browser sends the request to Debatably’s backend server. The server enforces rate limits, daily spending caps, and request timeouts before calling the model—without exposing provider credentials to your browser.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Review before you speak</h3>
                <p>
                  Even with dual-pass review for tone and MUN formatting, AI suggestions can occasionally miss a recent treaty update or committee-specific rule. Always verify quotes, dates, and country policies against your official background guide.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Keep sensitive personal data out of uploads</h3>
                <p>
                  Upload public background guides, schedules, spreadsheets, and draft papers—avoid uploading passports, medical records, or private student ID numbers.
                </p>
              </section>
            </div>
          </>
        )}

        {activeTab === 'security' && (
          <>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#231F35]">Security &amp; API Key Protection</h2>
              <p className="mt-2 text-[15px] text-[#514B6B]">
                We treat credentials and student workspace boundaries seriously across every layer of the app.
              </p>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed">
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">1. Private API keys stay off the client</h3>
                <p>
                  AI provider keys and mail delivery credentials live strictly in server-side environment variables and are never bundled into frontend JavaScript, HTML, local storage, or public API error messages.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">2. Password security &amp; database rules</h3>
                <p>
                  Passwords are never stored by Debatably’s server or database—authentication and password hashing are handled directly by Firebase Authentication. Every Firestore read and write is validated by security rules checking identity, membership, field allowlists, and size limits.
                </p>
              </section>
              <section>
                <h3 className="text-lg font-bold text-[#231F35] mb-1">3. Rate limits, sanitization &amp; origin controls</h3>
                <p>
                  Backend routes enforce sliding-window rate limits, daily AI request/spending caps, duplicate-submission idempotency keys, upload size caps, strict origin checks, gzip compression, and plain-text input sanitization.
                </p>
              </section>
            </div>
          </>
        )}

        <div className="pt-5 border-t border-[#231F35]/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[#514B6B]">
            Questions or spotted something we should clarify?
          </span>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-5 py-2 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Send us feedback
          </button>
        </div>
      </article>
    </div>
  );
}

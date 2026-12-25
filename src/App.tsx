import React, { Component, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  increment,
  serverTimestamp,
} from 'firebase/firestore';
import { MailWarning } from 'lucide-react';
import {
  auth,
  db,
  logFirestoreError,
  OperationType,
  signOutUser,
  resendVerificationEmail,
  refreshCurrentUser,
} from './firebase';
import { Navbar, type AppRoute } from './components/Navbar';
import { AboutUsView } from './components/AboutUsView';
import { HomePage } from './components/HomePage';
import { AuthModal } from './components/AuthModal';
import { NewConferenceWizard } from './components/NewConferenceWizard';
import { WorkspaceView, type WorkspaceConference } from './components/WorkspaceView';
import { AnalyticsView } from './components/AnalyticsView';
import { CommunityView } from './components/CommunityView';
import { DirectoryView } from './components/DirectoryView';
import { ForumView } from './components/ForumView';
import { InviteView } from './components/InviteView';
import { InviteAcceptModal } from './components/InviteAcceptModal';
import { FeedbackView } from './components/FeedbackView';
import { LegalView, type LegalTab } from './components/LegalView';
import { PortfolioView } from './components/PortfolioView';
import { ResourcesView } from './components/ResourcesView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { PremiumLockCard, PremiumUpgradeModal } from './components/PremiumGate';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { GlobalCursorSpotlight } from './components/GlobalCursorSpotlight';
import { IntroSplitSplash } from './components/IntroSplitSplash';
import {
  isEmailVerificationRequired,
  type QuestionnaireDraft,
  type ConferenceSummary,
} from './utils/munLogic';
import { resolveAccessTier, type AccessPlan } from './utils/tierAccess';
import type { ConferenceBackupRecord } from './utils/securityAndBackup';
import {
  DEFAULT_SITE_ORIGIN,
  getRoutePath,
  parseInviteParamsFromSearch,
  parseRouteFromLocation,
  ROUTE_SEO_MAP,
  type PendingInviteParams,
} from './utils/seoAndRoutes';

const PENDING_INVITE_STORAGE_KEY = 'debatably_pending_invite';

function readInitialPendingInvite(): PendingInviteParams | null {
  try {
    const fromUrl = parseInviteParamsFromSearch(window.location.search);
    if (fromUrl) {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const raw = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: unknown; conferenceId?: unknown };
    if (typeof parsed.code === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(parsed.code)) {
      return {
        code: parsed.code,
        conferenceId:
          typeof parsed.conferenceId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.conferenceId)
            ? parsed.conferenceId
            : undefined,
      };
    }
  } catch {
    // Ignore storage/parse errors
  }
  return null;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Something unexpected happened.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 ombre-canvas">
          <div className="max-w-lg w-full rounded-[22px] paper-card-strong p-8 space-y-4 text-center">
            <h1 className="text-3xl font-bold text-[#231F35]">We hit a snag</h1>
            <p className="text-[16px] text-[#514B6B]">
              Refresh the page or sign back in to continue. ({this.state.message})
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[16px]"
            >
              Reload Debatably
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getInitialRoute(): AppRoute {
  return parseRouteFromLocation(window.location.pathname, window.location.search);
}

function syncHeadMetaForRoute(route: AppRoute) {
  const meta = ROUTE_SEO_MAP[route];
  if (!meta) return;

  document.title = meta.title;

  const setMetaAttr = (selector: string, attr: string, value: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };

  const origin = DEFAULT_SITE_ORIGIN;
  const canonicalUrl = meta.path === '/' ? `${origin}/` : `${origin}${meta.path}`;

  setMetaAttr('meta[name="description"]', 'content', meta.description);
  setMetaAttr('meta[property="og:title"]', 'content', meta.title);
  setMetaAttr('meta[property="og:description"]', 'content', meta.description);
  setMetaAttr('meta[property="og:url"]', 'content', canonicalUrl);
  setMetaAttr('meta[name="twitter:title"]', 'content', meta.title);
  setMetaAttr('meta[name="twitter:description"]', 'content', meta.description);

  let canonicalLink = document.querySelector('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);

  let robotsMeta = document.querySelector('meta[name="robots"]');
  if (!meta.indexable) {
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', 'noindex, nofollow');
  } else if (robotsMeta) {
    robotsMeta.setAttribute('content', 'index, follow');
  }
}

function DebatablyShell() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [conferencesAttended, setConferencesAttended] = useState(0);
  const [conferences, setConferences] = useState<WorkspaceConference[]>([]);
  const [loadingConferences, setLoadingConferences] = useState(false);
  const [activeConferenceId, setActiveConferenceId] = useState<string | null>(null);

  const [showNewWizard, setShowNewWizard] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('signup');
  const [inviteConfId, setInviteConfId] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<PendingInviteParams | null>(readInitialPendingInvite);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [legalInitialTab, setLegalInitialTab] = useState<LegalTab>('terms');
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);
  const [entitlementPlan, setEntitlementPlan] = useState<AccessPlan | null>(null);
  const [upgradeModalFeature, setUpgradeModalFeature] = useState<string | null>(null);

  const accessTier = resolveAccessTier({
    email: user?.email,
    emailVerified: user?.emailVerified,
    entitlementPlan,
  });
  const { isAdmin, isPremium } = accessTier;

  const needsEmailVerification = Boolean(
    user &&
      isEmailVerificationRequired({
        emailVerified: user.emailVerified,
        providerIds: user.providerData.map((p) => p.providerId),
      })
  );

  // Sync browser history back/forward navigation with active route
  useEffect(() => {
    const handlePopState = () => {
      setShowNewWizard(false);
      setRoute(parseRouteFromLocation(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Clear ?invite= / ?conf= from the address bar once captured
  useEffect(() => {
    if (!pendingInvite) return;
    try {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, JSON.stringify(pendingInvite));
    } catch {
      // Ignore storage errors
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has('invite') || params.has('conf')) {
      params.delete('invite');
      params.delete('conf');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [pendingInvite]);

  const clearPendingInvite = () => {
    setPendingInvite(null);
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  // Keep document title, canonical URL, OpenGraph, and robots tag synced per route
  useEffect(() => {
    syncHeadMetaForRoute(route);
  }, [route]);

  // Auth state listener & user profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      try {
        setUser(nextUser);
        setAuthReady(true);

        if (!nextUser) {
          setConferences([]);
          setConferencesAttended(0);
          setActiveConferenceId(null);
          return;
        }

        const userRef = doc(db, 'users', nextUser.uid);
        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: nextUser.uid,
              displayName: nextUser.displayName || nextUser.email?.split('@')[0] || 'Debater',
              ...(nextUser.email ? { email: nextUser.email } : {}),
              conferencesAttended: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setConferencesAttended(0);
          } else {
            setConferencesAttended(Number(snap.data().conferencesAttended || 0));
          }
        } catch (err) {
          logFirestoreError(err, OperationType.GET, `users/${nextUser.uid}`);
        }
      } catch (err) {
        logFirestoreError(err, OperationType.GET, 'auth/state');
      }
    });
    return unsub;
  }, []);

  // Subscribe to user's admin-managed Free/Premium entitlement (zero-billing access model)
  useEffect(() => {
    if (!authReady || !user) {
      setEntitlementPlan(null);
      return;
    }
    const entRef = doc(db, 'userEntitlements', user.uid);
    const unsub = onSnapshot(
      entRef,
      (snap) => {
        if (!snap.exists()) {
          setEntitlementPlan(null);
          return;
        }
        setEntitlementPlan(snap.data().plan === 'premium' ? 'premium' : 'free');
      },
      () => {
        setEntitlementPlan(null);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // Subscribe to user's conferences
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingConferences(true);
    const q = query(
      collection(db, 'conferences'),
      where('memberUids', 'array-contains', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded: WorkspaceConference[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || ''),
            memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [user.uid],
            name: String(data.name || ''),
            role: (data.role as WorkspaceConference['role']) || 'delegate',
            committeeName: data.committeeName ? String(data.committeeName) : undefined,
            countryOrPerson: data.countryOrPerson ? String(data.countryOrPerson) : undefined,
            delegateName: data.delegateName ? String(data.delegateName) : undefined,
            ocPosition: data.ocPosition ? String(data.ocPosition) : undefined,
            ocTeam: data.ocTeam ? String(data.ocTeam) : undefined,
            countries: Array.isArray(data.countries) ? data.countries.map(String) : undefined,
            notes: data.notes ? String(data.notes) : undefined,
            accentColor: String(data.accentColor || '#2D72D2'),
            density: (data.density as WorkspaceConference['density']) || 'comfortable',
            displayName: data.displayName ? String(data.displayName) : undefined,
            motto: data.motto ? String(data.motto) : undefined,
            conferenceDate: data.conferenceDate ? String(data.conferenceDate) : undefined,
          };
        });
        setConferences(loaded);
        setConferencesAttended((prev) => Math.max(prev, loaded.length));
        setActiveConferenceId((prev) => prev || loaded[0]?.id || null);
        setLoadingConferences(false);
      },
      (err) => {
        setLoadingConferences(false);
        logFirestoreError(err, OperationType.LIST, 'conferences');
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  const userDisplayName =
    user?.displayName || (user?.email ? user.email.split('@')[0] : null);

  const openAuth = (mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const navigateTo = (nextRoute: AppRoute, options?: { skipScroll?: boolean; replace?: boolean }) => {
    setShowNewWizard(false);
    setRoute(nextRoute);
    const nextPath = getRoutePath(nextRoute);
    const currentNormalized = window.location.pathname || '/';
    if (currentNormalized !== nextPath || window.location.search) {
      if (options?.replace) {
        window.history.replaceState({}, '', nextPath);
      } else {
        window.history.pushState({}, '', nextPath);
      }
    }
    if (!options?.skipScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openLegalTab = (tab: LegalTab) => {
    setLegalInitialTab(tab);
    navigateTo('legal');
  };

  const handleGetStarted = () => {
    if (!user) {
      openAuth('signup');
    } else if (needsEmailVerification) {
      openAuth('login');
    } else if (conferences.length === 0) {
      navigateTo('workspace');
      setShowNewWizard(true);
    } else {
      navigateTo('workspace');
    }
  };

  const handleCreateConference = async (draft: QuestionnaireDraft) => {
    if (!user) {
      openAuth('signup');
      return;
    }

    const payload: Record<string, unknown> = {
      ownerUid: user.uid,
      memberUids: [user.uid],
      name: draft.name.trim(),
      role: draft.role || 'delegate',
      accentColor: draft.accentColor,
      density: draft.density,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (draft.committeeName.trim()) payload.committeeName = draft.committeeName.trim();
    if (draft.countryOrPerson.trim()) payload.countryOrPerson = draft.countryOrPerson.trim();
    if (draft.delegateName.trim()) payload.delegateName = draft.delegateName.trim();
    if (draft.ocPosition.trim()) payload.ocPosition = draft.ocPosition.trim();
    if (draft.ocTeam.trim()) payload.ocTeam = draft.ocTeam.trim();
    if (draft.role === 'chair') payload.countries = draft.countries;
    if (draft.notes.trim()) payload.notes = draft.notes.trim();
    if (draft.displayName.trim()) payload.displayName = draft.displayName.trim();
    if (draft.motto.trim()) payload.motto = draft.motto.trim();
    if (draft.conferenceDate.trim()) payload.conferenceDate = draft.conferenceDate.trim();

    try {
      const confRef = await addDoc(collection(db, 'conferences'), payload);

      try {
        if (draft.role === 'oc' && draft.initialTaskTitle.trim()) {
          await addDoc(collection(db, `conferences/${confRef.id}/tasks`), {
            authorUid: user.uid,
            title: draft.initialTaskTitle.trim().slice(0, 120),
            notes: 'Created from conference setup',
            category: draft.ocTeam.trim() || 'Venue logistics',
            completed: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (draft.role === 'chair' && draft.countries.length > 0) {
          await Promise.all(
            draft.countries.slice(0, 50).map((country) =>
              addDoc(collection(db, `conferences/${confRef.id}/roster`), {
                authorUid: user.uid,
                country: country.trim().slice(0, 120),
                status: 'Present & Voting',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            )
          );
        } else if (draft.role === 'delegate' && draft.countryOrPerson.trim()) {
          await addDoc(collection(db, `conferences/${confRef.id}/roster`), {
            authorUid: user.uid,
            country: draft.countryOrPerson.trim().slice(0, 120),
            ...(draft.delegateName.trim()
              ? { delegateName: draft.delegateName.trim().slice(0, 100) }
              : {}),
            status: 'Present & Voting',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (subErr) {
        logFirestoreError(subErr, OperationType.CREATE, `conferences/${confRef.id}`);
      }

      try {
        await updateDoc(doc(db, 'users', user.uid), {
          conferencesAttended: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch (counterErr) {
        logFirestoreError(counterErr, OperationType.UPDATE, `users/${user.uid}`);
      }

      setConferencesAttended((prev) => prev + 1);
      setActiveConferenceId(confRef.id);
      navigateTo('workspace');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'conferences');
      throw new Error('Could not save this conference right now. Please try again.');
    }
  };

  const handleRestoreConferences = async (records: ConferenceBackupRecord[]): Promise<number> => {
    if (!user) {
      openAuth('login');
      return 0;
    }
    let restored = 0;
    for (const rec of records.slice(0, 25)) {
      const payload: Record<string, unknown> = {
        ownerUid: user.uid,
        memberUids: [user.uid],
        name: rec.name.slice(0, 120),
        role: rec.role,
        accentColor: rec.accentColor,
        density: rec.density,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (rec.committeeName) payload.committeeName = rec.committeeName.slice(0, 120);
      if (rec.countryOrPerson) payload.countryOrPerson = rec.countryOrPerson.slice(0, 120);
      if (rec.delegateName) payload.delegateName = rec.delegateName.slice(0, 100);
      if (rec.ocPosition) payload.ocPosition = rec.ocPosition.slice(0, 100);
      if (rec.ocTeam) payload.ocTeam = rec.ocTeam.slice(0, 100);
      if (rec.countries?.length) payload.countries = rec.countries.slice(0, 100);
      if (rec.notes) payload.notes = rec.notes.slice(0, 1000);
      if (rec.displayName) payload.displayName = rec.displayName.slice(0, 100);
      if (rec.motto) payload.motto = rec.motto.slice(0, 160);
      if (rec.conferenceDate) payload.conferenceDate = rec.conferenceDate.slice(0, 40);

      try {
        await addDoc(collection(db, 'conferences'), payload);
        restored += 1;
      } catch (err) {
        logFirestoreError(err, OperationType.CREATE, 'conferences');
      }
    }
    if (restored > 0) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          conferencesAttended: increment(restored),
          updatedAt: serverTimestamp(),
        });
      } catch (counterErr) {
        logFirestoreError(counterErr, OperationType.UPDATE, `users/${user.uid}`);
      }
      setConferencesAttended((prev) => prev + restored);
    }
    return restored;
  };

  const handleDeleteAccountProfile = async () => {
    if (!user) return;
    await deleteDoc(doc(db, 'users', user.uid));
    await signOutUser();
  };

  const analyticsSummaries: ConferenceSummary[] = conferences.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    committeeName: c.committeeName,
    countryOrPerson: c.countryOrPerson,
    ocPosition: c.ocPosition,
    ocTeam: c.ocTeam,
    countries: c.countries,
    conferenceDate: c.conferenceDate,
    accentColor: c.accentColor,
    density: c.density,
  }));

  return (
    <div className="ombre-canvas flex flex-col text-[#231F35] relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[#231F35] focus:text-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Gentle drifting ambient pale-pink / lavender / darker pastel-blue washes */}
      <div aria-hidden="true" className="ombre-drift-layer">
        <div
          className="ombre-wash-pink absolute -top-24 -left-20 w-[52vw] h-[52vw] max-w-[680px] max-h-[680px] rounded-full opacity-50"
          style={{ background: 'radial-gradient(circle, rgba(252,226,238,0.72) 0%, transparent 70%)' }}
        />
        <div
          className="ombre-wash-lilac absolute top-[28%] left-[25%] w-[54vw] h-[54vw] max-w-[720px] max-h-[720px] rounded-full opacity-40"
          style={{ background: 'radial-gradient(circle, rgba(217,208,240,0.55) 0%, transparent 70%)' }}
        />
        <div
          className="ombre-wash-blue absolute -bottom-28 -right-16 w-[60vw] h-[60vw] max-w-[780px] max-h-[780px] rounded-full opacity-65"
          style={{ background: 'radial-gradient(circle, rgba(124,162,204,0.68) 0%, transparent 70%)' }}
        />
      </div>

      {/* Pop-up split splash animating Debatably into the header */}
      <IntroSplitSplash />

      {/* Ringless soft ambient cursor spotlight */}
      <GlobalCursorSpotlight />

      <Navbar
        currentRoute={route}
        onNavigate={navigateTo}
        userDisplayName={userDisplayName}
        isAdmin={isAdmin}
        isPremium={isPremium}
        onOpenAuth={openAuth}
        onSignOut={() => {
          signOutUser().catch((err) => {
            console.error('[auth] Sign out failed:', err instanceof Error ? err.message : String(err));
          });
        }}
      />

      {/* Non-blocking verification reminder for unverified email/password accounts */}
      {needsEmailVerification && (
        <div className="relative z-20 bg-[#FDF1E6]/90 border-b border-[#CE8452]/30 px-4 py-2.5 text-sm text-[#7F4A23]">
          <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MailWarning className="w-4 h-4 shrink-0" />
              <span>
                {verifyNotice || 'Verify your email address to unlock feedback submissions and full account verification.'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail();
                    setVerifyNotice('Verification email sent—check your inbox and spam folder.');
                  } catch {
                    setVerifyNotice('Please wait a moment before requesting another email.');
                  }
                }}
                className="font-semibold underline hover:opacity-80 whitespace-nowrap"
              >
                Resend link
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const updated = await refreshCurrentUser();
                    if (updated?.emailVerified) {
                      setUser(updated);
                      setVerifyNotice(null);
                    } else {
                      setVerifyNotice('Not verified yet—click the link in your email first.');
                    }
                  } catch {
                    setVerifyNotice('Could not refresh verification status right now. Try again shortly.');
                  }
                }}
                className="font-semibold rounded-full bg-white/80 px-3 py-1 border border-[#CE8452]/40 hover:bg-white whitespace-nowrap"
              >
                Check again
              </button>
            </div>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 relative z-10 focus:outline-none">
        {showNewWizard ? (
          <NewConferenceWizard
            defaultDisplayName={userDisplayName || ''}
            onCancel={() => setShowNewWizard(false)}
            onSubmit={handleCreateConference}
          />
        ) : route === 'home' ? (
          <HomePage
            isAuthenticated={Boolean(user)}
            onGetStarted={handleGetStarted}
            onLogin={() => openAuth('login')}
            onNavigate={navigateTo}
          />
        ) : route === 'about' ? (
          <AboutUsView
            isAuthenticated={Boolean(user)}
            onReturnHome={() => navigateTo('home')}
            onGetStarted={handleGetStarted}
            onNavigate={navigateTo}
          />
        ) : route === 'workspace' ? (
          <WorkspaceView
            userUid={user?.uid ?? null}
            conferences={conferences}
            conferencesAttended={conferencesAttended}
            activeConferenceId={activeConferenceId}
            loadingConferences={loadingConferences}
            onSelectConference={(id) => setActiveConferenceId(id)}
            onStartNewConference={() => (user ? setShowNewWizard(true) : openAuth('signup'))}
            onRestoreConferences={handleRestoreConferences}
            onOpenInvite={(confId) => {
              setInviteConfId(confId || null);
              navigateTo('invite');
            }}
            isPremium={isPremium}
            onRequireUpgrade={(feature) => setUpgradeModalFeature(feature)}
            onRequireAuth={() => openAuth('login')}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'portfolio' ? (
          isPremium ? (
            <PortfolioView
              userUid={user?.uid ?? null}
              userDisplayName={userDisplayName || 'Debater'}
              onRequireAuth={() => openAuth('login')}
              onReturnHome={() => navigateTo('home')}
            />
          ) : (
            <PremiumLockCard
              featureName="Portfolio & Resume Tracker"
              description="Track your MUN awards, verbal mentions, best position papers, appreciations, links, leads, growth trajectory chart, and export a polished PDF resume."
              userUid={user?.uid ?? null}
              userEmail={user?.email ?? null}
              userDisplayName={userDisplayName}
              onRequireAuth={() => openAuth('login')}
              onReturnHome={() => navigateTo('home')}
            />
          )
        ) : route === 'resources' ? (
          isPremium ? (
            <ResourcesView onReturnHome={() => navigateTo('home')} />
          ) : (
            <PremiumLockCard
              featureName="Resources Library"
              description="Access curated United Nations Digital Library links, passed UN resolutions, economic surveys, official reports, and live web resource search."
              userUid={user?.uid ?? null}
              userEmail={user?.email ?? null}
              userDisplayName={userDisplayName}
              onRequireAuth={() => openAuth('login')}
              onReturnHome={() => navigateTo('home')}
            />
          )
        ) : route === 'analytics' ? (
          <AnalyticsView
            conferences={analyticsSummaries}
            isPremium={isPremium}
            onRequireUpgrade={(feature) => setUpgradeModalFeature(feature)}
            onGoToWorkspace={() => navigateTo('workspace')}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'community' ? (
          <CommunityView
            userUid={user?.uid ?? null}
            userDisplayName={userDisplayName || 'Debater'}
            userConferences={analyticsSummaries}
            isPremium={isPremium}
            onRequireUpgrade={(feature) => setUpgradeModalFeature(feature)}
            onRequireAuth={() => openAuth('login')}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'directory' ? (
          <DirectoryView
            userUid={user?.uid ?? null}
            userConferences={analyticsSummaries}
            isPremium={isPremium}
            onRequireUpgrade={(feature) => setUpgradeModalFeature(feature)}
            onRequireAuth={() => openAuth('login')}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'floor' ? (
          isPremium ? (
            <ForumView
              userUid={user?.uid ?? null}
              userDisplayName={userDisplayName || 'Debater'}
              onRequireAuth={() => openAuth('login')}
              onReturnHome={() => navigateTo('home')}
            />
          ) : (
            <PremiumLockCard
              featureName="The Floor Blog & Blocks"
              description="Read and publish MUN guides, crisis notes, committee recaps, topic blocks, upvotes, and threaded peer discussions."
              userUid={user?.uid ?? null}
              userEmail={user?.email ?? null}
              userDisplayName={userDisplayName}
              onRequireAuth={() => openAuth('login')}
              onReturnHome={() => navigateTo('home')}
            />
          )
        ) : route === 'admin' ? (
          <AdminConsoleView
            isAdmin={isAdmin}
            adminEmail={user?.email ?? null}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'feedback' ? (
          <FeedbackView
            userUid={user?.uid ?? null}
            userDisplayName={userDisplayName || 'Debater'}
            isEmailVerified={!needsEmailVerification}
            onRequireAuth={() => openAuth('login')}
            onOpenLegal={() => navigateTo('legal')}
            onReturnHome={() => navigateTo('home')}
          />
        ) : route === 'legal' ? (
          <LegalView
            initialTab={legalInitialTab}
            userUid={user?.uid ?? null}
            onOpenFeedback={() => navigateTo('feedback')}
            onOpenCookieSettings={() => setCookieSettingsOpen(true)}
            onDeleteAccountProfile={handleDeleteAccountProfile}
            onReturnHome={() => navigateTo('home')}
          />
        ) : (
          <InviteView
            userUid={user?.uid ?? null}
            userDisplayName={userDisplayName || 'Debater'}
            conferences={conferences}
            preselectedConferenceId={inviteConfId}
            onRequireAuth={() => openAuth('login')}
            onPreviewInvite={(code, confId) => setPendingInvite({ code, conferenceId: confId })}
            onReturnHome={() => navigateTo('home')}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-[#231F35]/12 bg-white/75 py-8 px-4 sm:px-6 text-sm text-[#3F3A56]">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-semibold text-[#1D2230] flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <span className="debatably-logo-text text-[1.55rem] leading-none text-black">
              Debatably
            </span>
            <span>· Your conference—three ways. · Three-way debate &amp; MUN-focused workspace for Delegates, OC &amp; Chairs</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-medium text-[#181622]">
            <button type="button" onClick={() => navigateTo('about')} className="hover:underline underline-offset-4 transition-colors">
              About Us
            </button>
            <button type="button" onClick={() => navigateTo('workspace')} className="hover:underline underline-offset-4 transition-colors">
              Workspace
            </button>
            <button type="button" onClick={() => navigateTo('portfolio')} className="hover:underline underline-offset-4 transition-colors">
              Portfolio
            </button>
            <button type="button" onClick={() => navigateTo('resources')} className="hover:underline underline-offset-4 transition-colors">
              Resources
            </button>
            <button type="button" onClick={() => navigateTo('directory')} className="hover:underline underline-offset-4 transition-colors">
              Directory
            </button>
            <button type="button" onClick={() => navigateTo('floor')} className="hover:underline underline-offset-4 transition-colors">
              The Floor
            </button>
            <button type="button" onClick={() => navigateTo('community')} className="hover:underline underline-offset-4 transition-colors">
              Community
            </button>
            <button type="button" onClick={() => navigateTo('analytics')} className="hover:underline underline-offset-4 transition-colors">
              Analytics
            </button>
            <button type="button" onClick={() => navigateTo('feedback')} className="hover:underline underline-offset-4 transition-colors">
              Feedback
            </button>
            <button type="button" onClick={() => openLegalTab('terms')} className="hover:underline underline-offset-4 transition-colors">
              Terms &amp; Privacy
            </button>
            <button type="button" onClick={() => setCookieSettingsOpen(true)} className="hover:underline underline-offset-4 transition-colors">
              Cookie preferences
            </button>
            {isAdmin && (
              <button type="button" onClick={() => navigateTo('admin')} className="font-bold text-[#2D72D2] hover:underline underline-offset-4 transition-colors">
                Admin Console
              </button>
            )}
          </div>
        </div>
      </footer>

      <CookieConsentBanner
        forceOpen={cookieSettingsOpen}
        onCloseForceOpen={() => setCookieSettingsOpen(false)}
        onOpenCookiePolicy={() => openLegalTab('cookies')}
      />

      <PremiumUpgradeModal
        isOpen={Boolean(upgradeModalFeature)}
        featureName={upgradeModalFeature}
        userUid={user?.uid ?? null}
        userEmail={user?.email ?? null}
        userDisplayName={userDisplayName}
        onClose={() => setUpgradeModalFeature(null)}
        onRequireAuth={() => openAuth('login')}
      />

      <InviteAcceptModal
        pendingInvite={pendingInvite}
        userUid={user?.uid ?? null}
        authReady={authReady}
        joinedConferenceIds={conferences.map((c) => c.id)}
        onClose={clearPendingInvite}
        onRequireAuth={(mode) => openAuth(mode)}
        onJoinedConference={(confId) => {
          clearPendingInvite();
          setActiveConferenceId(confId);
          navigateTo('workspace');
        }}
        onAcceptedPlatform={() => {
          clearPendingInvite();
          navigateTo('workspace');
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onOpenLegal={() => openLegalTab('terms')}
        onSuccess={() => {
          setAuthModalOpen(false);
          if (route === 'home' && !pendingInvite) {
            navigateTo('workspace');
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <DebatablyShell />
    </AppErrorBoundary>
  );
}

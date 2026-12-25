import { useEffect, useState } from 'react';
import { Cookie, SlidersHorizontal, X } from 'lucide-react';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  parseCookieConsent,
  type CookieConsentState,
} from '../utils/securityAndBackup';

interface CookieConsentBannerProps {
  forceOpen: boolean;
  onCloseForceOpen: () => void;
  onOpenCookiePolicy: () => void;
}

export function CookieConsentBanner({
  forceOpen,
  onCloseForceOpen,
  onOpenCookiePolicy,
}: CookieConsentBannerProps) {
  const [consent, setConsent] = useState<CookieConsentState | null>(() => {
    try {
      return parseCookieConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
    } catch {
      return null;
    }
  });
  const [customizing, setCustomizing] = useState(false);
  const [preferencesAllowed, setPreferencesAllowed] = useState<boolean>(consent?.preferences ?? true);
  const [analyticsAllowed, setAnalyticsAllowed] = useState<boolean>(consent?.analytics ?? false);

  const visible = forceOpen || consent === null;

  useEffect(() => {
    if (forceOpen && consent) {
      setPreferencesAllowed(consent.preferences);
      setAnalyticsAllowed(consent.analytics);
    }
  }, [forceOpen, consent]);

  useEffect(() => {
    if (!visible || !customizing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCustomizing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, customizing]);

  if (!visible) return null;

  const saveConsent = (preferences: boolean, analytics: boolean) => {
    const next: CookieConsentState = {
      essential: true,
      preferences,
      analytics,
      decidedAtIso: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
    setConsent(next);
    setCustomizing(false);
    onCloseForceOpen();
  };

  return (
    <aside
      aria-label="Cookie preferences"
      data-testid="cookie-consent-banner"
      className="fixed bottom-4 inset-x-4 z-40 max-w-[920px] mx-auto rounded-[20px] bg-white/95 border border-[#231F35]/16 shadow-[0_18px_48px_rgba(35,31,53,0.18)] backdrop-blur-md p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[10px] bg-[#F1ECFB] text-[#4D3B82] flex items-center justify-center shrink-0 mt-0.5">
              <Cookie className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[16px] font-bold text-[#231F35]">Cookie &amp; local storage choices</h2>
              <p className="text-sm text-[#514B6B] leading-relaxed">
                Debatably uses essential storage for sign-in sessions and optional local storage for UI preferences (such as chair timer logs). We do not use advertising trackers or sell personal data.{' '}
                <button
                  type="button"
                  onClick={() => {
                    onCloseForceOpen();
                    onOpenCookiePolicy();
                  }}
                  className="font-semibold text-[#2D72D2] hover:underline"
                >
                  Read Cookie Policy
                </button>
              </p>
            </div>
          </div>
          {forceOpen && (
            <button
              type="button"
              onClick={onCloseForceOpen}
              aria-label="Close cookie preferences"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#514B6B] hover:bg-[#F3EEF8]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {customizing && (
          <div className="rounded-[14px] bg-[#FAF7FC] border border-[#DDD6E8] p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[#231F35]">Essential storage</p>
                <p className="text-xs text-[#514B6B]">Required for authentication, security, and saving your cookie choice.</p>
              </div>
              <span className="text-xs font-semibold text-[#4E937A]">Always on</span>
            </div>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-[#231F35]">Workspace preferences</p>
                <p className="text-xs text-[#514B6B]">Remembers chair speech timer logs and local UI state.</p>
              </div>
              <input
                type="checkbox"
                checked={preferencesAllowed}
                onChange={(e) => setPreferencesAllowed(e.target.checked)}
                className="w-4 h-4 rounded accent-[#2D72D2]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-[#231F35]">Optional aggregate diagnostics</p>
                <p className="text-xs text-[#514B6B]">Opt-in only. Off by default; never shares committee text or emails.</p>
              </div>
              <input
                type="checkbox"
                checked={analyticsAllowed}
                onChange={(e) => setAnalyticsAllowed(e.target.checked)}
                className="w-4 h-4 rounded accent-[#2D72D2]"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setCustomizing((prev) => !prev)}
            className="rounded-full border border-[#181622]/25 bg-white px-4 py-2 text-sm font-semibold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{customizing ? 'Hide options' : 'Customize'}</span>
          </button>
          <button
            type="button"
            onClick={() => saveConsent(false, false)}
            className="rounded-full border border-[#181622]/25 bg-white px-4 py-2 text-sm font-semibold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white transition-colors cursor-pointer"
          >
            Essential only
          </button>
          {customizing ? (
            <button
              type="button"
              onClick={() => saveConsent(preferencesAllowed, analyticsAllowed)}
              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-5 py-2 text-sm font-semibold"
            >
              Save choices
            </button>
          ) : (
            <button
              type="button"
              onClick={() => saveConsent(true, true)}
              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-5 py-2 text-sm font-semibold"
            >
              Accept all
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

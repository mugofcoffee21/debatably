import { useEffect, useState } from 'react';
import { LogoMark } from './LogoMark';

interface IntroSplitSplashProps {
  onComplete?: () => void;
}

const SESSION_KEY = 'debatably_intro_seen_v2';

export function IntroSplitSplash({ onComplete }: IntroSplitSplashProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    if (params.get('replay_intro') === '1') return true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try {
      return sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage errors inside restricted sandboxes
    }
    const timer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 1680);
    return () => window.clearTimeout(timer);
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[70] pointer-events-none overflow-hidden"
      data-testid="intro-split-splash"
    >
      {/* Top half splitting upward into the header */}
      <div
        className="splash-top absolute inset-x-0 top-0 h-1/2 border-b border-[#231F35]/10"
        style={{
          background:
            'linear-gradient(180deg, #FDF3F7 0%, #F4E6F0 60%, #E7E2F2 100%)',
        }}
      />

      {/* Bottom half splitting downward */}
      <div
        className="splash-bottom absolute inset-x-0 bottom-0 h-1/2 border-t border-[#231F35]/10"
        style={{
          background:
            'linear-gradient(180deg, #E7E2F2 0%, #BDD1E7 58%, #8FB1D4 100%)',
        }}
      />

      {/* Centered wordmark popping in and gliding up toward the top header */}
      <div className="absolute inset-0 flex items-center justify-center px-6">
        <div className="splash-wordmark flex items-center gap-4">
          <LogoMark size={72} />
          <div className="flex flex-col leading-none">
            <span className="debatably-logo-text text-5xl sm:text-7xl text-black">
              Debatably
            </span>
            <span className="mt-1.5 text-sm sm:text-base font-medium text-[#46415E] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D8729D]" />
              <span className="w-2 h-2 rounded-full bg-[#7B66B5]" />
              <span className="w-2 h-2 rounded-full bg-[#2D72D2]" />
              <span>Your conference—three ways.</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Menu, X, Crown, ShieldCheck } from 'lucide-react';
import { LogoMark } from './LogoMark';

export type AppRoute =
  | 'home'
  | 'about'
  | 'workspace'
  | 'portfolio'
  | 'resources'
  | 'directory'
  | 'floor'
  | 'community'
  | 'analytics'
  | 'invite'
  | 'feedback'
  | 'legal'
  | 'admin';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  userDisplayName: string | null;
  isAdmin?: boolean;
  isPremium?: boolean;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSignOut: () => void;
}

const PREMIUM_NAV_ROUTES = new Set<AppRoute>(['portfolio', 'resources', 'floor']);

const NAV_ITEMS: Array<{ route: AppRoute; label: string }> = [
  { route: 'about', label: 'About Us' },
  { route: 'workspace', label: 'Workspace' },
  { route: 'portfolio', label: 'Portfolio' },
  { route: 'resources', label: 'Resources' },
  { route: 'directory', label: 'Directory' },
  { route: 'floor', label: 'The Floor' },
  { route: 'community', label: 'Community' },
  { route: 'analytics', label: 'Analytics' },
  { route: 'feedback', label: 'Feedback' },
  { route: 'invite', label: 'Invite' },
];

export function Navbar({
  currentRoute,
  onNavigate,
  userDisplayName,
  isAdmin = false,
  isPremium = false,
  onOpenAuth,
  onSignOut,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleGo = (route: AppRoute) => {
    onNavigate(route);
    setMenuOpen(false);
  };

  return (
    <header className="relative z-30 border-b border-[#181622]/12 bg-white/82 text-[#181622] backdrop-blur-md">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-5">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleGo('home')}
            className="flex items-center gap-2.5 text-[#181622] whitespace-nowrap shrink-0 rounded-lg py-1 pr-2 cursor-pointer"
          >
            <LogoMark size={40} />
            <span className="debatably-logo-text text-[1.95rem] leading-none text-black pr-0.5">
              Debatably
            </span>
          </button>
        </div>

        {/* Zone 2: Concise navigation links — monochrome white text in black on hover/click/active */}
        <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            const showCrown = !isPremium && PREMIUM_NAV_ROUTES.has(item.route);
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleGo(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 text-[13px] font-semibold px-2 py-1.5 rounded-full transition-colors duration-150 cursor-pointer inline-flex items-center gap-1 ${
                  active
                    ? 'bg-[#111018] text-white'
                    : 'text-[#181622] hover:bg-[#111018] hover:text-white active:bg-[#111018] active:text-white'
                }`}
              >
                <span>{item.label}</span>
                {showCrown && <Crown className="w-3 h-3 text-[#C98A1A]" aria-label="Premium" />}
              </button>
            );
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleGo('admin')}
              aria-current={currentRoute === 'admin' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 text-[13px] font-bold px-2.5 py-1.5 rounded-full transition-colors duration-150 cursor-pointer inline-flex items-center gap-1 ${
                currentRoute === 'admin'
                  ? 'bg-[#2D72D2] text-white'
                  : 'bg-[#111018] text-[#F6C86E] hover:bg-[#2D72D2] hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Actions + original top-right three-line More dropdown toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            {userDisplayName ? (
              <div className="flex items-center gap-2.5">
                <span className="text-[14.5px] font-semibold text-[#3B3552] max-w-[130px] truncate">
                  {userDisplayName}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="cta-lift rounded-full border border-[#181622]/25 bg-white px-4 py-2 text-[14.5px] font-bold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] whitespace-nowrap shrink-0"
                >
                  Log out
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="cta-lift rounded-full border border-[#181622]/30 bg-white px-4 py-2 text-[14.5px] font-bold text-[#111018] hover:bg-[#111018] hover:text-white hover:border-[#111018] whitespace-nowrap shrink-0"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="cta-lift rounded-full bg-[#2D72D2] px-5 py-2 text-[14.5px] font-semibold text-white hover:bg-[#1E5BB8] whitespace-nowrap shrink-0 shadow-[0_6px_16px_rgba(45,114,210,0.22)]"
                >
                  Get started
                </button>
              </>
            )}
          </div>

          {/* Three-line More menu toggle — does NOT turn black on hover */}
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More pages menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title="More pages"
              className="w-11 h-11 rounded-full flex items-center justify-center bg-white text-[#181622] border border-[#181622]/22 hover:bg-[#F3F2F7] hover:border-[#181622]/38 transition-colors shrink-0 cursor-pointer"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="More pages"
                className="absolute right-0 mt-2 w-64 rounded-[18px] bg-white border border-[#181622]/15 shadow-[0_18px_40px_rgba(17,16,24,0.16)] p-2 z-50"
              >
                <div className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const active = currentRoute === item.route;
                    const showCrown = !isPremium && PREMIUM_NAV_ROUTES.has(item.route);
                    return (
                      <button
                        key={item.route}
                        type="button"
                        role="menuitem"
                        onClick={() => handleGo(item.route)}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full text-left px-3.5 py-2.5 rounded-[12px] text-[14.5px] font-semibold transition-colors duration-150 cursor-pointer flex items-center justify-between ${
                          active
                            ? 'bg-[#111018] text-white'
                            : 'bg-white text-[#181622] hover:bg-[#111018] hover:text-white active:bg-[#111018] active:text-white focus-visible:bg-[#111018] focus-visible:text-white'
                        }`}
                      >
                        <span>{item.label}</span>
                        {showCrown && <Crown className="w-3.5 h-3.5 text-[#C98A1A]" />}
                      </button>
                    );
                  })}
                  {isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleGo('admin')}
                      aria-current={currentRoute === 'admin' ? 'page' : undefined}
                      className={`w-full text-left px-3.5 py-2.5 rounded-[12px] text-[14.5px] font-bold transition-colors duration-150 cursor-pointer flex items-center gap-2 ${
                        currentRoute === 'admin'
                          ? 'bg-[#2D72D2] text-white'
                          : 'bg-[#111018] text-[#F6C86E] hover:bg-[#2D72D2] hover:text-white'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Admin Console</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleGo('legal')}
                    aria-current={currentRoute === 'legal' ? 'page' : undefined}
                    className={`w-full text-left px-3.5 py-2.5 rounded-[12px] text-[14.5px] font-semibold transition-colors duration-150 cursor-pointer ${
                      currentRoute === 'legal'
                        ? 'bg-[#111018] text-white'
                        : 'bg-white text-[#181622] hover:bg-[#111018] hover:text-white active:bg-[#111018] active:text-white focus-visible:bg-[#111018] focus-visible:text-white'
                    }`}
                  >
                    Terms &amp; Privacy
                  </button>
                </div>

                {/* Mobile account controls */}
                <div className="md:hidden mt-2 pt-2 border-t border-[#181622]/12 flex flex-col gap-1.5">
                  {userDisplayName ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full rounded-full border border-[#181622]/25 bg-white px-4 py-2 text-sm font-bold text-[#181622] hover:bg-[#111018] hover:text-white transition-colors"
                    >
                      Log out ({userDisplayName})
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenAuth('login');
                        }}
                        className="w-full rounded-full border border-[#181622]/30 bg-white px-4 py-2 text-sm font-bold text-[#111018] hover:bg-[#111018] hover:text-white transition-colors"
                      >
                        Log in
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenAuth('signup');
                        }}
                        className="w-full rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] px-4 py-2 text-sm font-semibold text-white transition-colors"
                      >
                        Get started
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

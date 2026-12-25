import { useEffect } from 'react';
import {
  X,
  Plus,
  FolderKanban,
  Info,
  MessageSquare,
  Compass,
  BookOpen,
  Users,
  BarChart3,
  MessageSquareHeart,
  Mail,
  ShieldCheck,
  Home,
  Trophy,
  Library,
} from 'lucide-react';
import { LogoMark } from './LogoMark';
import type { AppRoute } from './Navbar';
import type { WorkspaceConference } from './WorkspaceView';

interface AppSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  conferences: WorkspaceConference[];
  activeConferenceId: string | null;
  onSelectConference: (id: string) => void;
  onStartNewConference: () => void;
  userDisplayName: string | null;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSignOut: () => void;
}

const SIDEBAR_PAGES: Array<{ route: AppRoute; label: string; icon: typeof Compass }> = [
  { route: 'home', label: 'Homepage', icon: Home },
  { route: 'about', label: 'About Us', icon: Info },
  { route: 'workspace', label: 'Workspace', icon: MessageSquare },
  { route: 'portfolio', label: 'Portfolio', icon: Trophy },
  { route: 'resources', label: 'Resources', icon: Library },
  { route: 'directory', label: 'Directory', icon: Compass },
  { route: 'floor', label: 'The Floor', icon: BookOpen },
  { route: 'community', label: 'Community', icon: Users },
  { route: 'analytics', label: 'Analytics', icon: BarChart3 },
  { route: 'feedback', label: 'Feedback', icon: MessageSquareHeart },
  { route: 'invite', label: 'Invite', icon: Mail },
  { route: 'legal', label: 'Terms & Privacy', icon: ShieldCheck },
];

export function AppSidebar({
  isOpen,
  onClose,
  currentRoute,
  onNavigate,
  conferences,
  activeConferenceId,
  onSelectConference,
  onStartNewConference,
  userDisplayName,
  onOpenAuth,
  onSignOut,
}: AppSidebarProps) {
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

  const handleGo = (route: AppRoute) => {
    onNavigate(route);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation and projects sidebar"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close sidebar"
        onClick={onClose}
        className="fixed inset-0 bg-[#111018]/50 cursor-pointer"
      />

      {/* Drawer panel */}
      <aside className="relative z-10 w-full max-w-[340px] h-full bg-white text-[#181622] border-r border-[#181622]/15 shadow-[0_20px_50px_rgba(17,16,24,0.22)] flex flex-col">
        {/* Header */}
        <div className="px-5 h-16 border-b border-[#181622]/12 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleGo('home')}
            className="flex items-center gap-2.5 text-[#181622] rounded-lg py-1"
          >
            <LogoMark size={32} />
            <span className="debatably-logo-text text-[1.65rem] leading-none text-black">
              Debatably
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="w-10 h-10 rounded-full border border-[#181622]/20 bg-white text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Pages — strictly monochrome white text in black on hover/active */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#3B3552] mb-2.5">
              Pages
            </h2>
            <nav aria-label="Sidebar pages" className="grid grid-cols-1 gap-1.5">
              {SIDEBAR_PAGES.map((item) => {
                const Icon = item.icon;
                const active = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleGo(item.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[15px] font-semibold border transition-colors text-left cursor-pointer ${
                      active
                        ? 'bg-[#111018] text-white border-[#111018]'
                        : 'bg-white text-[#181622] border-[#181622]/14 hover:bg-[#111018] hover:text-white hover:border-[#111018] active:bg-[#111018] active:text-white focus-visible:bg-[#111018] focus-visible:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Current Projects / Conferences */}
          <div className="pt-4 border-t border-[#181622]/12">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#3B3552] inline-flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Current projects</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartNewConference();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>

            {conferences.length === 0 ? (
              <div className="rounded-[14px] border border-[#181622]/12 bg-[#F8F8FA] p-4 text-sm text-[#3B3552] space-y-2">
                <p>No active conferences yet.</p>
                <p className="text-xs">
                  {userDisplayName
                    ? 'Start a new conference room to keep notes, rosters, and timers together.'
                    : 'Sign in and create a conference to see all your active projects here.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {conferences.map((conf) => {
                  const selected = currentRoute === 'workspace' && activeConferenceId === conf.id;
                  return (
                    <li key={conf.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConference(conf.id);
                          onNavigate('workspace');
                          onClose();
                        }}
                        className={`group w-full text-left px-4 py-2.5 rounded-[14px] border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#111018] text-white border-[#111018]'
                            : 'bg-white text-[#181622] border-[#181622]/14 hover:bg-[#111018] hover:text-white hover:border-[#111018]'
                        }`}
                      >
                        <div className="font-semibold text-[14.5px] truncate">{conf.name}</div>
                        <div className={`text-xs mt-0.5 truncate capitalize ${selected ? 'text-white/80' : 'text-[#3B3552] group-hover:text-white/80'}`}>
                          {conf.role === 'oc' ? 'OC Member' : conf.role}
                          {conf.committeeName ? ` · ${conf.committeeName}` : ''}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Account footer */}
        <div className="px-5 py-4 border-t border-[#181622]/12 bg-[#FAFAFC] shrink-0">
          {userDisplayName ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-[#181622] truncate">{userDisplayName}</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="rounded-full border border-[#181622]/25 bg-white px-4 py-2 text-sm font-bold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] transition-colors whitespace-nowrap"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth('login');
                }}
                className="flex-1 rounded-full border border-[#181622]/30 bg-white px-4 py-2.5 text-[15px] font-bold text-[#181622] hover:bg-[#111018] hover:text-white hover:border-[#111018] transition-colors whitespace-nowrap"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth('signup');
                }}
                className="flex-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] px-4 py-2.5 text-[15px] font-semibold text-white transition-colors whitespace-nowrap"
              >
                Get started
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

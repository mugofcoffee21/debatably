import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Users,
  BookOpen,
  BarChart3,
  Mail,
  MessageSquare,
  MessageSquareHeart,
  ShieldCheck,
  Trophy,
  Library,
} from 'lucide-react';
import type { AppRoute } from './Navbar';
import { LogoMark } from './LogoMark';
import { subscribeCursor } from '../utils/cursorTracker';
import { getCarouselIndex, getCarouselOffsetPercent } from '../utils/munLogic';

interface HomePageProps {
  isAuthenticated: boolean;
  onGetStarted: () => void;
  onLogin: () => void;
  onNavigate: (route: AppRoute) => void;
}

type AccentTone = 'pink' | 'lilac' | 'blue' | 'mint' | 'peach';

const ACCENT_MAP: Record<AccentTone, { bg: string; text: string; border: string; softBg: string }> = {
  pink: {
    bg: 'bg-[#E65B94]',
    text: 'text-[#9B1F52]',
    border: 'border-[#E65B94]/50',
    softBg: 'bg-[#FFE9F2]',
  },
  lilac: {
    bg: 'bg-[#835FD6]',
    text: 'text-[#4E2F9A]',
    border: 'border-[#835FD6]/45',
    softBg: 'bg-[#F1EBFF]',
  },
  blue: {
    bg: 'bg-[#4B76A8]',
    text: 'text-[#2E5078]',
    border: 'border-[#4B76A8]/40',
    softBg: 'bg-[#E6F0FA]',
  },
  mint: {
    bg: 'bg-[#2FA87C]',
    text: 'text-[#1A6A4E]',
    border: 'border-[#2FA87C]/45',
    softBg: 'bg-[#E3F9F0]',
  },
  peach: {
    bg: 'bg-[#EC7F35]',
    text: 'text-[#9C4510]',
    border: 'border-[#EC7F35]/50',
    softBg: 'bg-[#FFF0E3]',
  },
};

function WittyBanner({
  text,
  tone = 'lilac',
  tilt = '0deg',
  className = '',
}: {
  text: string;
  tone?: AccentTone;
  tilt?: string;
  className?: string;
}) {
  const bannerRef = useRef<HTMLButtonElement>(null);
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ lx: number; ly: number; near: boolean }>({
    lx: -9999,
    ly: -9999,
    near: false,
  });

  useEffect(() => {
    return subscribeCursor(({ x, y, visible }) => {
      const el = bannerRef.current;
      if (!el || !visible) {
        setCursorCoords((prev) => (prev.near ? { lx: -9999, ly: -9999, near: false } : prev));
        return;
      }
      const rect = el.getBoundingClientRect();
      const lx = x - rect.left;
      const ly = y - rect.top;
      const near =
        x >= rect.left - 150 &&
        x <= rect.right + 150 &&
        y >= rect.top - 150 &&
        y <= rect.bottom + 150;

      if (near) {
        setCursorCoords({ lx, ly, near: true });
      } else {
        setCursorCoords((prev) => (prev.near ? { lx: -9999, ly: -9999, near: false } : prev));
      }
    });
  }, []);

  const palette = ACCENT_MAP[tone];
  const forceOpen = pinned || hovered;
  const maskValue = forceOpen
    ? 'none'
    : cursorCoords.near
      ? `radial-gradient(190px circle at ${cursorCoords.lx}px ${cursorCoords.ly}px, rgba(0,0,0,1) 42%, rgba(0,0,0,0.4) 72%, rgba(0,0,0,0) 100%)`
      : 'radial-gradient(0px circle at -9999px -9999px, transparent, transparent)';

  return (
    <button
      ref={bannerRef}
      type="button"
      onClick={() => setPinned((prev) => !prev)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      aria-pressed={pinned}
      data-lit={forceOpen || cursorCoords.near ? 'true' : 'false'}
      style={{ transform: `rotate(${tilt})` }}
      title="Hover or sweep cursor to reveal"
      className={`relative inline-block overflow-hidden rounded-[10px] border border-[#181622]/15 bg-white/75 px-3.5 py-1.5 text-[13.5px] font-semibold tracking-tight whitespace-nowrap max-w-full cursor-pointer select-none text-[#181622]/75 transition-colors duration-200 ${className}`}
    >
      <span className="relative z-0 whitespace-nowrap">{text}</span>

      <span
        aria-hidden="true"
        style={{
          maskImage: maskValue,
          WebkitMaskImage: maskValue,
        }}
        className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[9px] px-3.5 py-1.5 text-[13.5px] font-semibold tracking-tight whitespace-nowrap transition-opacity duration-150 ${palette.softBg} ${palette.text} border ${palette.border} ${
          forceOpen || cursorCoords.near ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {text}
      </span>
    </button>
  );
}

export function HomePage({
  isAuthenticated,
  onGetStarted,
  onLogin,
  onNavigate,
}: HomePageProps) {
  const [slideImgsFailed, setSlideImgsFailed] = useState<Record<number, boolean>>({});
  const [revealed, setRevealed] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [isMdUp, setIsMdUp] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const id = window.setTimeout(() => setRevealed(true), 50);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMdUp(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const slides: Array<{
    index: string;
    tab: string;
    step: string;
    witty: string;
    tone: AccentTone;
    detail: string;
    img: string;
    alt: string;
  }> = [
    {
      index: '01',
      tab: 'Set your seat',
      step: '01. Set your seat in 60 seconds',
      witty: '5 quick questions, zero essay pain',
      tone: 'pink',
      detail:
        'Answer five quick questions—conference name, your role, committee details, notes, and workspace style—and step straight into a tailored room.',
      img: '/src/assets/images/mun_pastel_prep_1797791951398.jpg',
      alt: 'Pastel flat illustration of two students in blush-pink and lavender swivel chairs preparing Model UN folders and a laptop',
    },
    {
      index: '02',
      tab: 'Draft & verify',
      step: '02. Draft & verify with your role assistant',
      witty: 'Bang the gavel on blank-page stress',
      tone: 'blue',
      detail:
        'Type or speak naturally. Generate position papers, operative clauses, reprimand papers, and crisis notes checked for MUN precision.',
      img: '/src/assets/images/mun_pastel_gavel_1797791954483.jpg',
      alt: 'Pastel flat illustration of a chair and delegates drafting resolution papers beside a gavel at a curved white dais',
    },
    {
      index: '03',
      tab: 'Rally your bloc',
      step: '03. Rally your bloc & sync the backroom',
      witty: 'Allies, charts & bragging rights',
      tone: 'mint',
      detail:
        'Invite co-chairs or OC teammates into your conference room, run focused crisis task boards, and publish guides on The Floor.',
      img: '/src/assets/images/mun_pastel_bloc_1797791954507.jpg',
      alt: 'Pastel flat illustration of student delegates collaborating around a table beside a teammate presenting a blue, lilac, and pink chart',
    },
    {
      index: '04',
      tab: 'Run the floor',
      step: '04. Steward the entire committee floor',
      witty: 'Actual calm Friday unmod energy',
      tone: 'lilac',
      detail:
        'Track your full country roster, verify every ruling, and compare your performance across conferences with charts and trends.',
      img: '/src/assets/images/mun_pastel_hall_1797791955567.jpg',
      alt: 'Pastel flat illustration of a Model UN committee floor with delegates in pink and lavender chairs raising placards while a chair holds a gavel',
    },
  ];

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (carouselPaused || prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveSlide((prev) => getCarouselIndex(prev, 1, slides.length));
    }, 5500);
    return () => window.clearInterval(timer);
  }, [carouselPaused, slides.length]);

  const slideWidthPercent = isMdUp ? 62 : 100;
  const trackOffsetPercent = getCarouselOffsetPercent(activeSlide, slides.length, slideWidthPercent);

  const seatPreviews: Array<{ index: string; seat: string; note: string; tone: AccentTone }> = [
    {
      index: '01',
      seat: 'Delegate Room',
      note: 'Position papers, working papers & operative clauses grounded in your country guide.',
      tone: 'pink',
    },
    {
      index: '02',
      seat: 'OC Backroom',
      note: 'Crisis ops, venue task lists, spreadsheets & instant co-member workspace invites.',
      tone: 'peach',
    },
    {
      index: '03',
      seat: 'Chair Dais',
      note: 'Editable country matrix, rulings, and dual-pass verified reprimand drafts.',
      tone: 'mint',
    },
  ];

  const roles: Array<{
    title: string;
    ctaLabel: string;
    wittyNote: string;
    tone: AccentTone;
    summary: string;
    points: string[];
  }> = [
    {
      title: 'Delegates',
      ctaLabel: 'Start as Delegate',
      wittyNote: 'Bloc-ready before coffee cools',
      tone: 'pink',
      summary: 'Walk into committee prepared instead of scrambling across fourteen half-finished tabs.',
      points: [
        'Draft position papers, working papers, and operative clauses in minutes.',
        'Upload your country background guide and ask questions by text or voice.',
        'Track every conference attended and spot your strongest debate moments.',
      ],
    },
    {
      title: 'Organizing Committee',
      ctaLabel: 'Start as OC',
      wittyNote: 'Crisis backroom, minus the panic',
      tone: 'lilac',
      summary: 'Keep venue ops, crisis backroom, and staff checklists out of messy group chats.',
      points: [
        'Spin up focused task workspaces like Crisis Backroom or Venue Logistics.',
        'Invite co-members directly into your conference workspace with one click.',
        'Store schedules, spreadsheets, and PDF handbooks right beside your assistant.',
      ],
    },
    {
      title: 'Committee Chairs',
      ctaLabel: 'Start as Chair',
      wittyNote: 'Gavel energy, zero lost lists',
      tone: 'blue',
      summary: 'Run calm, fair committee sessions with your full country matrix at your fingertips.',
      points: [
        'Add and edit your full country list so rulings and motions match your room.',
        'Generate structured reprimand papers, chair briefings, and session recaps.',
        'Verify every generated draft through our dual-pass clarity and tone review.',
      ],
    },
  ];

  const guidelines: Array<{ index: string; title: string; body: string; tone: AccentTone }> = [
    {
      index: '01',
      title: 'What to expect in your workspace',
      body: 'Each conference gets its own quiet committee room. Your files, country list, tasks, and assistant history stay neatly separated by conference so your DISEC research never leaks into Crisis.',
      tone: 'mint',
    },
    {
      index: '02',
      title: 'Committee etiquette & voice',
      body: 'Keep diplomatic language respectful, cite real UN or treaty context when drafting clauses, and use reprimand templates thoughtfully to guide—not embarrass—new delegates.',
      tone: 'peach',
    },
    {
      index: '03',
      title: 'How the three roles connect',
      body: 'Delegates focus on policy and bloc drafts, OC keeps rooms and crisis updates moving, and Chairs steward fair debate. Invite your co-members whenever you run an OC or Chair room.',
      tone: 'lilac',
    },
  ];

  const navHelpLinks: Array<{
    route: AppRoute;
    title: string;
    hint: string;
    icon: typeof Compass;
    tone: AccentTone;
  }> = [
    { route: 'about', title: 'About Us', hint: 'Our mission, design choices & workspace overview', icon: ShieldCheck, tone: 'pink' },
    { route: 'workspace', title: 'Workspace', hint: 'Open your conference rooms, assistant & roster', icon: MessageSquare, tone: 'blue' },
    { route: 'portfolio', title: 'Portfolio', hint: 'Track awards, mentions, papers, links & leads', icon: Trophy, tone: 'peach' },
    { route: 'resources', title: 'Resources', hint: 'UN library, resolutions, economic surveys & debate forums', icon: Library, tone: 'blue' },
    { route: 'directory', title: 'Directory', hint: 'Browse India-first & international MUN conferences', icon: Compass, tone: 'lilac' },
    { route: 'floor', title: 'The Floor', hint: 'Read guides, vote & reply with other debaters', icon: BookOpen, tone: 'mint' },
    { route: 'community', title: 'Community', hint: 'Connect with delegates, OC & faculty advisors', icon: Users, tone: 'peach' },
    { route: 'analytics', title: 'Analytics', hint: 'Compare conferences with charts & prep trends', icon: BarChart3, tone: 'blue' },
    { route: 'invite', title: 'Invite', hint: 'Bring co-chairs, OC teammates, or friends', icon: Mail, tone: 'pink' },
    { route: 'feedback', title: 'Feedback', hint: 'Share ideas, bugs, or design notes with us', icon: MessageSquareHeart, tone: 'mint' },
  ];

  return (
    <div className="overflow-x-hidden">
      {/* Dedicated Hero — flows directly on the continuous pink-purple-calm-blue ombre */}
      <section id="hero-page" className="relative">
        <div className="relative max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 sm:pt-18 pb-14 w-full">
          <div className={`text-center space-y-6 ${revealed ? 'reveal-up' : ''}`}>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <WittyBanner
                text="Motion to skip 14 messy Google Docs? Seconded."
                tone="pink"
                tilt="-1deg"
              />
              <WittyBanner
                text="Delegates · OC · Chairs"
                tone="blue"
                tilt="1deg"
              />
            </div>

            {/* Brand Hero Header: Debatably (LandIt italic serif font) + tagline below */}
            <div className="space-y-3">
              <div className="inline-flex items-center justify-center gap-3.5 sm:gap-5">
                <LogoMark size={86} className="w-[68px] h-[68px] sm:w-[86px] sm:h-[86px]" />
                <h1 className="debatably-logo-text text-[4rem] sm:text-[5.25rem] lg:text-[6rem] leading-[0.95] text-black">
                  Debatably
                </h1>
              </div>

              <p className="text-[1.15rem] sm:text-[1.35rem] font-semibold tracking-[0.01em] text-[#3B3552]">
                Your conference—three ways.
              </p>

              <p
                className="text-[2.15rem] sm:text-[3.15rem] lg:text-[3.85rem] font-bold leading-[1.09] tracking-[-0.025em] text-[#1D2230] mx-auto max-w-4xl pt-1"
                style={{ fontFamily: 'var(--font-heading)', textWrap: 'balance' }}
              >
                One calm committee room for every gavel you chase.
              </p>
            </div>

            <p className="text-[16.5px] sm:text-[18.5px] text-[#3B3552] max-w-2xl mx-auto leading-relaxed">
              Draft resolutions, organize conference logistics, and guide debate—built to feel like your sharpest senior delegate sitting right beside you.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={onGetStarted}
                className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-8 py-3.5 text-[16.5px] hover:bg-[#1E5BB8] inline-flex items-center gap-2 whitespace-nowrap shadow-[0_10px_24px_rgba(45,114,210,0.28)]"
              >
                <span>{isAuthenticated ? 'Open Workspace' : 'Get started'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={onLogin}
                  className="cta-lift rounded-full bg-white text-[#111018] border-2 border-[#111018]/35 font-bold px-8 py-3.5 text-[16.5px] hover:bg-[#111018] hover:text-white hover:border-[#111018] whitespace-nowrap shadow-[0_4px_12px_rgba(17,16,24,0.08)]"
                >
                  Log in
                </button>
              )}
            </div>
          </div>

          {/* Airy frosted seat-preview strip anchoring the hero fold (no black slab!) */}
          <div className="mt-12 paper-card-strong rounded-[24px] overflow-hidden shadow-[0_18px_44px_rgba(35,31,53,0.07)]">
            <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#231F35]/10">
              {seatPreviews.map((item) => {
                const palette = ACCENT_MAP[item.tone];
                return (
                  <button
                    key={item.seat}
                    type="button"
                    onClick={onGetStarted}
                    className="text-left p-6 sm:p-7 hover:bg-white/65 transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className={`inline-flex items-center gap-2 text-xs font-bold tabular-nums ${palette.text}`}>
                        <span className={`w-2 h-2 rounded-full ${palette.bg}`} aria-hidden="true" />
                        {item.index}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#8C86A4] group-hover:text-[#231F35] group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <h2 className="text-2xl font-bold text-[#231F35] mb-1.5">{item.seat}</h2>
                    <p className="text-[15px] text-[#514B6B] leading-relaxed">{item.note}</p>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#231F35]/10 bg-white/45 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <WittyBanner
                  text="Point of personal privilege: yes, it writes operative clauses."
                  tone="lilac"
                  tilt="-0.5deg"
                />
                <WittyBanner
                  text="Unmod chaos? Handled."
                  tone="mint"
                  tilt="0.7deg"
                />
                <WittyBanner
                  text="OC rule #1: coffee first, crisis second."
                  tone="peach"
                  tilt="-0.5deg"
                />
              </div>
              <a
                href="#why-us-roles"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#184488] hover:text-[#111018] whitespace-nowrap shrink-0"
              >
                <span>See the rooms</span>
                <ArrowDown className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Who it's for — Soft frosted cards with subtle flat pops of color */}
      <section id="why-us-roles" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <WittyBanner
              text="Three seats. Zero frantic tab-switching."
              tone="lilac"
              tilt="-0.8deg"
              className="mb-3"
            />
            <h2
              className="debatably-wordmark text-[3.1rem] sm:text-[4.2rem] text-[#1D2230] leading-[1.02]"
              style={{ textWrap: 'balance' }}
            >
              Who it’s for
            </h2>
            <p className="mt-2 text-[17px] text-[#514B6B]">
              Every conference takes three different teams pulling together. Pick your seat and the workspace adapts automatically.
            </p>
          </div>
          <WittyBanner
            text="No gavel gatekeeping here."
            tone="mint"
            tilt="1deg"
            className="self-start md:self-auto"
          />
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {roles.map((role, idx) => {
            const palette = ACCENT_MAP[role.tone];
            return (
              <article
                key={role.title}
                style={{ animationDelay: `${idx * 80}ms` }}
                className={`card-lift paper-card-strong rounded-[22px] overflow-hidden flex flex-col justify-between shadow-[0_12px_30px_rgba(35,31,53,0.05)] ${
                  revealed ? 'reveal-up' : 'opacity-0'
                }`}
              >
                <div>
                  <div className={`px-6 py-3 ${palette.softBg} border-b border-[#231F35]/8 flex items-center justify-between gap-2`}>
                    <span className={`text-xs font-bold tracking-tight ${palette.text}`}>
                      {role.wittyNote}
                    </span>
                    <span className={`text-xs font-bold tabular-nums ${palette.text}`}>0{idx + 1}</span>
                  </div>
                  <div className="p-6 sm:p-7">
                    <h3 className="text-2xl sm:text-[1.75rem] font-bold mb-2 text-[#231F35]">
                      {role.title}
                    </h3>
                    <p className="text-[15.5px] mb-5 text-[#514B6B] leading-relaxed">
                      {role.summary}
                    </p>
                    <ul className="space-y-2.5 text-[15px] text-[#3B3554]">
                      {role.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5">
                          <span
                            className={`mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${palette.bg}`}
                            aria-hidden="true"
                          />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="mx-6 mb-6 pt-4 border-t border-[#231F35]/10">
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className={`cta-lift rounded-full px-5 py-2.5 text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap text-white ${palette.bg} hover:opacity-92`}
                  >
                    <span>{role.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* How it works — Seamless Ombre Peeking Carousel with Authentic 35mm Campus Photos */}
      <section
        id="how-it-works-carousel"
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        onFocus={() => setCarouselPaused(true)}
        onBlur={() => setCarouselPaused(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            setActiveSlide((prev) => getCarouselIndex(prev, 1, slides.length));
          } else if (e.key === 'ArrowLeft') {
            setActiveSlide((prev) => getCarouselIndex(prev, -1, slides.length));
          }
        }}
        className="border-y border-[#231F35]/10 bg-white/32"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <WittyBanner
                text="Faster than a moderated caucus timer"
                tone="peach"
                tilt="-0.8deg"
                className="mb-3"
              />
              <h2
                className="debatably-wordmark text-[3.1rem] sm:text-[4.2rem] text-[#1D2230] leading-[1.02]"
                style={{ textWrap: 'balance' }}
              >
                How it works
              </h2>
              <p className="mt-2 text-[17px] text-[#514B6B]">
                From blank placard to full committee floor—slide through every stage of a real conference weekend.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <WittyBanner
                text="Senior delegate energy included."
                tone="blue"
                tilt="0.9deg"
              />
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#514B6B] tabular-nums mr-1">
                  0{activeSlide + 1} / 0{slides.length}
                </span>
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setActiveSlide((prev) => getCarouselIndex(prev, -1, slides.length))}
                  className="w-11 h-11 rounded-full bg-white/85 border border-[#231F35]/15 text-[#231F35] hover:bg-white transition-colors flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setActiveSlide((prev) => getCarouselIndex(prev, 1, slides.length))}
                  className="w-11 h-11 rounded-full bg-[#2D72D2] text-white hover:bg-[#1E5BB8] transition-colors flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-hidden" data-testid="how-it-works-track">
            <div
              style={{
                transform: `translate3d(-${trackOffsetPercent}%, 0, 0)`,
              }}
              className="flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            >
              {slides.map((item, idx) => {
                const isActive = idx === activeSlide;
                const palette = ACCENT_MAP[item.tone];
                return (
                  <div
                    key={item.step}
                    style={{ flex: `0 0 ${slideWidthPercent}%` }}
                    className={isMdUp ? 'pr-6' : ''}
                  >
                    <article
                      onClick={() => setActiveSlide(idx)}
                      className={`h-full rounded-[22px] bg-white/88 border overflow-hidden flex flex-col cursor-pointer transition-all duration-300 ${
                        isActive
                          ? `${palette.border} shadow-[0_18px_40px_rgba(35,31,53,0.1)]`
                          : 'border-[#231F35]/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="relative bg-white border-b border-[#231F35]/8">
                        {!slideImgsFailed[idx] ? (
                          <img
                            src={item.img}
                            alt={item.alt}
                            referrerPolicy="no-referrer"
                            onError={() => setSlideImgsFailed((prev) => ({ ...prev, [idx]: true }))}
                            className="w-full aspect-[16/10] object-contain bg-white p-1.5 sm:p-2 block"
                          />
                        ) : (
                          <div className="w-full aspect-[16/10] bg-white flex items-center justify-center p-6 text-[#231F35] font-semibold">
                            {item.step}
                          </div>
                        )}
                      </div>
                      <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`text-xs font-bold tabular-nums ${palette.text}`}>
                              Step {item.index}
                            </span>
                            <WittyBanner text={item.witty} tone={item.tone} tilt="0deg" />
                          </div>
                          <h3 className="text-xl sm:text-2xl font-bold text-[#231F35]">{item.step}</h3>
                          <p className="text-[15.5px] text-[#514B6B] leading-relaxed">{item.detail}</p>
                        </div>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Carousel Chapter Controls */}
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
            {slides.map((item, idx) => {
              const isActive = idx === activeSlide;
              const palette = ACCENT_MAP[item.tone];
              return (
                <button
                  key={item.index}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`text-left rounded-[14px] px-4 py-3 border transition-colors ${
                    isActive
                      ? `${palette.bg} border-transparent text-white`
                      : 'bg-white/70 border-[#231F35]/12 text-[#514B6B] hover:bg-white hover:text-[#231F35]'
                  }`}
                >
                  <div className="text-xs font-bold opacity-85 tabular-nums">{item.index}</div>
                  <div className="text-[15px] font-bold whitespace-nowrap truncate">{item.tab}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Room Guidelines — Soft Matte Paper Cards */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <WittyBanner
              text="House rules (the chill version)"
              tone="mint"
              tilt="-0.8deg"
              className="mb-3"
            />
            <h2
              className="debatably-wordmark text-[3.1rem] sm:text-[4.2rem] text-[#1D2230] leading-[1.02]"
              style={{ textWrap: 'balance' }}
            >
              Room guidelines
            </h2>
            <p className="mt-2 text-[17px] text-[#514B6B]">
              Clean separation across conferences, diplomatic precision in drafts, and fast coordination between seats.
            </p>
          </div>
          <WittyBanner
            text="No actual gavels were harmed"
            tone="pink"
            tilt="0.7deg"
            className="self-start md:self-auto"
          />
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {guidelines.map((g) => {
            const palette = ACCENT_MAP[g.tone];
            return (
              <div
                key={g.title}
                className="paper-card-strong rounded-[22px] p-6 sm:p-7 flex flex-col justify-between shadow-[0_10px_28px_rgba(35,31,53,0.05)]"
              >
                <div>
                  <div className={`inline-flex items-center gap-2 text-xs font-bold mb-3 tabular-nums ${palette.text}`}>
                    <span className={`w-2 h-2 rounded-full ${palette.bg}`} aria-hidden="true" />
                    <span>{g.index}</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-2 text-[#231F35]">{g.title}</h3>
                  <p className="text-[15.5px] leading-relaxed text-[#514B6B]">{g.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Navigation Map */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-16">
        <div className="paper-card-strong rounded-[26px] p-7 sm:p-10 shadow-[0_16px_40px_rgba(35,31,53,0.06)]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <WittyBanner
                text="Lost in the hall? Take a shortcut"
                tone="blue"
                tilt="-0.7deg"
                className="mb-3"
              />
              <h2 className="debatably-wordmark text-[2.75rem] sm:text-[3.75rem] text-[#1D2230] leading-[1.04]">
                Not sure where to head first?
              </h2>
              <p className="mt-1.5 text-[16px] text-[#514B6B]">
                Jump straight to any room in Debatably using this quick map.
              </p>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-6 py-3 text-[15.5px] hover:bg-[#1E5BB8] whitespace-nowrap self-start md:self-auto"
            >
              Create a conference
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {navHelpLinks.map((item) => {
              const Icon = item.icon;
              const palette = ACCENT_MAP[item.tone];
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="text-left rounded-[18px] bg-white/75 hover:bg-white border border-[#231F35]/10 hover:border-[#231F35]/22 p-4 transition-all flex items-start gap-3.5"
                >
                  <div className={`w-10 h-10 rounded-[12px] ${palette.softBg} ${palette.text} flex items-center justify-center shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[#231F35] text-[16px]">{item.title}</div>
                    <p className="text-[13.5px] text-[#514B6B] mt-0.5 leading-snug">{item.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

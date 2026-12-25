import { ArrowRight, Compass, Users, ShieldCheck, BookOpen } from 'lucide-react';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import type { AppRoute } from './Navbar';

interface AboutUsViewProps {
  isAuthenticated: boolean;
  onReturnHome: () => void;
  onGetStarted: () => void;
  onNavigate: (route: AppRoute) => void;
}

const PRINCIPLES = [
  {
    index: '01',
    title: 'Calm by design',
    body: 'Conference weeks already bring plenty of loud rooms and tight caucuses. Debatably keeps your notes, rosters, files, and timers separated by conference so preparation stays quiet and clear.',
    dot: 'bg-[#E65B94]',
    num: 'text-[#9B1F52]',
  },
  {
    index: '02',
    title: 'Built for all three seats',
    body: 'Delegates, Organizing Committee members, and Committee Chairs each do completely different jobs. Every conference room adapts its tools—from operative clause drafting to crisis checklists and chair timers.',
    dot: 'bg-[#835FD6]',
    num: 'text-[#4E2F9A]',
  },
  {
    index: '03',
    title: 'Honest & student-first',
    body: 'No fabricated reviews, no fake rankings, no hidden subscription traps, and delete buttons wherever you enter data. Everything you write belongs to you.',
    dot: 'bg-[#2FA87C]',
    num: 'text-[#1A6A4E]',
  },
];

const QUICK_ROUTES: Array<{
  route: AppRoute;
  label: string;
  desc: string;
  icon: typeof Compass;
  iconBox: string;
}> = [
  {
    route: 'directory',
    label: 'Conferences Directory',
    desc: 'Browse upcoming India-first and international MUNs with DD-MM-YYYY dates.',
    icon: Compass,
    iconBox: 'bg-[#F1EBFF] text-[#4E2F9A]',
  },
  {
    route: 'floor',
    label: 'The Floor',
    desc: 'Community-written guides, recaps, and questions from real debaters.',
    icon: BookOpen,
    iconBox: 'bg-[#E3F9F0] text-[#1A6A4E]',
  },
  {
    route: 'community',
    label: 'MUN Community',
    desc: 'Real delegates, chairs, and advisors who choose to share a profile.',
    icon: Users,
    iconBox: 'bg-[#FFF0E3] text-[#9C4510]',
  },
  {
    route: 'legal',
    label: 'Terms & Privacy',
    desc: 'Plain-language rules, refund policy, cookie choices, and data deletion.',
    icon: ShieldCheck,
    iconBox: 'bg-[#FFE9F2] text-[#9B1F52]',
  },
];

export function AboutUsView({
  isAuthenticated,
  onReturnHome,
  onGetStarted,
  onNavigate,
}: AboutUsViewProps) {
  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ReturnToHomeArrow onClick={onReturnHome} />
      </div>

      {/* Header */}
      <section className="max-w-3xl space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.05em] text-[#111018]">
          <Compass className="w-4 h-4 text-[#835FD6] shrink-0" />
          <span>About Debatably</span>
        </div>
        <h1
          className="debatably-wordmark text-[3.25rem] sm:text-[4.6rem] text-[#111018] leading-[1.02]"
          style={{ textWrap: 'balance' }}
        >
          About Us
        </h1>
        <p className="text-[17px] sm:text-[18.5px] text-[#3B3552] leading-relaxed">
          Debatably is a three-way debate and MUN-focused workspace created so delegates, Organizing Committee teams, and chairs can prepare, run sessions, and keep conference records clean without juggling scattered documents.
        </p>
      </section>

      {/* Core Mission Card */}
      <section className="paper-card-strong rounded-[24px] p-7 sm:p-10 shadow-[0_14px_36px_rgba(17,16,24,0.06)] space-y-6">
        <h2 className="text-[2rem] sm:text-[2.45rem] font-bold text-[#181622] leading-tight">
          Why we built a quieter committee room
        </h2>
        <div className="grid md:grid-cols-2 gap-6 text-[16px] text-[#3B3552] leading-relaxed">
          <p>
            Most MUN teams spend the night before opening ceremony hunting across half-finished docs, spreadsheet tabs, WhatsApp threads, and unorganized speaker lists. That friction distracts from actual policy research, bloc building, and fair chairing.
          </p>
          <p>
            We brought the core workflows under one roof: a private workspace per conference, clean PDF exports for position papers and chair logs, speech timing tools exclusively for chairs, and an India-first conference directory built to keep upcoming MUNs easy to discover.
          </p>
        </div>
        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onGetStarted}
            className="cta-lift rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-7 py-3 text-[15.5px] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>{isAuthenticated ? 'Open Workspace' : 'Create your workspace'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            className="rounded-full border border-[#181622]/25 bg-white hover:bg-[#111018] hover:text-white hover:border-[#111018] text-[#181622] font-semibold px-6 py-3 text-[15.5px] transition-colors whitespace-nowrap"
          >
            Share feedback
          </button>
        </div>
      </section>

      {/* Three Principles */}
      <section className="grid md:grid-cols-3 gap-6">
        {PRINCIPLES.map((item) => (
          <article
            key={item.index}
            className="paper-card-strong rounded-[22px] p-6 sm:p-7 space-y-3 shadow-[0_10px_28px_rgba(17,16,24,0.05)]"
          >
            <div className={`inline-flex items-center gap-2 text-xs font-bold tabular-nums ${item.num}`}>
              <span className={`w-2 h-2 rounded-full ${item.dot}`} aria-hidden="true" />
              <span>{item.index}</span>
            </div>
            <h3 className="text-2xl font-bold text-[#181622]">{item.title}</h3>
            <p className="text-[15.5px] text-[#3B3552] leading-relaxed">{item.body}</p>
          </article>
        ))}
      </section>

      {/* Explore */}
      <section className="space-y-4">
        <h2 className="text-[2rem] sm:text-[2.45rem] font-bold text-[#181622] leading-tight">
          Where to go next
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {QUICK_ROUTES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group text-left rounded-[20px] bg-white border border-[#181622]/15 hover:border-[#181622]/30 hover:shadow-[0_12px_28px_rgba(17,16,24,0.08)] p-5 transition-all space-y-3 cursor-pointer"
              >
                <div className={`w-10 h-10 rounded-[12px] ${item.iconBox} flex items-center justify-center`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="font-bold text-[16px] text-[#181622]">{item.label}</div>
                <p className="text-[13.5px] text-[#3B3552] leading-snug">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

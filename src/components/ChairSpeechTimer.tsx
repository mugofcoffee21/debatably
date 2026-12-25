import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  Timer,
  Plus,
  Minus,
  Zap,
  ListOrdered,
  X,
  ArrowUp,
  ArrowDown,
  Bell,
  BellOff,
  FileText,
  Copy,
  Check,
  Download,
  Trash2,
  ChevronLeft,
  ChevronRight,
  History,
} from 'lucide-react';
import {
  CHAIR_TIMER_PRESETS,
  MODERATED_MOTION_PRESETS,
  MOTION_CHIME_TONES,
  advanceSpeechQueue,
  calculateMotionSlots,
  formatTimerDisplay,
  getSpeechPresetsForRole,
  getTimerPhase,
  shouldPlayMotionZeroChime,
  tickSpeechTimerState,
  type MotionChimeTone,
  type MotionPreset,
  type RosterEntryItem,
  type SpeechPresetTemplate,
  type TimerMode,
  type TimerPhase,
} from '../utils/munLogic';
import {
  paginateItems,
  summarizeChairSessionLog,
  type ChairLogKind,
  type ChairSessionLogEntry,
} from '../utils/securityAndBackup';
import { exportChairSessionLogPdf } from '../utils/pdfExporter';

interface ChairSpeechTimerProps {
  roster: RosterEntryItem[];
  committeeName?: string;
  conferenceName?: string;
  conferenceId?: string;
  density?: 'comfortable' | 'compact';
}

const MOTION_CHIME_STORAGE_KEY = 'debatably_motion_chime_enabled';
const MOTION_TONE_STORAGE_KEY = 'debatably_motion_chime_tone';

function readStoredMotionChimeEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(MOTION_CHIME_STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

function readStoredMotionChimeTone(): MotionChimeTone {
  try {
    const val = window.localStorage.getItem(MOTION_TONE_STORAGE_KEY);
    if (val === 'chime' || val === 'bell' || val === 'gavel') return val;
    return 'bell';
  } catch {
    return 'bell';
  }
}

function playGentleChime(kind: 'speaker' | 'caucus', tone: MotionChimeTone = 'bell') {
  let ctx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    const audioRef = ctx;
    let closed = false;
    let fallbackTimer: number | null = null;
    const closeSafely = () => {
      if (closed) return;
      closed = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (audioRef.state !== 'closed') {
        audioRef.close().catch(() => {});
      }
    };

    const now = ctx.currentTime;
    const playNote = (freq: number, start: number, duration: number, peak: number, type: OscillatorType = 'sine') => {
      const osc = audioRef.createOscillator();
      const gain = audioRef.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(gain);
      gain.connect(audioRef.destination);
      osc.start(start);
      osc.stop(start + duration + 0.04);
      return osc;
    };

    let lastOsc: OscillatorNode;
    if (kind === 'speaker') {
      lastOsc = playNote(659.25, now, 0.52, 0.12, 'sine');
    } else if (tone === 'gavel') {
      playNote(210, now, 0.14, 0.18, 'triangle');
      lastOsc = playNote(185, now + 0.22, 0.18, 0.18, 'triangle');
    } else if (tone === 'chime') {
      playNote(523.25, now, 0.42, 0.12, 'sine');
      lastOsc = playNote(783.99, now + 0.16, 0.56, 0.11, 'sine');
    } else {
      playNote(587.33, now, 0.48, 0.13, 'sine');
      lastOsc = playNote(440, now + 0.22, 0.62, 0.12, 'sine');
    }

    lastOsc.onended = closeSafely;
    fallbackTimer = window.setTimeout(closeSafely, 1200);
  } catch {
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
    // Audio playback may be restricted until a user gesture occurs
  }
}

const PHASE_STYLES: Record<TimerPhase, { text: string; bar: string; badge: string; label: string }> = {
  ready: {
    text: 'text-[#1D2230]',
    bar: 'bg-[#4B76A8]',
    badge: 'bg-[#E6F0FA] text-[#2E5078]',
    label: 'Ready',
  },
  active: {
    text: 'text-[#1D2230]',
    bar: 'bg-[#2FA87C]',
    badge: 'bg-[#E3F9F0] text-[#1A6A4E]',
    label: 'Floor live',
  },
  warning: {
    text: 'text-[#9C4510]',
    bar: 'bg-[#EC7F35]',
    badge: 'bg-[#FFF0E3] text-[#9C4510]',
    label: 'Wrapping up',
  },
  expired: {
    text: 'text-[#9B1F52]',
    bar: 'bg-[#E65B94]',
    badge: 'bg-[#FFE9F2] text-[#9B1F52]',
    label: 'Time elapsed',
  },
};

export function ChairSpeechTimer({
  roster,
  committeeName,
  conferenceName,
  conferenceId,
  density = 'comfortable',
}: ChairSpeechTimerProps) {
  const [mode, setMode] = useState<TimerMode>('gsl');
  const preset = useMemo(
    () => CHAIR_TIMER_PRESETS.find((p) => p.id === mode) ?? CHAIR_TIMER_PRESETS[0],
    [mode]
  );

  const [speakerTotal, setSpeakerTotal] = useState<number>(90);
  const [caucusTotal, setCaucusTotal] = useState<number>(600);
  const [speakerRemaining, setSpeakerRemaining] = useState<number>(90);
  const [caucusRemaining, setCaucusRemaining] = useState<number>(600);
  const [running, setRunning] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [motionChimeEnabled, setMotionChimeEnabled] = useState<boolean>(readStoredMotionChimeEnabled);
  const [motionChimeTone, setMotionChimeTone] = useState<MotionChimeTone>(readStoredMotionChimeTone);
  const [topic, setTopic] = useState<string>('');
  const [currentSpeaker, setCurrentSpeaker] = useState<string>('');
  const [recentSpeakers, setRecentSpeakers] = useState<string[]>([]);
  const [speechQueue, setSpeechQueue] = useState<string[]>([]);
  const [queueDraft, setQueueDraft] = useState<string>('');
  const [activeMotionId, setActiveMotionId] = useState<string>('10-60');
  const [showTemplates, setShowTemplates] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('chair-mod-intro');
  const [copiedTemplateId, setCopiedTemplateId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const logStorageKey = `debatably_chair_log_${conferenceId || committeeName || 'default'}`;
  const [sessionLog, setSessionLog] = useState<ChairSessionLogEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(`debatably_chair_log_${conferenceId || committeeName || 'default'}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 200) : [];
    } catch {
      return [];
    }
  });
  const [logPage, setLogPage] = useState<number>(1);
  const [exportingLog, setExportingLog] = useState<boolean>(false);

  const appendLogEntry = (entry: {
    kind: ChairLogKind;
    mode: TimerMode;
    speaker?: string;
    topic?: string;
    durationSeconds: number;
    detail: string;
  }) => {
    const newItem: ChairSessionLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestampIso: new Date().toISOString(),
      kind: entry.kind,
      mode: entry.mode,
      ...(entry.speaker?.trim() ? { speaker: entry.speaker.trim().slice(0, 100) } : {}),
      ...(entry.topic?.trim() ? { topic: entry.topic.trim().slice(0, 140) } : {}),
      durationSeconds: Math.max(0, Math.round(entry.durationSeconds)),
      detail: entry.detail.slice(0, 200),
    };
    setSessionLog((prev) => {
      const next = [newItem, ...prev].slice(0, 200);
      try {
        window.localStorage.setItem(logStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
    setLogPage(1);
  };

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(logStorageKey);
      if (!raw) {
        setSessionLog([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setSessionLog(Array.isArray(parsed) ? parsed.slice(0, 200) : []);
      setLogPage(1);
    } catch {
      setSessionLog([]);
    }
  }, [logStorageKey]);

  const handleDeleteLogEntry = (id: string) => {
    setSessionLog((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        window.localStorage.setItem(logStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleClearSessionLog = () => {
    setSessionLog([]);
    setLogPage(1);
    try {
      window.localStorage.removeItem(logStorageKey);
    } catch {
      // Ignore storage errors
    }
    setStatusNotice('Speech & motion session log cleared.');
  };

  const handleExportLogPdf = () => {
    if (exportingLog) return;
    setExportingLog(true);
    try {
      const filename = exportChairSessionLogPdf({
        conferenceName: conferenceName || committeeName || 'Debatably',
        committeeName,
        entries: sessionLog,
        recentSpeakers,
      });
      setStatusNotice(`Exported committee log PDF: ${filename}`);
    } catch {
      setStatusNotice('Could not export the session log PDF right now.');
    } finally {
      setExportingLog(false);
    }
  };

  const chairTemplates = useMemo(() => getSpeechPresetsForRole('chair'), []);
  const selectedTemplate =
    chairTemplates.find((t) => t.id === selectedTemplateId) ?? chairTemplates[0];

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const presentCountries = useMemo(
    () =>
      roster
        .filter((r) => r.status !== 'Absent')
        .map((r) => r.country)
        .sort((a, b) => a.localeCompare(b)),
    [roster]
  );

  // Sync speaker selection default when roster loads
  useEffect(() => {
    if (!currentSpeaker && presentCountries.length > 0) {
      setCurrentSpeaker(presentCountries[0]);
    }
  }, [presentCountries, currentSpeaker]);

  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const motionChimeEnabledRef = useRef(motionChimeEnabled);
  motionChimeEnabledRef.current = motionChimeEnabled;
  const motionChimeToneRef = useRef(motionChimeTone);
  motionChimeToneRef.current = motionChimeTone;

  // Single authoritative 1-second interval driving both speaker & caucus timers
  const timerStateRef = useRef({
    speakerRemaining,
    caucusRemaining,
    speakerTotal,
    caucusTotal,
    mode,
    currentSpeaker,
    topic,
    usesSpeakerTimer: preset.usesSpeakerTimer,
    usesCaucusTimer: preset.usesCaucusTimer,
  });
  timerStateRef.current = {
    speakerRemaining,
    caucusRemaining,
    speakerTotal,
    caucusTotal,
    mode,
    currentSpeaker,
    topic,
    usesSpeakerTimer: preset.usesSpeakerTimer,
    usesCaucusTimer: preset.usesCaucusTimer,
  };

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      const snap = timerStateRef.current;
      const next = tickSpeechTimerState(snap);
      setSpeakerRemaining(next.speakerRemaining);
      setCaucusRemaining(next.caucusRemaining);

      if (next.caucusExpired) {
        setStatusNotice('Motion countdown reached zero—caucus time has elapsed.');
        appendLogEntry({
          kind: 'motion_expired',
          mode: snap.mode,
          speaker: snap.currentSpeaker,
          topic: snap.topic,
          durationSeconds: snap.caucusTotal,
          detail: 'Motion countdown reached 00:00',
        });
        if (
          shouldPlayMotionZeroChime({
            caucusExpired: next.caucusExpired,
            soundOn: soundRef.current,
            motionChimeEnabled: motionChimeEnabledRef.current,
            usesCaucusTimer: snap.usesCaucusTimer,
          })
        ) {
          playGentleChime('caucus', motionChimeToneRef.current);
        }
      } else if (next.speakerExpired) {
        setStatusNotice('Speaker time has elapsed.');
        appendLogEntry({
          kind: 'speech_completed',
          mode: snap.mode,
          speaker: snap.currentSpeaker,
          topic: snap.topic,
          durationSeconds: snap.speakerTotal,
          detail: 'Speaker time elapsed',
        });
        if (soundRef.current) playGentleChime('speaker', motionChimeToneRef.current);
      }

      if (next.shouldStop) {
        setRunning(false);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const handleToggleMotionChime = () => {
    setMotionChimeEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOTION_CHIME_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors inside restricted sandboxes
      }
      return next;
    });
  };

  const handleSelectMotionTone = (nextTone: MotionChimeTone) => {
    setMotionChimeTone(nextTone);
    try {
      window.localStorage.setItem(MOTION_TONE_STORAGE_KEY, nextTone);
    } catch {
      // Ignore storage errors inside restricted sandboxes
    }
    if (soundOn && motionChimeEnabled) {
      playGentleChime('caucus', nextTone);
    }
  };

  const handleApplySpeechTemplate = (template: SpeechPresetTemplate) => {
    setSelectedTemplateId(template.id);
    if (template.timerMode) {
      setMode(template.timerMode);
    }
    if (template.timerMode === 'unmoderated') {
      setCaucusTotal(Math.max(60, template.durationSeconds));
      setCaucusRemaining(Math.max(60, template.durationSeconds));
    } else {
      setSpeakerTotal(template.durationSeconds);
      setSpeakerRemaining(template.durationSeconds);
    }
    setTopic(template.title);
    setRunning(false);
    setStatusNotice(`Loaded speech template: ${template.title} (${formatTimerDisplay(template.durationSeconds)}).`);
  };

  const handleCopyTemplate = (template: SpeechPresetTemplate) => {
    try {
      const clip = navigator.clipboard?.writeText(template.script);
      if (!clip) return;
      clip
        .then(() => {
          setCopiedTemplateId(template.id);
          if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
          copiedTimerRef.current = window.setTimeout(() => setCopiedTemplateId(null), 1600);
        })
        .catch(() => {});
    } catch {
      // Clipboard blocked in restricted sandbox
    }
  };

  const applyPreset = (nextMode: TimerMode) => {
    const nextPreset = CHAIR_TIMER_PRESETS.find((p) => p.id === nextMode) ?? CHAIR_TIMER_PRESETS[0];
    setMode(nextMode);
    setRunning(false);
    setStatusNotice(null);
    if (nextPreset.usesSpeakerTimer) {
      setSpeakerTotal(nextPreset.speakerSeconds);
      setSpeakerRemaining(nextPreset.speakerSeconds);
    }
    if (nextPreset.usesCaucusTimer) {
      setCaucusTotal(nextPreset.caucusSeconds);
      setCaucusRemaining(nextPreset.caucusSeconds);
    }
  };

  const adjustSpeakerDuration = (delta: number) => {
    const nextTotal = Math.max(15, Math.min(900, speakerTotal + delta));
    setSpeakerTotal(nextTotal);
    setSpeakerRemaining(nextTotal);
    setRunning(false);
    setStatusNotice(null);
  };

  const adjustCaucusDuration = (delta: number) => {
    const nextTotal = Math.max(60, Math.min(3600, caucusTotal + delta));
    setCaucusTotal(nextTotal);
    setCaucusRemaining(nextTotal);
    setRunning(false);
    setStatusNotice(null);
  };

  const handleToggleRun = () => {
    setStatusNotice(null);
    if (!running) {
      // Restart cleanly if already expired
      if (preset.usesSpeakerTimer && speakerRemaining === 0 && (!preset.usesCaucusTimer || caucusRemaining > 0)) {
        setSpeakerRemaining(speakerTotal);
      } else if (preset.usesCaucusTimer && caucusRemaining === 0) {
        setCaucusRemaining(caucusTotal);
        if (preset.usesSpeakerTimer) setSpeakerRemaining(speakerTotal);
      }
      appendLogEntry({
        kind: preset.usesSpeakerTimer ? 'speech_started' : 'motion_started',
        mode,
        speaker: preset.usesSpeakerTimer ? currentSpeaker : undefined,
        topic,
        durationSeconds: preset.usesSpeakerTimer ? speakerRemaining || speakerTotal : caucusRemaining || caucusTotal,
        detail: preset.usesSpeakerTimer
          ? `Started ${preset.shortLabel} timer`
          : `Started ${preset.shortLabel} caucus`,
      });
    } else if (preset.usesCaucusTimer) {
      appendLogEntry({
        kind: 'motion_paused',
        mode,
        topic,
        durationSeconds: Math.max(0, caucusTotal - caucusRemaining),
        detail: `Paused with ${formatTimerDisplay(caucusRemaining)} left`,
      });
    }
    setRunning((prev) => !prev);
  };

  const handleReset = () => {
    setRunning(false);
    setStatusNotice(null);
    setSpeakerRemaining(speakerTotal);
    setCaucusRemaining(caucusTotal);
    appendLogEntry({
      kind: 'motion_reset',
      mode,
      topic,
      durationSeconds: preset.usesSpeakerTimer ? speakerTotal : caucusTotal,
      detail: `Reset ${preset.shortLabel} timer`,
    });
  };

  const handleNextSpeaker = () => {
    setStatusNotice(null);
    const { nextSpeaker, remainingQueue, finishedSpeaker } = advanceSpeechQueue(
      speechQueue,
      currentSpeaker,
      presentCountries
    );
    if (finishedSpeaker) {
      setRecentSpeakers((prev) => [finishedSpeaker, ...prev.filter((s) => s !== finishedSpeaker)].slice(0, 5));
      appendLogEntry({
        kind: 'speech_completed',
        mode,
        speaker: finishedSpeaker,
        topic,
        durationSeconds: Math.max(0, speakerTotal - speakerRemaining),
        detail: `Advanced to ${nextSpeaker || 'next speaker'}`,
      });
    }
    setCurrentSpeaker(nextSpeaker);
    setSpeechQueue(remainingQueue);
    setSpeakerRemaining(speakerTotal);
    setRunning(false);
  };

  const applyMotionPreset = (motion: MotionPreset, autoStart: boolean) => {
    setActiveMotionId(motion.id);
    setMode('moderated');
    setSpeakerTotal(motion.speakerSeconds);
    setSpeakerRemaining(motion.speakerSeconds);
    setCaucusTotal(motion.caucusSeconds);
    setCaucusRemaining(motion.caucusSeconds);
    appendLogEntry({
      kind: autoStart ? 'motion_started' : 'template_loaded',
      mode: 'moderated',
      topic,
      durationSeconds: motion.caucusSeconds,
      detail: autoStart
        ? `Started motion ${motion.label}`
        : `Loaded motion preset ${motion.label}`,
    });
    setStatusNotice(
      autoStart
        ? `Motion started: ${motion.label}.`
        : `Motion loaded: ${motion.label}. Ready to start.`
    );
    setRunning(autoStart);
  };

  const handleAddToQueue = (rawName: string) => {
    const cleaned = rawName.trim();
    if (!cleaned) return;
    if (speechQueue.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setQueueDraft('');
      return;
    }
    setSpeechQueue((prev) => [...prev, cleaned]);
    if (!currentSpeaker.trim()) {
      setCurrentSpeaker(cleaned);
    }
    setQueueDraft('');
  };

  const handleMoveQueueItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= speechQueue.length) return;
    setSpeechQueue((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleRemoveQueueItem = (country: string) => {
    setSpeechQueue((prev) => prev.filter((item) => item !== country));
  };

  const activeMotion =
    MODERATED_MOTION_PRESETS.find((m) => m.id === activeMotionId) ?? MODERATED_MOTION_PRESETS[2];
  const remainingMotionSlots =
    mode === 'moderated'
      ? calculateMotionSlots(caucusRemaining, speakerTotal)
      : calculateMotionSlots(activeMotion.caucusSeconds, activeMotion.speakerSeconds);

  const primaryRemaining = preset.usesSpeakerTimer ? speakerRemaining : caucusRemaining;
  const primaryTotal = preset.usesSpeakerTimer ? speakerTotal : caucusTotal;
  const primaryPhase = getTimerPhase(primaryRemaining, primaryTotal, running);
  const primaryStyle = PHASE_STYLES[primaryPhase];
  const primaryProgress = primaryTotal > 0 ? Math.max(0, Math.min(100, (primaryRemaining / primaryTotal) * 100)) : 0;

  const caucusPhase = getTimerPhase(caucusRemaining, caucusTotal, running);
  const caucusStyle = PHASE_STYLES[caucusPhase];
  const caucusProgress = caucusTotal > 0 ? Math.max(0, Math.min(100, (caucusRemaining / caucusTotal) * 100)) : 0;

  return (
    <section
      data-testid="chair-speech-timer"
      aria-label="Chair speech timer"
      className={`rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] ${
        density === 'compact' ? 'p-5 space-y-4' : 'p-6 space-y-5'
      }`}
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[12px] bg-[#EAF2FC] text-[#2D72D2] flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-[#231F35]">Chair Speech Timer</h2>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${primaryStyle.badge}`}>
                {primaryStyle.label}
              </span>
            </div>
            <p className="text-sm text-[#514B6B]">
              Dais-only live timer{committeeName ? ` for ${committeeName}` : ''} — hidden from delegates &amp; OC.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CHAIR_TIMER_PRESETS.map((p) => {
            const active = mode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                aria-pressed={active}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#231F35] border-[#231F35] text-white'
                    : 'bg-white border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8]'
                }`}
              >
                {p.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Timer Readouts */}
      <div className={`grid gap-4 ${preset.usesSpeakerTimer && preset.usesCaucusTimer ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
        {/* Primary Readout (Speaker Time, or Caucus Time for Unmod) */}
        <div className="rounded-[18px] bg-white border border-[#E1E5EC] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#514B6B]">
              {preset.usesSpeakerTimer ? `${preset.label} · Speaker` : `${preset.label} · Total`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => (preset.usesSpeakerTimer ? adjustSpeakerDuration(-15) : adjustCaucusDuration(-60))}
                aria-label={preset.usesSpeakerTimer ? 'Subtract 15 seconds' : 'Subtract 1 minute'}
                className="w-7 h-7 rounded-full border border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8] flex items-center justify-center"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-semibold text-[#514B6B] tabular-nums px-1.5">
                {formatTimerDisplay(primaryTotal)}
              </span>
              <button
                type="button"
                onClick={() => (preset.usesSpeakerTimer ? adjustSpeakerDuration(15) : adjustCaucusDuration(60))}
                aria-label={preset.usesSpeakerTimer ? 'Add 15 seconds' : 'Add 1 minute'}
                className="w-7 h-7 rounded-full border border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8] flex items-center justify-center"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            role="timer"
            aria-label={preset.usesSpeakerTimer ? 'Current speaker countdown' : 'Unmoderated caucus countdown'}
            data-testid="chair-primary-timer-display"
            className={`font-mono text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums leading-none ${primaryStyle.text}`}
          >
            {formatTimerDisplay(primaryRemaining)}
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#ECE7F4] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${primaryStyle.bar}`}
              style={{ width: `${primaryProgress}%` }}
            />
          </div>
        </div>

        {/* Secondary Readout (Total Moderated Caucus Time) */}
        {preset.usesSpeakerTimer && preset.usesCaucusTimer && (
          <div className="rounded-[18px] bg-white border border-[#E1E5EC] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#514B6B]">
                Total Caucus Time
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => adjustCaucusDuration(-60)}
                  aria-label="Subtract 1 minute from caucus"
                  className="w-7 h-7 rounded-full border border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8] flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-semibold text-[#514B6B] tabular-nums px-1.5">
                  {formatTimerDisplay(caucusTotal)}
                </span>
                <button
                  type="button"
                  onClick={() => adjustCaucusDuration(60)}
                  aria-label="Add 1 minute to caucus"
                  className="w-7 h-7 rounded-full border border-[#D4CCE2] text-[#231F35] hover:bg-[#F3EEF8] flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              role="timer"
              aria-label="Total moderated caucus countdown"
              data-testid="chair-caucus-timer-display"
              className={`font-mono text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums leading-none ${caucusStyle.text}`}
            >
              {formatTimerDisplay(caucusRemaining)}
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#ECE7F4] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${caucusStyle.bar}`}
                style={{ width: `${caucusProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Controls & Speaker / Topic Inputs */}
      <div className="grid lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-6 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleRun}
            data-testid="chair-timer-toggle-btn"
            className={`cta-lift rounded-full px-6 py-2.5 text-sm font-semibold text-white inline-flex items-center gap-2 ${
              running ? 'bg-[#CE8452] hover:opacity-92' : 'bg-[#2D72D2] hover:bg-[#1E5BB8]'
            }`}
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>

          {preset.usesSpeakerTimer && (
            <button
              type="button"
              onClick={handleNextSpeaker}
              className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2.5 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-1.5"
            >
              <SkipForward className="w-4 h-4" />
              <span>Next speaker</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2.5 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((prev) => !prev)}
            aria-label={soundOn ? 'Mute timer chime' : 'Enable timer chime'}
            aria-pressed={soundOn}
            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
              soundOn
                ? 'bg-white border-[#4E937A]/50 text-[#2A604D]'
                : 'bg-white border-[#D4CCE2] text-[#7D7696]'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        <div className="lg:col-span-6 grid sm:grid-cols-2 gap-2.5">
          {preset.usesSpeakerTimer ? (
            presentCountries.length > 0 ? (
              <select
                aria-label="Current speaker country"
                value={currentSpeaker}
                onChange={(e) => setCurrentSpeaker(e.target.value)}
                className="rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              >
                {presentCountries.map((c) => (
                  <option key={c} value={c}>
                    Speaker: {c}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                aria-label="Current speaker country"
                value={currentSpeaker}
                onChange={(e) => setCurrentSpeaker(e.target.value)}
                placeholder="Speaking country…"
                className="rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
              />
            )
          ) : (
            <div className="hidden sm:block" />
          )}

          <input
            type="text"
            aria-label="Caucus topic or motion label"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={mode === 'unmoderated' ? 'Focus (e.g., Merge draft resolutions)' : 'Topic or motion note…'}
            className="rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[14.5px] text-[#231F35]"
          />
        </div>
      </div>

      {/* Quick-Action Motion Countdown & Speech Queue */}
      <div
        data-testid="chair-speech-queue"
        className="rounded-[18px] bg-white border border-[#E1E5EC] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#E6F0FA] text-[#2D72D2] flex items-center justify-center shrink-0">
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#231F35]">Speech Queue &amp; Motion Timer</h3>
              <p className="text-xs text-[#514B6B]">
                Launch a moderated caucus motion in one tap and track speaking slots right beside your queue.
              </p>
            </div>
          </div>

          {/* Live Inline Motion Countdown Pill */}
          <div
            data-testid="queue-motion-countdown"
            className="flex flex-wrap items-center gap-2 rounded-full bg-[#FAF7FC] border border-[#DDD6E8] px-3.5 py-1.5"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                mode === 'moderated' && running
                  ? 'bg-[#4E937A] motion-live-dot'
                  : mode === 'moderated' && caucusRemaining === 0
                  ? 'bg-[#D8729D]'
                  : 'bg-[#2D72D2]'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-[#4A4463]">
              {mode === 'moderated' ? 'Motion left' : `Preset ${activeMotion.shortLabel}`}
            </span>
            <span className="font-mono text-sm font-bold text-[#1D2230] tabular-nums">
              {formatTimerDisplay(mode === 'moderated' ? caucusRemaining : activeMotion.caucusSeconds)}
            </span>
            <span className="text-xs text-[#514B6B] tabular-nums">
              · {remainingMotionSlots} {remainingMotionSlots === 1 ? 'slot' : 'slots'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (mode === 'moderated' && running) {
                  setRunning(false);
                } else if (mode === 'moderated' && caucusRemaining > 0 && caucusRemaining < caucusTotal) {
                  setRunning(true);
                } else {
                  applyMotionPreset(activeMotion, true);
                }
              }}
              data-testid="queue-motion-quick-start"
              className={`ml-1 rounded-full px-3 py-1 text-xs font-bold text-white inline-flex items-center gap-1 transition-colors ${
                mode === 'moderated' && running
                  ? 'bg-[#CE8452] hover:opacity-90'
                  : 'bg-[#2D72D2] hover:bg-[#1E5BB8]'
              }`}
            >
              {mode === 'moderated' && running ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Zap className="w-3 h-3" />
                  <span>{mode === 'moderated' && caucusRemaining > 0 && caucusRemaining < caucusTotal ? 'Resume' : 'Start motion'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* One-tap moderated caucus motion presets */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick moderated caucus motions">
          {MODERATED_MOTION_PRESETS.map((motion) => {
            const selected = activeMotionId === motion.id && mode === 'moderated';
            const slots = calculateMotionSlots(motion.caucusSeconds, motion.speakerSeconds);
            return (
              <button
                key={motion.id}
                type="button"
                onClick={() => applyMotionPreset(motion, false)}
                data-testid={`motion-preset-${motion.id}`}
                aria-pressed={selected}
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                  selected
                    ? 'bg-[#2D72D2] border-[#2D72D2] text-white'
                    : 'bg-[#FAF7FC] border-[#D4CCE2] text-[#231F35] hover:bg-[#EAF2FC] hover:border-[#2D72D2]/50'
                }`}
              >
                <span>{motion.shortLabel}</span>
                <span className={selected ? 'text-white/80' : 'text-[#6A6385]'}>
                  {slots} spk
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional Audio Chime Notification when motion countdown hits 00:00 */}
        <div
          data-testid="motion-chime-controls"
          className="rounded-[12px] bg-[#FAF7FC] border border-[#E1E5EC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleToggleMotionChime}
              aria-pressed={motionChimeEnabled}
              data-testid="motion-chime-toggle"
              className={`rounded-full px-3 py-1 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                motionChimeEnabled && soundOn
                  ? 'bg-[#E7F4EE] border-[#4E937A]/50 text-[#2A604D]'
                  : 'bg-white border-[#D4CCE2] text-[#6A6385]'
              }`}
            >
              {motionChimeEnabled && soundOn ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              <span>{motionChimeEnabled && soundOn ? 'Chime at 00:00: On' : 'Chime at 00:00: Off'}</span>
            </button>
            {!soundOn && (
              <span className="text-[11px] text-[#882D54]">Master audio is muted</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {MOTION_CHIME_TONES.map((t) => {
              const active = motionChimeTone === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!motionChimeEnabled}
                  onClick={() => handleSelectMotionTone(t.id)}
                  aria-pressed={active}
                  title={t.description}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors disabled:opacity-45 ${
                    active
                      ? 'bg-[#231F35] border-[#231F35] text-white'
                      : 'bg-white border-[#D4CCE2] text-[#514B6B] hover:text-[#231F35]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => playGentleChime('caucus', motionChimeTone)}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold border border-[#2D72D2]/40 bg-white text-[#2D72D2] hover:bg-[#E6F0FA] transition-colors"
            >
              Test chime
            </button>
          </div>
        </div>

        {/* Mini progress strip while in moderated caucus */}
        {mode === 'moderated' && (
          <div className="space-y-1">
            <div className="w-full h-1.5 rounded-full bg-[#ECE7F4] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${caucusStyle.bar}`}
                style={{ width: `${caucusProgress}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#514B6B] tabular-nums">
              <span>Speaker: {formatTimerDisplay(speakerRemaining)} / {formatTimerDisplay(speakerTotal)}</span>
              <span>Caucus: {formatTimerDisplay(caucusRemaining)} / {formatTimerDisplay(caucusTotal)}</span>
            </div>
          </div>
        )}

        {/* Add speaker to queue */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            aria-label="Add country to speech queue"
            value={queueDraft}
            onChange={(e) => setQueueDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddToQueue(queueDraft);
              }
            }}
            placeholder="Add country to speaking queue…"
            list="chair-roster-suggestions"
            className="flex-1 rounded-[12px] border border-[#D4CCE2] bg-[#FAF7FC] px-3.5 py-2 text-sm text-[#231F35]"
          />
          {presentCountries.length > 0 && (
            <datalist id="chair-roster-suggestions">
              {presentCountries.map((country) => (
                <option key={country} value={country} />
              ))}
            </datalist>
          )}
          <button
            type="button"
            onClick={() => handleAddToQueue(queueDraft)}
            className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add to queue</span>
          </button>
          {speechQueue.length > 0 && (
            <button
              type="button"
              onClick={handleNextSpeaker}
              className="rounded-full bg-[#231F35] text-white px-4 py-2 text-sm font-semibold hover:opacity-90 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <SkipForward className="w-4 h-4" />
              <span>Call next</span>
            </button>
          )}
        </div>

        {/* Queued speakers list */}
        {speechQueue.length > 0 ? (
          <ul className="space-y-1.5" aria-label="Queued speakers">
            {speechQueue.map((country, idx) => (
              <li
                key={country}
                className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FAF7FC] border border-[#E1E5EC] px-3 py-2 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-[#E6F0FA] text-[#2D72D2] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-[#231F35] truncate">{country}</span>
                  {mode === 'moderated' && (
                    <span className="text-xs text-[#6A6385] tabular-nums shrink-0">
                      {formatTimerDisplay(speakerTotal)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveQueueItem(idx, -1)}
                    aria-label={`Move ${country} up`}
                    className="w-7 h-7 rounded-full border border-[#D4CCE2] bg-white text-[#514B6B] hover:text-[#231F35] disabled:opacity-35 flex items-center justify-center"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === speechQueue.length - 1}
                    onClick={() => handleMoveQueueItem(idx, 1)}
                    aria-label={`Move ${country} down`}
                    className="w-7 h-7 rounded-full border border-[#D4CCE2] bg-white text-[#514B6B] hover:text-[#231F35] disabled:opacity-35 flex items-center justify-center"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveQueueItem(country)}
                    aria-label={`Remove ${country} from queue`}
                    className="w-7 h-7 rounded-full border border-[#D4CCE2] bg-white text-[#514B6B] hover:text-[#9D2E5D] flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#6A6385]">
            Queue is empty—add delegations above to line up speakers for your moderated caucus or GSL.
          </p>
        )}
      </div>

      {/* Chair Speech Preset Templates */}
      <div
        data-testid="chair-speech-templates"
        className="rounded-[18px] bg-white border border-[#E1E5EC] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#FCEBF2] text-[#9D2E5D] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#231F35]">Speech Preset Templates</h3>
              <p className="text-xs text-[#514B6B]">
                Ready-to-read dais scripts paired with matching countdown timings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowTemplates((prev) => !prev)}
            aria-expanded={showTemplates}
            className="rounded-full border border-[#D4CCE2] bg-[#FAF7FC] px-3.5 py-1.5 text-xs font-semibold text-[#231F35] hover:bg-[#EAF2FC] whitespace-nowrap"
          >
            {showTemplates ? 'Hide templates' : `Browse ${chairTemplates.length} presets`}
          </button>
        </div>

        {showTemplates && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {chairTemplates.map((tpl) => {
                const active = selectedTemplate.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#231F35] border-[#231F35] text-white'
                        : 'bg-[#FAF7FC] border-[#D4CCE2] text-[#231F35] hover:bg-[#EAF2FC]'
                    }`}
                  >
                    {tpl.title} · {formatTimerDisplay(tpl.durationSeconds)}
                  </button>
                );
              })}
            </div>

            <div className="rounded-[14px] bg-[#FAF7FC] border border-[#DDD6E8] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#231F35]">{selectedTemplate.title}</h4>
                  <p className="text-xs text-[#514B6B]">{selectedTemplate.summary}</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#2D72D2] tabular-nums">
                  {formatTimerDisplay(selectedTemplate.durationSeconds)}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#231F35] bg-white rounded-[10px] border border-[#E1E5EC] p-3">
                {selectedTemplate.script}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApplySpeechTemplate(selectedTemplate)}
                  className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white px-4 py-1.5 text-xs font-semibold"
                >
                  Load timing into timer
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyTemplate(selectedTemplate)}
                  className="rounded-full border border-[#D4CCE2] bg-white text-[#231F35] hover:bg-[#F3EEF8] px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {copiedTemplateId === selectedTemplate.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#4E937A]" />
                      <span>Copied script</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy script</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Speech History & Motion Countdown Log with Pagination & PDF Export */}
      {(() => {
        const logSummary = summarizeChairSessionLog(sessionLog);
        const paginated = paginateItems(sessionLog, logPage, 6);
        return (
          <div
            data-testid="chair-session-log"
            className="rounded-[18px] bg-white border border-[#E1E5EC] p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[10px] bg-[#E7F4EE] text-[#2A604D] flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#231F35]">Speech &amp; Motion Log</h3>
                  <p className="text-xs text-[#514B6B] tabular-nums">
                    {logSummary.speechesCompleted} speeches · {logSummary.motionsStarted} motions started · {formatTimerDisplay(logSummary.totalTimedSeconds)} logged
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingLog}
                  onClick={handleExportLogPdf}
                  data-testid="export-chair-log-pdf-btn"
                  className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] disabled:opacity-50 text-white px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingLog ? 'Exporting…' : 'Export log PDF'}</span>
                </button>
                {sessionLog.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSessionLog}
                    className="rounded-full border border-[#D4CCE2] bg-[#FAF7FC] hover:bg-[#FCEBF2] hover:border-[#D8729D]/50 text-[#514B6B] hover:text-[#882D54] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear log</span>
                  </button>
                )}
              </div>
            </div>

            {sessionLog.length === 0 ? (
              <p className="text-xs text-[#6A6385] py-2">
                No entries yet. Start a speaker timer or launch a moderated caucus motion to record committee history for PDF export.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-[#E1E5EC]">
                  {paginated.pageItems.map((entry) => {
                    const timeStr = (() => {
                      const d = new Date(entry.timestampIso);
                      return Number.isNaN(d.getTime())
                        ? '--:--'
                        : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    })();
                    return (
                      <li
                        key={entry.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#231F35] flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[#2D72D2] tabular-nums">{timeStr}</span>
                            <span>{entry.detail}</span>
                            {entry.speaker && (
                              <span className="text-[#514B6B]">· {entry.speaker}</span>
                            )}
                          </div>
                          <div className="text-[#6A6385] tabular-nums mt-0.5">
                            {entry.mode.toUpperCase()} · {formatTimerDisplay(entry.durationSeconds)}
                            {entry.topic ? ` · ${entry.topic}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteLogEntry(entry.id)}
                          aria-label={`Delete log entry ${entry.detail}`}
                          className="p-1.5 rounded-lg text-[#7D7696] hover:text-[#9D2E5D] hover:bg-[#FCEBF2] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {paginated.totalPages > 1 && (
                  <div className="pt-2 border-t border-[#E1E5EC] flex items-center justify-between text-xs text-[#514B6B]">
                    <span className="tabular-nums">
                      Showing {paginated.startIndex + 1}–{paginated.endIndex} of {paginated.totalItems}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!paginated.hasPrev}
                        onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous log page"
                        className="rounded-full border border-[#D4CCE2] bg-white px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="tabular-nums font-semibold text-[#231F35] px-1">
                        {paginated.currentPage} / {paginated.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={!paginated.hasNext}
                        onClick={() => setLogPage((p) => p + 1)}
                        aria-label="Next log page"
                        className="rounded-full border border-[#D4CCE2] bg-white px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Live status notice & recent speakers */}
      {(statusNotice || recentSpeakers.length > 0) && (
        <div className="pt-3 border-t border-[#E1E5EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#514B6B]">
          {statusNotice ? (
            <span role="status" aria-live="polite" className="font-semibold text-[#882D54]">
              {statusNotice}
            </span>
          ) : (
            <span />
          )}
          {recentSpeakers.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-[#4A4463]">Recently spoke:</span>
              {recentSpeakers.map((country) => (
                <span
                  key={country}
                  className="px-2 py-0.5 rounded-full bg-white border border-[#E1E5EC] text-[#231F35] font-medium"
                >
                  {country}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

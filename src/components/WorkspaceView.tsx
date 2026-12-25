import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Search,
  Mic,
  MicOff,
  Send,
  CheckSquare,
  Square,
  FileText,
  Copy,
  Check,
  Loader2,
  UserPlus,
  Trash2,
  Download,
  BookOpen,
  Crown,
  Zap,
} from 'lucide-react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { CommitteeRosterPanel } from './CommitteeRosterPanel';
import { ChairSpeechTimer } from './ChairSpeechTimer';
import { ExportPdfModal } from './ExportPdfModal';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import {
  getSpeechPresetsForRole,
  formatTimerDisplay,
  isSpeechTimerVisible,
  searchMessagesByQuery,
  type ChatMessageItem,
  type MunRole,
  type RosterEntryItem,
  type RosterStatus,
  type WorkspaceDensity,
} from '../utils/munLogic';
import {
  buildConferenceBackupPayload,
  buildIdempotencyKey,
  createDuplicateSubmissionGuard,
  fetchWithTimeout,
  parseAndValidateBackup,
  type ConferenceBackupRecord,
} from '../utils/securityAndBackup';

const workspaceSubmitGuard = createDuplicateSubmissionGuard(1500);

export interface WorkspaceConference {
  id: string;
  ownerUid: string;
  memberUids: string[];
  name: string;
  role: MunRole;
  committeeName?: string;
  countryOrPerson?: string;
  delegateName?: string;
  ocPosition?: string;
  ocTeam?: string;
  countries?: string[];
  notes?: string;
  accentColor: string;
  density: WorkspaceDensity;
  displayName?: string;
  motto?: string;
  conferenceDate?: string;
}

interface TaskItem {
  id: string;
  title: string;
  notes: string;
  category: string;
  completed: boolean;
}

interface UploadedFileItem {
  id: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  summaryText: string;
}

interface WorkspaceViewProps {
  userUid: string | null;
  conferences: WorkspaceConference[];
  conferencesAttended: number;
  activeConferenceId: string | null;
  loadingConferences: boolean;
  onSelectConference: (id: string) => void;
  onStartNewConference: () => void;
  onRestoreConferences: (records: ConferenceBackupRecord[]) => Promise<number>;
  onOpenInvite: (conferenceId?: string) => void;
  isPremium?: boolean;
  onRequireUpgrade?: (featureName: string) => void;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

const ROLE_LABELS: Record<MunRole, string> = {
  delegate: 'Delegate',
  oc: 'OC Member',
  chair: 'Chair',
};

const QUICK_DOCS: Record<MunRole, Array<{ label: string; docType: string; prompt: string }>> = {
  delegate: [
    { label: 'Position Paper', docType: 'Position Paper', prompt: 'Write a complete, policy-grounded Position Paper for my assigned country and committee.' },
    { label: 'Working Paper', docType: 'Working Paper', prompt: 'Draft a structured Working Paper outline with key bloc proposals and realistic mechanisms.' },
    { label: 'Draft Resolution', docType: 'Draft Resolution', prompt: 'Generate a full Draft Resolution with preambulatory and operative clauses ready for committee.' },
    { label: 'Opening Speech', docType: 'Opening Speech', prompt: 'Write a sharp 60-second opening speech that sets my country stance clearly.' },
  ],
  oc: [
    { label: 'Venue Logistics Plan', docType: 'Logistics Checklist', prompt: 'Build a room-by-room Organizing Committee logistics checklist for conference morning.' },
    { label: 'Crisis Update', docType: 'Crisis Note', prompt: 'Draft a balanced, high-stakes crisis update ready for the backroom to release.' },
    { label: 'Delegate Handbook Note', docType: 'Handbook Guide', prompt: 'Write a friendly welcome and rules briefing for visiting delegates and advisors.' },
    { label: 'Staff Shift Brief', docType: 'Staff Brief', prompt: 'Create a clear shift handoff checklist for my OC team.' },
  ],
  chair: [
    { label: 'Reprimand Paper', docType: 'Reprimand Paper', prompt: 'Draft a fair, diplomatic reprimand paper template addressing a procedural or decorum breach.' },
    { label: 'Chair Briefing', docType: 'Chair Briefing', prompt: 'Write an opening dais briefing covering motion order, yield rules, and bloc etiquette.' },
    { label: 'Motion & Point Guide', docType: 'Procedural Guide', prompt: 'Summarize key points and motions for our committee countries in plain language.' },
    { label: 'Draft Resolution Review', docType: 'Chair Review', prompt: 'Give me a chair rubric to evaluate incoming working papers and draft resolutions.' },
  ],
};

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

export function WorkspaceView({
  userUid,
  conferences,
  conferencesAttended,
  activeConferenceId,
  loadingConferences,
  onSelectConference,
  onStartNewConference,
  onRestoreConferences,
  onOpenInvite,
  isPremium = false,
  onRequireUpgrade,
  onRequireAuth,
  onReturnHome,
}: WorkspaceViewProps) {
  const activeConf = useMemo(
    () => conferences.find((c) => c.id === activeConferenceId) ?? conferences[0] ?? null,
    [conferences, activeConferenceId]
  );

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [roster, setRoster] = useState<RosterEntryItem[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Chat & voice state
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [listeningTarget, setListeningTarget] = useState<'chat' | 'find' | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  // Find bar state
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');

  // Upload drawer state
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // OC task workspace state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState(isPremium ? 'Crisis Backroom' : 'Venue logistics');
  const [crisisMode, setCrisisMode] = useState(false);

  // PDF Export Modal state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportTargetDraft, setExportTargetDraft] = useState<ChatMessageItem | null>(null);

  // Speech Preset Templates drawer state
  const [speechPresetsOpen, setSpeechPresetsOpen] = useState(false);
  const [copiedPresetId, setCopiedPresetId] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  // Stop any open microphone recognition session and pending UI timers on unmount
  useEffect(() => {
    return () => {
      try {
        if (recognitionRef.current?.abort) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current?.stop();
        }
      } catch {
        // Ignore cleanup errors if recognition already stopped
      }
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!userUid || !activeConf) {
      setMessages([]);
      setTasks([]);
      setFiles([]);
      setRoster([]);
      return;
    }

    setLoadingRoom(true);
    setLoadingRoster(true);
    const msgPath = `conferences/${activeConf.id}/messages`;
    const msgQ = query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(100));
    const unsubMsg = onSnapshot(
      msgQ,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            sender: d.data().sender as 'user' | 'assistant',
            text: String(d.data().text || ''),
            docType: d.data().docType as string | undefined,
            verificationSummary: d.data().verificationSummary as string | undefined,
          }))
        );
        setLoadingRoom(false);
      },
      (err) => {
        setLoadingRoom(false);
        logFirestoreError(err, OperationType.LIST, msgPath);
        setChatError('Could not sync committee messages right now.');
      }
    );

    const taskPath = `conferences/${activeConf.id}/tasks`;
    const taskQ = query(collection(db, taskPath), orderBy('createdAt', 'asc'), limit(50));
    const unsubTask = onSnapshot(
      taskQ,
      (snap) => {
        setTasks(
          snap.docs.map((d) => ({
            id: d.id,
            title: String(d.data().title || ''),
            notes: String(d.data().notes || ''),
            category: String(d.data().category || 'Logistics'),
            completed: Boolean(d.data().completed),
          }))
        );
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, taskPath);
      }
    );

    const filePath = `conferences/${activeConf.id}/files`;
    const fileQ = query(collection(db, filePath), orderBy('createdAt', 'desc'), limit(30));
    const unsubFile = onSnapshot(
      fileQ,
      (snap) => {
        setFiles(
          snap.docs.map((d) => ({
            id: d.id,
            fileName: String(d.data().fileName || ''),
            fileType: String(d.data().fileType || ''),
            sizeBytes: Number(d.data().sizeBytes || 0),
            summaryText: String(d.data().summaryText || ''),
          }))
        );
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, filePath);
      }
    );

    const rosterPath = `conferences/${activeConf.id}/roster`;
    const rosterQ = query(collection(db, rosterPath), orderBy('country', 'asc'), limit(120));
    const unsubRoster = onSnapshot(
      rosterQ,
      (snap) => {
        setRoster(
          snap.docs.map((d) => {
            const rawStatus = String(d.data().status || 'Present');
            const status: RosterStatus =
              rawStatus === 'Present & Voting' || rawStatus === 'Absent' ? rawStatus : 'Present';
            return {
              id: d.id,
              country: String(d.data().country || ''),
              delegateName: d.data().delegateName ? String(d.data().delegateName) : undefined,
              bloc: d.data().bloc ? String(d.data().bloc) : undefined,
              status,
              notes: d.data().notes ? String(d.data().notes) : undefined,
            };
          })
        );
        setLoadingRoster(false);
      },
      (err) => {
        setLoadingRoster(false);
        logFirestoreError(err, OperationType.LIST, rosterPath);
      }
    );

    return () => {
      unsubMsg();
      unsubTask();
      unsubFile();
      unsubRoster();
    };
  }, [userUid, activeConf?.id]);

  const filteredMessages = useMemo(
    () => (findOpen && findQuery.trim() ? searchMessagesByQuery(messages, findQuery) : messages),
    [messages, findOpen, findQuery]
  );

  const assistantDrafts = useMemo(
    () => messages.filter((m) => m.sender === 'assistant'),
    [messages]
  );

  const openExportPdf = (draft: ChatMessageItem | null = null) => {
    setExportTargetDraft(draft);
    setExportModalOpen(true);
  };

  const toggleVoiceInput = (target: 'chat' | 'find') => {
    setVoiceError(null);
    if (listeningTarget === target) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore if recognition already ended
      }
      setListeningTarget(null);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Voice dictation is not supported in this browser—you can type directly here.');
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        if (target === 'chat') {
          setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          setFindQuery(transcript);
        }
      }
    };
    rec.onerror = () => {
      setListeningTarget(null);
      setVoiceError('Microphone permission was blocked or unavailable.');
    };
    rec.onend = () => setListeningTarget(null);

    recognitionRef.current = rec;
    setListeningTarget(target);
    try {
      rec.start();
    } catch {
      setListeningTarget(null);
      setVoiceError('Could not start voice dictation. Please try again.');
    }
  };

  const handleSendChat = async (customPrompt?: string, docType?: string) => {
    if (!userUid || !activeConf) {
      onRequireAuth();
      return;
    }
    const rawPrompt = (customPrompt ?? chatInput).trim();
    const isCrisisActive = isPremium && crisisMode;
    const textToSend = isCrisisActive
      ? `[CRISIS MODE ACTIVE] ${rawPrompt}`
      : rawPrompt;
    if (!rawPrompt || sending) return;
    if (!workspaceSubmitGuard.tryAcquire(`${activeConf.id}:${textToSend}`)) {
      setChatError('Please wait a moment before sending the same message again.');
      return;
    }

    setChatError(null);
    if (!customPrompt) setChatInput('');
    setSending(true);

    const msgPath = `conferences/${activeConf.id}/messages`;
    try {
      await addDoc(collection(db, msgPath), {
        authorUid: userUid,
        sender: 'user',
        text: textToSend,
        ...(docType ? { docType } : {}),
        createdAt: serverTimestamp(),
      });

      const filesSummary = files
        .slice(0, 6)
        .map((f) => `[${f.fileName}]: ${f.summaryText.slice(0, 1200)}`)
        .join('\n');

      const res = await fetchWithTimeout(
        '/api/ai/chat',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': buildIdempotencyKey('chat'),
          },
          body: JSON.stringify({
            role: activeConf.role,
            message: textToSend,
            docType,
            conference: {
              ...activeConf,
              roster: roster.slice(0, 60).map((r) => ({
                country: r.country,
                status: r.status,
                bloc: r.bloc,
              })),
            },
            history: messages.slice(-6),
            filesSummary,
          }),
        },
        45_000
      );

      const data = (await res.json().catch(() => ({}))) as { reply?: string; verificationSummary?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Could not reach the assistant right now.');
      }

      await addDoc(collection(db, msgPath), {
        authorUid: userUid,
        sender: 'assistant',
        text: data.reply,
        ...(docType ? { docType } : {}),
        verificationSummary: data.verificationSummary || 'Checked via Gemini Flash',
        createdAt: serverTimestamp(),
      });

      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userUid || !activeConf) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadStatus('Files must be 10 MB or smaller.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploadingFile(true);
    setUploadStatus(null);
    try {
      const isTextLike =
        file.type.startsWith('text/') ||
        file.name.endsWith('.csv') ||
        file.name.endsWith('.txt') ||
        file.name.endsWith('.md');

      let payload: Record<string, unknown> = {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
      };

      if (isTextLike) {
        payload.textContent = await file.text();
      } else {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        payload.base64Data = btoa(binary);
      }

      const res = await fetchWithTimeout(
        '/api/files/extract',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        45_000
      );
      const data = (await res.json().catch(() => ({}))) as { summaryText?: string; error?: string };
      if (!res.ok && data.error) {
        throw new Error(data.error);
      }

      const filePath = `conferences/${activeConf.id}/files`;
      await addDoc(collection(db, filePath), {
        authorUid: userUid,
        fileName: file.name.slice(0, 180),
        fileType: (file.type || file.name.split('.').pop() || 'file').slice(0, 80),
        sizeBytes: file.size,
        summaryText: (data.summaryText || `Uploaded ${file.name}`).slice(0, 24000),
        createdAt: serverTimestamp(),
      });

      setUploadStatus(`Added "${file.name}" to your conference context.`);
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !activeConf || !newTaskTitle.trim()) return;
    const taskPath = `conferences/${activeConf.id}/tasks`;
    try {
      await addDoc(collection(db, taskPath), {
        authorUid: userUid,
        title: newTaskTitle.trim().slice(0, 120),
        notes: newTaskNotes.trim().slice(0, 2000),
        category: newTaskCategory,
        completed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewTaskTitle('');
      setNewTaskNotes('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, taskPath);
      setChatError('Could not add that task right now.');
    }
  };

  const handleToggleTask = async (task: TaskItem) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/tasks/${task.id}`;
    try {
      await updateDoc(doc(db, `conferences/${activeConf.id}/tasks`, task.id), {
        completed: !task.completed,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, path);
      setChatError('Could not update that task right now.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/tasks/${taskId}`;
    try {
      await deleteDoc(doc(db, `conferences/${activeConf.id}/tasks`, taskId));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, path);
      setChatError('Could not delete that task right now.');
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/files/${fileId}`;
    try {
      await deleteDoc(doc(db, `conferences/${activeConf.id}/files`, fileId));
      setUploadStatus('Removed file from conference context.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, path);
      setUploadStatus('Could not remove that file right now.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/messages/${messageId}`;
    try {
      await deleteDoc(doc(db, `conferences/${activeConf.id}/messages`, messageId));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, path);
      setChatError('Could not delete that message right now.');
    }
  };

  const handleDeleteConference = async (conf: WorkspaceConference) => {
    if (!userUid || conf.ownerUid !== userUid) {
      setChatError('Only the conference owner can delete this workspace.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'conferences', conf.id));
      const remaining = conferences.filter((c) => c.id !== conf.id);
      if (remaining.length > 0) {
        onSelectConference(remaining[0].id);
      }
      setBackupStatus(`Deleted "${conf.name}".`);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `conferences/${conf.id}`);
      setChatError('Could not delete that conference right now.');
    }
  };

  const handleExportBackup = () => {
    try {
      const payload = buildConferenceBackupPayload(
        conferences.map((c) => ({
          name: c.name,
          role: c.role,
          committeeName: c.committeeName,
          countryOrPerson: c.countryOrPerson,
          delegateName: c.delegateName,
          ocPosition: c.ocPosition,
          ocTeam: c.ocTeam,
          countries: c.countries,
          notes: c.notes,
          accentColor: c.accentColor,
          density: c.density,
          displayName: c.displayName,
          motto: c.motto,
          conferenceDate: c.conferenceDate,
        }))
      );
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `debatably-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBackupStatus(`Downloaded JSON backup (${payload.conferences.length} conferences).`);
    } catch {
      setBackupStatus('Could not export backup file right now.');
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoringBackup(true);
    setBackupStatus(null);
    try {
      const raw = await file.text();
      const validated = parseAndValidateBackup(raw);
      if (!validated.ok) {
        setBackupStatus(validated.error);
        return;
      }
      const restoredCount = await onRestoreConferences(validated.data.conferences);
      setBackupStatus(`Restored ${restoredCount} conference${restoredCount === 1 ? '' : 's'} from backup.`);
    } catch {
      setBackupStatus('Could not restore that backup file. Please try again.');
    } finally {
      setRestoringBackup(false);
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const syncConferenceCountries = async (countryNames: string[]) => {
    if (!activeConf || activeConf.role !== 'chair') return;
    const path = `conferences/${activeConf.id}`;
    try {
      await updateDoc(doc(db, 'conferences', activeConf.id), {
        countries: countryNames.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleAddRosterEntry = async (input: {
    country: string;
    delegateName?: string;
    bloc?: string;
    status: RosterStatus;
  }) => {
    if (!userUid || !activeConf) return;
    const rosterPath = `conferences/${activeConf.id}/roster`;
    try {
      await addDoc(collection(db, rosterPath), {
        authorUid: userUid,
        country: input.country.trim().slice(0, 120),
        ...(input.delegateName ? { delegateName: input.delegateName.trim().slice(0, 100) } : {}),
        ...(input.bloc ? { bloc: input.bloc.trim().slice(0, 80) } : {}),
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await syncConferenceCountries([...roster.map((r) => r.country), input.country.trim()]);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, rosterPath);
      setChatError('Could not add that roster entry right now.');
    }
  };

  const handleUpdateRosterEntry = async (
    id: string,
    updates: Partial<Pick<RosterEntryItem, 'country' | 'delegateName' | 'bloc' | 'status'>>
  ) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/roster/${id}`;
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.country !== undefined) payload.country = updates.country.trim().slice(0, 120);
    if (updates.delegateName !== undefined) payload.delegateName = updates.delegateName.trim().slice(0, 100);
    if (updates.bloc !== undefined) payload.bloc = updates.bloc.trim().slice(0, 80);
    if (updates.status !== undefined) payload.status = updates.status;

    try {
      await updateDoc(doc(db, `conferences/${activeConf.id}/roster`, id), payload);
      if (updates.country !== undefined) {
        const nextCountries = roster.map((r) => (r.id === id ? updates.country!.trim() : r.country));
        await syncConferenceCountries(nextCountries);
      }
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, path);
      setChatError('Could not update that roster entry right now.');
    }
  };

  const handleDeleteRosterEntry = async (id: string) => {
    if (!activeConf) return;
    const path = `conferences/${activeConf.id}/roster/${id}`;
    try {
      await deleteDoc(doc(db, `conferences/${activeConf.id}/roster`, id));
      await syncConferenceCountries(roster.filter((r) => r.id !== id).map((r) => r.country));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, path);
      setChatError('Could not remove that roster entry right now.');
    }
  };

  const handleImportRosterCountries = async (
    items: Array<{ country: string; delegateName?: string; bloc?: string; status: RosterStatus }>
  ) => {
    if (!userUid || !activeConf || items.length === 0) return;
    const rosterPath = `conferences/${activeConf.id}/roster`;
    try {
      const batchSlice = items.slice(0, 50);
      await Promise.all(
        batchSlice.map((item) =>
          addDoc(collection(db, rosterPath), {
            authorUid: userUid,
            country: item.country.trim().slice(0, 120),
            ...(item.delegateName ? { delegateName: item.delegateName.trim().slice(0, 100) } : {}),
            ...(item.bloc ? { bloc: item.bloc.trim().slice(0, 80) } : {}),
            status: item.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );
      const mergedCountries = Array.from(
        new Set([...roster.map((r) => r.country), ...batchSlice.map((i) => i.country.trim())])
      );
      await syncConferenceCountries(mergedCountries);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, rosterPath);
      setChatError('Could not import countries right now.');
    }
  };

  if (!userUid) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        {onReturnHome && <ReturnToHomeArrow onClick={onReturnHome} />}
        <div className="rounded-[20px] bg-white/90 border border-[#181622]/15 p-8 sm:p-12 text-center space-y-4">
          <h1 className="debatably-wordmark text-[2.75rem] sm:text-[3.6rem] text-[#111018] leading-tight">
            Your conference workspace
          </h1>
          <p className="text-[17px] text-[#3B3552] max-w-xl mx-auto">
            Sign in with Google or email to create conferences, upload background guides, and draft documents with your role assistant.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onRequireAuth}
              className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-7 py-3 text-[16px] hover:bg-[#1E5BB8]"
            >
              Sign in to open Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-6 space-y-4">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar */}
        <aside className="lg:col-span-3 rounded-[20px] bg-white/90 border border-[#181622]/14 p-5 space-y-5">
          <button
            type="button"
            onClick={onStartNewConference}
            className="cta-lift w-full rounded-full bg-[#2D72D2] text-white font-semibold py-3 px-4 text-[16px] hover:bg-[#1E5BB8] flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-5 h-5" />
            <span>New Conference</span>
          </button>

          {/* Conferences attended counter */}
          <div className="rounded-[16px] bg-white border border-[#E1E5EC] p-4 flex items-center justify-between">
            <span className="text-[15px] font-medium text-[#514B6B]">Conferences attended</span>
            <span className="text-2xl font-bold text-[#231F35] tabular-nums" data-testid="conferences-attended-count">
              {conferencesAttended}
            </span>
          </div>

          {/* Conference list */}
          <div>
            <h2 className="text-sm font-semibold text-[#514B6B] mb-2.5">Your conferences</h2>
            {loadingConferences ? (
              <div className="space-y-2" aria-label="Loading conferences">
                <div className="h-14 rounded-[14px] bg-[#E1E5EC] animate-pulse" />
                <div className="h-14 rounded-[14px] bg-[#E1E5EC] animate-pulse" />
              </div>
            ) : conferences.length === 0 ? (
              <p className="text-sm text-[#514B6B] bg-white rounded-[14px] border border-[#E1E5EC] p-4">
                No conferences saved yet. Click “+ New Conference” above to set up your first room.
              </p>
            ) : (
              <ul className="space-y-2">
                {conferences.map((conf, idx) => {
                  const selected = activeConf?.id === conf.id;
                  return (
                    <li
                      key={conf.id}
                      style={{ animationDelay: `${Math.min(idx, 8) * 50}ms` }}
                      className="conference-card-enter"
                    >
                      <button
                        type="button"
                        data-selected={selected ? 'true' : 'false'}
                        onClick={() => onSelectConference(conf.id)}
                        className={`group conference-card-interactive w-full text-left rounded-[14px] p-3.5 border ${
                          selected
                            ? 'bg-white border-[#2D72D2] ring-2 ring-[#2D72D2]/15'
                            : 'bg-white/75 border-[#E1E5EC] hover:bg-white hover:border-[#2D72D2]/45'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="conference-card-accent"
                          style={{ backgroundColor: conf.accentColor }}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[16px] text-[#231F35] truncate">{conf.name}</span>
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform duration-200 ${
                              selected ? 'scale-125' : 'group-hover:scale-125'
                            }`}
                            style={{ backgroundColor: conf.accentColor }}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="mt-1 text-sm text-[#514B6B] flex items-center gap-1.5">
                          <span>{ROLE_LABELS[conf.role]}</span>
                          {conf.conferenceDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{conf.conferenceDate}</span>
                            </>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Add context: upload files toggle */}
          <div className="pt-2 border-t border-[#E1E5EC] space-y-2">
            <button
              type="button"
              disabled={!activeConf}
              onClick={() => setUploadPanelOpen((prev) => !prev)}
              aria-expanded={uploadPanelOpen}
              className="w-full rounded-full border border-[#D4CCE2] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#231F35] hover:bg-[#F3EEF8] disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Add context: upload files</span>
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={conferences.length === 0}
                onClick={handleExportBackup}
                data-testid="workspace-backup-export-btn"
                className="rounded-full border border-[#D4CCE2] bg-white px-3 py-1.5 text-xs font-semibold text-[#231F35] hover:bg-[#F3EEF8] disabled:opacity-45 whitespace-nowrap"
              >
                Backup JSON
              </button>
              <label className="cursor-pointer rounded-full border border-[#D4CCE2] bg-white px-3 py-1.5 text-xs font-semibold text-[#231F35] hover:bg-[#F3EEF8] text-center whitespace-nowrap">
                <span>{restoringBackup ? 'Restoring…' : 'Restore JSON'}</span>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreBackupFile}
                  className="sr-only"
                />
              </label>
            </div>
            {backupStatus && (
              <p role="status" className="text-[11px] font-medium text-[#2D72D2] px-1">
                {backupStatus}
              </p>
            )}
          </div>
        </aside>

        {/* Main Workspace Panel */}
        <section className="lg:col-span-9 space-y-6">
          {!activeConf ? (
            <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-10 sm:p-14 text-center space-y-4">
              <h1 className="text-3xl font-bold text-[#231F35]">Pick your seat for your next MUN</h1>
              <p className="text-[17px] text-[#514B6B] max-w-lg mx-auto">
                Start a conference workspace to unlock your role-specific assistant, context uploads, and committee room tools.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartNewConference}
                  className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-7 py-3 text-[16px] hover:bg-[#1E5BB8]"
                >
                  Create your first conference
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Committee Room Header */}
              <div
                className={`rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] ${
                  activeConf.density === 'compact' ? 'p-5' : 'p-6 sm:p-7'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: activeConf.accentColor }}>
                      <span>{ROLE_LABELS[activeConf.role]} Workspace</span>
                      {activeConf.committeeName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeConf.committeeName}</span>
                        </>
                      )}
                      {activeConf.countryOrPerson && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeConf.countryOrPerson}</span>
                        </>
                      )}
                      {activeConf.ocPosition && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {activeConf.ocPosition} ({activeConf.ocTeam})
                          </span>
                        </>
                      )}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#231F35] mt-1">{activeConf.name}</h1>
                    {activeConf.motto && <p className="text-[15px] text-[#514B6B] mt-1">“{activeConf.motto}”</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openExportPdf(null)}
                      data-testid="workspace-export-pdf-btn"
                      className="rounded-full bg-[#2D72D2] text-white px-4 py-2 text-[15px] font-semibold hover:bg-[#1E5BB8] inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFindOpen((prev) => !prev)}
                      aria-expanded={findOpen}
                      className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-[15px] font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Search className="w-4 h-4" />
                      <span>Find</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInvite(activeConf.id)}
                      className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-[15px] font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {activeConf.role === 'oc' || activeConf.role === 'chair'
                          ? 'Invite co-members'
                          : 'Invite'}
                      </span>
                    </button>
                    {activeConf.ownerUid === userUid && (
                      <button
                        type="button"
                        onClick={() => handleDeleteConference(activeConf)}
                        aria-label={`Delete conference ${activeConf.name}`}
                        className="rounded-full border border-[#D8729D]/45 bg-white px-3.5 py-2 text-[14px] font-semibold text-[#882D54] hover:bg-[#FCEBF2] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Upload Context Drawer */}
                {uploadPanelOpen && (
                  <div className="mt-5 pt-5 border-t border-[#E1E5EC]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-[#231F35]">Conference context files</h2>
                        <p className="text-sm text-[#514B6B]">
                          Upload Word (.doc/.docx), PDF, Excel/CSV, voice notes, or images (JPG/PNG). Your assistant reads them automatically.
                        </p>
                      </div>
                      <label className="cta-lift cursor-pointer rounded-full bg-[#231F35] text-white px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start">
                        {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        <span>{uploadingFile ? 'Processing…' : 'Choose file'}</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,image/*,audio/*"
                          onChange={handleFileUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {uploadStatus && <p className="mt-2 text-sm font-medium text-[#2D72D2]">{uploadStatus}</p>}
                    {files.length > 0 && (
                      <ul className="mt-4 grid sm:grid-cols-2 gap-2.5">
                        {files.map((f) => (
                          <li
                            key={f.id}
                            className="rounded-[12px] bg-white border border-[#E1E5EC] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-4 h-4 text-[#2D72D2] shrink-0" />
                              <span className="text-sm font-medium text-[#231F35] truncate">{f.fileName}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs text-[#514B6B] tabular-nums">
                                {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteFile(f.id)}
                                aria-label={`Delete file ${f.fileName}`}
                                className="p-1 rounded-md text-[#7D7696] hover:text-[#9D2E5D] hover:bg-[#FCEBF2]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Chair-Only Speech Timer */}
              {isSpeechTimerVisible(activeConf.role) && (
                <ChairSpeechTimer
                  roster={roster}
                  committeeName={activeConf.committeeName}
                  conferenceName={activeConf.name}
                  conferenceId={activeConf.id}
                  density={activeConf.density}
                />
              )}

              {/* Committee Roster (Chairs, OC Members, and Delegates) */}
              <CommitteeRosterPanel
                role={activeConf.role}
                committeeName={activeConf.committeeName || activeConf.ocTeam}
                myCountry={activeConf.countryOrPerson}
                myDelegateName={activeConf.delegateName}
                entries={roster}
                loading={loadingRoster}
                setupCountries={activeConf.role === 'chair' ? activeConf.countries || [] : []}
                density={activeConf.density}
                onAddEntry={handleAddRosterEntry}
                onUpdateEntry={handleUpdateRosterEntry}
                onDeleteEntry={handleDeleteRosterEntry}
                onImportCountries={handleImportRosterCountries}
              />

              {activeConf.role === 'oc' && (
                <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 space-y-4">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-bold text-[#231F35]">OC Task Workspaces</h2>
                          <p className="text-sm text-[#514B6B]">
                            Break work into mini-rooms (Crisis Backroom, Venue Logistics) and check tasks off when closed.
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-[#514B6B] tabular-nums">
                          {tasks.filter((t) => t.completed).length} / {tasks.length} closed
                        </span>
                      </div>

                      <form onSubmit={handleAddTask} className="grid sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          aria-label="New task workspace title"
                          value={newTaskTitle}
                          onChange={(e) => setNewTaskTitle(e.target.value)}
                          placeholder="Task title (e.g., Crisis Backroom props)"
                          className="sm:col-span-4 rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[15px]"
                        />
                        <input
                          type="text"
                          aria-label="Task notes"
                          value={newTaskNotes}
                          onChange={(e) => setNewTaskNotes(e.target.value)}
                          placeholder="Notes or owner info…"
                          className="sm:col-span-4 rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2 text-[15px]"
                        />
                        <select
                          aria-label="Task workspace category"
                          value={newTaskCategory}
                          onChange={(e) => {
                            if (e.target.value === 'Crisis Backroom' && !isPremium) {
                              onRequireUpgrade?.('Crisis Mode & Backroom Tools');
                              return;
                            }
                            setNewTaskCategory(e.target.value);
                          }}
                          className="sm:col-span-2 rounded-[12px] border border-[#D4CCE2] bg-white px-3 py-2 text-[15px]"
                        >
                          <option value="Venue logistics">Venue logistics</option>
                          <option value="Delegate Affairs">Delegate Affairs</option>
                          <option value="Dais Prep">Dais Prep</option>
                          <option value="Crisis Backroom">
                            {isPremium ? 'Crisis Backroom' : 'Crisis Backroom (Premium)'}
                          </option>
                        </select>
                        <button
                          type="submit"
                          className="sm:col-span-2 rounded-full bg-[#231F35] text-white px-4 py-2 text-sm font-semibold hover:bg-[#36304F] whitespace-nowrap"
                        >
                          Add task
                        </button>
                      </form>

                      {tasks.length === 0 ? (
                        <p className="text-sm text-[#514B6B]">No OC tasks added yet. Create your first task workspace above.</p>
                      ) : (
                        <ul className="space-y-2">
                          {tasks.map((task) => (
                            <li
                              key={task.id}
                              className="rounded-[14px] bg-white border border-[#E1E5EC] p-3.5 flex items-start justify-between gap-3"
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleTask(task)}
                                aria-label={task.completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
                                className="flex items-start gap-3 text-left flex-1"
                              >
                                {task.completed ? (
                                  <CheckSquare className="w-5 h-5 text-[#2D72D2] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-5 h-5 text-[#514B6B] shrink-0 mt-0.5" />
                                )}
                                <div>
                                  <div
                                    className={`font-semibold text-[16px] ${
                                      task.completed ? 'line-through text-[#64748B]' : 'text-[#231F35]'
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                  <div className="text-sm text-[#514B6B]">
                                    <span>{task.category}</span>
                                    {task.notes && (
                                      <>
                                        <span aria-hidden="true"> · </span>
                                        <span>{task.notes}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                aria-label={`Delete task ${task.title}`}
                                className="p-1.5 text-[#514B6B] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                </div>
              )}

              {/* Find Bar */}
              {findOpen && (
                <div className="rounded-[16px] bg-white border border-[#2D72D2] p-3.5 flex items-center gap-3">
                  <Search className="w-5 h-5 text-[#2D72D2] shrink-0" />
                  <input
                    type="text"
                    aria-label="Find in chat by word, sentence, or context"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder="Find by word, sentence, or document type…"
                    className="flex-1 text-[16px] text-[#231F35] bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => toggleVoiceInput('find')}
                    aria-label="Search chat by voice"
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 ${
                      listeningTarget === 'find'
                        ? 'bg-[#FEF2F2] text-[#B91C1C]'
                        : 'bg-[#FAF7FC] text-[#231F35] hover:bg-[#F3EEF8]'
                    }`}
                  >
                    {listeningTarget === 'find' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{listeningTarget === 'find' ? 'Stop' : 'Voice'}</span>
                  </button>
                  {findQuery && (
                    <button
                      type="button"
                      onClick={() => setFindQuery('')}
                      className="text-sm font-medium text-[#514B6B] hover:text-[#231F35]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {/* Role-Specific Chatbot */}
              <div className="rounded-[20px] bg-white border border-[#DDD6E8] overflow-hidden flex flex-col">
                <div className="bg-[#FAF7FC] border-b border-[#E1E5EC] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#231F35]">
                      {ROLE_LABELS[activeConf.role]} Assistant
                    </h2>
                    <p className="text-sm text-[#514B6B]">
                      Every generated draft is verified for clarity and MUN form before it appears.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={isPremium && crisisMode}
                      onClick={() => {
                        if (!isPremium) {
                          onRequireUpgrade?.('Crisis Mode & Backroom Tools');
                          return;
                        }
                        setCrisisMode((prev) => !prev);
                      }}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        isPremium && crisisMode
                          ? 'bg-[#882D54] border-[#882D54] text-white'
                          : 'border-[#D4CCE2] bg-white text-[#181622] hover:bg-[#111018] hover:text-white'
                      }`}
                    >
                      <Zap className={`w-3.5 h-3.5 ${isPremium && crisisMode ? 'text-[#FDE68A]' : 'text-[#E65B94]'}`} />
                      <span>{isPremium && crisisMode ? 'Crisis Mode On' : 'Crisis Mode'}</span>
                      {!isPremium && <Crown className="w-3 h-3 text-[#C98A1A]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeechPresetsOpen((prev) => !prev)}
                      aria-expanded={speechPresetsOpen}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        speechPresetsOpen
                          ? 'bg-[#231F35] border-[#231F35] text-white'
                          : 'border-[#2D72D2]/45 bg-[#EAF2FC] text-[#184488] hover:bg-[#E7E0F6]'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Speech presets</span>
                    </button>
                    {QUICK_DOCS[activeConf.role].map((q) => {
                      const isCrisisDoc = q.docType === 'Crisis Note';
                      const locked = isCrisisDoc && !isPremium;
                      return (
                        <button
                          key={q.label}
                          type="button"
                          disabled={sending}
                          onClick={() => {
                            if (locked) {
                              onRequireUpgrade?.('Crisis Mode & Backroom Tools');
                              return;
                            }
                            handleSendChat(q.prompt, q.docType);
                          }}
                          className="rounded-full border border-[#D4CCE2] bg-white px-3.5 py-1.5 text-sm font-medium text-[#231F35] hover:border-[#2D72D2] hover:text-[#2D72D2] disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1.5"
                        >
                          <span>{q.label}</span>
                          {locked && <Crown className="w-3 h-3 text-[#C98A1A]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Role-specific Speech Preset Templates Drawer */}
                {speechPresetsOpen && (
                  <div
                    data-testid="workspace-speech-presets"
                    className="bg-[#F7F4FC] border-b border-[#E1E5EC] px-6 py-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#231F35]">
                        {ROLE_LABELS[activeConf.role]} Speech Preset Templates
                      </p>
                      <button
                        type="button"
                        onClick={() => setSpeechPresetsOpen(false)}
                        className="text-xs font-semibold text-[#514B6B] hover:text-[#231F35]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {getSpeechPresetsForRole(activeConf.role).map((tpl) => (
                        <div
                          key={tpl.id}
                          className="rounded-[14px] bg-white border border-[#DDD6E8] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-bold text-[#231F35]">{tpl.title}</h3>
                              <span className="text-xs font-mono font-semibold text-[#2D72D2] tabular-nums shrink-0">
                                {formatTimerDisplay(tpl.durationSeconds)}
                              </span>
                            </div>
                            <p className="text-xs text-[#514B6B]">{tpl.summary}</p>
                            <p className="text-xs leading-relaxed text-[#344054] bg-[#FAF7FC] border border-[#E1E5EC] rounded-[10px] p-2.5">
                              {tpl.script}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={sending}
                              onClick={() => {
                                setSpeechPresetsOpen(false);
                                handleSendChat(tpl.assistantPrompt, tpl.title);
                              }}
                              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] disabled:opacity-50 text-white px-3.5 py-1.5 text-xs font-semibold"
                            >
                              Draft with assistant
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const clip = navigator.clipboard?.writeText(tpl.script);
                                  if (!clip) return;
                                  clip
                                    .then(() => {
                                      setCopiedPresetId(tpl.id);
                                      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
                                      copiedTimerRef.current = window.setTimeout(() => setCopiedPresetId(null), 1600);
                                    })
                                    .catch(() => {});
                                } catch {
                                  // Ignore clipboard errors in restricted sandboxes
                                }
                              }}
                              className="rounded-full border border-[#D4CCE2] bg-white hover:bg-[#F3EEF8] text-[#231F35] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              {copiedPresetId === tpl.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#4E937A]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Message history */}
                <div className="p-6 space-y-4 min-h-[320px] max-h-[520px] overflow-y-auto">
                  {loadingRoom ? (
                    <div className="space-y-3">
                      <div className="h-16 w-2/3 rounded-[16px] bg-[#FAF7FC] animate-pulse" />
                      <div className="h-24 w-3/4 rounded-[16px] bg-[#FAF7FC] animate-pulse" />
                    </div>
                  ) : filteredMessages.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <p className="text-[17px] font-semibold text-[#231F35]">
                        {findQuery ? 'No matching messages found.' : 'Ready when you are.'}
                      </p>
                      <p className="text-[15px] text-[#514B6B] max-w-md mx-auto">
                        {findQuery
                          ? 'Try a shorter keyword or clear the Find filter.'
                          : 'Pick one of the document shortcuts above, or type or dictate your question below.'}
                      </p>
                    </div>
                  ) : (
                    filteredMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-[18px] px-5 py-3.5 ${
                            msg.sender === 'user'
                              ? 'bg-[#231F35] text-white'
                              : 'bg-[#FAF7FC] border border-[#E1E5EC] text-[#231F35]'
                          }`}
                        >
                          {msg.docType && (
                            <div
                              className={`text-xs font-semibold mb-1.5 ${
                                msg.sender === 'user' ? 'text-[#C5DCF2]' : 'text-[#2D72D2]'
                              }`}
                            >
                              {msg.docType}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap text-[16px] leading-relaxed">{msg.text}</div>
                          {msg.sender === 'assistant' && (
                            <div className="mt-3 pt-2.5 border-t border-[#E1E5EC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#514B6B]">
                              <span>{msg.verificationSummary || 'Checked via Gemini Flash'}</span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openExportPdf(msg)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#2D72D2] hover:text-[#231F35]"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Export PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      const clip = navigator.clipboard?.writeText(msg.text);
                                      if (!clip) {
                                        setChatError('Clipboard access is blocked here—select and copy the draft manually.');
                                        return;
                                      }
                                      clip
                                        .then(() => {
                                          setCopiedId(msg.id);
                                          if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
                                          copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
                                        })
                                        .catch(() => {
                                          setChatError('Clipboard access is blocked here—select and copy the draft manually.');
                                        });
                                    } catch {
                                      setChatError('Clipboard access is blocked here—select and copy the draft manually.');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 font-medium text-[#231F35] hover:text-[#2D72D2]"
                                >
                                  {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                  <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  aria-label="Delete assistant message"
                                  className="inline-flex items-center gap-1 font-medium text-[#7D7696] hover:text-[#9D2E5D]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                          )}
                          {msg.sender === 'user' && (
                            <div className="mt-2 pt-1.5 border-t border-white/15 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                aria-label="Delete your message"
                                className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat error / voice error */}
                {(chatError || voiceError) && (
                  <div role="alert" className="mx-6 mb-3 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-sm text-[#991B1B]">
                    {chatError || voiceError}
                  </div>
                )}

                {/* Input bar: type, dictate by voice, or both */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="border-t border-[#E1E5EC] bg-[#FAF7FC] p-4 flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleVoiceInput('chat')}
                    aria-label={listeningTarget === 'chat' ? 'Stop voice dictation' : 'Dictate message by voice'}
                    className={`w-11 h-11 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      listeningTarget === 'chat'
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        : 'bg-white border-[#D4CCE2] text-[#231F35] hover:border-[#2D72D2]'
                    }`}
                  >
                    {listeningTarget === 'chat' ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                  <input
                    type="text"
                    aria-label="Message your conference assistant"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      listeningTarget === 'chat'
                        ? 'Listening… speak naturally'
                        : 'Type or dictate a question, clause, or document request…'
                    }
                    className="flex-1 rounded-full border border-[#D4CCE2] bg-white px-4 py-2.5 text-[16px] text-[#231F35]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !chatInput.trim()}
                    className="cta-lift rounded-full bg-[#2D72D2] text-white px-5 py-2.5 text-[16px] font-semibold hover:bg-[#1E5BB8] disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{sending ? 'Drafting…' : 'Send'}</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      {activeConf && (
        <ExportPdfModal
          isOpen={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          conferenceName={activeConf.name}
          committeeName={activeConf.committeeName || activeConf.ocTeam}
          role={activeConf.role}
          defaultDelegation={activeConf.countryOrPerson || activeConf.ocTeam || (activeConf.role === 'chair' ? 'Committee Dais' : '')}
          defaultPreparedBy={activeConf.delegateName || activeConf.displayName || ''}
          assistantDrafts={assistantDrafts}
          roster={roster}
          initialDraft={exportTargetDraft}
        />
      )}
    </div>
  );
}

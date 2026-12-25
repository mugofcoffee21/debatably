import { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Crown,
  Users,
  FolderKanban,
  FileText,
  MessageSquare,
  Check,
  X,
  Trash2,
  Loader2,
  Search,
  ChevronDown,
  ChevronRight,
  Trophy,
  MessageSquareHeart,
  Mail,
  BookOpen,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { ADMIN_EMAIL, type AccessPlan } from '../utils/tierAccess';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import { PremiumBadge } from './PremiumGate';

interface AdminConsoleViewProps {
  isAdmin: boolean;
  adminEmail: string | null;
  onReturnHome: () => void;
}

interface AdminUserRecord {
  uid: string;
  displayName: string;
  email: string;
  conferencesAttended: number;
}

interface EntitlementRecord {
  uid: string;
  email: string;
  plan: AccessPlan;
  grantedBy: string;
  note: string;
}

interface PremiumRequestRecord {
  id: string;
  requesterUid: string;
  requesterEmail: string;
  requesterName: string;
  note: string;
  status: 'pending' | 'approved' | 'declined';
}

interface AdminConferenceRecord {
  id: string;
  name: string;
  ownerUid: string;
  role: string;
  committeeName: string;
  memberCount: number;
}

interface ConfDetailBundle {
  messages: Array<{ id: string; sender: string; text: string; docType?: string }>;
  files: Array<{ id: string; fileName: string; fileType: string; sizeBytes: number; summaryText: string }>;
  tasks: Array<{ id: string; title: string; category: string; completed: boolean }>;
  roster: Array<{ id: string; country: string; delegateName?: string; status: string }>;
}

interface SimpleRecord {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  meta: string;
}

type AdminTab = 'access' | 'requests' | 'conferences' | 'portfolios' | 'community';

export function AdminConsoleView({ isAdmin, adminEmail, onReturnHome }: AdminConsoleViewProps) {
  const [tab, setTab] = useState<AdminTab>('access');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [entitlements, setEntitlements] = useState<Record<string, EntitlementRecord>>({});
  const [requests, setRequests] = useState<PremiumRequestRecord[]>([]);
  const [conferences, setConferences] = useState<AdminConferenceRecord[]>([]);
  const [portfolios, setPortfolios] = useState<SimpleRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<SimpleRecord[]>([]);
  const [invitations, setInvitations] = useState<SimpleRecord[]>([]);
  const [forumPosts, setForumPosts] = useState<SimpleRecord[]>([]);

  // Manual UID grant form
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Expanded conference details (messages, files, tasks, roster)
  const [expandedConfId, setExpandedConfId] = useState<string | null>(null);
  const [confDetails, setConfDetails] = useState<Record<string, ConfDetailBundle>>({});
  const [loadingConfId, setLoadingConfId] = useState<string | null>(null);

  const loadAllAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [
        usersSnap,
        entSnap,
        reqSnap,
        confSnap,
        portSnap,
        fbSnap,
        invSnap,
        postSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'userEntitlements'), limit(200))),
        getDocs(query(collection(db, 'premiumRequests'), limit(100))),
        getDocs(query(collection(db, 'conferences'), limit(100))),
        getDocs(query(collection(db, 'portfolioEntries'), limit(100))),
        getDocs(query(collection(db, 'feedback'), limit(100))),
        getDocs(query(collection(db, 'invitations'), limit(100))),
        getDocs(query(collection(db, 'forumPosts'), limit(100))),
      ]);

      setUsers(
        usersSnap.docs.map((d) => ({
          uid: d.id,
          displayName: String(d.data().displayName || 'Debater'),
          email: String(d.data().email || ''),
          conferencesAttended: Number(d.data().conferencesAttended || 0),
        }))
      );

      const entMap: Record<string, EntitlementRecord> = {};
      entSnap.docs.forEach((d) => {
        entMap[d.id] = {
          uid: d.id,
          email: String(d.data().email || ''),
          plan: d.data().plan === 'premium' ? 'premium' : 'free',
          grantedBy: String(d.data().grantedBy || ADMIN_EMAIL),
          note: String(d.data().note || ''),
        };
      });
      setEntitlements(entMap);

      setRequests(
        reqSnap.docs.map((d) => ({
          id: d.id,
          requesterUid: String(d.data().requesterUid || ''),
          requesterEmail: String(d.data().requesterEmail || ''),
          requesterName: String(d.data().requesterName || 'Debater'),
          note: String(d.data().note || ''),
          status:
            d.data().status === 'approved' || d.data().status === 'declined'
              ? d.data().status
              : 'pending',
        }))
      );

      setConferences(
        confSnap.docs.map((d) => ({
          id: d.id,
          name: String(d.data().name || 'Untitled Conference'),
          ownerUid: String(d.data().ownerUid || ''),
          role: String(d.data().role || 'delegate'),
          committeeName: String(d.data().committeeName || ''),
          memberCount: Array.isArray(d.data().memberUids) ? d.data().memberUids.length : 1,
        }))
      );

      setPortfolios(
        portSnap.docs.map((d) => ({
          id: d.id,
          title: String(d.data().title || 'Achievement'),
          subtitle: `${String(d.data().category || '')} · ${String(d.data().conferenceName || '')} (${String(d.data().dateIso || '')})`,
          body: String(d.data().summary || ''),
          meta: `Owner UID: ${String(d.data().ownerUid || '')}`,
        }))
      );

      setFeedbacks(
        fbSnap.docs.map((d) => ({
          id: d.id,
          title: String(d.data().subject || 'Feedback'),
          subtitle: `${String(d.data().authorName || '')} · ${String(d.data().category || '')} · ${String(d.data().rating || 0)}/5`,
          body: String(d.data().message || ''),
          meta: `Status: ${String(d.data().status || 'received')}`,
        }))
      );

      setInvitations(
        invSnap.docs.map((d) => ({
          id: d.id,
          title: `${String(d.data().inviteType || 'platform')} invite → ${String(d.data().recipientEmail || '')}`,
          subtitle: `Sent by ${String(d.data().senderName || '')}`,
          body: d.data().conferenceName ? `Conference: ${String(d.data().conferenceName)}` : 'Platform invitation',
          meta: `Code: ${String(d.data().inviteCode || '')} · ${String(d.data().status || 'sent')}`,
        }))
      );

      setForumPosts(
        postSnap.docs.map((d) => ({
          id: d.id,
          title: String(d.data().title || 'Post'),
          subtitle: `${String(d.data().topicTag || '')} · ${String(d.data().authorName || '')}`,
          body: String(d.data().body || '').slice(0, 240),
          meta: `Upvotes: ${Number(d.data().upvotes || 0)} · Comments: ${Number(d.data().commentCount || 0)}`,
        }))
      );
    } catch (err) {
      logFirestoreError(err, OperationType.LIST, 'admin/overview');
      setErrorMsg('Could not load all admin records. Confirm you are signed in as the verified admin email and that rules are deployed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAllAdminData();
  }, [isAdmin]);

  const setUserPlan = async (uid: string, email: string, plan: AccessPlan, note = '') => {
    setBusyId(uid);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await setDoc(doc(db, 'userEntitlements', uid), {
        uid,
        ...(email ? { email: email.slice(0, 200) } : {}),
        plan,
        grantedBy: adminEmail || ADMIN_EMAIL,
        ...(note.trim() ? { note: note.trim().slice(0, 400) } : {}),
        updatedAt: serverTimestamp(),
      });
      setEntitlements((prev) => ({
        ...prev,
        [uid]: {
          uid,
          email,
          plan,
          grantedBy: adminEmail || ADMIN_EMAIL,
          note: note.trim(),
        },
      }));
      setStatusMsg(
        plan === 'premium'
          ? `Granted Premium access to ${email || uid}.`
          : `Moved ${email || uid} back to Free tier.`
      );
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `userEntitlements/${uid}`);
      setErrorMsg('Could not update entitlement. Please verify your admin session.');
    } finally {
      setBusyId(null);
    }
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = manualUid.trim();
    if (!cleanUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      setErrorMsg('Enter a valid user UID (letters, numbers, underscores, or hyphens).');
      return;
    }
    await setUserPlan(cleanUid, manualEmail.trim(), 'premium', manualNote);
    setManualUid('');
    setManualEmail('');
    setManualNote('');
  };

  const handleRequestDecision = async (req: PremiumRequestRecord, decision: 'approved' | 'declined') => {
    setBusyId(req.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateDoc(doc(db, 'premiumRequests', req.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      if (decision === 'approved') {
        await setUserPlan(
          req.requesterUid,
          req.requesterEmail,
          'premium',
          `Approved from request ${req.id}`
        );
      } else {
        setStatusMsg(`Declined request from ${req.requesterName}.`);
      }
      setRequests((prev) =>
        prev.map((item) => (item.id === req.id ? { ...item, status: decision } : item))
      );
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `premiumRequests/${req.id}`);
      setErrorMsg('Could not process that request right now.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    setBusyId(id);
    try {
      await deleteDoc(doc(db, 'premiumRequests', id));
      setRequests((prev) => prev.filter((item) => item.id !== id));
      setStatusMsg('Deleted request.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `premiumRequests/${id}`);
      setErrorMsg('Could not delete request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleConference = async (confId: string) => {
    if (expandedConfId === confId) {
      setExpandedConfId(null);
      return;
    }
    setExpandedConfId(confId);
    if (confDetails[confId]) return;

    setLoadingConfId(confId);
    try {
      const [msgSnap, fileSnap, taskSnap, rosterSnap] = await Promise.all([
        getDocs(query(collection(db, `conferences/${confId}/messages`), limit(50))),
        getDocs(query(collection(db, `conferences/${confId}/files`), limit(30))),
        getDocs(query(collection(db, `conferences/${confId}/tasks`), limit(50))),
        getDocs(query(collection(db, `conferences/${confId}/roster`), limit(80))),
      ]);
      setConfDetails((prev) => ({
        ...prev,
        [confId]: {
          messages: msgSnap.docs.map((d) => ({
            id: d.id,
            sender: String(d.data().sender || 'user'),
            text: String(d.data().text || ''),
            docType: d.data().docType ? String(d.data().docType) : undefined,
          })),
          files: fileSnap.docs.map((d) => ({
            id: d.id,
            fileName: String(d.data().fileName || ''),
            fileType: String(d.data().fileType || ''),
            sizeBytes: Number(d.data().sizeBytes || 0),
            summaryText: String(d.data().summaryText || ''),
          })),
          tasks: taskSnap.docs.map((d) => ({
            id: d.id,
            title: String(d.data().title || ''),
            category: String(d.data().category || ''),
            completed: Boolean(d.data().completed),
          })),
          roster: rosterSnap.docs.map((d) => ({
            id: d.id,
            country: String(d.data().country || ''),
            delegateName: d.data().delegateName ? String(d.data().delegateName) : undefined,
            status: String(d.data().status || 'Present'),
          })),
        },
      }));
    } catch (err) {
      logFirestoreError(err, OperationType.LIST, `conferences/${confId}`);
      setErrorMsg('Could not load details for that conference.');
    } finally {
      setLoadingConfId(null);
    }
  };

  const handleDeleteForumPost = async (id: string) => {
    setBusyId(id);
    try {
      await deleteDoc(doc(db, 'forumPosts', id));
      setForumPosts((prev) => prev.filter((p) => p.id !== id));
      setStatusMsg('Deleted post from The Floor.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `forumPosts/${id}`);
      setErrorMsg('Could not delete post.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.displayName} ${u.email} ${u.uid}`.toLowerCase().includes(q)
    );
  }, [users, search]);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const premiumCount = Object.values(entitlements).filter((e) => e.plan === 'premium').length;

  if (!isAdmin) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-12 space-y-5">
        <ReturnToHomeArrow onClick={onReturnHome} />
        <div className="rounded-[22px] bg-white/95 border border-[#181622]/15 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#FCEBF2] text-[#882D54] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#111018]">Admin access only</h1>
          <p className="text-[15.5px] text-[#3B3552]">
            Sign in with the verified admin account (<span className="font-mono text-sm">{ADMIN_EMAIL}</span>) to open the Admin Console.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-7">
      <ReturnToHomeArrow onClick={onReturnHome} />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-2">
            <PremiumBadge label="Super Admin" />
            <span className="text-xs font-mono text-[#514B6B]">{adminEmail || ADMIN_EMAIL}</span>
          </div>
          <h1 className="debatably-wordmark text-[2.9rem] sm:text-[3.8rem] text-[#111018] leading-[1.04]">
            Admin Console
          </h1>
          <p className="mt-1 text-[16.5px] text-[#3B3552]">
            Full access to all conferences, uploaded files, messages, portfolios, feedback, and manual zero-billing Premium grants.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAllAdminData()}
          disabled={loading}
          className="rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white font-semibold px-5 py-2.5 text-sm inline-flex items-center gap-2 self-start"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Refresh data</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[18px] bg-white/95 border border-[#181622]/12 p-4">
          <div className="text-xs font-bold uppercase tracking-[0.07em] text-[#514B6B]">Total users</div>
          <div className="text-3xl font-bold text-[#111018] tabular-nums mt-1">{users.length}</div>
        </div>
        <div className="rounded-[18px] bg-white/95 border border-[#181622]/12 p-4">
          <div className="text-xs font-bold uppercase tracking-[0.07em] text-[#514B6B]">Premium grants</div>
          <div className="text-3xl font-bold text-[#2D72D2] tabular-nums mt-1">{premiumCount}</div>
        </div>
        <div className="rounded-[18px] bg-white/95 border border-[#181622]/12 p-4">
          <div className="text-xs font-bold uppercase tracking-[0.07em] text-[#514B6B]">Pending requests</div>
          <div className="text-3xl font-bold text-[#EC7F35] tabular-nums mt-1">{pendingCount}</div>
        </div>
        <div className="rounded-[18px] bg-white/95 border border-[#181622]/12 p-4">
          <div className="text-xs font-bold uppercase tracking-[0.07em] text-[#514B6B]">All conferences</div>
          <div className="text-3xl font-bold text-[#111018] tabular-nums mt-1">{conferences.length}</div>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-[14px] bg-[#E3F9F0] border border-[#2FA87C]/40 px-4 py-3 text-sm font-semibold text-[#174F3B]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-[14px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {(
          [
            { id: 'access', label: 'Users & Access', icon: Users },
            { id: 'requests', label: `Premium Requests (${pendingCount})`, icon: Crown },
            { id: 'conferences', label: `Conferences & Files (${conferences.length})`, icon: FolderKanban },
            { id: 'portfolios', label: `Portfolios (${portfolios.length})`, icon: Trophy },
            { id: 'community', label: 'Feedback, Invites & Posts', icon: MessageSquareHeart },
          ] as Array<{ id: AdminTab; label: string; icon: typeof Users }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-[#111018] text-white'
                  : 'bg-white border border-[#181622]/15 text-[#181622] hover:bg-[#FAF7FC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Users & Manual Premium Grants */}
      {tab === 'access' && (
        <div className="space-y-6">
          <form
            onSubmit={handleManualGrant}
            className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#111018]">Grant Premium manually by UID (no billing needed)</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={manualUid}
                onChange={(e) => setManualUid(e.target.value)}
                placeholder="User UID"
                className="rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2 text-sm"
              />
              <input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="User email (optional)"
                className="rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Note / payment ref (optional)"
                className="rounded-[12px] border border-[#181622]/20 bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-5 py-2 text-sm"
            >
              Grant Premium
            </button>
          </form>

          <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#111018]">All registered accounts</h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#514B6B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, or UID…"
                  className="w-full rounded-full border border-[#181622]/20 bg-white pl-9 pr-4 py-1.5 text-sm"
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <p className="text-sm text-[#514B6B]">No user records found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#181622]/12 text-[#514B6B]">
                      <th className="py-2 pr-4 font-semibold">User</th>
                      <th className="py-2 pr-4 font-semibold">UID</th>
                      <th className="py-2 pr-4 font-semibold">Confs</th>
                      <th className="py-2 pr-4 font-semibold">Plan</th>
                      <th className="py-2 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#181622]/8">
                    {filteredUsers.map((u) => {
                      const isRowAdmin = u.email.toLowerCase() === ADMIN_EMAIL;
                      const plan: AccessPlan = isRowAdmin
                        ? 'premium'
                        : entitlements[u.uid]?.plan === 'premium'
                          ? 'premium'
                          : 'free';
                      return (
                        <tr key={u.uid}>
                          <td className="py-3 pr-4">
                            <div className="font-semibold text-[#181622]">{u.displayName}</div>
                            <div className="text-xs text-[#514B6B]">{u.email || '—'}</div>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#514B6B]">{u.uid}</td>
                          <td className="py-3 pr-4 tabular-nums">{u.conferencesAttended}</td>
                          <td className="py-3 pr-4">
                            {isRowAdmin ? (
                              <PremiumBadge label="Admin" compact />
                            ) : plan === 'premium' ? (
                              <PremiumBadge label="Premium" compact />
                            ) : (
                              <span className="rounded-full bg-[#F1F0F6] text-[#3B3552] px-2.5 py-0.5 text-xs font-semibold">
                                Free
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            {isRowAdmin ? (
                              <span className="text-xs text-[#514B6B] font-medium">Always enabled</span>
                            ) : plan === 'premium' ? (
                              <button
                                type="button"
                                disabled={busyId === u.uid}
                                onClick={() => void setUserPlan(u.uid, u.email, 'free', 'Revoked by admin')}
                                className="rounded-full border border-[#D8729D]/50 bg-[#FCEBF2] text-[#882D54] px-3 py-1 text-xs font-semibold hover:bg-[#F8DAE7]"
                              >
                                Revoke to Free
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === u.uid}
                                onClick={() => void setUserPlan(u.uid, u.email, 'premium', 'Granted by admin')}
                                className="rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white px-3.5 py-1 text-xs font-semibold"
                              >
                                Grant Premium
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Premium Access Requests */}
      {tab === 'requests' && (
        <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-4">
          <h2 className="text-lg font-bold text-[#111018]">Premium access requests</h2>
          {requests.length === 0 ? (
            <p className="text-sm text-[#514B6B]">No requests submitted yet.</p>
          ) : (
            <ul className="space-y-3">
              {requests.map((req) => (
                <li
                  key={req.id}
                  className="rounded-[16px] bg-[#FAF7FC] border border-[#DDD6E8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#181622]">{req.requesterName}</span>
                      <span className="text-xs text-[#514B6B]">{req.requesterEmail}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          req.status === 'approved'
                            ? 'bg-[#E3F9F0] text-[#174F3B]'
                            : req.status === 'declined'
                              ? 'bg-[#FCEBF2] text-[#882D54]'
                              : 'bg-[#FFF0E3] text-[#9C4510]'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-[#514B6B]">UID: {req.requesterUid}</div>
                    {req.note && <p className="text-sm text-[#344054]">{req.note}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleRequestDecision(req, 'approved')}
                        className="rounded-full bg-[#2FA87C] hover:bg-[#238762] text-white px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Grant</span>
                      </button>
                    )}
                    {req.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleRequestDecision(req, 'declined')}
                        className="rounded-full border border-[#181622]/20 bg-white text-[#181622] px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleDeleteRequest(req.id)}
                      aria-label="Delete request"
                      className="rounded-full p-2 text-[#882D54] hover:bg-[#FCEBF2]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Tab 3: All Conferences, Messages, Uploaded Files, Tasks & Roster */}
      {tab === 'conferences' && (
        <div className="space-y-3">
          {conferences.length === 0 ? (
            <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-6 text-sm text-[#514B6B]">
              No conferences found.
            </div>
          ) : (
            conferences.map((conf) => {
              const isOpen = expandedConfId === conf.id;
              const bundle = confDetails[conf.id];
              return (
                <div
                  key={conf.id}
                  className="rounded-[18px] bg-white/95 border border-[#181622]/14 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleConference(conf.id)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7FC]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[16px] text-[#111018] truncate">{conf.name}</div>
                      <div className="text-xs text-[#514B6B] mt-0.5 flex flex-wrap gap-2">
                        <span className="capitalize">{conf.role}</span>
                        {conf.committeeName && <span>· {conf.committeeName}</span>}
                        <span>· {conf.memberCount} member(s)</span>
                        <span className="font-mono">· Owner: {conf.ownerUid}</span>
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-5 h-5 text-[#514B6B] shrink-0" />
                    ) : (
                      <ChevronRight className="w-5 h-5 text-[#514B6B] shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-2 border-t border-[#181622]/10 space-y-5 bg-[#FAF7FC]/60">
                      {loadingConfId === conf.id ? (
                        <div className="text-sm text-[#514B6B] inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Loading conference files, messages, tasks, and roster…</span>
                        </div>
                      ) : !bundle ? (
                        <p className="text-sm text-[#514B6B]">No details loaded.</p>
                      ) : (
                        <div className="grid lg:grid-cols-2 gap-4">
                          <div className="rounded-[14px] bg-white border border-[#DDD6E8] p-4 space-y-2">
                            <h3 className="text-sm font-bold text-[#181622] inline-flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-[#2D72D2]" />
                              <span>Uploaded Files ({bundle.files.length})</span>
                            </h3>
                            {bundle.files.length === 0 ? (
                              <p className="text-xs text-[#514B6B]">No files uploaded.</p>
                            ) : (
                              <ul className="space-y-2 text-xs">
                                {bundle.files.map((f) => (
                                  <li key={f.id} className="rounded-lg bg-[#FAF7FC] p-2.5 border border-[#E1E5EC]">
                                    <div className="font-semibold text-[#181622]">
                                      {f.fileName} ({Math.max(1, Math.round(f.sizeBytes / 1024))} KB)
                                    </div>
                                    <p className="text-[#514B6B] mt-1 line-clamp-3">{f.summaryText}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-[14px] bg-white border border-[#DDD6E8] p-4 space-y-2">
                            <h3 className="text-sm font-bold text-[#181622] inline-flex items-center gap-1.5">
                              <MessageSquare className="w-4 h-4 text-[#835FD6]" />
                              <span>Assistant Messages ({bundle.messages.length})</span>
                            </h3>
                            {bundle.messages.length === 0 ? (
                              <p className="text-xs text-[#514B6B]">No messages yet.</p>
                            ) : (
                              <ul className="space-y-2 text-xs max-h-60 overflow-y-auto">
                                {bundle.messages.map((m) => (
                                  <li key={m.id} className="rounded-lg bg-[#FAF7FC] p-2.5 border border-[#E1E5EC]">
                                    <span className="font-bold uppercase text-[10px] text-[#2D72D2]">{m.sender}</span>
                                    {m.docType && <span className="ml-2 text-[#514B6B]">({m.docType})</span>}
                                    <p className="text-[#181622] mt-1 whitespace-pre-wrap line-clamp-4">{m.text}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-[14px] bg-white border border-[#DDD6E8] p-4 space-y-2">
                            <h3 className="text-sm font-bold text-[#181622]">Tasks ({bundle.tasks.length})</h3>
                            {bundle.tasks.length === 0 ? (
                              <p className="text-xs text-[#514B6B]">No tasks.</p>
                            ) : (
                              <ul className="space-y-1 text-xs">
                                {bundle.tasks.map((t) => (
                                  <li key={t.id} className="text-[#181622]">
                                    {t.completed ? '☑' : '☐'} <span className="font-medium">{t.title}</span>{' '}
                                    <span className="text-[#514B6B]">({t.category})</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-[14px] bg-white border border-[#DDD6E8] p-4 space-y-2">
                            <h3 className="text-sm font-bold text-[#181622]">Roster ({bundle.roster.length})</h3>
                            {bundle.roster.length === 0 ? (
                              <p className="text-xs text-[#514B6B]">No roster entries.</p>
                            ) : (
                              <ul className="space-y-1 text-xs max-h-48 overflow-y-auto">
                                {bundle.roster.map((r) => (
                                  <li key={r.id} className="text-[#181622]">
                                    <span className="font-semibold">{r.country}</span>
                                    {r.delegateName ? ` · ${r.delegateName}` : ''} —{' '}
                                    <span className="text-[#514B6B]">{r.status}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 4: All Portfolios */}
      {tab === 'portfolios' && (
        <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-3">
          <h2 className="text-lg font-bold text-[#111018]">All user portfolio entries</h2>
          {portfolios.length === 0 ? (
            <p className="text-sm text-[#514B6B]">No portfolio entries found.</p>
          ) : (
            <ul className="grid md:grid-cols-2 gap-3">
              {portfolios.map((p) => (
                <li key={p.id} className="rounded-[14px] bg-[#FAF7FC] border border-[#DDD6E8] p-4 space-y-1">
                  <div className="font-bold text-[#181622]">{p.title}</div>
                  <div className="text-xs font-semibold text-[#2D72D2]">{p.subtitle}</div>
                  {p.body && <p className="text-sm text-[#344054]">{p.body}</p>}
                  <div className="text-[11px] font-mono text-[#514B6B]">{p.meta}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Tab 5: Feedback, Invitations & Forum Posts */}
      {tab === 'community' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#111018] inline-flex items-center gap-2">
              <MessageSquareHeart className="w-4 h-4 text-[#E65B94]" />
              <span>Feedback ({feedbacks.length})</span>
            </h2>
            {feedbacks.length === 0 ? (
              <p className="text-xs text-[#514B6B]">No feedback yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {feedbacks.map((f) => (
                  <li key={f.id} className="rounded-xl bg-[#FAF7FC] border border-[#DDD6E8] p-3 space-y-1">
                    <div className="font-bold text-[#181622]">{f.title}</div>
                    <div className="text-[#514B6B]">{f.subtitle}</div>
                    <p className="text-[#344054]">{f.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#111018] inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#2D72D2]" />
              <span>Invitations ({invitations.length})</span>
            </h2>
            {invitations.length === 0 ? (
              <p className="text-xs text-[#514B6B]">No invitations yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {invitations.map((i) => (
                  <li key={i.id} className="rounded-xl bg-[#FAF7FC] border border-[#DDD6E8] p-3 space-y-1">
                    <div className="font-bold text-[#181622]">{i.title}</div>
                    <div className="text-[#514B6B]">{i.subtitle}</div>
                    <div className="text-[#344054]">{i.body}</div>
                    <div className="font-mono text-[11px] text-[#514B6B]">{i.meta}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[20px] bg-white/95 border border-[#181622]/14 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#111018] inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2FA87C]" />
              <span>The Floor Posts ({forumPosts.length})</span>
            </h2>
            {forumPosts.length === 0 ? (
              <p className="text-xs text-[#514B6B]">No posts yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {forumPosts.map((p) => (
                  <li key={p.id} className="rounded-xl bg-[#FAF7FC] border border-[#DDD6E8] p-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-[#181622]">{p.title}</div>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void handleDeleteForumPost(p.id)}
                        aria-label={`Delete post ${p.title}`}
                        className="text-[#882D54] hover:opacity-75 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[#514B6B]">{p.subtitle}</div>
                    <p className="text-[#344054]">{p.body}</p>
                    <div className="text-[11px] text-[#514B6B]">{p.meta}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

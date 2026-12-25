import { useEffect, useRef, useState } from 'react';
import { Mail, Copy, Check, Loader2, UserPlus, AlertCircle, Trash2 } from 'lucide-react';
import { collection, query, where, limit, getDocs, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import type { WorkspaceConference } from './WorkspaceView';
import { buildIdempotencyKey, createDuplicateSubmissionGuard, fetchWithTimeout } from '../utils/securityAndBackup';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

const inviteSubmitGuard = createDuplicateSubmissionGuard(1500);

interface InviteViewProps {
  userUid: string | null;
  userDisplayName: string;
  conferences: WorkspaceConference[];
  preselectedConferenceId?: string | null;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

interface SentInviteItem {
  id: string;
  recipientEmail: string;
  inviteType: 'platform' | 'conference';
  conferenceName?: string;
  roleOffered?: string;
  inviteCode: string;
}

export function InviteView({
  userUid,
  userDisplayName,
  conferences,
  preselectedConferenceId,
  onRequireAuth,
  onReturnHome,
}: InviteViewProps) {
  const ocOrChairConfs = conferences.filter((c) => c.role === 'oc' || c.role === 'chair');

  const [inviteType, setInviteType] = useState<'platform' | 'conference'>(
    preselectedConferenceId || ocOrChairConfs.length > 0 ? 'conference' : 'platform'
  );
  const [conferenceId, setConferenceId] = useState<string>(
    preselectedConferenceId || ocOrChairConfs[0]?.id || conferences[0]?.id || ''
  );
  const [recipientEmail, setRecipientEmail] = useState('');
  const [roleOffered, setRoleOffered] = useState('Co-Chair');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteConsent, setInviteConsent] = useState(false);
  const [sentInvites, setSentInvites] = useState<SentInviteItem[]>([]);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (preselectedConferenceId) {
      setInviteType('conference');
      setConferenceId(preselectedConferenceId);
    }
  }, [preselectedConferenceId]);

  useEffect(() => {
    if (!userUid) return;
    let active = true;
    getDocs(query(collection(db, 'invitations'), where('senderUid', '==', userUid), limit(25)))
      .then((snap) => {
        if (!active) return;
        setSentInvites(
          snap.docs.map((d) => ({
            id: d.id,
            recipientEmail: String(d.data().recipientEmail || ''),
            inviteType: d.data().inviteType === 'conference' ? 'conference' : 'platform',
            conferenceName: d.data().conferenceName ? String(d.data().conferenceName) : undefined,
            roleOffered: d.data().roleOffered ? String(d.data().roleOffered) : undefined,
            inviteCode: String(d.data().inviteCode || ''),
          }))
        );
      })
      .catch((err) => {
        logFirestoreError(err, OperationType.LIST, 'invitations');
      });
    return () => {
      active = false;
    };
  }, [userUid]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }

    setError(null);
    setResultMessage(null);
    setInviteUrl(null);

    if (!recipientEmail.trim() || !recipientEmail.includes('@')) {
      setError('Enter a valid email address for your teammate.');
      return;
    }

    if (!inviteConsent) {
      setError('Please confirm you have permission to send an invitation to this email address.');
      return;
    }

    const selectedConf = conferences.find((c) => c.id === conferenceId);
    if (inviteType === 'conference' && !selectedConf) {
      setError('Pick a conference workspace to invite co-members into.');
      return;
    }

    const guardKey = `invite:${recipientEmail.trim().toLowerCase()}:${selectedConf?.id || 'platform'}`;
    if (!inviteSubmitGuard.tryAcquire(guardKey)) {
      setError('An invitation for this address is already being sent.');
      return;
    }

    setSending(true);
    const inviteCode = `db_${Math.random().toString(36).slice(2, 10)}`;

    try {
      const res = await fetchWithTimeout('/api/invites/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': buildIdempotencyKey('invite'),
        },
        body: JSON.stringify({
          recipientEmail: recipientEmail.trim(),
          inviteType,
          senderName: userDisplayName || 'A teammate',
          conferenceId: selectedConf?.id,
          conferenceName: selectedConf?.name,
          roleOffered: inviteType === 'conference' ? roleOffered : 'Member',
          inviteCode,
        }),
      }, 20_000);
      const data = (await res.json().catch(() => ({}))) as { inviteUrl?: string; message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not send invitation.');
      }

      const ref = await addDoc(collection(db, 'invitations'), {
        senderUid: userUid,
        senderName: userDisplayName || 'Debater',
        recipientEmail: recipientEmail.trim().slice(0, 200),
        inviteType,
        ...(selectedConf ? { conferenceId: selectedConf.id, conferenceName: selectedConf.name } : {}),
        roleOffered: inviteType === 'conference' ? roleOffered : 'Member',
        inviteCode,
        status: 'sent',
        createdAt: serverTimestamp(),
      });

      setSentInvites((prev) => [
        {
          id: ref.id,
          recipientEmail: recipientEmail.trim(),
          inviteType,
          conferenceName: selectedConf?.name,
          roleOffered: inviteType === 'conference' ? roleOffered : 'Member',
          inviteCode,
        },
        ...prev,
      ]);

      setResultMessage(data.message || 'Invitation ready.');
      setInviteUrl(data.inviteUrl || null);
      setRecipientEmail('');
      setInviteConsent(false);
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        logFirestoreError(err, OperationType.CREATE, 'invitations');
      }
      setError(err instanceof Error ? err.message : 'Unable to send invite right now.');
    } finally {
      inviteSubmitGuard.release(guardKey);
      setSending(false);
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    if (!userUid) return;
    setError(null);
    try {
      await deleteDoc(doc(db, 'invitations', inviteId));
      setSentInvites((prev) => prev.filter((item) => item.id !== inviteId));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `invitations/${inviteId}`);
      setError('Could not remove that invitation right now.');
    }
  };

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div>
        <h1 className="debatably-wordmark text-[3rem] sm:text-[4rem] text-[#111018] leading-[1.04]">
          Invite teammates &amp; co-members
        </h1>
        <p className="mt-1.5 text-[17px] text-[#3B3552]">
          Bring fellow delegates onto Debatably, or invite co-chairs and OC teammates into a shared conference workspace.
        </p>
      </div>

      {ocOrChairConfs.length > 0 && (
        <div className="rounded-[18px] bg-white border border-[#2D72D2]/40 p-5 flex items-start gap-3">
          <UserPlus className="w-5 h-5 text-[#2D72D2] shrink-0 mt-0.5" />
          <p className="text-[16px] text-[#231F35]">
            OC Member and Chair conferences work best together—invite your co-chairs or backroom leads below so everyone shares the same room.
          </p>
        </div>
      )}

      <form
        onSubmit={handleSendInvite}
        className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Invitation type">
          <button
            type="button"
            role="radio"
            aria-checked={inviteType === 'conference'}
            onClick={() => setInviteType('conference')}
            className={`rounded-full px-5 py-2 text-[15px] font-semibold border transition-colors ${
              inviteType === 'conference'
                ? 'bg-[#231F35] text-white border-[#231F35]'
                : 'bg-white text-[#231F35] border-[#D4CCE2]'
            }`}
          >
            Invite to a conference workspace
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={inviteType === 'platform'}
            onClick={() => setInviteType('platform')}
            className={`rounded-full px-5 py-2 text-[15px] font-semibold border transition-colors ${
              inviteType === 'platform'
                ? 'bg-[#231F35] text-white border-[#231F35]'
                : 'bg-white text-[#231F35] border-[#D4CCE2]'
            }`}
          >
            Invite to Debatably
          </button>
        </div>

        {inviteType === 'conference' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="invite-conf" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                Conference workspace
              </label>
              <select
                id="invite-conf"
                value={conferenceId}
                onChange={(e) => setConferenceId(e.target.value)}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              >
                {conferences.length === 0 ? (
                  <option value="">Create a conference in Workspace first</option>
                ) : (
                  conferences.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.role.toUpperCase()})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="invite-role" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                Co-member role
              </label>
              <select
                id="invite-role"
                value={roleOffered}
                onChange={(e) => setRoleOffered(e.target.value)}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              >
                <option value="Co-Chair">Co-Chair</option>
                <option value="OC Co-Lead">OC Co-Lead</option>
                <option value="Crisis Staff">Crisis Staff</option>
                <option value="Co-Delegate">Co-Delegate</option>
              </select>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="invite-email" className="block text-sm font-semibold text-[#231F35] mb-1.5">
            Recipient email address
          </label>
          <input
            id="invite-email"
            type="email"
            required
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            placeholder="teammate@university.edu"
            className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
          />
        </div>

        <label className="flex items-start gap-2.5 text-sm text-[#514B6B] cursor-pointer">
          <input
            type="checkbox"
            checked={inviteConsent}
            onChange={(e) => setInviteConsent(e.target.checked)}
            className="mt-0.5 rounded accent-[#2D72D2]"
          />
          <span>
            I have permission to invite this teammate and understand their email address is saved only for this invitation record.
          </span>
        </label>

        {error && (
          <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-center gap-2.5 text-[#991B1B] text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {resultMessage && (
          <div className="rounded-[14px] bg-white border border-[#2D72D2] p-4 space-y-2.5">
            <p className="text-[15px] font-medium text-[#231F35]">{resultMessage}</p>
            {inviteUrl && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Shareable invitation link"
                  value={inviteUrl}
                  className="flex-1 rounded-lg border border-[#D4CCE2] bg-[#FAF7FC] px-3 py-1.5 text-sm text-[#344054]"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const clip = navigator.clipboard?.writeText(inviteUrl);
                      if (!clip) {
                        setError('Clipboard access is blocked here—select and copy the link manually.');
                        return;
                      }
                      clip
                        .then(() => {
                          setCopied(true);
                          if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
                          copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
                        })
                        .catch(() => {
                          setError('Clipboard access is blocked here—select and copy the link manually.');
                        });
                    } catch {
                      setError('Clipboard access is blocked here—select and copy the link manually.');
                    }
                  }}
                  className="rounded-full bg-[#231F35] text-white px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={sending}
          className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-7 py-3 text-[16px] hover:bg-[#1E5BB8] disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
        >
          {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mail className="w-5 h-5" />}
          <span>{sending ? 'Sending…' : 'Send invitation'}</span>
        </button>
      </form>

      {sentInvites.length > 0 && (
        <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6">
          <h2 className="text-xl font-bold text-[#231F35] mb-4">Recent invitations</h2>
          <ul className="divide-y divide-[#E1E5EC]">
            {sentInvites.map((inv) => (
              <li key={inv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#231F35]">{inv.recipientEmail}</div>
                  <div className="text-sm text-[#514B6B]">
                    {inv.inviteType === 'conference'
                      ? `${inv.conferenceName || 'Conference'} · ${inv.roleOffered || 'Member'}`
                      : 'Debatably platform invite'}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-medium text-[#2D72D2]">Sent</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteInvite(inv.id)}
                    aria-label={`Delete invitation for ${inv.recipientEmail}`}
                    className="rounded-full border border-[#D8729D]/45 bg-[#FCEBF2] px-3 py-1 text-xs font-semibold text-[#882D54] hover:bg-[#F8DAE7] inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

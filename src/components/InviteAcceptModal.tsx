import { useEffect, useState } from 'react';
import { X, Link2, CheckCircle2, AlertCircle, Loader2, ArrowRight, UserPlus } from 'lucide-react';
import { doc, getDoc, updateDoc, arrayUnion, serverTimestamp } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import type { PendingInviteParams } from '../utils/seoAndRoutes';

interface InviteAcceptModalProps {
  pendingInvite: PendingInviteParams | null;
  userUid: string | null;
  authReady: boolean;
  joinedConferenceIds: string[];
  onClose: () => void;
  onRequireAuth: (mode: 'login' | 'signup') => void;
  onJoinedConference: (conferenceId: string) => void;
  onAcceptedPlatform: () => void;
}

interface LoadedInvite {
  id: string;
  senderUid: string;
  senderName: string;
  recipientEmail: string;
  inviteType: 'platform' | 'conference';
  conferenceId?: string;
  conferenceName?: string;
  roleOffered?: string;
  inviteCode: string;
  status: 'sent' | 'accepted';
}

export function InviteAcceptModal({
  pendingInvite,
  userUid,
  authReady,
  joinedConferenceIds,
  onClose,
  onRequireAuth,
  onJoinedConference,
  onAcceptedPlatform,
}: InviteAcceptModalProps) {
  const [loading, setLoading] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [invite, setInvite] = useState<LoadedInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const inviteCode = pendingInvite?.code || '';
  const fallbackConfId = pendingInvite?.conferenceId;

  useEffect(() => {
    if (!pendingInvite || !authReady || !userUid) {
      setInvite(null);
      setError(null);
      setSuccessMsg(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    getDoc(doc(db, 'invitations', inviteCode))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setInvite(null);
          setError('This invite link is no longer active or was removed by the host.');
          setLoading(false);
          return;
        }
        const data = snap.data();
        setInvite({
          id: snap.id,
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || 'A teammate'),
          recipientEmail: String(data.recipientEmail || 'Shareable link'),
          inviteType: data.inviteType === 'conference' ? 'conference' : 'platform',
          conferenceId: data.conferenceId ? String(data.conferenceId) : fallbackConfId,
          conferenceName: data.conferenceName ? String(data.conferenceName) : undefined,
          roleOffered: data.roleOffered ? String(data.roleOffered) : undefined,
          inviteCode: String(data.inviteCode || snap.id),
          status: data.status === 'accepted' ? 'accepted' : 'sent',
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        logFirestoreError(err, OperationType.GET, `invitations/${inviteCode}`);
        setInvite(null);
        setError('Could not load this invite link. It may have expired, been removed, or be private.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pendingInvite, authReady, userUid, inviteCode, fallbackConfId]);

  if (!pendingInvite) return null;

  const targetConfId = invite?.conferenceId || fallbackConfId;
  const alreadyMember = Boolean(
    invite?.inviteType === 'conference' && targetConfId && joinedConferenceIds.includes(targetConfId)
  );

  const handleAccept = async () => {
    if (!userUid) {
      onRequireAuth('login');
      return;
    }
    if (!invite) return;

    setAccepting(true);
    setError(null);

    try {
      if (invite.inviteType === 'conference' && targetConfId) {
        if (!alreadyMember) {
          await updateDoc(doc(db, 'conferences', targetConfId), {
            memberUids: arrayUnion(userUid),
            lastInviteCode: invite.inviteCode,
            updatedAt: serverTimestamp(),
          });
        }

        if (invite.status === 'sent' && invite.recipientEmail === 'Shareable link') {
          try {
            await updateDoc(doc(db, 'invitations', invite.id), {
              status: 'accepted',
            });
          } catch (statusErr) {
            logFirestoreError(statusErr, OperationType.UPDATE, `invitations/${invite.id}`);
          }
        }

        setSuccessMsg(
          alreadyMember
            ? `Opening ${invite.conferenceName || 'your conference workspace'}…`
            : `Joined ${invite.conferenceName || 'the conference workspace'}!`
        );
        setAccepting(false);
        onJoinedConference(targetConfId);
        return;
      }

      if (invite.status === 'sent' && invite.recipientEmail === 'Shareable link') {
        try {
          await updateDoc(doc(db, 'invitations', invite.id), {
            status: 'accepted',
          });
        } catch (statusErr) {
          logFirestoreError(statusErr, OperationType.UPDATE, `invitations/${invite.id}`);
        }
      }

      setSuccessMsg('Invitation accepted! Welcome to Debatably.');
      setAccepting(false);
      onAcceptedPlatform();
    } catch (err) {
      const targetPath =
        invite.inviteType === 'conference' && targetConfId
          ? `conferences/${targetConfId}`
          : `invitations/${invite.id}`;
      logFirestoreError(err, OperationType.UPDATE, targetPath);
      const rawMsg = err instanceof Error ? err.message : '';
      if (/permission|insufficient/i.test(rawMsg)) {
        setError('Could not join this workspace. The host may have deleted the invite or reached the 20-member limit.');
      } else {
        setError('Could not accept this invite right now. Please try again.');
      }
      setAccepting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111018]/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-accept-title"
    >
      <div className="relative w-full max-w-[460px] rounded-[24px] paper-card-strong border border-[#DDD6E8] p-6 sm:p-8 space-y-5 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close invitation dialog"
          className="absolute top-4 right-4 rounded-full p-2 text-[#514B6B] hover:bg-[#F3EEF8] hover:text-[#111018] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-[#EAF2FD] border border-[#2D72D2]/25 flex items-center justify-center text-[#2D72D2]">
          {successMsg ? <CheckCircle2 className="w-6 h-6" /> : <UserPlus className="w-6 h-6" />}
        </div>

        {!userUid ? (
          <div className="space-y-4">
            <div>
              <h2 id="invite-accept-title" className="text-2xl font-bold text-[#111018]">
                You’ve been invited to Debatably
              </h2>
              <p className="mt-2 text-[15px] text-[#514B6B] leading-relaxed">
                {pendingInvite.conferenceId
                  ? 'Sign in or create a free account to view this conference workspace invite and join the team.'
                  : 'Sign in or create a free account to accept your invitation to Debatably.'}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#FAF7FC] border border-[#DDD6E8] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#514B6B]">
              <Link2 className="w-3.5 h-3.5 shrink-0 text-[#2D72D2]" />
              <span className="truncate">Invite code: {pendingInvite.code}</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onRequireAuth('signup')}
                className="flex-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-5 py-2.5 text-[15px] transition-colors"
              >
                Create free account
              </button>
              <button
                type="button"
                onClick={() => onRequireAuth('login')}
                className="flex-1 rounded-full border border-[#D4CCE2] bg-white hover:bg-[#F3EEF8] text-[#231F35] font-semibold px-5 py-2.5 text-[15px] transition-colors"
              >
                Sign in
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="py-6 flex flex-col items-center gap-3 text-[#514B6B]">
            <Loader2 className="w-7 h-7 animate-spin text-[#2D72D2]" />
            <p className="text-[15px] font-medium">Checking invite link…</p>
          </div>
        ) : error && !invite ? (
          <div className="space-y-4">
            <h2 id="invite-accept-title" className="text-2xl font-bold text-[#111018]">
              Invite unavailable
            </h2>
            <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start gap-2.5 text-[#991B1B] text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full bg-[#231F35] text-white font-semibold px-5 py-2.5 text-[15px] hover:bg-[#111018]"
            >
              Dismiss
            </button>
          </div>
        ) : invite ? (
          <div className="space-y-4">
            <div>
              <h2 id="invite-accept-title" className="text-2xl font-bold text-[#111018]">
                {invite.inviteType === 'conference'
                  ? `Join ${invite.conferenceName || 'Conference Workspace'}`
                  : 'Welcome to Debatably'}
              </h2>
              <p className="mt-2 text-[15px] text-[#514B6B] leading-relaxed">
                {invite.inviteType === 'conference' ? (
                  <>
                    <span className="font-semibold text-[#111018]">{invite.senderName}</span> invited you to collaborate as{' '}
                    <span className="font-semibold text-[#2D72D2]">{invite.roleOffered || 'Co-member'}</span>.
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-[#111018]">{invite.senderName}</span> invited you to join Debatably—your Model UN workspace for delegates, OC teams, and chairs.
                  </>
                )}
              </p>
            </div>

            {alreadyMember && (
              <div className="rounded-[12px] bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-sm font-medium text-[#065F46]">
                You’re already a member of this workspace.
              </div>
            )}

            {successMsg && (
              <div className="rounded-[12px] bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-sm font-medium text-[#065F46]">
                {successMsg}
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start gap-2.5 text-[#991B1B] text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleAccept}
                disabled={accepting}
                className="flex-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-[15px] inline-flex items-center justify-center gap-2 transition-colors"
              >
                {accepting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                <span>
                  {accepting
                    ? 'Joining…'
                    : invite.inviteType === 'conference'
                      ? alreadyMember
                        ? 'Open workspace'
                        : 'Accept & join workspace'
                      : 'Accept invite'}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#D4CCE2] bg-white hover:bg-[#F3EEF8] text-[#231F35] font-semibold px-5 py-2.5 text-[15px] transition-colors"
              >
                Not now
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

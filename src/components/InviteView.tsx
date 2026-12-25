import { useEffect, useRef, useState } from 'react';
import { Link2, Copy, Check, Loader2, UserPlus, AlertCircle, Trash2, ExternalLink, RefreshCw } from 'lucide-react';
import { collection, query, where, limit, getDocs, setDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import type { WorkspaceConference } from './WorkspaceView';
import { createDuplicateSubmissionGuard } from '../utils/securityAndBackup';
import { buildPublicInviteUrl, DEFAULT_SITE_ORIGIN } from '../utils/seoAndRoutes';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

const inviteSubmitGuard = createDuplicateSubmissionGuard(800);
const LINK_INVITE_LABEL = 'Shareable link';

interface InviteViewProps {
  userUid: string | null;
  userDisplayName: string;
  conferences: WorkspaceConference[];
  preselectedConferenceId?: string | null;
  onRequireAuth: () => void;
  onPreviewInvite?: (inviteCode: string, conferenceId?: string) => void;
  onReturnHome?: () => void;
}

interface SentInviteItem {
  id: string;
  recipientEmail: string;
  inviteType: 'platform' | 'conference';
  conferenceId?: string;
  conferenceName?: string;
  roleOffered?: string;
  inviteCode: string;
  status: 'sent' | 'accepted';
}

function generateInviteCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `db_${token}`;
  }
  return `db_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function InviteView({
  userUid,
  userDisplayName,
  conferences,
  preselectedConferenceId,
  onRequireAuth,
  onPreviewInvite,
  onReturnHome,
}: InviteViewProps) {
  const ocOrChairConfs = conferences.filter((c) => c.role === 'oc' || c.role === 'chair');

  const currentBrowserOrigin =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin
      : DEFAULT_SITE_ORIGIN;
  const isCustomDomainLive = currentBrowserOrigin === DEFAULT_SITE_ORIGIN;

  const [linkOriginMode, setLinkOriginMode] = useState<'live' | 'custom'>('live');
  const activeInviteOrigin = linkOriginMode === 'custom' ? DEFAULT_SITE_ORIGIN : currentBrowserOrigin;

  const [inviteType, setInviteType] = useState<'platform' | 'conference'>(
    preselectedConferenceId || ocOrChairConfs.length > 0 ? 'conference' : 'platform'
  );
  const [conferenceId, setConferenceId] = useState<string>(
    preselectedConferenceId || ocOrChairConfs[0]?.id || conferences[0]?.id || ''
  );
  const [roleOffered, setRoleOffered] = useState('Co-Chair');
  const [creating, setCreating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [generatedInvite, setGeneratedInvite] = useState<{ code: string; conferenceId?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [sentInvites, setSentInvites] = useState<SentInviteItem[]>([]);
  const copiedTimerRef = useRef<number | null>(null);
  const rowCopiedTimerRef = useRef<number | null>(null);
  const inviteInputRef = useRef<HTMLInputElement | null>(null);

  const inviteUrl = generatedInvite
    ? buildPublicInviteUrl(generatedInvite.code, generatedInvite.conferenceId, activeInviteOrigin)
    : '';

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      if (rowCopiedTimerRef.current !== null) {
        window.clearTimeout(rowCopiedTimerRef.current);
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
    if (conferences.length === 0) return;
    if (!conferenceId || !conferences.some((c) => c.id === conferenceId)) {
      const firstLead = conferences.find((c) => c.role === 'oc' || c.role === 'chair');
      const preferred =
        (preselectedConferenceId && conferences.find((c) => c.id === preselectedConferenceId)?.id) ||
        firstLead?.id ||
        conferences[0].id;
      setConferenceId(preferred);
    }
  }, [conferences, conferenceId, preselectedConferenceId]);

  useEffect(() => {
    if (!userUid) return;
    let active = true;
    getDocs(query(collection(db, 'invitations'), where('senderUid', '==', userUid), limit(25)))
      .then((snap) => {
        if (!active) return;
        setSentInvites(
          snap.docs.map((d) => ({
            id: d.id,
            recipientEmail: String(d.data().recipientEmail || LINK_INVITE_LABEL),
            inviteType: d.data().inviteType === 'conference' ? 'conference' : 'platform',
            conferenceId: d.data().conferenceId ? String(d.data().conferenceId) : undefined,
            conferenceName: d.data().conferenceName ? String(d.data().conferenceName) : undefined,
            roleOffered: d.data().roleOffered ? String(d.data().roleOffered) : undefined,
            inviteCode: String(d.data().inviteCode || d.id),
            status: d.data().status === 'accepted' ? 'accepted' : 'sent',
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

  const copyFallback = (text: string, onSuccess: () => void) => {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const copiedOk = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copiedOk) {
        setError(null);
        onSuccess();
        return;
      }
    } catch {
      // Ignore fallback error and prompt manual copy below
    }
    inviteInputRef.current?.select();
    setError('Clipboard access is blocked here—select and copy the link manually.');
  };

  const copyText = (text: string, onSuccess: () => void) => {
    try {
      const clip = navigator.clipboard?.writeText(text);
      if (!clip) {
        copyFallback(text, onSuccess);
        return;
      }
      clip
        .then(() => {
          setError(null);
          onSuccess();
        })
        .catch(() => {
          copyFallback(text, onSuccess);
        });
    } catch {
      copyFallback(text, onSuccess);
    }
  };

  const handleCreateInviteLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }

    setError(null);
    setStatusMessage(null);
    setCopied(false);

    const selectedConf =
      conferences.find((c) => c.id === conferenceId) || ocOrChairConfs[0] || conferences[0];
    if (inviteType === 'conference' && !selectedConf) {
      setError('Create a conference in Workspace first before creating a conference invite link.');
      return;
    }

    const guardKey = `create-link:${inviteType}:${selectedConf?.id || 'platform'}:${roleOffered}`;
    if (!inviteSubmitGuard.tryAcquire(guardKey)) {
      return;
    }

    setCreating(true);
    const inviteCode = generateInviteCode();
    const safeSenderName = (userDisplayName || 'Debater').trim().slice(0, 100) || 'Debater';
    const safeConfName = selectedConf ? selectedConf.name.trim().slice(0, 120) : undefined;
    const safeRole = (inviteType === 'conference' ? roleOffered : 'Member').trim().slice(0, 40) || 'Member';

    try {
      await setDoc(doc(db, 'invitations', inviteCode), {
        senderUid: userUid,
        senderName: safeSenderName,
        recipientEmail: LINK_INVITE_LABEL,
        inviteType,
        ...(inviteType === 'conference' && selectedConf
          ? { conferenceId: selectedConf.id, conferenceName: safeConfName || 'Conference' }
          : {}),
        roleOffered: safeRole,
        inviteCode,
        status: 'sent',
        createdAt: serverTimestamp(),
      });

      setSentInvites((prev) => [
        {
          id: inviteCode,
          recipientEmail: LINK_INVITE_LABEL,
          inviteType,
          conferenceId: inviteType === 'conference' ? selectedConf?.id : undefined,
          conferenceName: inviteType === 'conference' ? safeConfName || 'Conference' : undefined,
          roleOffered: safeRole,
          inviteCode,
          status: 'sent',
        },
        ...prev,
      ]);

      setGeneratedInvite({
        code: inviteCode,
        conferenceId: inviteType === 'conference' ? selectedConf?.id : undefined,
      });
      setStatusMessage(
        linkOriginMode === 'custom' && !isCustomDomainLive
          ? 'Link created using debatably.pages.dev. Switch to "Live app link" to test or share before the custom domain is connected.'
          : 'Invite link created! Share it with teammates—anyone signed in with this link can join.'
      );
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, `invitations/${inviteCode}`);
      setGeneratedInvite(null);
      const rawMsg = err instanceof Error ? err.message : '';
      if (/permission|insufficient/i.test(rawMsg)) {
        setError('Permission denied while saving this invite. Make sure you are signed in as a member of this conference.');
      } else {
        setError('Could not save this invite link right now. Please try again in a moment.');
      }
    } finally {
      inviteSubmitGuard.release(guardKey);
      setCreating(false);
    }
  };

  const handleRegenerateLegacy = async (legacy: SentInviteItem) => {
    if (!userUid) return;
    setError(null);
    setStatusMessage(null);
    setRegeneratingId(legacy.id);
    const inviteCode = generateInviteCode();
    const safeSenderName = (userDisplayName || 'Debater').trim().slice(0, 100) || 'Debater';
    const isConf = legacy.inviteType === 'conference' && Boolean(legacy.conferenceId);
    const safeConfName = legacy.conferenceName ? legacy.conferenceName.trim().slice(0, 120) : 'Conference';
    const safeRole = (legacy.roleOffered || (isConf ? 'Co-Chair' : 'Member')).trim().slice(0, 40) || 'Member';

    try {
      await setDoc(doc(db, 'invitations', inviteCode), {
        senderUid: userUid,
        senderName: safeSenderName,
        recipientEmail: LINK_INVITE_LABEL,
        inviteType: isConf ? 'conference' : 'platform',
        ...(isConf && legacy.conferenceId
          ? { conferenceId: legacy.conferenceId, conferenceName: safeConfName }
          : {}),
        roleOffered: safeRole,
        inviteCode,
        status: 'sent',
        createdAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'invitations', legacy.id)).catch(() => {});
      const replacement: SentInviteItem = {
        id: inviteCode,
        recipientEmail: LINK_INVITE_LABEL,
        inviteType: isConf ? 'conference' : 'platform',
        conferenceId: isConf ? legacy.conferenceId : undefined,
        conferenceName: isConf ? safeConfName : undefined,
        roleOffered: safeRole,
        inviteCode,
        status: 'sent',
      };
      setSentInvites((prev) => [replacement, ...prev.filter((item) => item.id !== legacy.id)]);
      setGeneratedInvite({ code: inviteCode, conferenceId: replacement.conferenceId });
      setStatusMessage('Regenerated with a working invite link!');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, `invitations/${inviteCode}`);
      setError('Could not regenerate that old invite link. Try creating a fresh one above.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    if (!userUid) return;
    setError(null);
    try {
      await deleteDoc(doc(db, 'invitations', inviteId));
      setSentInvites((prev) => prev.filter((item) => item.id !== inviteId));
      if (generatedInvite?.code === inviteId) {
        setGeneratedInvite(null);
      }
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `invitations/${inviteId}`);
      setError('Could not remove that invite link right now.');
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
          Create instant invite links for fellow delegates, co-chairs, and OC teammates—anyone signed in with the link can accept and join your workspace.
        </p>
      </div>

      {ocOrChairConfs.length > 0 && (
        <div className="rounded-[18px] bg-white border border-[#2D72D2]/40 p-5 flex items-start gap-3">
          <UserPlus className="w-5 h-5 text-[#2D72D2] shrink-0 mt-0.5" />
          <p className="text-[16px] text-[#231F35]">
            OC Member and Chair conferences work best together—generate a shareable link below so everyone joins the same room.
          </p>
        </div>
      )}

      <form
        onSubmit={handleCreateInviteLink}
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
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label htmlFor="invite-link-box" className="block text-sm font-semibold text-[#231F35]">
              Generate invite link
            </label>
            {!isCustomDomainLive && (
              <div className="inline-flex rounded-full border border-[#D4CCE2] bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLinkOriginMode('live')}
                  className={`rounded-full px-2.5 py-1 transition-colors ${
                    linkOriginMode === 'live'
                      ? 'bg-[#2D72D2] text-white'
                      : 'text-[#514B6B] hover:text-[#111018]'
                  }`}
                >
                  Live app link
                </button>
                <button
                  type="button"
                  onClick={() => setLinkOriginMode('custom')}
                  className={`rounded-full px-2.5 py-1 transition-colors ${
                    linkOriginMode === 'custom'
                      ? 'bg-[#231F35] text-white'
                      : 'text-[#514B6B] hover:text-[#111018]'
                  }`}
                >
                  debatably.pages.dev
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              ref={inviteInputRef}
              id="invite-link-box"
              type="text"
              readOnly
              value={inviteUrl}
              onFocus={(e) => {
                if (inviteUrl) e.currentTarget.select();
              }}
              placeholder={`${activeInviteOrigin}/?invite=...`}
              className="flex-1 rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px] text-[#231F35]"
            />
            {inviteUrl && generatedInvite && (
              <div className="flex items-center gap-2 shrink-0">
                {onPreviewInvite && (
                  <button
                    type="button"
                    onClick={() => onPreviewInvite(generatedInvite.code, generatedInvite.conferenceId)}
                    className="rounded-full border border-[#2D72D2]/40 bg-[#EAF2FD] text-[#1E5BB8] px-4 py-3 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-[#2D72D2] hover:text-white transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Open link</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    copyText(inviteUrl, () => {
                      setCopied(true);
                      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
                      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
                    })
                  }
                  className="rounded-full bg-[#231F35] text-white px-5 py-3 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-[#111018]"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
            )}
          </div>
          {!isCustomDomainLive && linkOriginMode === 'custom' && (
            <p className="mt-2 text-xs text-[#7F4A23]">
              debatably.pages.dev is not live yet—switch to <strong>Live app link</strong> so anyone can open the invite in Chrome right now.
            </p>
          )}
          {statusMessage && (
            <p className="mt-2 text-sm font-medium text-[#1E7A58]">{statusMessage}</p>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-center gap-2.5 text-[#991B1B] text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={creating}
          className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-7 py-3 text-[16px] hover:bg-[#1E5BB8] disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
        >
          {creating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Link2 className="w-5 h-5" />}
          <span>{creating ? 'Creating…' : 'Create invite link'}</span>
        </button>
      </form>

      {sentInvites.length > 0 && (
        <div className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-bold text-[#231F35]">Recent invitations</h2>
            <span className="text-xs font-medium text-[#514B6B]">
              {activeInviteOrigin}
            </span>
          </div>
          <ul className="divide-y divide-[#E1E5EC]">
            {sentInvites.map((inv) => {
              const isLegacy = inv.id !== inv.inviteCode;
              const rowUrl = buildPublicInviteUrl(inv.inviteCode, inv.conferenceId, activeInviteOrigin);
              const isRowCopied = copiedInviteId === inv.id;
              return (
                <li key={inv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#231F35] truncate">{inv.recipientEmail || LINK_INVITE_LABEL}</span>
                      {isLegacy ? (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF1E6] text-[#7F4A23] border border-[#CE8452]/35">
                          Old format
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            inv.status === 'accepted'
                              ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                              : 'bg-[#EAF2FD] text-[#1E5BB8] border border-[#2D72D2]/25'
                          }`}
                        >
                          {inv.status === 'accepted' ? 'Accepted' : 'Active'}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-[#514B6B]">
                      {inv.inviteType === 'conference'
                        ? `${inv.conferenceName || 'Conference'} · ${inv.roleOffered || 'Member'}`
                        : 'Debatably platform invite'}
                    </div>
                    <div className="text-xs text-[#6E6884] truncate mt-0.5">
                      {isLegacy ? 'Regenerate to get a working shareable link.' : rowUrl}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isLegacy ? (
                      <button
                        type="button"
                        disabled={regeneratingId === inv.id}
                        onClick={() => handleRegenerateLegacy(inv)}
                        className="rounded-full border border-[#2D72D2]/40 bg-[#EAF2FD] px-3 py-1 text-xs font-semibold text-[#1E5BB8] hover:bg-[#2D72D2] hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-60"
                      >
                        {regeneratingId === inv.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>Regenerate</span>
                      </button>
                    ) : (
                      <>
                        {onPreviewInvite && (
                          <button
                            type="button"
                            onClick={() => onPreviewInvite(inv.inviteCode, inv.conferenceId)}
                            className="rounded-full border border-[#2D72D2]/40 bg-[#EAF2FD] px-3 py-1 text-xs font-semibold text-[#1E5BB8] hover:bg-[#2D72D2] hover:text-white inline-flex items-center gap-1 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open link</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            copyText(rowUrl, () => {
                              setCopiedInviteId(inv.id);
                              if (rowCopiedTimerRef.current !== null) window.clearTimeout(rowCopiedTimerRef.current);
                              rowCopiedTimerRef.current = window.setTimeout(() => setCopiedInviteId(null), 1800);
                            })
                          }
                          className="rounded-full border border-[#D4CCE2] bg-white px-3 py-1 text-xs font-semibold text-[#231F35] hover:bg-[#111018] hover:text-white hover:border-[#111018] inline-flex items-center gap-1 transition-colors"
                        >
                          {isRowCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isRowCopied ? 'Copied' : 'Copy link'}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteInvite(inv.id)}
                      aria-label={`Delete invite link ${inv.inviteCode}`}
                      className="rounded-full border border-[#D8729D]/45 bg-[#FCEBF2] px-3 py-1 text-xs font-semibold text-[#882D54] hover:bg-[#F8DAE7] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

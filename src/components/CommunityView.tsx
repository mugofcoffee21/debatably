import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, MessageSquare, UserPlus, Check, Search, Loader2, Trash2, Users, Crown, Sparkles } from 'lucide-react';
import {
  collection,
  query,
  where,
  limit,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { SEED_COMMUNITY_MEMBERS, type SeedCommunityMember } from '../data/seedData';
import { sanitizeExternalUrl, type ConferenceSummary } from '../utils/munLogic';
import {
  buildPersonalizedMessageTemplates,
  scoreCommunityMatches,
} from '../utils/tierAccess';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';
import { PremiumBadge } from './PremiumGate';

interface CommunityViewProps {
  userUid: string | null;
  userDisplayName: string;
  userConferences?: ConferenceSummary[];
  isPremium?: boolean;
  onRequireUpgrade?: (featureName: string) => void;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

export function CommunityView({
  userUid,
  userDisplayName,
  userConferences = [],
  isPremium = false,
  onRequireUpgrade,
  onRequireAuth,
  onReturnHome,
}: CommunityViewProps) {
  const [members, setMembers] = useState<SeedCommunityMember[]>(SEED_COMMUNITY_MEMBERS);
  const [connectedUids, setConnectedUids] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Message modal state
  const [messagingTarget, setMessagingTarget] = useState<SeedCommunityMember | null>(null);
  const [messageText, setMessageText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Edit own profile modal
  const [editingProfile, setEditingProfile] = useState(false);
  const [hasOwnProfile, setHasOwnProfile] = useState(false);
  const [mySchool, setMySchool] = useState('');
  const [myRoleFocus, setMyRoleFocus] = useState<'Delegate' | 'OC Member' | 'Chair' | 'Faculty Advisor'>('Delegate');
  const [myBio, setMyBio] = useState('');
  const [myPortfolioUrl, setMyPortfolioUrl] = useState('');
  const [myLinkedinUrl, setMyLinkedinUrl] = useState('');
  const [profileConsent, setProfileConsent] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCommunity() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'communityProfiles'), where('isPublic', '==', true), limit(30))
        );
        if (!active) return;
        const dbMembers: SeedCommunityMember[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Debater'),
            school: String(data.school || 'Model UN Circuit'),
            roleFocus: (data.roleFocus as SeedCommunityMember['roleFocus']) || 'Delegate',
            motto: String(data.motto || ''),
            bio: String(data.bio || ''),
            conferencesCount: Number(data.conferencesCount || 0),
            awardsCount: Number(data.awardsCount || 0),
            portfolioUrl: data.portfolioUrl ? String(data.portfolioUrl) : undefined,
            linkedinUrl: data.linkedinUrl ? String(data.linkedinUrl) : undefined,
            featuredConference: 'Active Debatably Member',
          };
        });
        setMembers([...dbMembers, ...SEED_COMMUNITY_MEMBERS]);
      } catch {
        if (!active) return;
        setMembers(SEED_COMMUNITY_MEMBERS);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadCommunity();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!messagingTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMessagingTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [messagingTarget]);

  useEffect(() => {
    if (!userUid) {
      setConnectedUids({});
      setHasOwnProfile(false);
      return;
    }
    let active = true;
    getDocs(query(collection(db, 'connections'), where('senderUid', '==', userUid), limit(50)))
      .then((snap) => {
        if (!active) return;
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          map[String(d.data().targetUid)] = d.id;
        });
        setConnectedUids(map);
      })
      .catch((err) => {
        logFirestoreError(err, OperationType.LIST, 'connections');
      });

    getDoc(doc(db, 'communityProfiles', userUid))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data();
        setHasOwnProfile(true);
        setMySchool(String(data.school || ''));
        if (
          data.roleFocus === 'Delegate' ||
          data.roleFocus === 'OC Member' ||
          data.roleFocus === 'Chair' ||
          data.roleFocus === 'Faculty Advisor'
        ) {
          setMyRoleFocus(data.roleFocus);
        }
        setMyBio(String(data.bio || ''));
        setMyPortfolioUrl(data.portfolioUrl ? String(data.portfolioUrl) : '');
        setMyLinkedinUrl(data.linkedinUrl ? String(data.linkedinUrl) : '');
      })
      .catch(() => {
        // Ignore transient profile check failure
      });

    return () => {
      active = false;
    };
  }, [userUid]);

  const filteredMembers = members.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return `${m.displayName} ${m.school} ${m.roleFocus} ${m.bio}`.toLowerCase().includes(q);
  });

  const bestMatches = useMemo(
    () =>
      scoreCommunityMatches({
        viewerUid: userUid,
        viewerRoleFocus: hasOwnProfile ? myRoleFocus : null,
        viewerSchool: hasOwnProfile ? mySchool : null,
        viewerBio: hasOwnProfile ? myBio : null,
        viewerConferences: userConferences,
        candidates: members,
        connectedUids,
      }).slice(0, 4),
    [userUid, hasOwnProfile, myRoleFocus, mySchool, myBio, userConferences, members, connectedUids]
  );

  const personalizedTemplates = useMemo(
    () =>
      messagingTarget
        ? buildPersonalizedMessageTemplates({
            recipient: messagingTarget,
            senderName: userDisplayName || 'Debater',
            senderConferences: userConferences,
          })
        : [],
    [messagingTarget, userDisplayName, userConferences]
  );

  const handleConnect = async (member: SeedCommunityMember) => {
    if (!userUid) {
      onRequireAuth();
      return;
    }
    try {
      const ref = await addDoc(collection(db, 'connections'), {
        senderUid: userUid,
        senderName: userDisplayName || 'Debater',
        targetUid: member.uid,
        targetName: member.displayName,
        status: 'connected',
        createdAt: serverTimestamp(),
      });
      setConnectedUids((prev) => ({ ...prev, [member.uid]: ref.id }));
      setFeedback(`Connected with ${member.displayName}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'connections');
      setFeedback('Could not connect right now. Please try again.');
    }
  };

  const handleDisconnect = async (member: SeedCommunityMember) => {
    const connId = connectedUids[member.uid];
    if (!userUid || !connId) return;
    try {
      await deleteDoc(doc(db, 'connections', connId));
      setConnectedUids((prev) => {
        const next = { ...prev };
        delete next[member.uid];
        return next;
      });
      setFeedback(`Removed connection with ${member.displayName}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `connections/${connId}`);
      setFeedback('Could not remove connection right now.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !messagingTarget || !messageText.trim()) return;
    setSendingMsg(true);
    try {
      const ref = await addDoc(collection(db, 'connections'), {
        senderUid: userUid,
        senderName: userDisplayName || 'Debater',
        targetUid: messagingTarget.uid,
        targetName: messagingTarget.displayName,
        message: messageText.trim().slice(0, 1000),
        status: 'connected',
        createdAt: serverTimestamp(),
      });
      setConnectedUids((prev) => ({ ...prev, [messagingTarget.uid]: ref.id }));
      setFeedback(`Message sent to ${messagingTarget.displayName}.`);
      setMessagingTarget(null);
      setMessageText('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'connections');
      setFeedback('Could not send that message right now.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }
    if (!profileConsent) {
      setFeedback('Please confirm you agree to display this profile publicly before publishing.');
      return;
    }
    setSavingProfile(true);
    try {
      const profileRef = doc(db, 'communityProfiles', userUid);
      const existingSnap = await getDoc(profileRef);
      const sharedFields = {
        displayName: (userDisplayName || 'Debater').slice(0, 100),
        school: (mySchool.trim() || 'Independent Delegation').slice(0, 120),
        roleFocus: myRoleFocus,
        bio: myBio.trim().slice(0, 500),
        ...(myPortfolioUrl.trim() ? { portfolioUrl: myPortfolioUrl.trim().slice(0, 300) } : {}),
        ...(myLinkedinUrl.trim() ? { linkedinUrl: myLinkedinUrl.trim().slice(0, 300) } : {}),
        isPublic: true,
        updatedAt: serverTimestamp(),
      };
      if (existingSnap.exists()) {
        await updateDoc(profileRef, sharedFields);
      } else {
        await setDoc(profileRef, {
          uid: userUid,
          ...sharedFields,
          conferencesCount: 1,
          awardsCount: 0,
          createdAt: serverTimestamp(),
        });
      }
      setHasOwnProfile(true);
      const updatedMember: SeedCommunityMember = {
        id: userUid,
        uid: userUid,
        displayName: sharedFields.displayName,
        school: sharedFields.school,
        roleFocus: sharedFields.roleFocus,
        motto: '',
        bio: sharedFields.bio,
        conferencesCount: existingSnap.exists() ? Number(existingSnap.data().conferencesCount || 0) : 1,
        awardsCount: existingSnap.exists() ? Number(existingSnap.data().awardsCount || 0) : 0,
        portfolioUrl: sharedFields.portfolioUrl,
        linkedinUrl: sharedFields.linkedinUrl,
        featuredConference: 'Active Debatably Member',
      };
      setMembers((prev) => [updatedMember, ...prev.filter((m) => m.uid !== userUid)]);
      setFeedback('Your public community profile is live.');
      setEditingProfile(false);
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `communityProfiles/${userUid}`);
      setFeedback('Could not publish your profile right now. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteMyProfile = async () => {
    if (!userUid) return;
    setDeletingProfile(true);
    try {
      await deleteDoc(doc(db, 'communityProfiles', userUid));
      setHasOwnProfile(false);
      setMySchool('');
      setMyBio('');
      setMyPortfolioUrl('');
      setMyLinkedinUrl('');
      setProfileConsent(false);
      setMembers((prev) => prev.filter((m) => m.uid !== userUid));
      setFeedback('Your public community profile has been deleted.');
      setEditingProfile(false);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `communityProfiles/${userUid}`);
      setFeedback('Could not delete your profile right now. Please try again.');
    } finally {
      setDeletingProfile(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]">
            MUN Community
          </h1>
          <p className="mt-1.5 text-[17px] text-[#3B3552]">
            Connect with delegates, Secretariat organizers, and chairs—plus the portfolios and links they choose to share.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (userUid ? setEditingProfile((p) => !p) : onRequireAuth())}
          className="cta-lift rounded-full bg-[#111018] text-white font-semibold px-6 py-3 text-[16px] hover:bg-[#2D72D2] whitespace-nowrap self-start"
        >
          {editingProfile ? 'Close profile editor' : 'Share my profile'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-[14px] bg-white border border-[#2D72D2] px-4 py-3 text-[15px] font-medium text-[#231F35]">
          {feedback}
        </div>
      )}

      {editingProfile && (
        <form
          onSubmit={handleSaveMyProfile}
          className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 space-y-4"
        >
          <h2 className="text-xl font-bold text-[#231F35]">Public Community Card</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-school" className="block text-sm font-semibold mb-1">School or club</label>
              <input
                id="prof-school"
                type="text"
                value={mySchool}
                onChange={(e) => setMySchool(e.target.value)}
                placeholder="e.g., Oakridge MUN"
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="prof-role" className="block text-sm font-semibold mb-1">Primary seat</label>
              <select
                id="prof-role"
                value={myRoleFocus}
                onChange={(e) => setMyRoleFocus(e.target.value as SeedCommunityMember['roleFocus'])}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              >
                <option value="Delegate">Delegate</option>
                <option value="OC Member">OC Member</option>
                <option value="Chair">Chair</option>
                <option value="Faculty Advisor">Faculty Advisor</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-port" className="block text-sm font-semibold mb-1">Portfolio URL (optional)</label>
              <input
                id="prof-port"
                type="url"
                value={myPortfolioUrl}
                onChange={(e) => setMyPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="prof-li" className="block text-sm font-semibold mb-1">Social / LinkedIn URL (optional)</label>
              <input
                id="prof-li"
                type="url"
                value={myLinkedinUrl}
                onChange={(e) => setMyLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-bio" className="block text-sm font-semibold mb-1">Short bio</label>
            <textarea
              id="prof-bio"
              rows={3}
              value={myBio}
              onChange={(e) => setMyBio(e.target.value)}
              placeholder="Committees you love, mentoring topics, or upcoming conferences…"
              className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
            />
          </div>
          <label className="flex items-start gap-2.5 text-sm text-[#514B6B] cursor-pointer">
            <input
              type="checkbox"
              checked={profileConsent}
              onChange={(e) => setProfileConsent(e.target.checked)}
              className="mt-0.5 rounded accent-[#2D72D2]"
            />
            <span>
              I agree to publish this school, role focus, bio, and optional links publicly in the Debatably Community directory.
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-full bg-[#2D72D2] text-white font-semibold px-6 py-2.5 text-[15px] inline-flex items-center gap-2"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Publish profile</span>
            </button>
            {hasOwnProfile && (
              <button
                type="button"
                disabled={deletingProfile}
                onClick={handleDeleteMyProfile}
                className="rounded-full border border-[#D8729D]/45 bg-[#FCEBF2] text-[#882D54] font-semibold px-5 py-2.5 text-[15px] inline-flex items-center gap-2 hover:bg-[#F8DAE7]"
              >
                {deletingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>Delete my profile</span>
              </button>
            )}
          </div>
        </form>
      )}

      {/* Premium: Best Fits & Matches (LinkedIn-style peer recommendations) */}
      {isPremium ? (
        <section className="rounded-[22px] bg-white/95 border border-[#181622]/15 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#835FD6]" />
                <h2 className="text-xl font-bold text-[#111018]">Best Fits &amp; Matches</h2>
                <PremiumBadge label="Premium" compact />
              </div>
              <p className="text-sm text-[#514B6B] mt-0.5">
                Recommended peers based on your seat focus, committees, circuit, and experience.
              </p>
            </div>
          </div>
          {bestMatches.length === 0 ? (
            <p className="text-sm text-[#514B6B]">
              As more members publish profiles on Debatably, your highest-fit recommendations will appear here automatically.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {bestMatches.map((match) => (
                <div
                  key={match.member.id}
                  className="rounded-[16px] bg-[#FAF7FC] border border-[#DDD6E8] p-4 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#2D72D2] tabular-nums">
                        {match.score}% match
                      </span>
                      <span className="text-[11px] font-semibold text-[#514B6B]">
                        {match.member.roleFocus}
                      </span>
                    </div>
                    <h3 className="font-bold text-[15.5px] text-[#111018] mt-1 truncate">
                      {match.member.displayName}
                    </h3>
                    <p className="text-xs text-[#514B6B] truncate">{match.member.school}</p>
                    <ul className="mt-2 space-y-1 text-[11.5px] text-[#344054]">
                      {match.reasons.map((r) => (
                        <li key={r} className="truncate">· {r}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#E1E5EC]">
                    <button
                      type="button"
                      onClick={() => handleConnect(match.member)}
                      className="flex-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white text-xs font-semibold py-1.5"
                    >
                      Connect
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!userUid) {
                          onRequireAuth();
                          return;
                        }
                        setMessagingTarget(match.member);
                      }}
                      className="rounded-full border border-[#D4CCE2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#181622]"
                    >
                      Intro
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-[20px] bg-white/92 border border-[#181622]/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#C98A1A]" />
              <h2 className="text-lg font-bold text-[#111018]">Best Fits, Matches &amp; Personalized Messages</h2>
              <PremiumBadge label="Premium" compact />
            </div>
            <p className="text-sm text-[#514B6B]">
              Unlock LinkedIn-style delegate/chair/OC recommendations and tailored outreach messages. Standard browsing, connecting, and messaging stay free.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireUpgrade?.('Best Fits & Personalized Messages')}
            className="cta-lift rounded-full bg-[#111018] hover:bg-[#2D72D2] text-white font-semibold px-5 py-2.5 text-sm inline-flex items-center gap-2 whitespace-nowrap self-start"
          >
            <Crown className="w-4 h-4 text-[#F6C86E]" />
            <span>Unlock Matches</span>
          </button>
        </section>
      )}

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search className="w-5 h-5 text-[#514B6B] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          aria-label="Search community members"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by name, school, or role…"
          className="w-full rounded-full border border-[#D4CCE2] bg-white pl-11 pr-4 py-2.5 text-[16px]"
        />
      </div>

      {/* Profiles Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="h-48 rounded-[20px] bg-white/80 animate-pulse" />
          <div className="h-48 rounded-[20px] bg-white/80 animate-pulse" />
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-[20px] bg-white/90 border border-[#181622]/15 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-[14px] bg-[#FFF0E3] text-[#9C4510] flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-[#181622]">
            {searchQuery.trim() ? 'No matching community profiles found.' : 'No public profiles yet'}
          </h2>
          <p className="text-[15.5px] text-[#3B3552] max-w-lg mx-auto">
            {searchQuery.trim()
              ? 'Try clearing your search filter to view all community members.'
              : 'Debatably only lists real members who choose to publish a profile. Share yours above to be the first on the board.'}
          </p>
          {!searchQuery.trim() && (
            <button
              type="button"
              onClick={() => (userUid ? setEditingProfile(true) : onRequireAuth())}
              className="mt-2 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[15px]"
            >
              {userUid ? 'Share my profile' : 'Sign in to share your profile'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {filteredMembers.map((member) => {
            const isConnected = Boolean(connectedUids[member.uid]);
            return (
              <article
                key={member.id}
                className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 flex flex-col justify-between space-y-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-bold text-[#231F35]">{member.displayName}</h3>
                      <p className="text-sm text-[#514B6B] mt-0.5">
                        {member.roleFocus} · {member.school}
                      </p>
                    </div>
                    <div className="text-right text-sm text-[#514B6B] tabular-nums shrink-0">
                      {member.conferencesCount} confs
                    </div>
                  </div>
                  {member.motto && (
                    <p className="mt-3 text-[15px] font-medium text-[#2D72D2]">“{member.motto}”</p>
                  )}
                  <p className="mt-2 text-[16px] text-[#344054]">{member.bio}</p>

                  {(sanitizeExternalUrl(member.portfolioUrl) || sanitizeExternalUrl(member.linkedinUrl)) && (
                    <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                      {sanitizeExternalUrl(member.portfolioUrl) && (
                        <a
                          href={sanitizeExternalUrl(member.portfolioUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#2D72D2] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Portfolio</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {sanitizeExternalUrl(member.linkedinUrl) && (
                        <a
                          href={sanitizeExternalUrl(member.linkedinUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#231F35] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Social link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#E1E5EC] flex flex-wrap items-center gap-3">
                  {member.uid === userUid ? (
                    <button
                      type="button"
                      disabled={deletingProfile}
                      onClick={handleDeleteMyProfile}
                      className="rounded-full border border-[#D8729D]/45 bg-[#FCEBF2] px-4 py-2 text-sm font-semibold text-[#882D54] hover:bg-[#F8DAE7] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete profile</span>
                    </button>
                  ) : isConnected ? (
                    <>
                      <span className="rounded-full px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap bg-white border border-[#D4CCE2] text-[#344054]">
                        <Check className="w-4 h-4" />
                        <span>Connected</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDisconnect(member)}
                        className="rounded-full border border-[#D8729D]/45 bg-white px-3.5 py-2 text-sm font-semibold text-[#882D54] hover:bg-[#FCEBF2] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConnect(member)}
                      className="rounded-full px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap bg-[#2D72D2] text-white hover:bg-[#1E5BB8]"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Connect</span>
                    </button>
                  )}
                  {member.uid !== userUid && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!userUid) {
                          onRequireAuth();
                          return;
                        }
                        setMessagingTarget(member);
                      }}
                      className="rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Message</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Direct Message Modal */}
      {messagingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231F35]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dm-title"
        >
          <form
            onSubmit={handleSendMessage}
            className="w-full max-w-md rounded-[20px] bg-white border border-[#DDD6E8] p-6 space-y-4 shadow-xl"
          >
            <h2 id="dm-title" className="text-xl font-bold text-[#231F35]">
              Message {messagingTarget.displayName}
            </h2>
            {isPremium ? (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#514B6B] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#835FD6]" />
                  <span>Personalized openers (click to insert)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {personalizedTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setMessageText(tpl.body)}
                      className="rounded-full border border-[#D4CCE2] bg-[#FAF7FC] hover:bg-[#111018] hover:text-white px-3 py-1 text-xs font-semibold text-[#181622] transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-[12px] bg-[#FAF7FC] border border-[#DDD6E8] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#514B6B]">
                <span>Want personalized intro templates?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMessagingTarget(null);
                    onRequireUpgrade?.('Personalized Community Messages');
                  }}
                  className="font-bold text-[#111018] hover:text-[#2D72D2] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Crown className="w-3 h-3 text-[#C98A1A]" />
                  <span>Premium</span>
                </button>
              </div>
            )}
            <textarea
              rows={4}
              required
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Say hi, ask about a committee, or trade prep notes…"
              className="w-full rounded-[14px] border border-[#D4CCE2] bg-[#FAF7FC] p-3.5 text-[16px]"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setMessagingTarget(null)}
                className="rounded-full border border-[#D4CCE2] px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingMsg}
                className="rounded-full bg-[#2D72D2] text-white px-5 py-2 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                {sendingMsg && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Send message</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

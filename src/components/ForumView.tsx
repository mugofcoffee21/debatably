import { useEffect, useState } from 'react';
import { ArrowBigUp, MessageSquare, Plus, Loader2, Trash2, BookOpen } from 'lucide-react';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { SEED_FORUM_POSTS, type SeedForumPost } from '../data/seedData';
import { ReturnToHomeArrow } from './ReturnToHomeArrow';

interface ForumViewProps {
  userUid: string | null;
  userDisplayName: string;
  onRequireAuth: () => void;
  onReturnHome?: () => void;
}

const TOPICS = ['All', 'Resolutions', 'Organizing', 'Chairing', 'Crisis', 'Procedure'];

const TOPIC_DOTS: Record<string, string> = {
  All: 'bg-[#4B76A8]',
  Resolutions: 'bg-[#835FD6]',
  Organizing: 'bg-[#2FA87C]',
  Chairing: 'bg-[#EC7F35]',
  Crisis: 'bg-[#E65B94]',
  Procedure: 'bg-[#EAB308]',
};

export function ForumView({ userUid, userDisplayName, onRequireAuth, onReturnHome }: ForumViewProps) {
  const [posts, setPosts] = useState<SeedForumPost[]>(SEED_FORUM_POSTS);
  const [activeTopic, setActiveTopic] = useState('All');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(true);

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [topicTag, setTopicTag] = useState('Resolutions');
  const [body, setBody] = useState('');
  const [postConsent, setPostConsent] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [forumError, setForumError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getDocs(query(collection(db, 'forumPosts'), where('isPublic', '==', true), limit(40)))
      .then((snap) => {
        if (!active) return;
        const dbPosts: SeedForumPost[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Debater'),
            authorRole: String(data.authorRole || 'Debatably Member'),
            title: String(data.title || ''),
            body: String(data.body || ''),
            topicTag: String(data.topicTag || 'Procedure'),
            upvotes: Number(data.upvotes || 0),
            commentCount: Number(data.commentCount || 0),
            createdAtLabel: 'Just now',
            comments: [],
          };
        });
        setPosts([...dbPosts, ...SEED_FORUM_POSTS]);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCommentsForPost = async (postId: string) => {
    if (postId.startsWith('seed-')) return;
    try {
      const snap = await getDocs(
        query(collection(db, `forumPosts/${postId}/comments`), orderBy('createdAt', 'asc'), limit(30))
      );
      const loaded = snap.docs.map((d) => ({
        id: d.id,
        authorUid: String(d.data().authorUid || ''),
        authorName: String(d.data().authorName || 'Member'),
        body: String(d.data().body || ''),
        createdAtLabel: 'Recent',
      }));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, comments: loaded } : p)));
    } catch {
      // Ignore transient load error
    }
  };

  const handleToggleComments = (postId: string) => {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
    } else {
      setExpandedPostId(postId);
      loadCommentsForPost(postId);
    }
  };

  const handleUpvote = async (post: SeedForumPost) => {
    if (upvotedIds[post.id]) return;
    setUpvotedIds((prev) => ({ ...prev, [post.id]: true }));
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, upvotes: p.upvotes + 1 } : p))
    );

    if (!post.id.startsWith('seed-') && userUid) {
      try {
        await updateDoc(doc(db, 'forumPosts', post.id), {
          upvotes: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if unauthenticated
      }
    }
  };

  const handleAddComment = async (post: SeedForumPost) => {
    if (!replyText.trim()) return;
    if (!userUid) {
      onRequireAuth();
      return;
    }

    const commentText = replyText.trim();
    setReplyText('');
    const tempId = `local-${Date.now()}`;
    const newComment = {
      id: tempId,
      authorUid: userUid,
      authorName: userDisplayName || 'Debater',
      body: commentText,
      createdAtLabel: 'Just now',
    };

    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, commentCount: p.commentCount + 1, comments: [...p.comments, newComment] }
          : p
      )
    );

    if (!post.id.startsWith('seed-')) {
      try {
        const ref = await addDoc(collection(db, `forumPosts/${post.id}/comments`), {
          authorUid: userUid,
          authorName: userDisplayName || 'Debater',
          body: commentText,
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'forumPosts', post.id), {
          commentCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  comments: p.comments.map((c) => (c.id === tempId ? { ...c, id: ref.id } : c)),
                }
              : p
          )
        );
      } catch (err) {
        logFirestoreError(err, OperationType.CREATE, `forumPosts/${post.id}/comments`);
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  commentCount: Math.max(0, p.commentCount - 1),
                  comments: p.comments.filter((c) => c.id !== tempId),
                }
              : p
          )
        );
        setForumError('Could not save your reply right now. Please try again.');
      }
    }
  };

  const handleDeletePost = async (post: SeedForumPost) => {
    if (!userUid || post.isExample || post.authorUid !== userUid) return;
    setForumError(null);
    try {
      await deleteDoc(doc(db, 'forumPosts', post.id));
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `forumPosts/${post.id}`);
      setForumError('Could not delete that post right now.');
    }
  };

  const handleDeleteComment = async (post: SeedForumPost, commentId: string) => {
    if (!userUid) return;
    setForumError(null);
    const previous = post.comments;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              commentCount: Math.max(0, p.commentCount - 1),
              comments: p.comments.filter((c) => c.id !== commentId),
            }
          : p
      )
    );
    if (!post.id.startsWith('seed-') && !commentId.startsWith('local-')) {
      try {
        await deleteDoc(doc(db, `forumPosts/${post.id}/comments`, commentId));
        await updateDoc(doc(db, 'forumPosts', post.id), {
          commentCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        logFirestoreError(err, OperationType.DELETE, `forumPosts/${post.id}/comments/${commentId}`);
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? { ...p, commentCount: previous.length, comments: previous }
              : p
          )
        );
        setForumError('Could not delete that comment right now.');
      }
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !body.trim()) return;
    if (!postConsent) {
      setForumError('Please confirm you agree to publish this post publicly on The Floor.');
      return;
    }
    setForumError(null);
    setPublishing(true);
    try {
      const ref = await addDoc(collection(db, 'forumPosts'), {
        authorUid: userUid,
        authorName: userDisplayName || 'Debater',
        authorRole: 'Debatably Member',
        title: title.trim().slice(0, 160),
        body: body.trim().slice(0, 8000),
        topicTag,
        upvotes: 0,
        commentCount: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPosts((prev) => [
        {
          id: ref.id,
          authorUid: userUid,
          authorName: userDisplayName || 'Debater',
          authorRole: 'Debatably Member',
          title: title.trim(),
          body: body.trim(),
          topicTag,
          upvotes: 0,
          commentCount: 0,
          createdAtLabel: 'Just now',
          comments: [],
        },
        ...prev,
      ]);
      setTitle('');
      setBody('');
      setPostConsent(false);
      setShowComposer(false);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'forumPosts');
      setForumError('Could not publish your post right now. Please try again.');
    } finally {
      setPublishing(false);
    }
  };

  const visiblePosts =
    activeTopic === 'All' ? posts : posts.filter((p) => p.topicTag === activeTopic);

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      {onReturnHome && (
        <div>
          <ReturnToHomeArrow onClick={onReturnHome} />
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="debatably-wordmark text-[3.1rem] sm:text-[4.25rem] text-[#111018] leading-[1.03]">
            The Floor
          </h1>
          <p className="mt-1.5 text-[17px] text-[#3B3552]">
            Guides, committee recaps, and candid tips written by delegates, OC teams, and chairs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (userUid ? setShowComposer((p) => !p) : onRequireAuth())}
          className="cta-lift rounded-full bg-[#2D72D2] text-white font-semibold px-6 py-2.5 text-[15px] hover:bg-[#1E5BB8] inline-flex items-center gap-2 whitespace-nowrap self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Write a post</span>
        </button>
      </div>

      {forumError && (
        <div role="alert" className="rounded-[14px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#991B1B]">
          {forumError}
        </div>
      )}

      {/* Topic Filter Bar */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter posts by topic">
        {TOPICS.map((topic) => {
          const active = activeTopic === topic;
          return (
            <button
              key={topic}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTopic(topic)}
              className={`rounded-full px-4 py-1.5 text-[15px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-2 cursor-pointer ${
                active
                  ? 'bg-[#231F35] text-white'
                  : 'bg-[#FAF7FC] text-[#344054] border border-[#DDD6E8] hover:bg-white'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${TOPIC_DOTS[topic] || 'bg-[#4B76A8]'}`}
                aria-hidden="true"
              />
              <span>{topic}</span>
            </button>
          );
        })}
      </div>

      {showComposer && (
        <form
          onSubmit={handlePublishPost}
          className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 space-y-4"
        >
          <h2 className="text-xl font-bold text-[#231F35]">Take the floor</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="post-title" className="block text-sm font-semibold mb-1">Headline</label>
              <input
                id="post-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What lesson or guide are you sharing?"
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              />
            </div>
            <div>
              <label htmlFor="post-topic" className="block text-sm font-semibold mb-1">Topic</label>
              <select
                id="post-topic"
                value={topicTag}
                onChange={(e) => setTopicTag(e.target.value)}
                className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
              >
                {TOPICS.filter((t) => t !== 'All').map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="post-body" className="block text-sm font-semibold mb-1">Article or post</label>
            <textarea
              id="post-body"
              required
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write clearly like you’re briefing your team before committee…"
              className="w-full rounded-[12px] border border-[#D4CCE2] bg-white px-3.5 py-2.5 text-[16px]"
            />
          </div>
          <label className="flex items-start gap-2.5 text-sm text-[#514B6B] cursor-pointer">
            <input
              type="checkbox"
              checked={postConsent}
              onChange={(e) => setPostConsent(e.target.checked)}
              className="mt-0.5 rounded accent-[#2D72D2]"
            />
            <span>
              I agree to publish this post publicly on The Floor without private student contact details.
            </span>
          </label>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={publishing}
              className="rounded-full bg-[#2D72D2] text-white font-semibold px-6 py-2.5 text-[15px] inline-flex items-center gap-2"
            >
              {publishing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Publish</span>
            </button>
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="rounded-full border border-[#D4CCE2] bg-white px-5 py-2.5 text-[15px] font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-44 rounded-[20px] bg-[#FAF7FC] animate-pulse" />
          <div className="h-44 rounded-[20px] bg-[#FAF7FC] animate-pulse" />
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-[20px] bg-white/90 border border-[#181622]/15 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-[14px] bg-[#E3F9F0] text-[#1A6A4E] flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-[#181622]">
            {activeTopic === 'All' ? 'The floor is open' : `No posts under ${activeTopic} yet`}
          </h2>
          <p className="text-[15.5px] text-[#3B3552] max-w-lg mx-auto">
            There are no placeholder articles here—only real notes and guides shared by debaters. Write the first post to kick off discussion.
          </p>
          <button
            type="button"
            onClick={() => (userUid ? setShowComposer(true) : onRequireAuth())}
            className="mt-1 rounded-full bg-[#2D72D2] hover:bg-[#1E5BB8] text-white font-semibold px-6 py-2.5 text-[15px] inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{userUid ? 'Write the first post' : 'Sign in to write a post'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {visiblePosts.map((post) => {
            const expanded = expandedPostId === post.id;
            const hasUpvoted = Boolean(upvotedIds[post.id]);
            return (
              <article
                key={post.id}
                className="rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 space-y-4"
              >
                <div className="text-sm text-[#514B6B] flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#2D72D2]">{post.topicTag}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.authorRole}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.createdAtLabel}</span>
                </div>

                <h2 className="text-2xl font-bold text-[#231F35]">{post.title}</h2>
                <p className="text-[16px] text-[#344054] leading-relaxed whitespace-pre-wrap">{post.body}</p>

                <div className="pt-3 border-t border-[#E1E5EC] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {post.isExample ? (
                      <span className="rounded-full bg-[#F1ECFB] text-[#4D3B82] px-3.5 py-1 text-xs font-semibold">
                        Starter Guide
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUpvote(post)}
                        aria-pressed={hasUpvoted}
                        className={`rounded-full px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                          hasUpvoted
                            ? 'bg-[#2D72D2] text-white border-[#2D72D2]'
                            : 'bg-white text-[#231F35] border-[#D4CCE2] hover:border-[#2D72D2]'
                        }`}
                      >
                        <ArrowBigUp className="w-4 h-4" />
                        <span className="tabular-nums">{post.upvotes}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      aria-expanded={expanded}
                      className="rounded-full bg-white border border-[#D4CCE2] px-4 py-1.5 text-sm font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span className="tabular-nums">{post.commentCount} comments</span>
                    </button>
                  </div>
                  {!post.isExample && userUid && post.authorUid === userUid && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post)}
                      className="rounded-full border border-[#D8729D]/45 bg-[#FCEBF2] px-3.5 py-1.5 text-xs font-semibold text-[#882D54] hover:bg-[#F8DAE7] inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete post</span>
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="pt-3 border-t border-[#E1E5EC] space-y-3">
                    {post.comments.length === 0 ? (
                      <p className="text-sm text-[#514B6B]">No comments yet. Start the discussion below.</p>
                    ) : (
                      <ul className="divide-y divide-[#E1E5EC]">
                        {post.comments.map((c) => (
                          <li key={c.id} className="py-3 first:pt-1 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#231F35]">
                                {c.authorName}{' '}
                                <span className="font-normal text-[#514B6B]">· {c.createdAtLabel}</span>
                              </div>
                              <p className="text-[15px] text-[#344054] mt-1">{c.body}</p>
                            </div>
                            {userUid && c.authorUid === userUid && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(post, c.id)}
                                aria-label="Delete comment"
                                className="rounded-full p-1.5 text-[#7D7696] hover:text-[#9D2E5D] hover:bg-[#FCEBF2] shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label={`Reply to ${post.title}`}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Add a comment…"
                        className="flex-1 rounded-full border border-[#D4CCE2] bg-white px-4 py-2 text-[15px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(post)}
                        className="rounded-full bg-[#231F35] text-white px-5 py-2 text-sm font-semibold whitespace-nowrap"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

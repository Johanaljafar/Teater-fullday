import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Link2,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Send,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  FriendContact,
  StatusPost,
  UserProfile,
} from '../types/chat';
import {
  MAX_STATUS_POST_TEXT_LENGTH,
  buildSocialEmbedUrl,
  detectUnsupportedShortVideoUrl,
  extractSocialVideoFromText,
  formatRelativeTimeId,
  getYoutubeThumbnailUrl,
  parseSocialVideoUrl,
  validateStatusPostInput,
} from '../utils/videoEmbed';
import { UserAvatar } from './UserAvatar';

type StatusFeedFilter = 'all' | 'friends' | 'video' | 'mine';

interface StatusFeedViewProps {
  myProfile: UserProfile;
  friends: FriendContact[];
  posts: StatusPost[];
  avatarByUid: Record<string, string | undefined>;
  onBackMobile?: () => void;
  onCreatePost: (input: {
    text: string;
    videoUrlInput: string;
  }) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onOpenDirectChat: (friend: FriendContact) => void;
}

interface SocialVideoCardPlayerProps {
  post: StatusPost;
  isActiveInViewport: boolean;
  autoplayEnabled: boolean;
  onRegisterNode: (postId: string, node: HTMLElement | null) => void;
  onRequestActivate: (postId: string) => void;
}

const PLATFORM_LABELS: Record<NonNullable<StatusPost['videoPlatform']>, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

const SocialVideoCardPlayer: React.FC<SocialVideoCardPlayerProps> = ({
  post,
  isActiveInViewport,
  autoplayEnabled,
  onRegisterNode,
  onRequestActivate,
}) => {
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [manualPlayRequested, setManualPlayRequested] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onRegisterNode(post.id, containerRef.current);
    return () => onRegisterNode(post.id, null);
  }, [post.id, onRegisterNode]);

  useEffect(() => {
    if (!isActiveInViewport) {
      setManualPlayRequested(false);
    }
  }, [isActiveInViewport]);

  if (!post.videoPlatform || !post.videoId || !post.videoKind || !post.videoUrl) {
    return null;
  }

  const isVertical =
    post.videoPlatform === 'tiktok' ||
    post.videoKind === 'shorts' ||
    post.videoKind === 'reel';
  const isIgStandardPost =
    post.videoPlatform === 'instagram' && post.videoKind === 'post';

  const shouldRenderPlayingIframe =
    manualPlayRequested || (autoplayEnabled && isActiveInViewport && !manuallyPaused);

  const embedUrl = shouldRenderPlayingIframe
    ? buildSocialEmbedUrl(
        {
          platform: post.videoPlatform,
          videoId: post.videoId,
          kind: post.videoKind,
        },
        {
          autoplay: true,
          muted: !manualPlayRequested,
        }
      )
    : '';

  const ytThumb =
    post.videoPlatform === 'youtube'
      ? getYoutubeThumbnailUrl(post.videoId)
      : null;

  const platformName =
    post.videoPlatform === 'youtube' && post.videoKind === 'shorts'
      ? 'YouTube Shorts'
      : post.videoPlatform === 'instagram' && post.videoKind === 'reel'
        ? 'Instagram Reels'
        : PLATFORM_LABELS[post.videoPlatform];

  const handleTogglePlay = () => {
    if (shouldRenderPlayingIframe) {
      setManualPlayRequested(false);
      setManuallyPaused(true);
    } else {
      setManuallyPaused(false);
      setManualPlayRequested(true);
      onRequestActivate(post.id);
    }
  };

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="rounded-xl overflow-hidden bg-[#0B0C12] border border-white/10">
        <div
          className={
            isVertical
              ? 'w-full max-w-[330px] mx-auto aspect-[9/16] relative bg-[#0B0C12]'
              : isIgStandardPost
                ? 'w-full max-w-[420px] mx-auto aspect-[4/5] relative bg-[#0B0C12]'
                : 'w-full aspect-video relative bg-[#0B0C12]'
          }
        >
          {shouldRenderPlayingIframe && embedUrl ? (
            <iframe
              key={`${post.id}-${manualPlayRequested ? 'sound' : 'muted'}`}
              src={embedUrl}
              title={`Video ${platformName} dari ${post.authorName}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="w-full h-full border-0"
            />
          ) : (
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={`Putar video ${platformName} dari ${post.authorName}`}
              className="w-full h-full relative flex flex-col items-center justify-center gap-3 text-center p-6 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            >
              {ytThumb && !thumbFailed && (
                <img
                  src={ytThumb}
                  alt={`Pratinjau video ${platformName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setThumbFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover opacity-65 group-hover:opacity-80 transition-opacity"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/30"
              />
              <span className="relative z-10 w-14 h-14 rounded-full bg-[#6366F1] group-hover:bg-[#5558E3] text-white flex items-center justify-center shadow-xl transition-transform group-hover:scale-105">
                <Play className="w-6 h-6 ml-0.5 fill-current" aria-hidden="true" />
              </span>
              <span className="relative z-10 text-xs font-medium text-white">
                Putar Video {platformName}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A2A5B8]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium text-[#C4C7D6]">{platformName}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {shouldRenderPlayingIframe
              ? manualPlayRequested
                ? 'Sedang diputar'
                : 'Otomatis putar (senyap)'
              : 'Dijeda'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#E4E6F0] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {shouldRenderPlayingIframe ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Jeda</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Putar</span>
              </>
            )}
          </button>

          {post.videoUrl.startsWith('https://') && (
            <a
              href={post.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#A5A8FF] hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Sumber</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export const StatusFeedView: React.FC<StatusFeedViewProps> = ({
  myProfile,
  friends,
  posts,
  avatarByUid,
  onBackMobile,
  onCreatePost,
  onDeletePost,
  onOpenDirectChat,
}) => {
  const [textInput, setTextInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showUrlField, setShowUrlField] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFeedFilter>('all');
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);
  const [activeVisiblePostId, setActiveVisiblePostId] = useState<string | null>(
    null
  );
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const feedScrollRef = useRef<HTMLDivElement>(null);
  const videoNodeMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const visibilityRatioRef = useRef<Map<string, number>>(new Map());

  const friendByUid = useMemo(() => {
    const map = new Map<string, FriendContact>();
    for (const f of friends) {
      map.set(f.uid, f);
    }
    return map;
  }, [friends]);

  const detectedComposerVideo = useMemo(() => {
    if (videoUrlInput.trim()) {
      return parseSocialVideoUrl(videoUrlInput);
    }
    if (textInput.trim()) {
      return extractSocialVideoFromText(textInput);
    }
    return null;
  }, [textInput, videoUrlInput]);

  const shortTikTokWarning = useMemo(() => {
    if (detectedComposerVideo) return false;
    return (
      detectUnsupportedShortVideoUrl(videoUrlInput) === 'tiktok-short' ||
      detectUnsupportedShortVideoUrl(textInput) === 'tiktok-short'
    );
  }, [detectedComposerVideo, textInput, videoUrlInput]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (filter === 'friends') {
        return post.uid === myProfile.uid || friendByUid.has(post.uid);
      }
      if (filter === 'video') {
        return Boolean(post.videoPlatform && post.videoId);
      }
      if (filter === 'mine') {
        return post.uid === myProfile.uid;
      }
      return true;
    });
  }, [posts, filter, myProfile.uid, friendByUid]);

  const registerVideoNode = useMemo(
    () => (postId: string, node: HTMLElement | null) => {
      if (node) {
        videoNodeMapRef.current.set(postId, node);
      } else {
        videoNodeMapRef.current.delete(postId);
        visibilityRatioRef.current.delete(postId);
      }
    },
    []
  );

  // Automatically track which video card is most visible in the scroll viewport
  useEffect(() => {
    if (!autoplayEnabled) {
      setActiveVisiblePostId(null);
      return;
    }

    const videoPosts = filteredPosts.filter(
      (p) => Boolean(p.videoPlatform && p.videoId)
    );
    if (videoPosts.length === 0) {
      setActiveVisiblePostId(null);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setActiveVisiblePostId(videoPosts[0].id);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.statusVideoId;
          if (!id) continue;
          visibilityRatioRef.current.set(
            id,
            entry.isIntersecting ? entry.intersectionRatio : 0
          );
        }

        let bestId: string | null = null;
        let bestRatio = 0.45;
        for (const [id, ratio] of visibilityRatioRef.current.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        setActiveVisiblePostId(bestId);
      },
      {
        root: feedScrollRef.current,
        threshold: [0, 0.25, 0.5, 0.75, 1],
      }
    );

    for (const post of videoPosts) {
      const node = videoNodeMapRef.current.get(post.id);
      if (node) {
        node.dataset.statusVideoId = post.id;
        observer.observe(node);
      }
    }

    return () => {
      observer.disconnect();
    };
  }, [autoplayEnabled, filteredPosts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError(null);
    setComposerNotice(null);

    const check = validateStatusPostInput({
      text: textInput,
      videoUrlInput,
    });
    if (!check.valid) {
      setComposerError(check.error || 'Periksa kembali isi status Anda.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreatePost({
        text: textInput,
        videoUrlInput,
      });
      setTextInput('');
      setVideoUrlInput('');
      setShowUrlField(false);
      setComposerNotice('Status berhasil dibagikan ke Beranda.');
      window.setTimeout(() => setComposerNotice(null), 3000);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Gagal membagikan status.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (postId: string) => {
    setDeletingPostId(postId);
    try {
      await onDeletePost(postId);
    } finally {
      setDeletingPostId(null);
    }
  };

  const videoCount = useMemo(
    () => posts.filter((p) => Boolean(p.videoPlatform && p.videoId)).length,
    [posts]
  );

  return (
    <section
      aria-label="Beranda Status"
      className="flex flex-col h-full bg-[#0F1016]"
    >
      {/* Compact Sticky Header (56px) */}
      <header className="h-14 px-4 sm:px-6 border-b border-white/10 bg-[#14151E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              aria-label="Kembali ke beranda obrolan"
              onClick={onBackMobile}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-[#C4C7D6] hover:text-white hover:bg-white/5 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <h1 className="font-display text-base font-semibold text-white truncate">
            Beranda Status
          </h1>
        </div>

        <button
          type="button"
          aria-pressed={autoplayEnabled}
          onClick={() => setAutoplayEnabled((prev) => !prev)}
          className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            autoplayEnabled
              ? 'bg-[#212438] border-[#6366F1]/60 text-[#C7CAFF]'
              : 'bg-[#1A1C28] border-white/10 text-[#A2A5B8] hover:text-white'
          }`}
        >
          {autoplayEnabled ? (
            <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{autoplayEnabled ? 'Putar Otomatis' : 'Putar Manual'}</span>
        </button>
      </header>

      {/* Scrollable Feed Canvas */}
      <div
        ref={feedScrollRef}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Status Composer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-2xl bg-[#171822] border border-white/10 p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-start gap-3">
              <UserAvatar
                name={myProfile.name}
                photoUrl={myProfile.photoUrl}
                size="md"
                accentFallback
              />

              <div className="min-w-0 flex-1 space-y-2.5">
                <label htmlFor="status-post-textarea" className="sr-only">
                  Tulis status atau tempel tautan video
                </label>
                <textarea
                  id="status-post-textarea"
                  rows={3}
                  maxLength={MAX_STATUS_POST_TEXT_LENGTH}
                  placeholder="Bagikan momen atau tempel link YouTube, TikTok, atau Instagram..."
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />

                {showUrlField && (
                  <div className="relative">
                    <label htmlFor="status-video-url-input" className="sr-only">
                      Tautan video YouTube, TikTok, atau Instagram
                    </label>
                    <Link2
                      className="w-4 h-4 text-[#8D90A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="status-video-url-input"
                      type="url"
                      placeholder="https://youtube.com/... · tiktok.com/... · instagram.com/reel/..."
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      className="w-full min-h-[42px] pl-10 pr-10 py-2 rounded-xl bg-[#1C1E2B] border border-white/10 text-xs sm:text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                    />
                    {videoUrlInput && (
                      <button
                        type="button"
                        aria-label="Hapus tautan video"
                        onClick={() => setVideoUrlInput('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[#8D90A6] hover:text-white"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}

                {detectedComposerVideo && (
                  <div className="rounded-xl bg-[#11121A] border border-[#6366F1]/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        Video terdeteksi · {detectedComposerVideo.platformLabel}
                      </p>
                      <p className="text-[11px] text-[#A2A5B8] truncate mt-0.5">
                        Akan otomatis diputar saat muncul di Beranda Status.
                      </p>
                    </div>
                    {videoUrlInput && (
                      <button
                        type="button"
                        onClick={() => setVideoUrlInput('')}
                        className="text-xs font-medium text-[#FCA5A5] hover:text-white shrink-0"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                )}

                {shortTikTokWarning && (
                  <p className="text-xs text-[#FCD34D] bg-[#292213] border border-[#F59E0B]/30 rounded-xl px-3.5 py-2">
                    Gunakan tautan penuh tiktok.com/@nama/video/... (bukan
                    vt.tiktok.com) agar video dapat diputar otomatis di beranda.
                  </p>
                )}
              </div>
            </div>

            {composerError && (
              <p
                role="alert"
                className="text-xs text-[#FCA5A5] bg-[#2D181B] border border-[#F87171]/30 rounded-xl px-3.5 py-2.5"
              >
                {composerError}
              </p>
            )}

            {composerNotice && (
              <p
                role="status"
                className="text-xs text-[#6EE7B7] bg-[#132920] border border-[#10B981]/30 rounded-xl px-3.5 py-2.5"
              >
                {composerNotice}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowUrlField((prev) => !prev)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showUrlField || detectedComposerVideo
                      ? 'bg-[#212438] border-[#6366F1]/60 text-[#C7CAFF]'
                      : 'bg-[#222432] hover:bg-[#2C2F42] border-white/10 text-[#C4C7D6]'
                  }`}
                >
                  <Video className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Tautan Video</span>
                </button>

                <span className="text-[11px] font-mono tabular-nums text-[#8D90A6]">
                  {textInput.length}/{MAX_STATUS_POST_TEXT_LENGTH}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Membagikan...' : 'Posting Status'}</span>
              </button>
            </div>
          </form>

          {/* Feed Filter Segmented Bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div
              role="group"
              aria-label="Filter beranda status"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#171822] border border-white/10"
            >
              {(
                [
                  { id: 'all', label: `Semua (${posts.length})` },
                  { id: 'friends', label: 'Teman' },
                  { id: 'video', label: `Video (${videoCount})` },
                  { id: 'mine', label: 'Saya' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[#2A2D40] text-white'
                      : 'text-[#8D90A6] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <p className="text-xs text-[#8D90A6]">
              YouTube · TikTok · Instagram
            </p>
          </div>

          {/* Timeline Feed Items */}
          {filteredPosts.length === 0 ? (
            <div className="rounded-2xl bg-[#171822] border border-white/10 p-8 text-center space-y-2">
              <p className="font-display text-base font-semibold text-white">
                {filter === 'video'
                  ? 'Belum ada status video'
                  : filter === 'friends'
                    ? 'Belum ada status dari teman'
                    : filter === 'mine'
                      ? 'Anda belum membagikan status'
                      : 'Beranda Status masih kosong'}
              </p>
              <p className="text-xs text-[#A2A5B8] max-w-sm mx-auto leading-relaxed">
                Tulis kabar terbaru atau tempel link YouTube, TikTok, maupun
                Instagram Reels di atas agar otomatis diputar di beranda.
              </p>
            </div>
          ) : (
            <div className="space-y-4 pb-6" data-testid="status-feed-list">
              {filteredPosts.map((post) => {
                const isMine = post.uid === myProfile.uid;
                const friend = friendByUid.get(post.uid);
                const resolvedAvatar =
                  avatarByUid[post.uid] || post.authorPhotoUrl;
                const timeText = formatRelativeTimeId(post.createdAt);
                const hideRedundantUrlText =
                  Boolean(post.videoUrl) &&
                  post.text.trim() === post.videoUrl?.trim();

                return (
                  <article
                    key={post.id}
                    className="rounded-2xl bg-[#171822] border border-white/10 p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          name={post.authorName}
                          photoUrl={resolvedAvatar}
                          size="md"
                          accentFallback={isMine}
                          showOnlineDot={Boolean(friend)}
                          online={Boolean(friend?.online)}
                          dotBorderClass="border-[#171822]"
                        />
                        <div className="min-w-0">
                          <h2 className="text-sm font-semibold text-white truncate">
                            {post.authorName}
                          </h2>
                          <p className="text-xs text-[#8D90A6] flex items-center gap-1.5 truncate">
                            <span>{timeText}</span>
                            {isMine ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#A5A8FF]">Anda</span>
                              </>
                            ) : friend ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#34D399]">Teman</span>
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isMine && friend && (
                          <button
                            type="button"
                            onClick={() => onOpenDirectChat(friend)}
                            aria-label={`Kirim pesan ke ${friend.name}`}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#C4C7D6] hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <MessageSquare
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Pesan</span>
                          </button>
                        )}

                        {isMine && (
                          <button
                            type="button"
                            disabled={deletingPostId === post.id}
                            onClick={() => void handleDelete(post.id)}
                            aria-label="Hapus status ini"
                            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#222432] hover:bg-[#2D181B] border border-white/10 hover:border-[#F87171]/30 text-xs font-medium text-[#A2A5B8] hover:text-[#FCA5A5] inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                          >
                            {deletingPostId === post.id ? (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash2
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {post.text && !hideRedundantUrlText && (
                      <p className="text-sm sm:text-[15px] text-[#ECEDF5] leading-relaxed whitespace-pre-wrap break-words">
                        {post.text}
                      </p>
                    )}

                    {post.videoPlatform && post.videoId && post.videoUrl && (
                      <SocialVideoCardPlayer
                        post={post}
                        isActiveInViewport={activeVisiblePostId === post.id}
                        autoplayEnabled={autoplayEnabled}
                        onRegisterNode={registerVideoNode}
                        onRequestActivate={(id) => setActiveVisiblePostId(id)}
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

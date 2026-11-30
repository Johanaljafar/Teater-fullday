import type { VideoKind, VideoPlatform } from '../types/chat';

export const MAX_STATUS_POST_TEXT_LENGTH = 600;
export const MAX_STATUS_VIDEO_URL_LENGTH = 500;

export interface ParsedSocialVideo {
  platform: VideoPlatform;
  videoId: string;
  kind: VideoKind;
  canonicalUrl: string;
  isVertical: boolean;
  platformLabel: string;
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const TIKTOK_ID_RE = /^\d{8,25}$/;
const INSTAGRAM_CODE_RE = /^[a-zA-Z0-9_-]{5,32}$/;

const URL_TOKEN_RE = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[),.;!?]+$/g, '');
}

function normalizeCandidateUrl(raw: string): URL | null {
  const trimmed = stripTrailingPunctuation(raw.trim());
  if (!trimmed || trimmed.length > MAX_STATUS_VIDEO_URL_LENGTH) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (
      /^(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|instagram\.com)\//i.test(
        candidate
      )
    ) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function detectUnsupportedShortVideoUrl(
  raw: string
): 'tiktok-short' | null {
  const tokens = raw.match(URL_TOKEN_RE) ?? [raw.trim()];
  for (const token of tokens) {
    const u = normalizeCandidateUrl(token);
    if (!u) continue;
    const host = u.hostname.toLowerCase();
    if (
      host === 'vt.tiktok.com' ||
      host === 'vm.tiktok.com' ||
      (host.endsWith('tiktok.com') && /^\/t\/[a-zA-Z0-9_-]+/i.test(u.pathname))
    ) {
      return 'tiktok-short';
    }
  }
  return null;
}

export function parseSocialVideoUrl(rawUrl: string): ParsedSocialVideo | null {
  const url = normalizeCandidateUrl(rawUrl);
  if (!url) return null;

  const host = url.hostname.toLowerCase();
  const segments = url.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  // 1. YouTube & YouTube Shorts
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com'
  ) {
    let videoId = '';
    let kind: VideoKind = 'video';

    if (host === 'youtu.be' && segments[0]) {
      videoId = segments[0];
    } else if (segments[0] === 'watch') {
      videoId = url.searchParams.get('v')?.trim() || '';
    } else if (
      (segments[0] === 'shorts' ||
        segments[0] === 'embed' ||
        segments[0] === 'live') &&
      segments[1]
    ) {
      videoId = segments[1];
      if (segments[0] === 'shorts') {
        kind = 'shorts';
      }
    }

    if (YOUTUBE_ID_RE.test(videoId)) {
      const canonicalUrl =
        kind === 'shorts'
          ? `https://www.youtube.com/shorts/${videoId}`
          : `https://www.youtube.com/watch?v=${videoId}`;
      return {
        platform: 'youtube',
        videoId,
        kind,
        canonicalUrl,
        isVertical: kind === 'shorts',
        platformLabel: kind === 'shorts' ? 'YouTube Shorts' : 'YouTube',
      };
    }
    return null;
  }

  // 2. TikTok (standard /@user/video/ID, /video/ID, /embed/v2/ID, /player/v1/ID)
  if (
    host === 'tiktok.com' ||
    host === 'www.tiktok.com' ||
    host === 'm.tiktok.com'
  ) {
    let videoId = '';
    const videoIdx = segments.findIndex(
      (seg) => seg.toLowerCase() === 'video'
    );
    if (videoIdx !== -1 && segments[videoIdx + 1]) {
      videoId = segments[videoIdx + 1];
    } else if (
      segments[0] === 'embed' &&
      segments[1] === 'v2' &&
      segments[2]
    ) {
      videoId = segments[2];
    } else if (
      segments[0] === 'player' &&
      segments[1] === 'v1' &&
      segments[2]
    ) {
      videoId = segments[2];
    }

    if (TIKTOK_ID_RE.test(videoId)) {
      return {
        platform: 'tiktok',
        videoId,
        kind: 'video',
        canonicalUrl: `https://www.tiktok.com/video/${videoId}`,
        isVertical: true,
        platformLabel: 'TikTok',
      };
    }
    return null;
  }

  // 3. Instagram (Reels, Posts, IGTV)
  if (
    host === 'instagram.com' ||
    host === 'www.instagram.com' ||
    host === 'm.instagram.com'
  ) {
    const first = (segments[0] || '').toLowerCase();
    const second = segments[1] || '';

    // Support both /reel/CODE and /username/reel/CODE
    let routeType = '';
    let code = '';
    if (
      first === 'reel' ||
      first === 'reels' ||
      first === 'p' ||
      first === 'tv'
    ) {
      routeType = first;
      code = second;
    } else if (
      segments[1] &&
      ['reel', 'reels', 'p', 'tv'].includes(segments[1].toLowerCase()) &&
      segments[2]
    ) {
      routeType = segments[1].toLowerCase();
      code = segments[2];
    }

    if (INSTAGRAM_CODE_RE.test(code)) {
      const isReel = routeType === 'reel' || routeType === 'reels' || routeType === 'tv';
      const kind: VideoKind = isReel ? 'reel' : 'post';
      const pathSegment = isReel ? 'reel' : 'p';
      return {
        platform: 'instagram',
        videoId: code,
        kind,
        canonicalUrl: `https://www.instagram.com/${pathSegment}/${code}/`,
        isVertical: isReel,
        platformLabel: isReel ? 'Instagram Reels' : 'Instagram',
      };
    }
    return null;
  }

  return null;
}

export function extractSocialVideoFromText(
  text: string
): ParsedSocialVideo | null {
  const matches = text.match(URL_TOKEN_RE);
  if (!matches) return null;
  for (const token of matches) {
    const parsed = parseSocialVideoUrl(token);
    if (parsed) return parsed;
  }
  return null;
}

export function buildSocialEmbedUrl(
  parsed: Pick<ParsedSocialVideo, 'platform' | 'videoId' | 'kind'>,
  options: { autoplay: boolean; muted: boolean }
): string {
  const auto = options.autoplay ? '1' : '0';
  const mute = options.muted ? '1' : '0';

  if (parsed.platform === 'youtube') {
    if (!YOUTUBE_ID_RE.test(parsed.videoId)) return '';
    const params = new URLSearchParams({
      autoplay: auto,
      mute,
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      loop: '1',
      playlist: parsed.videoId,
    });
    return `https://www.youtube.com/embed/${parsed.videoId}?${params.toString()}`;
  }

  if (parsed.platform === 'tiktok') {
    if (!TIKTOK_ID_RE.test(parsed.videoId)) return '';
    const params = new URLSearchParams({
      autoplay: auto,
      muted: mute,
      controls: '1',
      loop: '1',
      music_info: '1',
      description: '0',
    });
    return `https://www.tiktok.com/player/v1/${parsed.videoId}?${params.toString()}`;
  }

  if (parsed.platform === 'instagram') {
    if (!INSTAGRAM_CODE_RE.test(parsed.videoId)) return '';
    const pathSegment = parsed.kind === 'reel' ? 'reel' : 'p';
    const params = new URLSearchParams({
      autoplay: auto,
      muted: mute,
    });
    return `https://www.instagram.com/${pathSegment}/${parsed.videoId}/embed/?${params.toString()}`;
  }

  return '';
}

export function getYoutubeThumbnailUrl(videoId: string): string | null {
  if (!YOUTUBE_ID_RE.test(videoId)) return null;
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function formatRelativeTimeId(
  timestampMs: number,
  nowMs: number = Date.now()
): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  const date = new Date(timestampMs);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

export interface StatusPostValidationResult {
  valid: boolean;
  text: string;
  video: ParsedSocialVideo | null;
  error?: string;
}

export function validateStatusPostInput(input: {
  text: string;
  videoUrlInput: string;
}): StatusPostValidationResult {
  const cleanText = input.text.trim();
  const cleanVideoInput = input.videoUrlInput.trim();

  if (cleanText.length > MAX_STATUS_POST_TEXT_LENGTH) {
    return {
      valid: false,
      text: cleanText.slice(0, MAX_STATUS_POST_TEXT_LENGTH),
      video: null,
      error: `Teks status maksimal ${MAX_STATUS_POST_TEXT_LENGTH} karakter.`,
    };
  }

  let parsedVideo: ParsedSocialVideo | null = null;
  if (cleanVideoInput) {
    parsedVideo = parseSocialVideoUrl(cleanVideoInput);
    if (!parsedVideo) {
      if (detectUnsupportedShortVideoUrl(cleanVideoInput) === 'tiktok-short') {
        return {
          valid: false,
          text: cleanText,
          video: null,
          error:
            'Gunakan tautan penuh tiktok.com/@nama/video/... (bukan tautan pendek vt.tiktok.com) agar video dapat diputar otomatis.',
        };
      }
      return {
        valid: false,
        text: cleanText,
        video: null,
        error:
          'Tautan video tidak dikenali. Gunakan tautan YouTube, TikTok, atau Instagram Reels/Post.',
      };
    }
  } else if (cleanText) {
    parsedVideo = extractSocialVideoFromText(cleanText);
  }

  if (!cleanText && !parsedVideo) {
    return {
      valid: false,
      text: '',
      video: null,
      error:
        'Tulis status atau tempel tautan video YouTube, TikTok, atau Instagram terlebih dahulu.',
    };
  }

  return {
    valid: true,
    text: cleanText,
    video: parsedVideo,
  };
}

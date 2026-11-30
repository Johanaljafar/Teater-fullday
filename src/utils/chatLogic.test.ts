import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePin,
  normalizePin,
  isValidPin,
  getPrivateChatId,
  validateSharedFileMeta,
  sanitizeStorageFileName,
  formatFileSize,
  getFileExtensionLabel,
  validateAuthInput,
  validateStatusText,
  validateMessageText,
  formatTimeLabel,
  resolveAppScreenPhase,
  getUnreadRecipientMessageIds,
  shouldTriggerReadReceipts,
  isTypingStatusFresh,
  insertEmojiAtCursor,
  hasNewIncomingMessageFromOtherUser,
  filterVisibleMessages,
  validateReportInput,
  validateAvatarPhotoUrl,
  getFriendRequestId,
  isIncomingFriendRequestForUser,
  sortFriendRequestsNewestFirst,
  filterActiveStageAttendees,
  STAGE_PRESENCE_EXPIRY_MS,
  TYPING_EXPIRY_MS,
  MAX_SHARED_FILE_BYTES,
  MAX_AVATAR_URL_LENGTH,
} from './chatLogic';
import { STAGE_EMOJIS, STAGE_EMOJI_CATEGORIES } from './stageEmojis';
import {
  DEFAULT_STAGE_SOUND_SETTINGS,
  STAGE_SOUND_OPTIONS,
  parseStageSoundSettings,
} from './stageSound';
import {
  buildSocialEmbedUrl,
  detectUnsupportedShortVideoUrl,
  extractSocialVideoFromText,
  formatRelativeTimeId,
  parseSocialVideoUrl,
  validateStatusPostInput,
} from './videoEmbed';
import {
  base64ToUint8Array,
  splitFileBytesIntoBase64Chunks,
  uint8ArrayToBase64,
} from './fileShare';
import {
  MAX_AUDIO_DATA_URI_LENGTH,
  formatCallDuration,
  formatVoiceDuration,
  normalizeAudioMimeType,
  validateAudioDataUri,
} from './audioNote';

test('generatePin creates 8-char unambiguous uppercase PIN', () => {
  const pin = generatePin();
  assert.equal(pin.length, 8);
  assert.equal(isValidPin(pin), true);
  assert.equal(/[01IO]/.test(pin), false);
});

test('normalizePin and isValidPin validate 8-char codes', () => {
  assert.equal(normalizePin(' ab-12 cd34 '), 'AB12CD34');
  assert.equal(isValidPin('ab12cd34'), true);
  assert.equal(isValidPin('AB12'), false);
  assert.equal(isValidPin('AB12CD3!'), false);
});

test('getPrivateChatId sorts UIDs deterministically', () => {
  assert.equal(getPrivateChatId('uidB', 'uidA'), 'uidA_uidB');
  assert.equal(getPrivateChatId('uidA', 'uidB'), 'uidA_uidB');
  assert.throws(() => getPrivateChatId('same', 'same'));
});

test('validateSharedFileMeta enforces 10MB size and name limits', () => {
  const valid = validateSharedFileMeta({
    name: 'rundown-acara.pdf',
    size: 2 * 1024 * 1024,
    type: 'application/pdf',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.fileName, 'rundown-acara.pdf');

  const tooBig = validateSharedFileMeta({
    name: 'video-besar.mp4',
    size: MAX_SHARED_FILE_BYTES + 1,
    type: 'video/mp4',
  });
  assert.equal(tooBig.valid, false);
  assert.ok(tooBig.error);

  const empty = validateSharedFileMeta({
    name: 'kosong.txt',
    size: 0,
    type: 'text/plain',
  });
  assert.equal(empty.valid, false);
});

test('sanitizeStorageFileName, formatFileSize, and getFileExtensionLabel work cleanly', () => {
  assert.equal(
    sanitizeStorageFileName(' Naskah Teater (Final).pdf '),
    'Naskah_Teater_Final_.pdf'
  );
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(256000), '250 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.5 MB');
  assert.equal(getFileExtensionLabel('skrip-teater.pdf', 'application/pdf'), 'PDF');
  assert.equal(getFileExtensionLabel('berkas', 'text/plain'), 'PLAIN');
});

test('validateAuthInput enforces required fields and length rules', () => {
  const badReg = validateAuthInput({
    mode: 'register',
    name: '   ',
    email: 'not-an-email',
    password: '123',
  });
  assert.equal(badReg.valid, false);
  assert.ok(badReg.errors.name);
  assert.ok(badReg.errors.email);
  assert.ok(badReg.errors.password);

  const okLogin = validateAuthInput({
    mode: 'login',
    name: '',
    email: 'user@example.com',
    password: 'secret123',
  });
  assert.equal(okLogin.valid, true);
});

test('validateStatusText and validateMessageText enforce length boundaries', () => {
  assert.equal(validateStatusText('a'.repeat(200)).length, 140);
  assert.equal(validateMessageText('   ').valid, false);
  assert.equal(validateMessageText('Halo panggung!').valid, true);
  assert.equal(validateMessageText('x'.repeat(2001)).valid, false);
});

test('formatTimeLabel returns zero-padded HH:mm', () => {
  const sample = new Date(2026, 10, 29, 9, 5).getTime();
  assert.equal(formatTimeLabel(sample), '09:05');
});

test('resolveAppScreenPhase prioritizes null auth, auth-loading, profile-loading, and main cleanly', () => {
  assert.equal(
    resolveAppScreenPhase({
      authReady: false,
      firebaseUser: undefined,
      hasActiveProfile: false,
    }),
    'auth-loading'
  );
  assert.equal(
    resolveAppScreenPhase({
      authReady: false,
      firebaseUser: null,
      hasActiveProfile: false,
    }),
    'auth'
  );
  assert.equal(
    resolveAppScreenPhase({
      authReady: true,
      firebaseUser: undefined,
      hasActiveProfile: false,
    }),
    'auth'
  );
  assert.equal(
    resolveAppScreenPhase({
      authReady: true,
      firebaseUser: null,
      hasActiveProfile: false,
    }),
    'auth'
  );
  assert.equal(
    resolveAppScreenPhase({
      authReady: true,
      firebaseUser: { uid: 'user_1' },
      hasActiveProfile: false,
    }),
    'profile-loading'
  );
  assert.equal(
    resolveAppScreenPhase({
      authReady: true,
      firebaseUser: { uid: 'user_1' },
      hasActiveProfile: true,
    }),
    'main'
  );
});

test('getUnreadRecipientMessageIds filters unread incoming messages in private chats only', () => {
  const sample = [
    { id: 'm1', uid: 'me', read: false },
    { id: 'm2', uid: 'friend', read: false },
    { id: 'm3', uid: 'friend', read: true },
    { id: 'm4', uid: 'friend' },
  ];
  assert.deepEqual(getUnreadRecipientMessageIds(sample, 'me', true), []);
  assert.deepEqual(getUnreadRecipientMessageIds(sample, 'me', false), [
    'm2',
    'm4',
  ]);
});

test('shouldTriggerReadReceipts requires visible tab, private chat, and active room view', () => {
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: true,
      isTabVisible: true,
      desktopSection: 'chat',
      mobileView: 'chat',
      isDesktopViewport: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: false,
      isTabVisible: false,
      desktopSection: 'chat',
      mobileView: 'chat',
      isDesktopViewport: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: false,
      isTabVisible: true,
      desktopSection: 'chat',
      mobileView: 'home',
      isDesktopViewport: false,
    }),
    false
  );
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: false,
      isTabVisible: true,
      desktopSection: 'chat',
      mobileView: 'chat',
      isDesktopViewport: false,
    }),
    true
  );
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: false,
      isTabVisible: true,
      desktopSection: 'chat',
      mobileView: 'home',
      isDesktopViewport: true,
    }),
    true
  );
  assert.equal(
    shouldTriggerReadReceipts({
      isGroup: false,
      isTabVisible: true,
      desktopSection: 'profile',
      mobileView: 'profile',
      isDesktopViewport: true,
    }),
    false
  );
});

test('isTypingStatusFresh checks isTyping flag and 6-second staleness window', () => {
  const now = 1_700_000_000_000;
  assert.equal(isTypingStatusFresh(null, now), false);
  assert.equal(
    isTypingStatusFresh({ isTyping: false, updatedAt: now }, now),
    false
  );
  assert.equal(
    isTypingStatusFresh({ isTyping: true, updatedAt: now - 1500 }, now),
    true
  );
  assert.equal(
    isTypingStatusFresh(
      { isTyping: true, updatedAt: now - TYPING_EXPIRY_MS - 1 },
      now
    ),
    false
  );
});

test('insertEmojiAtCursor inserts emoji at caret or replaces selection', () => {
  assert.deepEqual(insertEmojiAtCursor('Halo panggung', '🎭'), {
    nextText: 'Halo panggung🎭',
    nextCaret: 15,
  });
  assert.deepEqual(insertEmojiAtCursor('Cek sound ya', '🎤', 4, 4), {
    nextText: 'Cek 🎤sound ya',
    nextCaret: 6,
  });
  assert.deepEqual(insertEmojiAtCursor('Ganti ini', '👏', 6, 9), {
    nextText: 'Ganti 👏',
    nextCaret: 8,
  });
});

test('STAGE_EMOJIS provides unique theater-themed emojis across categories', () => {
  assert.ok(STAGE_EMOJIS.length >= 16);
  const uniqueEmojis = new Set(STAGE_EMOJIS.map((item) => item.emoji));
  assert.equal(uniqueEmojis.size, STAGE_EMOJIS.length);
  const categoryIds = new Set(STAGE_EMOJI_CATEGORIES.map((c) => c.id));
  for (const item of STAGE_EMOJIS) {
    assert.ok(item.label.trim().length > 0);
    assert.ok(categoryIds.has(item.category));
  }
});

test('hasNewIncomingMessageFromOtherUser ignores known IDs and own messages', () => {
  const known = new Set(['m1', 'm2']);
  assert.equal(
    hasNewIncomingMessageFromOtherUser(
      known,
      [
        { id: 'm1', uid: 'friend' },
        { id: 'm2', uid: 'me' },
        { id: 'm3', uid: 'me' },
      ],
      'me'
    ),
    false
  );
  assert.equal(
    hasNewIncomingMessageFromOtherUser(
      known,
      [
        { id: 'm1', uid: 'friend' },
        { id: 'm4', uid: 'friend' },
      ],
      'me'
    ),
    true
  );
});

test('parseStageSoundSettings validates stored JSON and falls back cleanly', () => {
  assert.deepEqual(
    parseStageSoundSettings(null),
    DEFAULT_STAGE_SOUND_SETTINGS
  );
  assert.deepEqual(
    parseStageSoundSettings('{invalid-json'),
    DEFAULT_STAGE_SOUND_SETTINGS
  );
  assert.deepEqual(
    parseStageSoundSettings(
      JSON.stringify({ enabled: false, soundId: 'gong-cue' })
    ),
    { enabled: false, soundId: 'gong-cue' }
  );
  assert.deepEqual(
    parseStageSoundSettings(
      JSON.stringify({ enabled: true, soundId: 'unknown-tone' })
    ),
    { enabled: true, soundId: 'stage-chime' }
  );
  assert.equal(STAGE_SOUND_OPTIONS.length, 3);
});

test('filterVisibleMessages hides messages sent by blocked users', () => {
  const sample = [
    { id: 'm1', uid: 'me', text: 'Halo' },
    { id: 'm2', uid: 'blocked_user', text: 'Spam' },
    { id: 'm3', uid: 'friend_ok', text: 'Siap' },
  ];
  assert.deepEqual(filterVisibleMessages(sample, new Set()), sample);
  assert.deepEqual(
    filterVisibleMessages(sample, new Set(['blocked_user'])).map((m) => m.id),
    ['m1', 'm3']
  );
});

test('validateReportInput validates reason and details boundaries', () => {
  assert.equal(validateReportInput('unknown', 'test').valid, false);
  assert.equal(validateReportInput('spam', '').valid, true);
  assert.equal(validateReportInput('other', 'abc').valid, false);
  assert.equal(validateReportInput('other', 'Mengganggu di ruang chat').valid, true);
  assert.equal(
    validateReportInput('harassment', 'a'.repeat(501)).valid,
    false
  );
});

test('validateAvatarPhotoUrl validates empty, HTTPS, and base64 image data URIs safely', () => {
  assert.deepEqual(validateAvatarPhotoUrl(''), { valid: true, value: '' });
  assert.deepEqual(validateAvatarPhotoUrl('   '), { valid: true, value: '' });
  assert.equal(
    validateAvatarPhotoUrl('https://lh3.googleusercontent.com/a/photo=s96-c')
      .valid,
    true
  );
  assert.equal(
    validateAvatarPhotoUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==').valid,
    true
  );
  assert.equal(
    validateAvatarPhotoUrl('data:image/webp;base64,UklGRh4AAABXRUJQ').valid,
    true
  );
  assert.equal(
    validateAvatarPhotoUrl('http://insecure.example.com/avatar.jpg').valid,
    false
  );
  assert.equal(validateAvatarPhotoUrl('javascript:alert(1)').valid, false);
  assert.equal(
    validateAvatarPhotoUrl('data:image/svg+xml;base64,PHN2Zz4=').valid,
    false
  );
  assert.equal(
    validateAvatarPhotoUrl(
      `data:image/jpeg;base64,${'A'.repeat(MAX_AVATAR_URL_LENGTH)}`
    ).valid,
    false
  );
});

test('friend request helpers build deterministic directional IDs, check direction, and sort newest first', () => {
  assert.equal(getFriendRequestId('userA', 'userB'), 'userA_userB');
  assert.equal(getFriendRequestId('userB', 'userA'), 'userB_userA');
  assert.throws(() => getFriendRequestId('userA', 'userA'));
  assert.throws(() => getFriendRequestId('', 'userB'));

  assert.equal(
    isIncomingFriendRequestForUser(
      { fromUid: 'userA', toUid: 'userB' },
      'userB'
    ),
    true
  );
  assert.equal(
    isIncomingFriendRequestForUser(
      { fromUid: 'userA', toUid: 'userB' },
      'userA'
    ),
    false
  );

  const sorted = sortFriendRequestsNewestFirst([
    { id: 'r1', createdAt: 100 },
    { id: 'r3', createdAt: 300 },
    { id: 'r2', createdAt: 200 },
  ]);
  assert.deepEqual(
    sorted.map((r) => r.id),
    ['r3', 'r2', 'r1']
  );
});

test('parseSocialVideoUrl parses YouTube, Shorts, TikTok, and Instagram links and blocks unsafe URLs', () => {
  const yt = parseSocialVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s');
  assert.equal(yt?.platform, 'youtube');
  assert.equal(yt?.videoId, 'dQw4w9WgXcQ');
  assert.equal(yt?.kind, 'video');
  assert.equal(yt?.isVertical, false);

  const ytShort = parseSocialVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(ytShort?.platform, 'youtube');
  assert.equal(ytShort?.videoId, 'dQw4w9WgXcQ');

  const shorts = parseSocialVideoUrl('https://youtube.com/shorts/abcDEF12345?feature=share');
  assert.equal(shorts?.platform, 'youtube');
  assert.equal(shorts?.kind, 'shorts');
  assert.equal(shorts?.isVertical, true);

  const tiktok = parseSocialVideoUrl(
    'https://www.tiktok.com/@teaterfullday/video/7345678901234567890?is_from_webapp=1'
  );
  assert.equal(tiktok?.platform, 'tiktok');
  assert.equal(tiktok?.videoId, '7345678901234567890');
  assert.equal(tiktok?.isVertical, true);

  const igReel = parseSocialVideoUrl('https://www.instagram.com/reel/C8xYz12AbCd/?igsh=123');
  assert.equal(igReel?.platform, 'instagram');
  assert.equal(igReel?.kind, 'reel');
  assert.equal(igReel?.videoId, 'C8xYz12AbCd');
  assert.equal(igReel?.isVertical, true);

  const igPost = parseSocialVideoUrl('https://instagram.com/p/B9kLmNoPqRs/');
  assert.equal(igPost?.platform, 'instagram');
  assert.equal(igPost?.kind, 'post');

  // Security checks: block javascript:, unknown hosts, and malformed IDs
  assert.equal(parseSocialVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseSocialVideoUrl('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseSocialVideoUrl('https://www.youtube.com/watch?v=../../evil'), null);
  assert.equal(detectUnsupportedShortVideoUrl('https://vt.tiktok.com/ZSNx12345/'), 'tiktok-short');
});

test('extractSocialVideoFromText, buildSocialEmbedUrl, and validateStatusPostInput work end-to-end', () => {
  const extracted = extractSocialVideoFromText(
    'Nonton latihan malam ini yuk! https://youtu.be/dQw4w9WgXcQ keren banget'
  );
  assert.equal(extracted?.platform, 'youtube');
  assert.equal(extracted?.videoId, 'dQw4w9WgXcQ');

  const embedYt = buildSocialEmbedUrl(
    { platform: 'youtube', videoId: 'dQw4w9WgXcQ', kind: 'video' },
    { autoplay: true, muted: true }
  );
  assert.ok(embedYt.startsWith('https://www.youtube.com/embed/dQw4w9WgXcQ?'));
  assert.ok(embedYt.includes('autoplay=1'));
  assert.ok(embedYt.includes('mute=1'));

  const embedTt = buildSocialEmbedUrl(
    { platform: 'tiktok', videoId: '7345678901234567890', kind: 'video' },
    { autoplay: true, muted: true }
  );
  assert.ok(embedTt.startsWith('https://www.tiktok.com/player/v1/7345678901234567890?'));
  assert.ok(embedTt.includes('autoplay=1'));

  const embedIg = buildSocialEmbedUrl(
    { platform: 'instagram', videoId: 'C8xYz12AbCd', kind: 'reel' },
    { autoplay: true, muted: true }
  );
  assert.ok(embedIg.startsWith('https://www.instagram.com/reel/C8xYz12AbCd/embed/?'));

  assert.equal(validateStatusPostInput({ text: '   ', videoUrlInput: '' }).valid, false);
  assert.equal(
    validateStatusPostInput({
      text: '',
      videoUrlInput: 'https://www.tiktok.com/@user/video/7345678901234567890',
    }).valid,
    true
  );
  assert.equal(
    validateStatusPostInput({
      text: 'Cek video https://www.instagram.com/reel/C8xYz12AbCd/',
      videoUrlInput: '',
    }).video?.platform,
    'instagram'
  );
  assert.equal(formatRelativeTimeId(Date.now() - 120_000), '2 mnt lalu');
});

test('fileShare binary base64 and chunk splitting round-trips cleanly', () => {
  const sample = new Uint8Array(1000);
  for (let i = 0; i < sample.length; i++) {
    sample[i] = (i * 37) & 0xff;
  }
  const encoded = uint8ArrayToBase64(sample);
  const decoded = base64ToUint8Array(encoded);
  assert.deepEqual(decoded, sample);

  const chunks = splitFileBytesIntoBase64Chunks(sample, 300);
  assert.equal(chunks.length, 4);
  const rebuilt = new Uint8Array(
    chunks.reduce((sum, c) => sum + base64ToUint8Array(c).length, 0)
  );
  let offset = 0;
  for (const c of chunks) {
    const part = base64ToUint8Array(c);
    rebuilt.set(part, offset);
    offset += part.length;
  }
  assert.deepEqual(rebuilt, sample);
});

test('audioNote helpers normalize MIME, validate data URIs, and format durations', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('audio/mp4'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('invalid/type'), 'audio/webm');

  const ok = validateAudioDataUri('data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC', 12);
  assert.equal(ok.valid, true);
  assert.equal(ok.durationSec, 12);

  assert.equal(validateAudioDataUri('', 3).valid, false);
  assert.equal(
    validateAudioDataUri('data:audio/webm;codecs=opus;base64,AAAA', 3).valid,
    false
  );
  assert.equal(
    validateAudioDataUri(
      `data:audio/webm;base64,${'A'.repeat(MAX_AUDIO_DATA_URI_LENGTH)}`,
      30
    ).valid,
    false
  );

  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(8), '00:08');
  assert.equal(formatCallDuration(75), '01:15');
  assert.equal(formatCallDuration(-4), '00:00');

  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(65), '1:05');
});

test('filterActiveStageAttendees filters offline, stale, and blocked users and sorts viewer & friends first', () => {
  const now = 1_700_000_100_000;
  const sample = [
    { uid: 'stranger_b', name: 'Budi', online: true, lastActiveAt: now - 5_000 },
    { uid: 'friend_1', name: 'Zara', online: true, lastActiveAt: now - 10_000 },
    { uid: 'me', name: 'Saya', online: true, lastActiveAt: now - 2_000 },
    { uid: 'offline_1', name: 'Andi', online: false, lastActiveAt: now - 1_000 },
    {
      uid: 'stale_1',
      name: 'Cici',
      online: true,
      lastActiveAt: now - STAGE_PRESENCE_EXPIRY_MS - 100,
    },
    { uid: 'blocked_1', name: 'Dodi', online: true, lastActiveAt: now - 3_000 },
    { uid: 'stranger_a', name: 'Adi', online: true, lastActiveAt: now - 4_000 },
  ];

  const result = filterActiveStageAttendees(sample, {
    viewerUid: 'me',
    blockedUids: new Set(['blocked_1']),
    friendUids: new Set(['friend_1']),
    nowMs: now,
  });

  assert.deepEqual(
    result.map((u) => u.uid),
    ['me', 'friend_1', 'stranger_a', 'stranger_b']
  );
});

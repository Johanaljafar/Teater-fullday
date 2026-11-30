import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  File as FileIcon,
  FileAudio,
  FileText,
  Flag,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Phone,
  Play,
  Send,
  ShieldBan,
  Smile,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveChatTarget,
  ChatMessage,
  FriendContact,
  ReportReason,
  StageAttendee,
  UserProfile,
} from '../types/chat';
import {
  filterVisibleMessages,
  formatFileSize,
  formatTimeLabel,
  getFileExtensionLabel,
  getUnreadRecipientMessageIds,
  insertEmojiAtCursor,
  validateMessageText,
  validateReportInput,
} from '../utils/chatLogic';
import {
  STAGE_EMOJIS,
  STAGE_EMOJI_CATEGORIES,
  type StageEmojiCategory,
} from '../utils/stageEmojis';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { triggerBlobDownload } from '../utils/fileShare';
import {
  RECOMMENDED_MAX_RECORD_SEC,
  blobToAudioDataUri,
  formatCallDuration,
  formatVoiceDuration,
  pickSupportedAudioRecorderMime,
} from '../utils/audioNote';
import { downloadFirestoreChatFile } from '../services/chatService';
import { UserAvatar } from './UserAvatar';

interface FileAttachmentCardProps {
  chatId: string;
  message: ChatMessage;
  isMe: boolean;
  onDownloadError?: (message: string) => void;
}

const FileAttachmentCard: React.FC<FileAttachmentCardProps> = ({
  chatId,
  message,
  isMe,
  onDownloadError,
}) => {
  const [downloading, setDownloading] = useState(false);
  const fileName = message.fileName || 'lampiran';
  const fileMime = message.fileMime;
  const fileSize = message.fileSize;
  const fileUrl = message.fileUrl;
  const extLabel = getFileExtensionLabel(fileName, fileMime);
  const sizeLabel = typeof fileSize === 'number' ? formatFileSize(fileSize) : '';

  const renderIcon = () => {
    if (fileMime?.startsWith('audio/')) {
      return <FileAudio className="w-5 h-5" aria-hidden="true" />;
    }
    if (
      fileMime?.startsWith('text/') ||
      fileMime === 'application/pdf' ||
      fileMime?.includes('document')
    ) {
      return <FileText className="w-5 h-5" aria-hidden="true" />;
    }
    return <FileIcon className="w-5 h-5" aria-hidden="true" />;
  };

  const cardBody = (
    <>
      <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
        {renderIcon()}
      </div>

      <div className="min-w-0 flex-1 text-left">
        <p className="text-xs font-semibold text-white truncate">{fileName}</p>
        <p className="text-[11px] text-[#C4C7D6] font-mono tabular-nums mt-0.5">
          {extLabel}
          {sizeLabel ? ` · ${sizeLabel}` : ''}
        </p>
      </div>

      <span
        aria-label={`Unduh ${fileName}`}
        className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 flex items-center justify-center text-white shrink-0"
      >
        {downloading ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4" aria-hidden="true" />
        )}
      </span>
    </>
  );

  const baseClass = `flex items-center gap-3 rounded-xl p-2.5 border transition-colors min-w-[210px] w-full ${
    isMe
      ? 'bg-black/20 border-white/20 hover:bg-black/30'
      : 'bg-[#12131C] border-white/10 hover:border-[#6366F1]/60'
  }`;

  if (fileUrl) {
    return (
      <a
        href={fileUrl}
        target="_blank"
        rel="noopener noreferrer"
        download={fileName}
        className={baseClass}
      >
        {cardBody}
      </a>
    );
  }

  const handleFirestoreDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await downloadFirestoreChatFile(chatId, message);
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      onDownloadError?.(
        err instanceof Error ? err.message : 'Gagal mengunduh lampiran file.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={() => void handleFirestoreDownload()}
      className={`${baseClass} disabled:opacity-70`}
    >
      {cardBody}
    </button>
  );
};

interface ChatRoomProps {
  chat: ActiveChatTarget;
  myProfile: UserProfile;
  friendInfo?: FriendContact;
  messages: ChatMessage[];
  onBackMobile: () => void;
  onSendMessage: (
    payload: Omit<ChatMessage, 'id' | 'createdAt'>
  ) => Promise<void>;
  onSendFile: (
    file: File,
    onProgress: (percent: number) => void
  ) => Promise<void>;
  onMarkMessagesRead?: (messageIds: string[]) => Promise<void> | void;
  isRoomVisible?: boolean;
  peerTyping?: boolean;
  onTypingChange?: (isTyping: boolean) => void;
  soundEnabled?: boolean;
  soundLabel?: string;
  onToggleSound?: () => void;
  blockedUids?: ReadonlySet<string>;
  onBlockUser?: (targetUid: string, targetName: string) => Promise<void>;
  onUnblockUser?: (targetUid: string) => Promise<void>;
  onReportMessage?: (input: {
    reportedUid: string;
    messageId: string;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
  avatarByUid?: Record<string, string | undefined>;
  onStartVoiceCall?: () => void;
  callBusy?: boolean;
  stageAttendees?: StageAttendee[];
  friendUids?: ReadonlySet<string>;
  onOpenDirectChatByUid?: (uid: string) => void;
}

interface VoiceNoteBubbleProps {
  audioData: string;
  durationSec?: number;
  senderName: string;
  isMe: boolean;
}

const VoiceNoteBubble: React.FC<VoiceNoteBubbleProps> = ({
  audioData,
  durationSec,
  senderName,
  isMe,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(durationSec ?? 0);

  useEffect(() => {
    setPlaying(false);
    setCurrentSec(0);
    setTotalSec(durationSec ?? 0);
  }, [audioData, durationSec]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const effectiveTotal = totalSec > 0 ? totalSec : 1;
  const progressPct = Math.min(100, Math.round((currentSec / effectiveTotal) * 100));

  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 min-w-[205px] sm:min-w-[235px] border ${
        isMe
          ? 'bg-black/20 border-white/20'
          : 'bg-[#12131C] border-white/10'
      }`}
    >
      <audio
        ref={audioRef}
        src={audioData}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setTotalSec(Math.round(d));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
        className="sr-only"
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={
          playing
            ? `Jeda voice note dari ${senderName}`
            : `Putar voice note dari ${senderName}`
        }
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isMe
            ? 'bg-white text-[#4F46E5] hover:bg-white/90'
            : 'bg-[#6366F1] text-white hover:bg-[#5558E3]'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              isMe ? 'bg-white' : 'bg-[#A5A8FF]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-white/80">
          <span>{playing ? formatVoiceDuration(currentSec) : 'Voice Note'}</span>
          <span>{formatVoiceDuration(totalSec)}</span>
        </div>
      </div>
    </div>
  );
};

const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'spam', label: 'Spam atau promosi mengganggu' },
  { id: 'harassment', label: 'Pelecehan atau perundungan' },
  { id: 'inappropriate', label: 'Konten tidak pantas / SARA' },
  { id: 'other', label: 'Pelanggaran lainnya' },
];

export const ChatRoom: React.FC<ChatRoomProps> = ({
  chat,
  myProfile,
  friendInfo,
  messages,
  onBackMobile,
  onSendMessage,
  onSendFile,
  onMarkMessagesRead,
  isRoomVisible = true,
  peerTyping = false,
  onTypingChange,
  soundEnabled = true,
  soundLabel = 'Bel Panggung',
  onToggleSound,
  blockedUids,
  onBlockUser,
  onUnblockUser,
  onReportMessage,
  avatarByUid,
  onStartVoiceCall,
  callBusy = false,
  stageAttendees = [],
  friendUids,
  onOpenDirectChatByUid,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiCategory, setEmojiCategory] =
    useState<StageEmojiCategory['id']>('all');
  const [attendeesOpen, setAttendeesOpen] = useState(false);
  const [moderationTarget, setModerationTarget] =
    useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('inappropriate');
  const [reportDetails, setReportDetails] = useState('');
  const [alsoBlockSender, setAlsoBlockSender] = useState(false);
  const [moderationBusy, setModerationBusy] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const composerAreaRef = useRef<HTMLDivElement>(null);
  const attendeesPanelRef = useRef<HTMLDivElement>(null);
  const attendeesButtonRef = useRef<HTMLButtonElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const typingActiveRef = useRef(false);
  const typingLastSentRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartTimeRef = useRef<number>(0);
  const recordActionRef = useRef<'send' | 'cancel'>('cancel');

  const visibleMessages = blockedUids
    ? filterVisibleMessages(messages, blockedUids)
    : messages;
  const isPeerBlocked =
    !chat.isGroup && Boolean(blockedUids?.has(chat.friendUid));

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, chat.chatId, peerTyping]);

  useEffect(() => {
    markedReadIdsRef.current.clear();
    setEmojiOpen(false);
    setAttendeesOpen(false);
    setModerationTarget(null);
    setModerationNotice(null);
    cancelVoiceRecording();
  }, [chat.chatId]);

  useEffect(() => {
    if (!attendeesOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        attendeesPanelRef.current?.contains(target) ||
        attendeesButtonRef.current?.contains(target)
      ) {
        return;
      }
      setAttendeesOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAttendeesOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [attendeesOpen]);

  useEffect(() => {
    if (!emojiOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        composerAreaRef.current &&
        !composerAreaRef.current.contains(e.target as Node)
      ) {
        setEmojiOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmojiOpen(false);
        messageInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [emojiOpen]);

  useEffect(() => {
    if (!moderationTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !moderationBusy) {
        setModerationTarget(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [moderationTarget, moderationBusy]);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (typingActiveRef.current) {
        typingActiveRef.current = false;
        onTypingChangeRef.current?.(false);
      }
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      recordActionRef.current = 'cancel';
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors on unmount
        }
      }
      recordStreamRef.current?.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      recordStreamRef.current = null;
    };
  }, [chat.chatId]);

  useEffect(() => {
    if (!isRoomVisible || chat.isGroup || !onMarkMessagesRead || isPeerBlocked) {
      return;
    }
    const unreadIds = getUnreadRecipientMessageIds(
      visibleMessages,
      myProfile.uid,
      chat.isGroup
    ).filter((id) => !markedReadIdsRef.current.has(id));
    if (unreadIds.length === 0) return;

    unreadIds.forEach((id) => markedReadIdsRef.current.add(id));
    void Promise.resolve(onMarkMessagesRead(unreadIds)).catch(() => {
      unreadIds.forEach((id) => markedReadIdsRef.current.delete(id));
    });
  }, [
    isRoomVisible,
    isPeerBlocked,
    chat.chatId,
    chat.isGroup,
    visibleMessages,
    myProfile.uid,
    onMarkMessagesRead,
  ]);

  const stopTypingNow = () => {
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      typingLastSentRef.current = 0;
      onTypingChange?.(false);
    }
  };

  const handleTextChange = (nextVal: string) => {
    setText(nextVal);
    if (chat.isGroup || !onTypingChange) return;

    if (!nextVal.trim()) {
      stopTypingNow();
      return;
    }

    const now = Date.now();
    if (!typingActiveRef.current || now - typingLastSentRef.current >= 2200) {
      typingActiveRef.current = true;
      typingLastSentRef.current = now;
      onTypingChange(true);
    }

    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      stopTypingNow();
    }, 2500);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const check = validateMessageText(text);
    if (!check.valid) {
      if (check.error) setErrorMsg(check.error);
      return;
    }

    stopTypingNow();
    setEmojiOpen(false);
    const draft = check.text;
    setText('');
    setSending(true);
    try {
      await onSendMessage({
        uid: myProfile.uid,
        senderName: myProfile.name,
        type: 'text',
        text: draft,
      });
    } catch (err) {
      setText(draft);
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim pesan.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleInsertStageEmoji = (emoji: string) => {
    const input = messageInputRef.current;
    const { nextText, nextCaret } = insertEmojiAtCursor(
      text,
      emoji,
      input?.selectionStart,
      input?.selectionEnd
    );
    handleTextChange(nextText);
    window.requestAnimationFrame(() => {
      const target = messageInputRef.current;
      if (!target) return;
      target.focus();
      try {
        target.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // Ignore selection errors on unsupported input environments
      }
    });
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setMediaBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      await onSendMessage({
        uid: myProfile.uid,
        senderName: myProfile.name,
        type: 'image',
        image: compressed,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses atau mengirim foto.'
      );
    } finally {
      setMediaBusy(false);
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setMediaBusy(true);
    setUploadProgress(0);
    try {
      await onSendFile(file, (percent) => setUploadProgress(percent));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah file ke Firebase Storage.'
      );
    } finally {
      setMediaBusy(false);
      setUploadProgress(null);
    }
  };

  function cleanupRecordingTracks() {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    recordStreamRef.current?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore stop errors
      }
    });
    recordStreamRef.current = null;
    mediaRecorderRef.current = null;
    recordChunksRef.current = [];
  }

  function cancelVoiceRecording() {
    recordActionRef.current = 'cancel';
    setRecording(false);
    setRecordSeconds(0);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecordingTracks();
      }
    } else {
      cleanupRecordingTracks();
    }
  }

  const handleStartVoiceRecording = async () => {
    if (recording || mediaBusy || sending) return;
    setErrorMsg(null);
    setEmojiOpen(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'Perangkat atau browser ini belum mendukung perekaman voice note.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      const mimeType = pickSupportedAudioRecorderMime();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24000,
      });

      recordStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordChunksRef.current = [];
      recordStartTimeRef.current = Date.now();
      recordActionRef.current = 'cancel';

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldSend = recordActionRef.current === 'send';
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordStartTimeRef.current) / 1000)
        );
        const chunks = [...recordChunksRef.current];
        const recorderMime = recorder.mimeType || mimeType || 'audio/webm';
        cleanupRecordingTracks();
        setRecording(false);
        setRecordSeconds(0);

        if (!shouldSend) return;

        const audioBlob = new Blob(chunks, { type: recorderMime });
        setMediaBusy(true);
        void (async () => {
          try {
            const { dataUri, durationSec } = await blobToAudioDataUri(
              audioBlob,
              elapsedSec
            );
            await onSendMessage({
              uid: myProfile.uid,
              senderName: myProfile.name,
              type: 'audio',
              audioData: dataUri,
              audioDurationSec: durationSec,
            });
          } catch (err) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : 'Gagal mengirim voice note.'
            );
          } finally {
            setMediaBusy(false);
          }
        })();
      };

      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        const nextSec = Math.floor(
          (Date.now() - recordStartTimeRef.current) / 1000
        );
        setRecordSeconds(nextSec);
        if (nextSec >= RECOMMENDED_MAX_RECORD_SEC) {
          handleSendVoiceRecording();
        }
      }, 300);
    } catch (err) {
      cleanupRecordingTracks();
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMsg(
          'Izin mikrofon ditolak. Aktifkan izin mikrofon untuk merekam voice note.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Tidak dapat memulai perekaman mikrofon.'
        );
      }
    }
  };

  const handleSendVoiceRecording = () => {
    if (
      !mediaRecorderRef.current ||
      mediaRecorderRef.current.state === 'inactive'
    ) {
      cancelVoiceRecording();
      return;
    }
    recordActionRef.current = 'send';
    setRecording(false);
    try {
      mediaRecorderRef.current.stop();
    } catch {
      cleanupRecordingTracks();
    }
  };

  const openModerationForMessage = (msg: ChatMessage) => {
    setModerationTarget(msg);
    setReportReason('inappropriate');
    setReportDetails('');
    setAlsoBlockSender(false);
    setModerationError(null);
  };

  const handleSubmitModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderationTarget) return;
    setModerationError(null);

    const check = validateReportInput(reportReason, reportDetails);
    if (!check.valid) {
      setModerationError(check.error || 'Periksa kembali isi laporan Anda.');
      return;
    }

    setModerationBusy(true);
    try {
      if (onReportMessage) {
        await onReportMessage({
          reportedUid: moderationTarget.uid,
          messageId: moderationTarget.id,
          reason: check.reason,
          details: check.details,
        });
      }
      if (alsoBlockSender && onBlockUser) {
        await onBlockUser(moderationTarget.uid, moderationTarget.senderName);
      }
      const msgText = alsoBlockSender
        ? `Laporan dikirim & ${moderationTarget.senderName} telah diblokir.`
        : 'Laporan pelanggaran berhasil dikirim untuk ditinjau.';
      setModerationTarget(null);
      setModerationNotice(msgText);
      window.setTimeout(() => setModerationNotice(null), 4000);
    } catch (err) {
      setModerationError(
        err instanceof Error ? err.message : 'Gagal mengirim laporan.'
      );
    } finally {
      setModerationBusy(false);
    }
  };

  const handleQuickBlockOnly = async () => {
    if (!moderationTarget || !onBlockUser) return;
    setModerationError(null);
    setModerationBusy(true);
    try {
      await onBlockUser(moderationTarget.uid, moderationTarget.senderName);
      const blockedName = moderationTarget.senderName;
      setModerationTarget(null);
      setModerationNotice(`${blockedName} diblokir. Pesannya disembunyikan.`);
      window.setTimeout(() => setModerationNotice(null), 4000);
    } catch (err) {
      setModerationError(
        err instanceof Error ? err.message : 'Gagal memblokir pengguna.'
      );
    } finally {
      setModerationBusy(false);
    }
  };

  const subtitleText = chat.isGroup
    ? stageAttendees.length > 0
      ? `Ruang Terbuka · ${stageAttendees.length} hadir online`
      : 'Ruang Terbuka · Semua Pengguna'
    : isPeerBlocked
      ? 'Pengguna Diblokir'
      : peerTyping
        ? 'Sedang mengetik...'
        : friendInfo
          ? `${friendInfo.online ? 'Online' : 'Offline'}${
              friendInfo.status ? ` · ${friendInfo.status}` : ''
            }`
          : 'Obrolan Pribadi';

  return (
    <section
      aria-label={`Ruang obrolan ${chat.title}`}
      className="relative flex flex-col h-full bg-[#0F1016]"
    >
      {/* Compact Sticky Chat Header (56px) */}
      <header className="h-14 px-3 sm:px-5 border-b border-white/10 bg-[#14151E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Kembali ke daftar obrolan"
            onClick={onBackMobile}
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-[#C4C7D6] hover:text-white hover:bg-white/5 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          {!chat.isGroup && (
            <UserAvatar
              name={friendInfo?.name || chat.title}
              photoUrl={friendInfo?.photoUrl}
              size="sm"
              showOnlineDot
              online={Boolean(friendInfo?.online)}
              dotBorderClass="border-[#14151E]"
            />
          )}

          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold text-white truncate">
              {chat.title}
            </h1>
            <p
              className={`text-xs truncate ${
                !chat.isGroup && peerTyping
                  ? 'text-[#A5A8FF] font-medium'
                  : !chat.isGroup && friendInfo?.online
                    ? 'text-[#34D399]'
                    : 'text-[#A2A5B8]'
              }`}
            >
              {subtitleText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono tabular-nums text-[#8D90A6] hidden sm:inline">
            {visibleMessages.length} pesan
          </span>
          {chat.isGroup && (
            <button
              ref={attendeesButtonRef}
              type="button"
              data-testid="stage-attendees-btn"
              aria-expanded={attendeesOpen}
              aria-controls="stage-attendees-panel"
              aria-label={`Siapa yang hadir: ${stageAttendees.length} pengguna online`}
              title="Lihat siapa yang sedang online di Panggung Utama"
              onClick={() => setAttendeesOpen((prev) => !prev)}
              className={`min-h-[44px] lg:min-h-[38px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                attendeesOpen
                  ? 'bg-[#6366F1] border-[#6366F1] text-white'
                  : 'bg-[#222432] hover:bg-[#2C2F42] border-white/10 text-[#E4E6F0]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {stageAttendees.length}
              </span>
              <span className="hidden sm:inline">Hadir</span>
            </button>
          )}
          {!chat.isGroup && !isPeerBlocked && onStartVoiceCall && (
            <button
              type="button"
              data-testid="start-voice-call-btn"
              aria-label={`Telepon suara ${chat.title}`}
              title={`Telepon suara ${chat.title}`}
              disabled={callBusy}
              onClick={onStartVoiceCall}
              className="min-h-[44px] lg:min-h-[38px] min-w-[44px] lg:min-w-[38px] px-2.5 rounded-xl bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/30 text-[#34D399] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors disabled:opacity-50"
            >
              <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Telepon</span>
            </button>
          )}
          {onToggleSound && (
            <button
              type="button"
              data-testid="chat-sound-toggle"
              aria-pressed={soundEnabled}
              aria-label={
                soundEnabled
                  ? `Nonaktifkan suara notifikasi (${soundLabel})`
                  : `Aktifkan suara notifikasi (${soundLabel})`
              }
              title={
                soundEnabled
                  ? `Suara aktif: ${soundLabel}`
                  : 'Suara notifikasi nonaktif'
              }
              onClick={onToggleSound}
              className={`min-h-[44px] lg:min-h-[38px] min-w-[44px] lg:min-w-[38px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                soundEnabled
                  ? 'bg-[#222432] hover:bg-[#2C2F42] border-white/10 text-[#F59E0B]'
                  : 'bg-[#1A1C28] hover:bg-[#222432] border-white/10 text-[#8D90A6]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden md:inline truncate max-w-[110px]">
                {soundEnabled ? soundLabel : 'Senyap'}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Siapa yang hadir Drawer Panel (Panggung Utama) */}
      {chat.isGroup && attendeesOpen && (
        <div
          id="stage-attendees-panel"
          ref={attendeesPanelRef}
          role="region"
          aria-label="Siapa yang hadir di Panggung Utama"
          data-testid="stage-attendees-panel"
          className="absolute top-14 left-2 right-2 sm:left-auto sm:right-4 sm:w-80 mt-2 z-30 rounded-2xl bg-[#171824] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[65vh]"
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 bg-[#1D1F2D]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-white truncate">
                  Siapa yang hadir
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/30 text-[11px] font-mono tabular-nums text-[#34D399] shrink-0">
                  {stageAttendees.length} online
                </span>
              </div>
              <p className="text-[11px] text-[#A2A5B8] mt-0.5 truncate">
                Pengguna aktif di Panggung Utama
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup daftar pengguna hadir"
              onClick={() => setAttendeesOpen(false)}
              className="min-h-[36px] min-w-[36px] -mr-1 rounded-xl flex items-center justify-center text-[#A2A5B8] hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-y-auto overscroll-contain p-2 space-y-1">
            {stageAttendees.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[#A2A5B8]">
                Belum ada pengguna lain yang aktif di Panggung Utama saat ini.
              </p>
            ) : (
              stageAttendees.map((attendee) => {
                const isSelf = attendee.uid === myProfile.uid;
                const isFriend = Boolean(friendUids?.has(attendee.uid));
                return (
                  <div
                    key={attendee.uid}
                    data-testid="stage-attendee-row"
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors"
                  >
                    <UserAvatar
                      name={attendee.name}
                      photoUrl={attendee.photoUrl}
                      size="sm"
                      showOnlineDot
                      online
                      dotBorderClass="border-[#171824]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-white truncate">
                          {attendee.name}
                        </p>
                        {isSelf && (
                          <span className="px-1.5 py-0.5 rounded bg-[#6366F1]/25 text-[#C7C9FF] text-[10px] font-medium shrink-0">
                            Anda
                          </span>
                        )}
                        {!isSelf && isFriend && (
                          <span className="px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#6EE7B7] text-[10px] font-medium shrink-0">
                            Teman
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A2A5B8] truncate">
                        {attendee.status || 'Sedang di Panggung Utama'}
                      </p>
                    </div>
                    {!isSelf && isFriend && onOpenDirectChatByUid && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttendeesOpen(false);
                          onOpenDirectChatByUid(attendee.uid);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#222432] hover:bg-[#6366F1] border border-white/10 text-[11px] font-medium text-white transition-colors shrink-0"
                      >
                        Chat
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Scrollable Messages Feed */}
      <div
        className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 py-4 space-y-3"
        data-testid="message-feed"
      >
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-2">
            <p className="font-display text-base font-medium text-white">
              Belum ada pesan di {chat.title}
            </p>
            <p className="text-xs text-[#A2A5B8] max-w-xs leading-relaxed">
              Mulai percakapan dengan mengirim teks, foto, atau file dari HP
              Anda.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMe = msg.uid === myProfile.uid;
            const timeLabel = formatTimeLabel(msg.createdAt);
            const canModerate =
              !isMe && Boolean(onReportMessage || onBlockUser);

            return (
              <div
                key={msg.id}
                className={`flex ${
                  isMe ? 'justify-end' : 'justify-start items-end gap-2'
                }`}
              >
                {chat.isGroup && !isMe && (
                  <UserAvatar
                    name={msg.senderName}
                    photoUrl={avatarByUid?.[msg.uid]}
                    size="xs"
                    className="mb-0.5"
                  />
                )}
                <article
                  className={`max-w-[84%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
                    isMe
                      ? 'bg-[#4F46E5] text-white'
                      : 'bg-[#1A1C28] border border-white/10 text-[#F4F4F8]'
                  }`}
                >
                  {chat.isGroup && !isMe && (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#F59E0B] truncate">
                        {msg.senderName}
                      </p>
                    </div>
                  )}

                  {msg.type === 'image' && msg.image && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage(msg.image ?? null)}
                      aria-label={`Perbesar foto dari ${msg.senderName}`}
                      className="block rounded-xl overflow-hidden bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <img
                        src={msg.image}
                        alt={`Foto kiriman ${msg.senderName}`}
                        referrerPolicy="no-referrer"
                        className="max-w-full sm:max-w-[280px] max-h-[280px] object-cover rounded-xl"
                      />
                    </button>
                  )}

                  {msg.type === 'file' &&
                    msg.fileName &&
                    (msg.fileUrl ||
                      msg.fileData ||
                      (msg.fileId && msg.fileChunkCount)) && (
                      <FileAttachmentCard
                        chatId={chat.chatId}
                        message={msg}
                        isMe={isMe}
                        onDownloadError={(m) => setErrorMsg(m)}
                      />
                    )}

                  {msg.type === 'audio' && msg.audioData && (
                    <VoiceNoteBubble
                      audioData={msg.audioData}
                      durationSec={msg.audioDurationSec}
                      senderName={msg.senderName}
                      isMe={isMe}
                    />
                  )}

                  {(!msg.type || msg.type === 'text') && msg.text && (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  )}

                  {(timeLabel || (!chat.isGroup && isMe) || canModerate) && (
                    <div
                      className={`flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums ${
                        isMe ? 'text-white/75' : 'text-[#8D90A6]'
                      }`}
                    >
                      {canModerate ? (
                        <button
                          type="button"
                          onClick={() => openModerationForMessage(msg)}
                          aria-label={`Laporkan atau blokir ${msg.senderName}`}
                          title="Laporkan atau blokir pengguna"
                          className="inline-flex items-center gap-1 text-[11px] font-sans text-[#8D90A6] hover:text-[#FCA5A5] transition-colors py-0.5"
                        >
                          <Flag className="w-3 h-3" aria-hidden="true" />
                          <span>Laporkan</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center justify-end gap-1">
                        {timeLabel && <span>{timeLabel}</span>}
                        {!chat.isGroup && isMe && (
                          msg.read === true ? (
                            <span
                              data-testid="receipt-read"
                              title="Dibaca"
                              className="inline-flex items-center text-[#A5F3FC]"
                            >
                              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="sr-only">Dibaca</span>
                            </span>
                          ) : (
                            <span
                              data-testid="receipt-sent"
                              title="Terkirim"
                              className="inline-flex items-center text-white/70"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="sr-only">Terkirim</span>
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </article>
              </div>
            );
          })
        )}
        {!chat.isGroup && peerTyping && !isPeerBlocked && (
          <div className="flex justify-start">
            <div
              role="status"
              aria-live="polite"
              data-testid="typing-indicator"
              className="inline-flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 bg-[#1A1C28] border border-white/10 text-xs text-[#C4C7D6]"
            >
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A5A8FF] animate-bounce [animation-delay:-0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A5A8FF] animate-bounce [animation-delay:-0.1s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A5A8FF] animate-bounce" />
              </span>
              <span>{chat.title} sedang mengetik...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Inline Moderation Feedback / Error / Media Processing Notice */}
      {moderationNotice && (
        <div
          role="status"
          className="px-4 py-2 bg-[#132920] border-t border-[#10B981]/30 flex items-center justify-between gap-3"
        >
          <p className="text-xs text-[#6EE7B7]">{moderationNotice}</p>
          <button
            type="button"
            onClick={() => setModerationNotice(null)}
            className="text-xs text-[#A7F3D0] hover:text-white"
          >
            Tutup
          </button>
        </div>
      )}

      {(errorMsg || mediaBusy) && (
        <div className="px-4 py-2 bg-[#171822] border-t border-white/10 flex items-center justify-between gap-3">
          {mediaBusy ? (
            <p
              data-testid="upload-progress"
              className="text-xs text-[#C4C7D6] inline-flex items-center gap-2"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>
                {uploadProgress !== null
                  ? `Mengunggah file... ${uploadProgress}%`
                  : 'Memproses lampiran...'}
              </span>
            </p>
          ) : (
            <p role="alert" className="text-xs text-[#FCA5A5]">
              {errorMsg}
            </p>
          )}
          {errorMsg && (
            <button
              type="button"
              aria-label="Tutup pesan galat"
              onClick={() => setErrorMsg(null)}
              className="text-xs text-[#A2A5B8] hover:text-white"
            >
              Tutup
            </button>
          )}
        </div>
      )}

      {/* Blocked Peer Notice or Composer Bar & Stage Emoji Picker */}
      {isPeerBlocked ? (
        <div className="px-4 py-3 border-t border-white/10 bg-[#171822] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 text-xs text-[#FCA5A5]">
            <ShieldBan className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Anda memblokir {chat.title}. Buka blokir untuk mengirim pesan lagi.
            </span>
          </div>
          {onUnblockUser && (
            <button
              type="button"
              onClick={() => void onUnblockUser(chat.friendUid)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/15 text-xs font-semibold text-white transition-colors"
            >
              Buka Blokir
            </button>
          )}
        </div>
      ) : (
      <div ref={composerAreaRef} className="relative shrink-0">
        {emojiOpen && (
          <div
            id="stage-emoji-picker"
            role="region"
            aria-label="Emoji khas anak panggung"
            data-testid="stage-emoji-picker"
            className="absolute bottom-full left-2 right-2 sm:left-4 sm:right-auto sm:w-[440px] mb-2 rounded-2xl bg-[#171824] border border-white/15 shadow-2xl p-3 space-y-2.5 z-30"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-xs font-semibold text-white truncate">
                  Emoji Anak Panggung
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pemilih emoji"
                onClick={() => setEmojiOpen(false)}
                className="min-h-[36px] min-w-[36px] -mr-1 rounded-lg flex items-center justify-center text-[#A2A5B8] hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Kategori emoji panggung"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#11121B] overflow-x-auto"
            >
              {STAGE_EMOJI_CATEGORIES.map((cat) => {
                const active = emojiCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setEmojiCategory(cat.id)}
                    className={`flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#6366F1] text-white'
                        : 'text-[#A2A5B8] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-1.5 max-h-[230px] overflow-y-auto overscroll-contain pr-0.5">
              {STAGE_EMOJIS.filter(
                (item) =>
                  emojiCategory === 'all' || item.category === emojiCategory
              ).map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  aria-label={`Sisipkan emoji ${item.label} ${item.emoji}`}
                  title={item.label}
                  onClick={() => handleInsertStageEmoji(item.emoji)}
                  className="min-h-[52px] px-1.5 py-1.5 rounded-xl bg-[#202232] hover:bg-[#2B2E45] border border-white/5 hover:border-[#6366F1]/50 flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {item.emoji}
                  </span>
                  <span className="text-[11px] leading-tight text-[#C4C7D6] truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {recording ? (
          <div
            data-testid="voice-recording-bar"
            className="px-2.5 sm:px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#14151E] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0 px-3 min-h-[44px] flex-1 rounded-xl bg-[#222432] border border-[#EF4444]/40">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-white truncate">
                Merekam suara...
              </span>
              <span className="text-xs font-mono tabular-nums text-[#FCA5A5] ml-auto shrink-0">
                {formatCallDuration(recordSeconds)} / {formatCallDuration(RECOMMENDED_MAX_RECORD_SEC)}
              </span>
            </div>

            <button
              type="button"
              data-testid="voice-note-cancel-btn"
              aria-label="Batalkan rekaman voice note"
              onClick={cancelVoiceRecording}
              className="min-h-[44px] px-3 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-[#FCA5A5] text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Batal</span>
            </button>

            <button
              type="button"
              data-testid="voice-note-send-btn"
              aria-label="Kirim voice note"
              onClick={handleSendVoiceRecording}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </div>
        ) : (
        <form
          onSubmit={(e) => void handleSendText(e)}
          className="px-2.5 sm:px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#14151E] flex items-center gap-1.5 sm:gap-2"
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePickPhoto(e)}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />

          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => void handlePickFile(e)}
            data-testid="phone-file-input"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />

          <button
            type="button"
            aria-label="Kirim foto"
            onClick={() => photoInputRef.current?.click()}
            disabled={mediaBusy}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-[#C4C7D6] hover:text-white inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shrink-0 disabled:opacity-50"
          >
            <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Foto</span>
          </button>

          <button
            type="button"
            aria-label="Kirim file dari HP"
            onClick={() => fileInputRef.current?.click()}
            disabled={mediaBusy}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-[#C4C7D6] hover:text-white inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shrink-0 disabled:opacity-50"
          >
            <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">File</span>
          </button>

          <button
            type="button"
            data-testid="voice-note-record-btn"
            aria-label="Rekam voice note"
            onClick={() => void handleStartVoiceRecording()}
            disabled={mediaBusy || sending}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-[#34D399] hover:text-[#6EE7B7] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shrink-0 disabled:opacity-50"
          >
            <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Suara</span>
          </button>

          <button
            type="button"
            aria-label="Pilih emoji anak panggung"
            aria-expanded={emojiOpen}
            aria-controls="stage-emoji-picker"
            onClick={() => setEmojiOpen((prev) => !prev)}
            className={`min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors shrink-0 ${
              emojiOpen
                ? 'bg-[#6366F1] text-white'
                : 'bg-[#222432] hover:bg-[#2C2F42] text-[#F59E0B] hover:text-[#FBBF24]'
            }`}
          >
            <Smile className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Emoji</span>
          </button>

          <label htmlFor="chat-message-input" className="sr-only">
            Tulis pesan
          </label>
          <input
            ref={messageInputRef}
            id="chat-message-input"
            type="text"
            placeholder="Tulis pesan..."
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            className="flex-1 min-w-0 min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
          />

          <button
            type="submit"
            aria-label="Kirim pesan"
            disabled={sending}
            className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
        )}
      </div>
      )}

      {/* UGC Report & Block Modal */}
      {moderationTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="moderation-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#171822] border border-white/15 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="moderation-modal-title"
                  className="font-display text-base font-semibold text-white"
                >
                  Laporkan atau Blokir Pengguna
                </h2>
                <p className="text-xs text-[#A2A5B8]">
                  Pengirim:{' '}
                  <span className="text-white font-medium">
                    {moderationTarget.senderName}
                  </span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog pelaporan"
                disabled={moderationBusy}
                onClick={() => setModerationTarget(null)}
                className="min-h-[40px] min-w-[40px] -mr-1 -mt-1 rounded-xl flex items-center justify-center text-[#A2A5B8] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitModeration(e)}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#C4C7D6]">
                  Alasan pelaporan
                </p>
                <div className="space-y-1.5">
                  {REPORT_REASONS.map((r) => (
                    <label
                      key={r.id}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                        reportReason === r.id
                          ? 'bg-[#212438] border-[#6366F1] text-white'
                          : 'bg-[#1D1F2D] border-white/10 text-[#C4C7D6]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        value={r.id}
                        checked={reportReason === r.id}
                        onChange={() => setReportReason(r.id)}
                        className="accent-[#6366F1]"
                      />
                      <span>{r.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-details-input"
                  className="block text-xs font-medium text-[#C4C7D6]"
                >
                  Keterangan tambahan{' '}
                  {reportReason === 'other' ? '(wajib diisi)' : '(opsional)'}
                </label>
                <textarea
                  id="report-details-input"
                  rows={2}
                  maxLength={500}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Jelaskan pelanggaran yang terjadi..."
                  className="w-full px-3 py-2 rounded-xl bg-[#222432] border border-white/10 text-xs text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
              </div>

              {onBlockUser && (
                <label className="flex items-center gap-2.5 text-xs text-[#C4C7D6] cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={alsoBlockSender}
                    onChange={(e) => setAlsoBlockSender(e.target.checked)}
                    className="accent-[#6366F1] w-4 h-4"
                  />
                  <span>
                    Sekaligus blokir {moderationTarget.senderName} agar pesannya
                    tidak tampil
                  </span>
                </label>
              )}

              {moderationError && (
                <p
                  role="alert"
                  className="text-xs text-[#FCA5A5] bg-[#2D181B] border border-[#F87171]/30 rounded-xl px-3 py-2"
                >
                  {moderationError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onBlockUser && (
                  <button
                    type="button"
                    disabled={moderationBusy}
                    onClick={() => void handleQuickBlockOnly()}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#FCA5A5] inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <ShieldBan className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Blokir Saja</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={moderationBusy}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {moderationBusy && (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>Kirim Laporan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
        >
          <button
            type="button"
            aria-label="Tutup pratinjau foto"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#171822] border border-white/15 text-white hover:bg-[#222432]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <img
            src={previewImage}
            alt="Foto obrolan ukuran penuh"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </section>
  );
};
